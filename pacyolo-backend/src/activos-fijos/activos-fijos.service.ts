import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, DataSource, EntityManager, IsNull } from 'typeorm';
import { ActivoFijo, EstadoActivoFijo } from './entities/activo-fijo.entity.js';
import {
  DepreciacionActivo,
  MovimientoActivoFijo,
  TipoMovimientoActivo,
} from './entities/depreciacion-movimiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { PucService } from '../puc/puc.service.js';
import { CategoriaActivoFijo } from '../parametros/entities/categoria-activo-fijo.entity.js';
import { UbicacionActivoFijo } from '../parametros/entities/ubicacion-activo-fijo.entity.js';
import { ParametrosService } from '../parametros/parametros.service.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CreateActivoFijoDto,
  UpdateActivoFijoDto,
  EjecutarDepreciacionMensualDto,
  RegistrarDeterioroDto,
  RegistrarBajaActivoDto,
  AnularActivoDto,
  ReversarDepreciacionDto,
  TipoBajaActivo,
} from './dto/activos-fijos.dto.js';

@Injectable()
export class ActivosFijosService {
  constructor(
    @InjectRepository(ActivoFijo)
    private readonly activoRepo: Repository<ActivoFijo>,
    @InjectRepository(DepreciacionActivo)
    private readonly depreciacionRepo: Repository<DepreciacionActivo>,
    @InjectRepository(MovimientoActivoFijo)
    private readonly movimientoRepo: Repository<MovimientoActivoFijo>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    private readonly asientosService: AsientosService,
    private readonly auditoriaService: AuditoriaService,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    private readonly pucService?: PucService,
    @Optional()
    @InjectRepository(CategoriaActivoFijo)
    private readonly categoriaActivoRepo?: Repository<CategoriaActivoFijo>,
    @Optional()
    @InjectRepository(UbicacionActivoFijo)
    private readonly ubicacionActivoRepo?: Repository<UbicacionActivoFijo>,
    @Optional()
    private readonly parametrosService?: ParametrosService,
  ) {}

  private async ejecutarEnTransaccion<T>(
    work: (manager?: EntityManager) => Promise<T>,
  ): Promise<T> {
    if (this.dataSource && typeof this.dataSource.transaction === 'function') {
      return await this.dataSource.transaction(async (manager) => await work(manager));
    }
    return await work(undefined);
  }

  private async compensarAsiento(asientoId: string | null, motivo: string, usuarioId?: string) {
    if (asientoId && typeof this.asientosService.anular === 'function') {
      await this.asientosService.anular(asientoId, motivo, usuarioId, true).catch(() => null);
    }
  }

  private async validarCuentaPucEmpresa(
    empresaId: string,
    cuentaId: string,
    etiqueta: string,
    reglas?: {
      prefijosPermitidos?: string[];
      prefijosExcluidos?: string[];
      detalleRegla?: string;
    },
  ): Promise<PucCuenta> {
    const cuenta = await this.pucRepo.findOne({
      where: { id: cuentaId, empresa_id: empresaId },
    });
    if (!cuenta) {
      throw new BadRequestException(
        `La cuenta contable de ${etiqueta} no existe o no pertenece a la empresa activa.`,
      );
    }
    if (cuenta.activo === false) {
      throw new BadRequestException(
        `La cuenta contable '${cuenta.codigo} - ${cuenta.nombre}' (${etiqueta}) se encuentra inactiva.`,
      );
    }
    if (cuenta.permite_movimiento === false) {
      throw new BadRequestException(
        `La cuenta contable '${cuenta.codigo} - ${cuenta.nombre}' (${etiqueta}) es Mayor y no permite movimientos imputables.`,
      );
    }
    if (reglas && /^\d/.test(cuenta.codigo)) {
      const codigo = cuenta.codigo.trim();
      const excluida = reglas.prefijosExcluidos?.some((p) => codigo.startsWith(p));
      const permitida =
        !reglas.prefijosPermitidos ||
        reglas.prefijosPermitidos.some((p) => codigo.startsWith(p));
      if (excluida || !permitida) {
        throw new BadRequestException(
          `La cuenta '${codigo} - ${cuenta.nombre}' no es válida para ${etiqueta}. ${reglas.detalleRegla || ''}`.trim(),
        );
      }
    }
    return cuenta;
  }

  private async buscarCuentaAuxiliarPorPrefijo(
    empresaId: string,
    codigosExactos: string[],
    prefijoFallback: string,
  ): Promise<PucCuenta | null> {
    for (const codigo of codigosExactos) {
      const exacta = await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo, permite_movimiento: true },
      });
      if (exacta) return exacta;
    }

    return await this.pucRepo.findOne({
      where: {
        empresa_id: empresaId,
        codigo: Like(`${prefijoFallback}%`),
        permite_movimiento: true,
      },
      order: { codigo: 'ASC' },
    });
  }

  private async resolverCategoriaActivo(
    empresaId: string,
    categoriaId?: string,
    categoriaCodigo?: string,
    permitirInactivoId?: string | null,
  ): Promise<{ id: string | null; codigo: string }> {
    const codigoLim = categoriaCodigo?.trim().toUpperCase();
    if (!categoriaId && !codigoLim) {
      throw new BadRequestException('Debe seleccionar una Categoría válida de Activo Fijo.');
    }

    if (!this.categoriaActivoRepo) {
      return { id: categoriaId || null, codigo: codigoLim || 'OTROS' };
    }

    if ((await this.categoriaActivoRepo.count()) === 0 && this.parametrosService) {
      await this.parametrosService.sembrarSemillasActivosFijos().catch(() => null);
    }

    let encontrada: CategoriaActivoFijo | null = null;
    if (categoriaId) {
      encontrada = await this.categoriaActivoRepo.findOne({
        where: [
          { id: categoriaId, empresa_id: empresaId },
          { id: categoriaId, empresa_id: IsNull() },
        ],
      });
    } else if (codigoLim) {
      encontrada =
        (await this.categoriaActivoRepo.findOne({
          where: { codigo: codigoLim, empresa_id: empresaId },
        })) ||
        (await this.categoriaActivoRepo.findOne({
          where: { codigo: codigoLim, empresa_id: IsNull() },
        }));
    }

    if (!encontrada) {
      throw new BadRequestException(
        'La categoría de activo fijo seleccionada no existe en Parámetros o no pertenece a la empresa activa.',
      );
    }
    if (!encontrada.activo && permitirInactivoId !== encontrada.id) {
      throw new BadRequestException(
        `La categoría '${encontrada.nombre}' (${encontrada.codigo}) se encuentra inactiva/anulada y no puede asignarse.`,
      );
    }
    return { id: encontrada.id, codigo: encontrada.codigo };
  }

  private async resolverUbicacionActivo(
    empresaId: string,
    ubicacionId?: string,
    ubicacionTexto?: string,
    permitirInactivoId?: string | null,
  ): Promise<{ id: string | null; nombre: string | null }> {
    const textoLim = ubicacionTexto?.trim();
    if (!ubicacionId && !textoLim) {
      return { id: null, nombre: null };
    }

    if (!this.ubicacionActivoRepo) {
      return { id: ubicacionId || null, nombre: textoLim || null };
    }

    if ((await this.ubicacionActivoRepo.count()) === 0 && this.parametrosService) {
      await this.parametrosService.sembrarSemillasActivosFijos().catch(() => null);
    }

    let encontrada: UbicacionActivoFijo | null = null;
    if (ubicacionId) {
      encontrada = await this.ubicacionActivoRepo.findOne({
        where: [
          { id: ubicacionId, empresa_id: empresaId },
          { id: ubicacionId, empresa_id: IsNull() },
        ],
      });
    } else if (textoLim) {
      encontrada = await this.ubicacionActivoRepo
        .createQueryBuilder('u')
        .where('(u.empresa_id = :empresaId OR u.empresa_id IS NULL)', { empresaId })
        .andWhere('(UPPER(u.codigo) = :val OR UPPER(u.nombre) = :val)', {
          val: textoLim.toUpperCase(),
        })
        .getOne();
    }

    if (!encontrada) {
      throw new BadRequestException(
        'La ubicación física seleccionada no existe en Parámetros del Sistema o no pertenece a la empresa activa.',
      );
    }
    if (!encontrada.activo && permitirInactivoId !== encontrada.id) {
      throw new BadRequestException(
        `La ubicación física '${encontrada.nombre}' (${encontrada.codigo}) se encuentra inactiva/anulada y no puede asignarse.`,
      );
    }
    return { id: encontrada.id, nombre: encontrada.nombre };
  }

  /**
   * Crea un activo fijo con su ficha técnica NIIF (NIC 16) y opcionalmente contabiliza el alta.
   */
  async crearActivo(dto: CreateActivoFijoDto, usuario?: any): Promise<ActivoFijo> {
    if (dto.valor_salvamento >= dto.costo_adquisicion) {
      throw new BadRequestException(
        'El valor de salvamento debe ser menor al costo de adquisición.',
      );
    }

    const placaLimpia = dto.codigo_placa.trim();
    const existente = await this.activoRepo.findOne({
      where: { empresa_id: dto.empresa_id, codigo_placa: placaLimpia },
    });
    if (existente) {
      throw new ConflictException(
        `Ya existe un activo fijo con la placa [${placaLimpia}] en esta empresa.`,
      );
    }

    await this.validarCuentaPucEmpresa(dto.empresa_id, dto.cuenta_activo_id, 'Activo PPE (15XX)', {
      prefijosPermitidos: ['15'],
      prefijosExcluidos: ['1592', '1599'],
      detalleRegla: 'Debe usar una cuenta del grupo 15 (PPE), sin incluir depreciación (1592) ni deterioro (1599).',
    });
    await this.validarCuentaPucEmpresa(
      dto.empresa_id,
      dto.cuenta_depreciacion_gasto_id,
      'Gasto Depreciación (5160/5260)',
      {
        prefijosPermitidos: ['51', '52', '53', '71', '72', '73'],
        detalleRegla: 'Debe seleccionar una cuenta de gasto o costo de depreciación (ej. 5160 / 5260), nunca Caja ni Activos.',
      },
    );
    await this.validarCuentaPucEmpresa(
      dto.empresa_id,
      dto.cuenta_depreciacion_acumulada_id,
      'Depreciación Acumulada (1592)',
      {
        prefijosPermitidos: ['1592'],
        detalleRegla: 'Debe seleccionar una cuenta de depreciación acumulada (1592), nunca Caja ni Bancos.',
      },
    );

    const categoriaResuelta = await this.resolverCategoriaActivo(
      dto.empresa_id,
      dto.categoria_id,
      dto.categoria,
    );
    const ubicacionResuelta = await this.resolverUbicacionActivo(
      dto.empresa_id,
      dto.ubicacion_id,
      dto.ubicacion_fisica,
    );

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    let asientoAltaId: string | null = null;

    if (dto.contabilizar_alta) {
      if (!dto.cuenta_contrapartida_alta_id) {
        throw new BadRequestException(
          'Debe seleccionar la cuenta contrapartida (ej. Banco 1110 o Proveedor 2205/2380) para contabilizar el alta.',
        );
      }
      await this.validarCuentaPucEmpresa(
        dto.empresa_id,
        dto.cuenta_contrapartida_alta_id,
        'Contrapartida Alta',
        {
          prefijosPermitidos: ['11', '13', '21', '22', '23', '24', '28', '31'],
          detalleRegla: 'Debe ser una cuenta de Tesorería (11), Pasivo/Proveedores (21/22/23) o Aporte/Anticipo.',
        },
      );

      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.CAU,
        fecha_contable: dto.fecha_adquisicion,
        glosa_general: `Alta de Activo Fijo [${placaLimpia}] ${dto.nombre}`,
        origen_sistema: 'ACTIVOS_FIJOS',
        origen_documento_tipo: 'ALTA_ACTIVO_FIJO',
        origen_documento_id: `ALTA-${dto.empresa_id}-${placaLimpia}-${Date.now()}`,
        created_by: usuarioId,
        lineas: [
          {
            cuenta_id: dto.cuenta_activo_id,
            tercero_id: dto.proveedor_id,
            centro_costo_id: dto.centro_costo_id,
            debito: dto.costo_adquisicion,
            credito: 0,
            glosa_detalle: `Activación PPE ${placaLimpia} - ${dto.nombre}`,
            documento_referencia: dto.factura_compra_ref || placaLimpia,
          },
          {
            cuenta_id: dto.cuenta_contrapartida_alta_id,
            tercero_id: dto.proveedor_id,
            centro_costo_id: dto.centro_costo_id,
            debito: 0,
            credito: dto.costo_adquisicion,
            glosa_detalle: `Contrapartida compra activo fijo ${placaLimpia}`,
            documento_referencia: dto.factura_compra_ref || placaLimpia,
          },
        ],
      });
      asientoAltaId = asiento.id;
    }

    let guardado: ActivoFijo;
    try {
      guardado = await this.ejecutarEnTransaccion(async (manager) => {
        const repo = manager ? manager.getRepository(ActivoFijo) : this.activoRepo;
        const activo = repo.create({
          empresa_id: dto.empresa_id,
          codigo_placa: placaLimpia,
          nombre: dto.nombre.trim(),
          descripcion: dto.descripcion,
          categoria_id: categoriaResuelta.id,
          categoria: categoriaResuelta.codigo,
          ubicacion_id: ubicacionResuelta.id,
          ubicacion_fisica: ubicacionResuelta.nombre,
          centro_costo_id: dto.centro_costo_id,
          proveedor_id: dto.proveedor_id,
          factura_compra_ref: dto.factura_compra_ref,
          fecha_adquisicion: new Date(dto.fecha_adquisicion),
          fecha_inicio_depreciacion: new Date(dto.fecha_inicio_depreciacion),
          costo_adquisicion: dto.costo_adquisicion,
          valor_salvamento: dto.valor_salvamento,
          vida_util_meses: dto.vida_util_meses,
          depreciacion_acumulada: 0,
          deterioro_acumulado: 0,
          valor_en_libros: dto.costo_adquisicion,
          estado: EstadoActivoFijo.ACTIVO,
          cuenta_activo_id: dto.cuenta_activo_id,
          cuenta_depreciacion_gasto_id: dto.cuenta_depreciacion_gasto_id,
          cuenta_depreciacion_acumulada_id: dto.cuenta_depreciacion_acumulada_id,
          asiento_alta_id: asientoAltaId,
          created_by: usuarioId || null,
        });
        return await repo.save(activo);
      });
    } catch (err) {
      await this.compensarAsiento(
        asientoAltaId,
        'Compensación automática por error guardando activo fijo',
        usuarioId,
      );
      throw err;
    }

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/activos-fijos',
      accion: 'CREAR_ACTIVO_FIJO',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: guardado.id,
      datos_nuevos: {
        codigo_placa: guardado.codigo_placa,
        nombre: guardado.nombre,
        costo_adquisicion: guardado.costo_adquisicion,
        vida_util_meses: guardado.vida_util_meses,
        contabilizar_alta: !!dto.contabilizar_alta,
        asiento_alta_id: asientoAltaId,
      },
    });

    return guardado;
  }

  async listarActivos(empresaId: string): Promise<ActivoFijo[]> {
    // Asegurar de manera idempotente cuentas base PPE/Deterioro/Enajenación en tenants existentes
    if (this.pucService) {
      const faltaCuentaPpe = !(await this.pucRepo.findOne({
        where: { empresa_id: empresaId, codigo: '1599' },
      }));
      if (faltaCuentaPpe) {
        await this.pucService.asegurarCuentasSeedFaltantes(empresaId).catch(() => null);
      }
    }

    return await this.activoRepo.find({
      where: { empresa_id: empresaId },
      relations: {
        proveedor: true,
        categoria_ref: true,
        ubicacion_ref: true,
        cuenta_activo: true,
        cuenta_depreciacion_gasto: true,
        cuenta_depreciacion_acumulada: true,
        cuenta_deterioro_acumulado: true,
      },
      order: { codigo_placa: 'ASC' },
    });
  }

  async obtenerDetalleActivo(empresaId: string, id: string) {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: {
        proveedor: true,
        categoria_ref: true,
        ubicacion_ref: true,
        cuenta_activo: true,
        cuenta_depreciacion_gasto: true,
        cuenta_depreciacion_acumulada: true,
        cuenta_deterioro_acumulado: true,
      },
    });

    if (!activo) {
      throw new NotFoundException(`Activo fijo ${id} no encontrado.`);
    }

    const depreciaciones = await this.depreciacionRepo.find({
      where: { empresa_id: empresaId, activo_fijo_id: id },
      order: { anio: 'DESC', mes: 'DESC' },
    });

    const movimientos = await this.movimientoRepo.find({
      where: { empresa_id: empresaId, activo_fijo_id: id },
      order: { fecha_movimiento: 'DESC' },
    });

    return { activo, depreciaciones, movimientos };
  }

  /**
   * Actualiza ficha de activo fijo respetando inmutabilidad si ya tiene depreciaciones, movimientos o asiento de alta.
   */
  async actualizarActivo(
    empresaId: string,
    id: string,
    dto: UpdateActivoFijoDto,
    usuario?: any,
  ): Promise<ActivoFijo> {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: empresaId },
    });
    if (!activo) {
      throw new NotFoundException(`Activo fijo ${id} no encontrado.`);
    }

    if (
      activo.estado === EstadoActivoFijo.DADO_DE_BAJA ||
      activo.estado === EstadoActivoFijo.VENDIDO ||
      activo.estado === EstadoActivoFijo.ANULADO
    ) {
      throw new BadRequestException(
        `No es posible editar un activo en estado ${activo.estado}.`,
      );
    }

    const depCount = (await this.depreciacionRepo.find({ where: { activo_fijo_id: id } })).length;
    const movCount = (await this.movimientoRepo.find({ where: { activo_fijo_id: id } })).length;
    const tieneHistoriaAlta = depCount > 0 || movCount > 0 || !!activo.asiento_alta_id;
    const tieneHistoriaDep = depCount > 0 || movCount > 0;

    const intentaCambiarEstructuraAlta =
      (dto.codigo_placa !== undefined && dto.codigo_placa.trim() !== activo.codigo_placa) ||
      (dto.costo_adquisicion !== undefined &&
        Number(dto.costo_adquisicion) !== Number(activo.costo_adquisicion)) ||
      (dto.valor_salvamento !== undefined &&
        Number(dto.valor_salvamento) !== Number(activo.valor_salvamento)) ||
      (dto.vida_util_meses !== undefined &&
        Number(dto.vida_util_meses) !== Number(activo.vida_util_meses)) ||
      (dto.cuenta_activo_id !== undefined && dto.cuenta_activo_id !== activo.cuenta_activo_id);

    const intentaCambiarCuentasDep =
      (dto.cuenta_depreciacion_gasto_id !== undefined &&
        dto.cuenta_depreciacion_gasto_id !== activo.cuenta_depreciacion_gasto_id) ||
      (dto.cuenta_depreciacion_acumulada_id !== undefined &&
        dto.cuenta_depreciacion_acumulada_id !== activo.cuenta_depreciacion_acumulada_id);

    if ((tieneHistoriaAlta && intentaCambiarEstructuraAlta) || (tieneHistoriaDep && intentaCambiarCuentasDep)) {
      throw new BadRequestException(
        'Este activo ya tiene alta contabilizada, depreciaciones o movimientos. Solo puedes modificar datos descriptivos (nombre, categoría, ubicación, factura ref, proveedor). Si aún no tiene depreciaciones, también puedes corregir sus cuentas de depreciación.',
      );
    }

    if (dto.codigo_placa !== undefined && dto.codigo_placa.trim() !== activo.codigo_placa) {
      const placaNueva = dto.codigo_placa.trim();
      const duplicado = await this.activoRepo.findOne({
        where: { empresa_id: empresaId, codigo_placa: placaNueva },
      });
      if (duplicado && duplicado.id !== id) {
        throw new ConflictException(`Ya existe otro activo con la placa [${placaNueva}].`);
      }
      activo.codigo_placa = placaNueva;
    }

    const costoFinal = dto.costo_adquisicion ?? Number(activo.costo_adquisicion);
    const salvamentoFinal = dto.valor_salvamento ?? Number(activo.valor_salvamento);
    if (salvamentoFinal >= costoFinal) {
      throw new BadRequestException('El valor de salvamento debe ser menor al costo de adquisición.');
    }

    if (dto.cuenta_activo_id) {
      await this.validarCuentaPucEmpresa(empresaId, dto.cuenta_activo_id, 'Activo PPE (15XX)', {
        prefijosPermitidos: ['15'],
        prefijosExcluidos: ['1592', '1599'],
        detalleRegla: 'Debe usar una cuenta del grupo 15 (PPE), sin incluir depreciación (1592) ni deterioro (1599).',
      });
      activo.cuenta_activo_id = dto.cuenta_activo_id;
    }
    if (dto.cuenta_depreciacion_gasto_id) {
      await this.validarCuentaPucEmpresa(
        empresaId,
        dto.cuenta_depreciacion_gasto_id,
        'Gasto Depreciación (5160/5260)',
        {
          prefijosPermitidos: ['51', '52', '53', '71', '72', '73'],
          detalleRegla: 'Debe seleccionar una cuenta de gasto o costo de depreciación (ej. 5160 / 5260), nunca Caja ni Activos.',
        },
      );
      activo.cuenta_depreciacion_gasto_id = dto.cuenta_depreciacion_gasto_id;
    }
    if (dto.cuenta_depreciacion_acumulada_id) {
      await this.validarCuentaPucEmpresa(
        empresaId,
        dto.cuenta_depreciacion_acumulada_id,
        'Depreciación Acumulada (1592)',
        {
          prefijosPermitidos: ['1592'],
          detalleRegla: 'Debe seleccionar una cuenta de depreciación acumulada (1592), nunca Caja ni Bancos.',
        },
      );
      activo.cuenta_depreciacion_acumulada_id = dto.cuenta_depreciacion_acumulada_id;
    }

    const anterior = {
      nombre: activo.nombre,
      categoria: activo.categoria,
      ubicacion_fisica: activo.ubicacion_fisica,
      costo_adquisicion: activo.costo_adquisicion,
    };

    if (dto.nombre !== undefined) activo.nombre = dto.nombre.trim();
    if (dto.descripcion !== undefined) activo.descripcion = dto.descripcion;
    if (dto.categoria_id !== undefined || dto.categoria !== undefined) {
      const cat = await this.resolverCategoriaActivo(
        empresaId,
        dto.categoria_id,
        dto.categoria,
        activo.categoria_id,
      );
      activo.categoria_id = cat.id;
      activo.categoria = cat.codigo;
    }
    if (dto.ubicacion_id !== undefined || dto.ubicacion_fisica !== undefined) {
      const ubi = await this.resolverUbicacionActivo(
        empresaId,
        dto.ubicacion_id,
        dto.ubicacion_fisica,
        activo.ubicacion_id,
      );
      activo.ubicacion_id = ubi.id;
      activo.ubicacion_fisica = ubi.nombre;
    }
    if (dto.centro_costo_id !== undefined) activo.centro_costo_id = dto.centro_costo_id;
    if (dto.proveedor_id !== undefined) activo.proveedor_id = dto.proveedor_id;
    if (dto.factura_compra_ref !== undefined) activo.factura_compra_ref = dto.factura_compra_ref;
    if (dto.fecha_adquisicion !== undefined) activo.fecha_adquisicion = new Date(dto.fecha_adquisicion);
    if (dto.fecha_inicio_depreciacion !== undefined) {
      activo.fecha_inicio_depreciacion = new Date(dto.fecha_inicio_depreciacion);
    }
    if (!tieneHistoriaAlta && dto.costo_adquisicion !== undefined) {
      activo.costo_adquisicion = dto.costo_adquisicion;
      activo.valor_en_libros = dto.costo_adquisicion;
    }
    if (dto.valor_salvamento !== undefined) activo.valor_salvamento = dto.valor_salvamento;
    if (dto.vida_util_meses !== undefined) activo.vida_util_meses = dto.vida_util_meses;

    const actualizado = await this.activoRepo.save(activo);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuario?.id || usuario?.sub || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'PATCH',
      ruta: `/api/v1/activos-fijos/${id}`,
      accion: 'ACTUALIZAR_ACTIVO_FIJO',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: actualizado.id,
      datos_anteriores: anterior,
      datos_nuevos: {
        nombre: actualizado.nombre,
        categoria: actualizado.categoria,
        ubicacion_fisica: actualizado.ubicacion_fisica,
        costo_adquisicion: actualizado.costo_adquisicion,
      },
    });

    return actualizado;
  }

  /**
   * Anula un activo recién dado de alta (Pilar 5: solo si no tiene depreciaciones ni movimientos posteriores).
   */
  async anularActivo(id: string, dto: AnularActivoDto, usuario?: any): Promise<ActivoFijo> {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: dto.empresa_id },
    });
    if (!activo) {
      throw new NotFoundException(`Activo fijo ${id} no encontrado.`);
    }
    if (activo.estado !== EstadoActivoFijo.ACTIVO) {
      throw new BadRequestException(
        `Solo se pueden anular activos en estado ACTIVO (estado actual: ${activo.estado}).`,
      );
    }

    const depCount = (await this.depreciacionRepo.find({ where: { activo_fijo_id: id } })).length;
    if (depCount > 0) {
      throw new BadRequestException(
        `No puedes anular este activo porque ya tiene ${depCount} cuota(s) de depreciación registradas. Reversa primero las depreciaciones en orden LIFO.`,
      );
    }
    const movCount = (await this.movimientoRepo.find({ where: { activo_fijo_id: id } })).length;
    if (movCount > 0) {
      throw new BadRequestException(
        'No puedes anular este activo porque ya registra movimientos de deterioro o baja.',
      );
    }

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    if (activo.asiento_alta_id) {
      await this.asientosService.anular(activo.asiento_alta_id, dto.motivo, usuarioId, true);
    }

    activo.estado = EstadoActivoFijo.ANULADO;
    activo.valor_en_libros = 0;
    const anulado = await this.activoRepo.save(activo);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/activos-fijos/${id}/anular`,
      accion: 'ANULAR_ACTIVO_FIJO',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: anulado.id,
      datos_nuevos: {
        codigo_placa: anulado.codigo_placa,
        motivo: dto.motivo,
        asiento_alta_anulado: activo.asiento_alta_id,
      },
    });

    return anulado;
  }

  /**
   * Motor de Depreciación Mensual Automática (Línea Recta NIIF - NIC 16 / NIC 16.63 post-deterioro)
   * Genera un asiento AJU consolidado Débito 5160/5260 <-> Crédito 1592.
   */
  async ejecutarDepreciacionMensual(dto: EjecutarDepreciacionMensualDto, usuario?: any) {
    const activos = await this.activoRepo.find({
      where: { empresa_id: dto.empresa_id, estado: EstadoActivoFijo.ACTIVO },
    });

    const ultimoDiaMes = new Date(dto.anio, dto.mes, 0);
    const calculos: Array<{
      activo: ActivoFijo;
      cuota: number;
      nuevaAcumulada: number;
      nuevoValorLibros: number;
      agotado: boolean;
    }> = [];

    for (const activo of activos) {
      const inicioDep = new Date(activo.fecha_inicio_depreciacion);
      if (inicioDep > ultimoDiaMes) continue;

      const yaDepreciadoMes = await this.depreciacionRepo.findOne({
        where: {
          empresa_id: dto.empresa_id,
          activo_fijo_id: activo.id,
          anio: dto.anio,
          mes: dto.mes,
        },
      });
      if (yaDepreciadoMes) continue;

      const valorLibros = Number(activo.valor_en_libros);
      const salvamento = Number(activo.valor_salvamento);
      const remanente = Number((valorLibros - salvamento).toFixed(2));
      if (remanente <= 0.01) continue;

      let cuotaTeorica: number;
      if (Number(activo.deterioro_acumulado) > 0) {
        // NIC 16.63 / NIC 36: tras pérdida por deterioro, distribuir el remanente en la vida útil restante
        const previas = await this.depreciacionRepo.find({
          where: { empresa_id: dto.empresa_id, activo_fijo_id: activo.id },
        });
        const vidaRestante = Math.max(1, Number(activo.vida_util_meses) - previas.length);
        cuotaTeorica = Number((remanente / vidaRestante).toFixed(2));
      } else {
        const baseOriginal = Number(activo.costo_adquisicion) - salvamento;
        cuotaTeorica = Number((baseOriginal / Number(activo.vida_util_meses)).toFixed(2));
      }

      const cuota = Number(Math.min(cuotaTeorica, remanente).toFixed(2));
      if (cuota <= 0) continue;

      const nuevaAcumulada = Number((Number(activo.depreciacion_acumulada) + cuota).toFixed(2));
      const nuevoValorLibros = Number((valorLibros - cuota).toFixed(2));
      const agotado = nuevoValorLibros <= salvamento + 0.01;

      calculos.push({
        activo,
        cuota,
        nuevaAcumulada,
        nuevoValorLibros,
        agotado,
      });
    }

    if (calculos.length === 0) {
      throw new BadRequestException(
        `No hay activos elegibles pendientes de depreciación para ${dto.anio}-${String(dto.mes).padStart(2, '0')}.`,
      );
    }

    const grupos = new Map<
      string,
      { gastoId: string; acumId: string; total: number; placas: string[] }
    >();
    for (const c of calculos) {
      const key = `${c.activo.cuenta_depreciacion_gasto_id}::${c.activo.cuenta_depreciacion_acumulada_id}`;
      const actual = grupos.get(key) ?? {
        gastoId: c.activo.cuenta_depreciacion_gasto_id,
        acumId: c.activo.cuenta_depreciacion_acumulada_id,
        total: 0,
        placas: [],
      };
      actual.total = Number((actual.total + c.cuota).toFixed(2));
      actual.placas.push(c.activo.codigo_placa);
      grupos.set(key, actual);
    }

    const lineasAsiento: Array<{
      cuenta_id: string;
      debito: number;
      credito: number;
      glosa_detalle: string;
      documento_referencia: string;
    }> = [];

    const periodoRef = `DEP-${dto.anio}${String(dto.mes).padStart(2, '0')}`;
    for (const g of grupos.values()) {
      await this.validarCuentaPucEmpresa(
        dto.empresa_id,
        g.gastoId,
        `Gasto Depreciación en lote (${g.placas.join(', ')})`,
        {
          prefijosPermitidos: ['51', '52', '53', '71', '72', '73'],
          detalleRegla: 'Edite el activo fijo y reemplace la cuenta errónea por 5160/5260 antes de depreciar.',
        },
      );
      await this.validarCuentaPucEmpresa(
        dto.empresa_id,
        g.acumId,
        `Depreciación Acumulada en lote (${g.placas.join(', ')})`,
        {
          prefijosPermitidos: ['1592'],
          detalleRegla: 'Edite el activo fijo y reemplace la cuenta errónea por 1592 antes de depreciar.',
        },
      );
      lineasAsiento.push({
        cuenta_id: g.gastoId,
        debito: g.total,
        credito: 0,
        glosa_detalle: `Gasto depreciación mensual ${dto.anio}-${String(dto.mes).padStart(2, '0')} (${g.placas.join(', ')})`,
        documento_referencia: periodoRef,
      });
      lineasAsiento.push({
        cuenta_id: g.acumId,
        debito: 0,
        credito: g.total,
        glosa_detalle: `Depreciación acumulada ${dto.anio}-${String(dto.mes).padStart(2, '0')} (${g.placas.join(', ')})`,
        documento_referencia: periodoRef,
      });
    }

    const origenDocId = `${dto.empresa_id}-${dto.anio}-${dto.mes}-${Date.now()}`;

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_comprobante,
      glosa_general: `Depreciación Mensual PPE (NIC 16) - Período ${dto.anio}-${String(dto.mes).padStart(2, '0')} (${calculos.length} activos)`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: 'DEPRECIACION_MENSUAL',
      origen_documento_id: origenDocId,
      created_by: usuarioId,
      lineas: lineasAsiento,
    });

    let registrosDep: DepreciacionActivo[];
    try {
      registrosDep = await this.ejecutarEnTransaccion(async (manager) => {
        const aRepo = manager ? manager.getRepository(ActivoFijo) : this.activoRepo;
        const dRepo = manager ? manager.getRepository(DepreciacionActivo) : this.depreciacionRepo;
        const guardadas: DepreciacionActivo[] = [];

        for (const c of calculos) {
          c.activo.depreciacion_acumulada = c.nuevaAcumulada;
          c.activo.valor_en_libros = c.nuevoValorLibros;
          if (c.agotado) {
            c.activo.estado = EstadoActivoFijo.TOTALMENTE_DEPRECIADO;
          }
          await aRepo.save(c.activo);

          const dep = dRepo.create({
            empresa_id: dto.empresa_id,
            activo_fijo_id: c.activo.id,
            anio: dto.anio,
            mes: dto.mes,
            valor_depreciado: c.cuota,
            depreciacion_acumulada_resultante: c.nuevaAcumulada,
            valor_libros_resultante: c.nuevoValorLibros,
            asiento_id: asiento.id,
            created_by: usuarioId || null,
          });
          guardadas.push(await dRepo.save(dep));
        }
        return guardadas;
      });
    } catch (err) {
      await this.compensarAsiento(
        asiento.id,
        'Compensación automática por error guardando cuotas de depreciación',
        usuarioId,
      );
      throw err;
    }

    const totalDepreciado = Number(
      calculos.reduce((acc, c) => acc + c.cuota, 0).toFixed(2),
    );

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/activos-fijos/depreciar-mes',
      accion: 'DEPRECIACION_MENSUAL_ACTIVOS',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: asiento.id,
      datos_nuevos: {
        anio: dto.anio,
        mes: dto.mes,
        activos_procesados: calculos.length,
        total_depreciado: totalDepreciado,
        numero_comprobante: asiento.numero_comprobante,
      },
    });

    return {
      asiento,
      activos_procesados: calculos.length,
      total_depreciado: totalDepreciado,
      depreciaciones: registrosDep,
    };
  }

  /**
   * Reversa la depreciación de un período en orden LIFO (Pilar 5) y anula sus comprobantes AJU asociados.
   */
  async reversarDepreciacionMes(dto: ReversarDepreciacionDto, usuario?: any) {
    const depsPeriodo = await this.depreciacionRepo.find({
      where: { empresa_id: dto.empresa_id, anio: dto.anio, mes: dto.mes },
    });

    if (depsPeriodo.length === 0) {
      throw new NotFoundException(
        `No existen depreciaciones registradas para ${dto.anio}-${String(dto.mes).padStart(2, '0')}.`,
      );
    }

    const todasDeps = await this.depreciacionRepo.find({
      where: { empresa_id: dto.empresa_id },
    });
    const periodoObjetivo = dto.anio * 12 + dto.mes;
    const existenPosteriores = todasDeps.some((d) => d.anio * 12 + d.mes > periodoObjetivo);
    if (existenPosteriores) {
      throw new BadRequestException(
        'Por control cronológico LIFO (Pilar 5), debes reversar primero los períodos de depreciación posteriores.',
      );
    }

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    const activosAfectados = new Map<string, ActivoFijo>();

    for (const d of depsPeriodo) {
      const activo = await this.activoRepo.findOne({
        where: { id: d.activo_fijo_id, empresa_id: dto.empresa_id },
      });
      if (!activo) continue;
      if (
        activo.estado === EstadoActivoFijo.DADO_DE_BAJA ||
        activo.estado === EstadoActivoFijo.VENDIDO ||
        activo.estado === EstadoActivoFijo.ANULADO
      ) {
        throw new BadRequestException(
          `No puedes reversar el período porque el activo [${activo.codigo_placa}] ya se encuentra en estado ${activo.estado}.`,
        );
      }
      activosAfectados.set(activo.id, activo);
    }

    const asientoIds = [
      ...new Set(depsPeriodo.map((d) => d.asiento_id).filter((id): id is string => !!id)),
    ];
    for (const asientoId of asientoIds) {
      if (typeof this.asientosService.anular === 'function') {
        try {
          await this.asientosService.anular(asientoId, dto.motivo, usuarioId, true);
        } catch (err: any) {
          const msg = String(err?.message || '');
          if (!msg.includes('ya se encuentra anulado')) {
            throw err;
          }
        }
      }
    }

    await this.ejecutarEnTransaccion(async (manager) => {
      const aRepo = manager ? manager.getRepository(ActivoFijo) : this.activoRepo;
      const dRepo = manager ? manager.getRepository(DepreciacionActivo) : this.depreciacionRepo;

      for (const d of depsPeriodo) {
        const activo = activosAfectados.get(d.activo_fijo_id);
        if (activo) {
          const cuota = Number(d.valor_depreciado);
          activo.depreciacion_acumulada = Math.max(
            0,
            Number((Number(activo.depreciacion_acumulada) - cuota).toFixed(2)),
          );
          activo.valor_en_libros = Number((Number(activo.valor_en_libros) + cuota).toFixed(2));
          if (activo.estado === EstadoActivoFijo.TOTALMENTE_DEPRECIADO) {
            activo.estado = EstadoActivoFijo.ACTIVO;
          }
          await aRepo.save(activo);
        }
        await dRepo.delete(d.id);
      }
    });

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: '/api/v1/activos-fijos/depreciar-mes/reversar',
      accion: 'REVERSAR_DEPRECIACION_MENSUAL',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: asientoIds[0] || null,
      datos_nuevos: {
        anio: dto.anio,
        mes: dto.mes,
        activos_reversados: depsPeriodo.length,
        motivo: dto.motivo,
      },
    });

    return {
      anio: dto.anio,
      mes: dto.mes,
      activos_reversados: depsPeriodo.length,
      asientos_anulados: asientoIds.length,
      mensaje: `Depreciación de ${dto.anio}-${String(dto.mes).padStart(2, '0')} reversada correctamente.`,
    };
  }

  /**
   * Registra pérdida por Deterioro de Valor (NIC 36) con asiento contable automático
   */
  async registrarDeterioro(id: string, dto: RegistrarDeterioroDto, usuario?: any) {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: dto.empresa_id },
    });
    if (!activo) {
      throw new NotFoundException(`Activo fijo ${id} no encontrado.`);
    }

    if (
      activo.estado === EstadoActivoFijo.DADO_DE_BAJA ||
      activo.estado === EstadoActivoFijo.VENDIDO ||
      activo.estado === EstadoActivoFijo.ANULADO
    ) {
      throw new BadRequestException('No se puede registrar deterioro sobre un activo retirado.');
    }

    const valorLibros = Number(activo.valor_en_libros);
    const salvamento = Number(activo.valor_salvamento);
    if (dto.valor_deterioro > valorLibros - salvamento) {
      throw new BadRequestException(
        `El deterioro ($${dto.valor_deterioro.toLocaleString()}) excede el valor depreciable remanente ($${(valorLibros - salvamento).toLocaleString()}).`,
      );
    }

    await this.validarCuentaPucEmpresa(
      dto.empresa_id,
      dto.cuenta_gasto_deterioro_id,
      'Gasto por Deterioro (5199)',
      {
        prefijosPermitidos: ['51', '52', '53'],
        detalleRegla: 'Debe ser una cuenta de gasto por deterioro (ej. 5199 / 5299).',
      },
    );
    await this.validarCuentaPucEmpresa(
      dto.empresa_id,
      dto.cuenta_deterioro_acumulado_id,
      'Deterioro Acumulado (1599)',
      {
        prefijosPermitidos: ['1599'],
        detalleRegla: 'Debe ser una cuenta de deterioro acumulado PPE (1599).',
      },
    );

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_movimiento,
      glosa_general: `Deterioro de Valor NIC 36 Activo [${activo.codigo_placa}] ${activo.nombre}`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: 'DETERIORO_ACTIVO',
      origen_documento_id: `DET-${activo.id}-${Date.now()}`,
      created_by: usuarioId,
      lineas: [
        {
          cuenta_id: dto.cuenta_gasto_deterioro_id,
          centro_costo_id: activo.centro_costo_id || undefined,
          debito: dto.valor_deterioro,
          credito: 0,
          glosa_detalle: `Gasto por deterioro NIC 36 - ${activo.codigo_placa}`,
          documento_referencia: activo.codigo_placa,
        },
        {
          cuenta_id: dto.cuenta_deterioro_acumulado_id,
          centro_costo_id: activo.centro_costo_id || undefined,
          debito: 0,
          credito: dto.valor_deterioro,
          glosa_detalle: `Deterioro acumulado PPE - ${activo.codigo_placa}`,
          documento_referencia: activo.codigo_placa,
        },
      ],
    });

    let movGuardado: MovimientoActivoFijo;
    try {
      movGuardado = await this.ejecutarEnTransaccion(async (manager) => {
        const aRepo = manager ? manager.getRepository(ActivoFijo) : this.activoRepo;
        const mRepo = manager ? manager.getRepository(MovimientoActivoFijo) : this.movimientoRepo;

        activo.deterioro_acumulado = Number(
          (Number(activo.deterioro_acumulado) + dto.valor_deterioro).toFixed(2),
        );
        activo.valor_en_libros = Number((valorLibros - dto.valor_deterioro).toFixed(2));
        activo.cuenta_deterioro_acumulado_id = dto.cuenta_deterioro_acumulado_id;
        await aRepo.save(activo);

        const mov = mRepo.create({
          empresa_id: dto.empresa_id,
          activo_fijo_id: activo.id,
          tipo_movimiento: TipoMovimientoActivo.DETERIORO,
          fecha_movimiento: new Date(dto.fecha_movimiento),
          valor_movimiento: dto.valor_deterioro,
          utilidad_o_perdida: -dto.valor_deterioro,
          asiento_id: asiento.id,
          observaciones: dto.observaciones,
          created_by: usuarioId || null,
        });
        return await mRepo.save(mov);
      });
    } catch (err) {
      await this.compensarAsiento(
        asiento.id,
        'Compensación automática por error registrando deterioro',
        usuarioId,
      );
      throw err;
    }

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/activos-fijos/${id}/deterioro`,
      accion: 'DETERIORO_ACTIVO_FIJO',
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: activo.id,
      datos_nuevos: {
        codigo_placa: activo.codigo_placa,
        valor_deterioro: dto.valor_deterioro,
        nuevo_valor_libros: activo.valor_en_libros,
      },
    });

    return { activo, movimiento: movGuardado, asiento };
  }

  /**
   * Baja por obsolescencia o Enajenación/Venta con cálculo automático de utilidad o pérdida (NIC 16)
   */
  async darDeBajaOEnajenar(id: string, dto: RegistrarBajaActivoDto, usuario?: any) {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: dto.empresa_id },
    });
    if (!activo) {
      throw new NotFoundException(`Activo fijo ${id} no encontrado.`);
    }

    if (
      activo.estado === EstadoActivoFijo.DADO_DE_BAJA ||
      activo.estado === EstadoActivoFijo.VENDIDO ||
      activo.estado === EstadoActivoFijo.ANULADO
    ) {
      throw new BadRequestException('El activo fijo ya fue dado de baja, vendido o anulado.');
    }

    const costo = Number(activo.costo_adquisicion);
    const depAcum = Number(activo.depreciacion_acumulada);
    const detAcum = Number(activo.deterioro_acumulado);
    const valorLibros = Number((costo - depAcum - detAcum).toFixed(2));
    const valorVenta =
      dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA ? Number(dto.valor_venta || 0) : 0;

    if (dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA) {
      if (!dto.cuenta_ingreso_venta_o_banco_id) {
        throw new BadRequestException(
          'Debe seleccionar la cuenta de Banco/Caja o CxC donde ingresa el valor de la venta.',
        );
      }
      await this.validarCuentaPucEmpresa(
        dto.empresa_id,
        dto.cuenta_ingreso_venta_o_banco_id,
        'Banco / Caja / CxC Venta',
        {
          prefijosPermitidos: ['11', '13'],
          detalleRegla: 'Debe ser una cuenta de Tesorería (11) o Cuenta por Cobrar (13).',
        },
      );
    }

    const utilidadOPerdida = Number((valorVenta - valorLibros).toFixed(2));
    const terceroId = dto.tercero_id || activo.proveedor_id || undefined;
    const lineas: Array<{
      cuenta_id: string;
      tercero_id?: string;
      debito: number;
      credito: number;
      glosa_detalle: string;
      documento_referencia: string;
    }> = [];

    // 1. Retiro del costo histórico (Crédito 15XX), depreciación acumulada (Débito 1592) y deterioro (Débito 1599)
    lineas.push({
      cuenta_id: activo.cuenta_activo_id,
      tercero_id: terceroId,
      debito: 0,
      credito: costo,
      glosa_detalle: `Retiro costo histórico activo ${activo.codigo_placa}`,
      documento_referencia: activo.codigo_placa,
    });

    if (depAcum > 0) {
      lineas.push({
        cuenta_id: activo.cuenta_depreciacion_acumulada_id,
        tercero_id: terceroId,
        debito: depAcum,
        credito: 0,
        glosa_detalle: `Cancelación depreciación acumulada ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    if (detAcum > 0) {
      const cuentaDetAcumId =
        activo.cuenta_deterioro_acumulado_id ||
        (await this.buscarCuentaAuxiliarPorPrefijo(dto.empresa_id, ['1599'], '1599'))?.id ||
        activo.cuenta_depreciacion_acumulada_id;

      lineas.push({
        cuenta_id: cuentaDetAcumId,
        tercero_id: terceroId,
        debito: detAcum,
        credito: 0,
        glosa_detalle: `Cancelación deterioro acumulado ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    // 2. Ingreso por venta (si aplica)
    if (valorVenta > 0 && dto.cuenta_ingreso_venta_o_banco_id) {
      lineas.push({
        cuenta_id: dto.cuenta_ingreso_venta_o_banco_id,
        tercero_id: terceroId,
        debito: valorVenta,
        credito: 0,
        glosa_detalle: `Ingreso por enajenación activo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    // 3. Diferencia: Utilidad (4245) o Pérdida (5310) en retiro/venta
    if (utilidadOPerdida > 0.01) {
      const cuentaUtilidad = dto.cuenta_utilidad_venta_id
        ? await this.validarCuentaPucEmpresa(
            dto.empresa_id,
            dto.cuenta_utilidad_venta_id,
            'Utilidad Venta PPE (4245)',
            {
              prefijosPermitidos: ['42', '41'],
              detalleRegla: 'Debe ser una cuenta de ingreso / utilidad en venta (4245).',
            },
          )
        : await this.buscarCuentaAuxiliarPorPrefijo(dto.empresa_id, ['424540', '4245'], '4245');

      if (!cuentaUtilidad) {
        throw new BadRequestException(
          'No se encontró cuenta PUC de Utilidad en Venta de PPE (4245) para contabilizar la ganancia.',
        );
      }

      lineas.push({
        cuenta_id: cuentaUtilidad.id,
        tercero_id: terceroId,
        debito: 0,
        credito: utilidadOPerdida,
        glosa_detalle: `Utilidad en venta de activo fijo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    } else if (utilidadOPerdida < -0.01) {
      const cuentaPerdida = dto.cuenta_perdida_baja_id
        ? await this.validarCuentaPucEmpresa(
            dto.empresa_id,
            dto.cuenta_perdida_baja_id,
            'Pérdida Baja PPE (5310)',
            {
              prefijosPermitidos: ['53', '51', '52'],
              detalleRegla: 'Debe ser una cuenta de pérdida/gasto en retiro de activos (5310).',
            },
          )
        : await this.buscarCuentaAuxiliarPorPrefijo(dto.empresa_id, ['531035', '5310'], '5310');

      if (!cuentaPerdida) {
        throw new BadRequestException(
          'No se encontró cuenta PUC de Pérdida en Retiro/Baja de PPE (5310) para contabilizar la pérdida.',
        );
      }

      lineas.push({
        cuenta_id: cuentaPerdida.id,
        tercero_id: terceroId,
        debito: Math.abs(utilidadOPerdida),
        credito: 0,
        glosa_detalle: `Pérdida en baja/venta de activo fijo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    const usuarioId = usuario?.id || usuario?.sub || undefined;
    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_baja,
      glosa_general: `${dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA ? 'Enajenación' : 'Baja por Obsolescencia'} Activo [${activo.codigo_placa}] ${activo.nombre}`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: dto.tipo_baja,
      origen_documento_id: `BAJA-${activo.id}`,
      created_by: usuarioId,
      lineas,
    });

    let movGuardado: MovimientoActivoFijo;
    try {
      movGuardado = await this.ejecutarEnTransaccion(async (manager) => {
        const aRepo = manager ? manager.getRepository(ActivoFijo) : this.activoRepo;
        const mRepo = manager ? manager.getRepository(MovimientoActivoFijo) : this.movimientoRepo;

        activo.estado =
          dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA
            ? EstadoActivoFijo.VENDIDO
            : EstadoActivoFijo.DADO_DE_BAJA;
        activo.valor_en_libros = 0;
        await aRepo.save(activo);

        const mov = mRepo.create({
          empresa_id: dto.empresa_id,
          activo_fijo_id: activo.id,
          tipo_movimiento:
            dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA
              ? TipoMovimientoActivo.ENAJENACION_VENTA
              : TipoMovimientoActivo.BAJA_OBSOLESCENCIA,
          fecha_movimiento: new Date(dto.fecha_baja),
          valor_movimiento: valorVenta,
          utilidad_o_perdida: utilidadOPerdida,
          tercero_id: dto.tercero_id ?? null,
          asiento_id: asiento.id,
          observaciones: dto.observaciones,
          created_by: usuarioId || null,
        });
        return await mRepo.save(mov);
      });
    } catch (err) {
      await this.compensarAsiento(
        asiento.id,
        'Compensación automática por error registrando baja/enajenación',
        usuarioId,
      );
      throw err;
    }

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuarioId || null,
      usuario_email: usuario?.email || 'sistema@pacyolo.com',
      metodo_http: 'POST',
      ruta: `/api/v1/activos-fijos/${id}/baja`,
      accion: dto.tipo_baja,
      modulo: 'ACTIVOS_FIJOS',
      entidad_id: activo.id,
      datos_nuevos: {
        codigo_placa: activo.codigo_placa,
        valor_venta: valorVenta,
        utilidad_o_perdida: utilidadOPerdida,
        numero_comprobante: asiento.numero_comprobante,
      },
    });

    return { activo, movimiento: movGuardado, asiento };
  }
}
