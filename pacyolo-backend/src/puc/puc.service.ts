import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, DataSource } from 'typeorm';
import { PucCuenta, ClaseCuenta } from './entities/puc.entity.js';
import { CreatePucCuentaDto } from './dto/create-puc-cuenta.dto.js';
import { UpdatePucCuentaDto } from './dto/update-puc-cuenta.dto.js';
import { PUC_COLOMBIA_NIIF_SEED } from './seeds/puc-colombia-niif.seed.js';
import { AsientoLinea } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';

const CLASE_POR_PREFIJO: Record<string, ClaseCuenta> = {
  '1': ClaseCuenta.ACTIVO,
  '2': ClaseCuenta.PASIVO,
  '3': ClaseCuenta.PATRIMONIO,
  '4': ClaseCuenta.INGRESO,
  '5': ClaseCuenta.GASTO,
  '6': ClaseCuenta.COSTO,
};

@Injectable()
export class PucService {
  constructor(
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    private readonly auditoriaService?: AuditoriaService,
  ) {}

  /**
   * Siembra el catálogo estándar NIIF para una empresa en particular
   */
  async sembrarPucEmpresa(empresaId: string): Promise<{ total_cuentas: number; mensaje: string }> {
    const existeConteo = await this.pucRepo.count({ where: { empresa_id: empresaId } });
    if (existeConteo > 0) {
      const agregadas = await this.asegurarCuentasSeedFaltantes(empresaId);
      return {
        total_cuentas: existeConteo + agregadas,
        mensaje:
          agregadas > 0
            ? `Se completaron ${agregadas} cuentas NIIF estándar faltantes (total: ${existeConteo + agregadas}).`
            : `La empresa ya cuenta con ${existeConteo} cuentas en su PUC.`,
      };
    }

    const mapaCodigoId = new Map<string, string>();

    for (const item of PUC_COLOMBIA_NIIF_SEED) {
      const parentId = item.parent_codigo ? mapaCodigoId.get(item.parent_codigo) ?? null : null;

      const nueva = this.pucRepo.create({
        empresa_id: empresaId,
        codigo: item.codigo,
        nombre: item.nombre,
        nivel: item.nivel,
        clase: item.clase,
        naturaleza: item.naturaleza,
        permite_movimiento: item.permite_movimiento,
        exige_tercero: item.exige_tercero,
        es_cuenta_banco: item.es_cuenta_banco ?? false,
        parent_id: parentId ?? undefined,
      });

      const guardada = await this.pucRepo.save(nueva);
      mapaCodigoId.set(item.codigo, guardada.id);
    }

    return {
      total_cuentas: PUC_COLOMBIA_NIIF_SEED.length,
      mensaje: `Catálogo NIIF Colombia estándar sembrado exitosamente (${PUC_COLOMBIA_NIIF_SEED.length} cuentas).`,
    };
  }

  /**
   * Siembra idempotente de cuentas faltantes del seed oficial (ej. PPE 1599, 5199, 424540, 531035)
   * en empresas creadas antes de ampliarse el catálogo semilla.
   */
  async asegurarCuentasSeedFaltantes(empresaId: string): Promise<number> {
    const existentes = await this.pucRepo.find({ where: { empresa_id: empresaId } });
    if (existentes.length === 0) return 0;

    const mapaCodigoId = new Map<string, string>();
    for (const c of existentes) {
      mapaCodigoId.set(c.codigo, c.id);
    }

    let agregadas = 0;
    for (const item of PUC_COLOMBIA_NIIF_SEED) {
      if (mapaCodigoId.has(item.codigo)) continue;
      const parentId = item.parent_codigo ? mapaCodigoId.get(item.parent_codigo) ?? null : null;
      const nueva = this.pucRepo.create({
        empresa_id: empresaId,
        codigo: item.codigo,
        nombre: item.nombre,
        nivel: item.nivel,
        clase: item.clase,
        naturaleza: item.naturaleza,
        permite_movimiento: item.permite_movimiento,
        exige_tercero: item.exige_tercero,
        es_cuenta_banco: item.es_cuenta_banco ?? false,
        parent_id: parentId ?? undefined,
      });
      const guardada = await this.pucRepo.save(nueva);
      mapaCodigoId.set(item.codigo, guardada.id);
      agregadas++;
    }
    return agregadas;
  }

  async findAll(empresaId: string, incluirInactivas = false): Promise<PucCuenta[]> {
    return await this.pucRepo.find({
      where: incluirInactivas
        ? { empresa_id: empresaId }
        : { empresa_id: empresaId, activo: true },
      relations: { parent: true },
      order: { codigo: 'ASC' },
    });
  }

  async findAuxiliares(empresaId: string): Promise<PucCuenta[]> {
    return await this.pucRepo.find({
      where: {
        empresa_id: empresaId,
        permite_movimiento: true,
        activo: true,
      },
      order: { codigo: 'ASC' },
    });
  }

  async getTree(empresaId: string): Promise<PucCuenta[]> {
    return await this.pucRepo.find({
      where: { empresa_id: empresaId, parent_id: IsNull(), activo: true },
      relations: {
        children: {
          children: {
            children: {
              children: true,
            },
          },
        },
      },
      order: { codigo: 'ASC' },
    });
  }

  async findOne(id: string): Promise<PucCuenta & { movimientos_count?: number; hijos_count?: number }> {
    const cuenta = await this.pucRepo.findOne({
      where: { id },
      relations: { parent: true, children: true },
    });
    if (!cuenta) {
      throw new NotFoundException(`Cuenta PUC con ID ${id} no encontrada`);
    }
    const movimientos_count = await this.contarMovimientosCuenta(id);
    return {
      ...cuenta,
      movimientos_count,
      hijos_count: cuenta.children?.length ?? 0,
    };
  }

  async findByCodigo(empresaId: string, codigo: string): Promise<PucCuenta | null> {
    return await this.pucRepo.findOne({
      where: { empresa_id: empresaId, codigo: codigo.trim() },
    });
  }

  private async contarMovimientosCuenta(cuentaId: string): Promise<number> {
    if (!this.dataSource || typeof this.dataSource.getRepository !== 'function') {
      return 0;
    }
    return await this.dataSource.getRepository(AsientoLinea).count({
      where: { cuenta_id: cuentaId },
    });
  }

  private validarFormatoYClase(codigo: string, clase: ClaseCuenta): void {
    if (!/^\d{1,20}$/.test(codigo)) {
      throw new BadRequestException(
        'El código contable PUC debe contener únicamente dígitos numéricos (1 a 20 caracteres).',
      );
    }
    const claseEsperada = CLASE_POR_PREFIJO[codigo[0]];
    if (claseEsperada && clase !== claseEsperada) {
      throw new BadRequestException(
        `El código '${codigo}' pertenece a la clase ${claseEsperada} según el PUC Colombia, pero se envió ${clase}.`,
      );
    }
  }

  private async resolverYValidarPadre(
    empresaId: string,
    codigo: string,
    nivel: number,
    parentId?: string | null,
    excludeId?: string,
  ): Promise<PucCuenta | null> {
    let padre: PucCuenta | null = null;

    if (parentId) {
      if (excludeId && parentId === excludeId) {
        throw new BadRequestException('Una cuenta no puede ser padre de sí misma.');
      }
      padre = await this.pucRepo.findOne({ where: { id: parentId } });
      if (!padre || padre.empresa_id !== empresaId) {
        throw new BadRequestException(
          'La cuenta padre indicada no existe o pertenece a otra empresa.',
        );
      }
    } else if (nivel > 1 && codigo.length > 1) {
      // Buscar el ancestro de código prefijo más largo dentro de la empresa
      const todas = await this.pucRepo.find({
        where: { empresa_id: empresaId },
        order: { codigo: 'DESC' },
      });
      padre =
        todas.find(
          (c) => c.id !== excludeId && c.codigo !== codigo && codigo.startsWith(c.codigo),
        ) ?? null;
    }

    if (padre) {
      if (!codigo.startsWith(padre.codigo) || codigo === padre.codigo) {
        throw new BadRequestException(
          `El código '${codigo}' debe iniciar con el código de su cuenta padre ('${padre.codigo}') y tener mayor longitud.`,
        );
      }
      if (nivel <= padre.nivel) {
        throw new BadRequestException(
          `El nivel (${nivel}) debe ser mayor al nivel de la cuenta padre (${padre.nivel}).`,
        );
      }
      if (padre.permite_movimiento) {
        const movsPadre = await this.contarMovimientosCuenta(padre.id);
        if (movsPadre > 0) {
          throw new BadRequestException(
            `La cuenta '${padre.codigo} - ${padre.nombre}' ya tiene ${movsPadre} apuntes contables registrados y no puede convertirse en cuenta mayor para agregar subcuentas.`,
          );
        }
        padre.permite_movimiento = false;
        await this.pucRepo.save(padre);
      }
    }

    return padre;
  }

  async create(dto: CreatePucCuentaDto, usuarioId?: string): Promise<PucCuenta> {
    const codigoLimpio = dto.codigo.trim();
    this.validarFormatoYClase(codigoLimpio, dto.clase);

    const existe = await this.pucRepo.findOne({
      where: { empresa_id: dto.empresa_id, codigo: codigoLimpio },
    });
    if (existe) {
      throw new ConflictException(
        `Ya existe una cuenta con el código ${codigoLimpio} en esta empresa`,
      );
    }

    const padre = await this.resolverYValidarPadre(
      dto.empresa_id,
      codigoLimpio,
      dto.nivel,
      dto.parent_id,
    );

    const nueva = this.pucRepo.create({
      ...dto,
      codigo: codigoLimpio,
      nombre: dto.nombre.trim(),
      parent_id: padre ? padre.id : dto.parent_id,
    });

    const guardada = await this.pucRepo.save(nueva);

    await this.auditoriaService?.registrarLog({
      empresa_id: guardada.empresa_id,
      usuario_id: usuarioId ?? null,
      accion: 'CREATE',
      modulo: 'PUC',
      entidad_id: guardada.id,
      metodo_http: 'POST',
      ruta: '/api/v1/puc',
      datos_nuevos: {
        codigo: guardada.codigo,
        nombre: guardada.nombre,
        nivel: guardada.nivel,
        clase: guardada.clase,
        naturaleza: guardada.naturaleza,
        permite_movimiento: guardada.permite_movimiento,
        parent_id: guardada.parent_id,
      },
    });

    return guardada;
  }

  async update(
    id: string,
    dto: UpdatePucCuentaDto,
    empresaIdContext?: string,
    usuarioId?: string,
  ): Promise<PucCuenta> {
    const existente = await this.pucRepo.findOne({
      where: { id },
      relations: { children: true },
    });
    if (!existente) {
      throw new NotFoundException(`Cuenta PUC con ID ${id} no encontrada`);
    }
    if (empresaIdContext && existente.empresa_id !== empresaIdContext) {
      throw new ForbiddenException('No puedes modificar cuentas PUC de otra empresa.');
    }

    const anterior = {
      codigo: existente.codigo,
      nombre: existente.nombre,
      nivel: existente.nivel,
      clase: existente.clase,
      naturaleza: existente.naturaleza,
      permite_movimiento: existente.permite_movimiento,
      exige_tercero: existente.exige_tercero,
      exige_centro_costo: existente.exige_centro_costo,
      es_cuenta_banco: existente.es_cuenta_banco,
      activo: existente.activo,
      parent_id: existente.parent_id,
    };

    const movimientos = await this.contarMovimientosCuenta(id);
    const hijosCount = existente.children?.length ?? 0;

    const codigoNuevo = dto.codigo !== undefined ? dto.codigo.trim() : undefined;
    const cambiaCodigo = codigoNuevo !== undefined && codigoNuevo !== existente.codigo;
    const cambiaNivel = dto.nivel !== undefined && dto.nivel !== existente.nivel;
    const cambiaClase = dto.clase !== undefined && dto.clase !== existente.clase;
    const cambiaNaturaleza = dto.naturaleza !== undefined && dto.naturaleza !== existente.naturaleza;
    const cambiaMovimiento =
      dto.permite_movimiento !== undefined &&
      dto.permite_movimiento !== existente.permite_movimiento;
    const cambiaPadre =
      dto.parent_id !== undefined && (dto.parent_id ?? null) !== (existente.parent_id ?? null);

    if (
      (movimientos > 0 || hijosCount > 0) &&
      (cambiaCodigo || cambiaNivel || cambiaClase || cambiaNaturaleza || cambiaMovimiento || cambiaPadre)
    ) {
      throw new BadRequestException(
        `Esta cuenta ya tiene ${movimientos} apunte(s) contable(s) y ${hijosCount} subcuenta(s); por integridad NIIF solo puedes editar su nombre, estado o indicadores de control (exige tercero, centro de costo, cuenta de banco).`,
      );
    }

    const codigoFinal = codigoNuevo ?? existente.codigo;
    const claseFinal = dto.clase ?? existente.clase;
    const nivelFinal = dto.nivel ?? existente.nivel;

    if (cambiaCodigo || cambiaClase) {
      this.validarFormatoYClase(codigoFinal, claseFinal);
    }

    if (cambiaCodigo) {
      const duplicado = await this.pucRepo.findOne({
        where: { empresa_id: existente.empresa_id, codigo: codigoFinal },
      });
      if (duplicado && duplicado.id !== id) {
        throw new ConflictException(
          `Ya existe otra cuenta con el código ${codigoFinal} en esta empresa.`,
        );
      }
    }

    if (cambiaCodigo || cambiaNivel || cambiaPadre) {
      const padreObjetivo =
        dto.parent_id !== undefined ? dto.parent_id : existente.parent_id;
      const padreResuelto = await this.resolverYValidarPadre(
        existente.empresa_id,
        codigoFinal,
        nivelFinal,
        padreObjetivo,
        id,
      );
      existente.parent_id = (padreResuelto ? padreResuelto.id : null) as any;
    }

    if (dto.activo === false && existente.activo) {
      const hijosActivos = await this.pucRepo.count({
        where: { parent_id: id, activo: true },
      });
      if (hijosActivos > 0) {
        throw new BadRequestException(
          `No puedes desactivar la cuenta '${existente.codigo}' mientras tenga ${hijosActivos} subcuenta(s) activa(s).`,
        );
      }
    }

    if (codigoNuevo !== undefined) existente.codigo = codigoNuevo;
    if (dto.nombre !== undefined) existente.nombre = dto.nombre.trim();
    if (dto.nivel !== undefined) existente.nivel = dto.nivel;
    if (dto.clase !== undefined) existente.clase = dto.clase;
    if (dto.naturaleza !== undefined) existente.naturaleza = dto.naturaleza;
    if (dto.permite_movimiento !== undefined) existente.permite_movimiento = dto.permite_movimiento;
    if (dto.exige_tercero !== undefined) existente.exige_tercero = dto.exige_tercero;
    if (dto.exige_centro_costo !== undefined) existente.exige_centro_costo = dto.exige_centro_costo;
    if (dto.es_cuenta_banco !== undefined) existente.es_cuenta_banco = dto.es_cuenta_banco;
    if (dto.activo !== undefined) existente.activo = dto.activo;

    const actualizada = await this.pucRepo.save(existente);

    await this.auditoriaService?.registrarLog({
      empresa_id: actualizada.empresa_id,
      usuario_id: usuarioId ?? null,
      accion: 'UPDATE',
      modulo: 'PUC',
      entidad_id: actualizada.id,
      metodo_http: 'PATCH',
      ruta: `/api/v1/puc/${actualizada.id}`,
      datos_anteriores: anterior,
      datos_nuevos: {
        codigo: actualizada.codigo,
        nombre: actualizada.nombre,
        nivel: actualizada.nivel,
        clase: actualizada.clase,
        naturaleza: actualizada.naturaleza,
        permite_movimiento: actualizada.permite_movimiento,
        exige_tercero: actualizada.exige_tercero,
        exige_centro_costo: actualizada.exige_centro_costo,
        es_cuenta_banco: actualizada.es_cuenta_banco,
        activo: actualizada.activo,
        parent_id: actualizada.parent_id,
      },
    });

    return actualizada;
  }

  async toggleEstado(
    id: string,
    activo: boolean,
    empresaIdContext?: string,
    usuarioId?: string,
  ): Promise<PucCuenta> {
    return await this.update(id, { activo }, empresaIdContext, usuarioId);
  }
}
