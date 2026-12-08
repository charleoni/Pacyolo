import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ImpuestoRegla, TipoImpuesto } from './entities/impuesto-regla.entity.js';
import { Empresa, RegimenTributario } from '../empresas/entities/empresa.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { NominaParametroAnual } from '../nomina/entities/nomina-maestros.entity.js';
import { CreateImpuestoReglaDto } from './dto/create-impuesto-regla.dto.js';
import { UpdateImpuestoReglaDto } from './dto/update-impuesto-regla.dto.js';
import { FilterImpuestoReglaDto } from './dto/filter-impuesto-regla.dto.js';
import { UpdateUvtDto } from './dto/update-uvt.dto.js';
import {
  CalcularImpuestosDto,
  TipoOperacionTributaria,
} from './dto/calcular-impuestos.dto.js';
import {
  CalculoImpuestosResultadoDto,
  DetalleImpuestoCalculadoDto,
  LineaSugeridaDto,
} from './dto/calculo-impuestos-resultado.dto.js';

@Injectable()
export class ImpuestosService {
  constructor(
    @InjectRepository(ImpuestoRegla)
    private readonly impuestoRepo: Repository<ImpuestoRegla>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @InjectRepository(PucCuenta)
    private readonly pucRepo: Repository<PucCuenta>,
    @Optional()
    @InjectRepository(Tercero)
    private readonly terceroRepo?: Repository<Tercero>,
    @Optional()
    @InjectRepository(NominaParametroAnual)
    private readonly paramNominaRepo?: Repository<NominaParametroAnual>,
  ) {}

  private async resolverUvtDetalle(
    empresaId: string,
    anio?: number,
  ): Promise<{ anio: number; uvt: number; origen: 'PARAMETRO_ANUAL' | 'ULTIMO_CONFIGURADO' | 'DEFAULT' }> {
    const targetAnio = anio || new Date().getFullYear();
    if (!this.paramNominaRepo?.findOne) {
      return { anio: targetAnio, uvt: 49799, origen: 'DEFAULT' };
    }
    const exacto = await this.paramNominaRepo.findOne({
      where: { empresa_id: empresaId, anio: targetAnio },
    });
    if (exacto && Number(exacto.uvt) > 0) {
      return { anio: targetAnio, uvt: Number(exacto.uvt), origen: 'PARAMETRO_ANUAL' };
    }
    const ultimo = await this.paramNominaRepo.findOne({
      where: { empresa_id: empresaId },
      order: { anio: 'DESC' },
    });
    if (ultimo && Number(ultimo.uvt) > 0) {
      return { anio: targetAnio, uvt: Number(ultimo.uvt), origen: 'ULTIMO_CONFIGURADO' };
    }
    return { anio: targetAnio, uvt: 49799, origen: 'DEFAULT' };
  }

  private async resolverUvtVigente(empresaId: string, anio?: number): Promise<number> {
    const detalle = await this.resolverUvtDetalle(empresaId, anio);
    return detalle.uvt;
  }

  async obtenerUvtVigente(
    empresa_id: string,
    anio?: number,
  ): Promise<{ empresa_id: string; anio: number; uvt: number; origen: 'PARAMETRO_ANUAL' | 'ULTIMO_CONFIGURADO' | 'DEFAULT' }> {
    const empresa = await this.empresaRepo.findOne({ where: { id: empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${empresa_id} no existe.`);
    }
    const detalle = await this.resolverUvtDetalle(empresa_id, anio);
    return { empresa_id, ...detalle };
  }

  async actualizarUvtVigente(dto: UpdateUvtDto): Promise<{
    empresa_id: string;
    anio: number;
    uvt: number;
    reglas_recalculadas: number;
  }> {
    const empresa = await this.empresaRepo.findOne({ where: { id: dto.empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${dto.empresa_id} no existe.`);
    }
    if (!this.paramNominaRepo) {
      throw new BadRequestException('Repositorio de parámetros anuales no disponible.');
    }

    let param = await this.paramNominaRepo.findOne({
      where: { empresa_id: dto.empresa_id, anio: dto.anio },
    });
    if (param) {
      param.uvt = dto.uvt;
    } else {
      const ultimo = await this.paramNominaRepo.findOne({
        where: { empresa_id: dto.empresa_id },
        order: { anio: 'DESC' },
      });
      param = this.paramNominaRepo.create({
        empresa_id: dto.empresa_id,
        anio: dto.anio,
        smmlv: ultimo ? Number(ultimo.smmlv) : 1423500,
        auxilio_transporte: ultimo ? Number(ultimo.auxilio_transporte) : 200000,
        aplica_exoneracion_art_114_1: ultimo ? ultimo.aplica_exoneracion_art_114_1 : true,
        horas_mensuales_jornada: ultimo ? Number(ultimo.horas_mensuales_jornada) : 220,
        porcentaje_limite_no_salarial: ultimo ? Number(ultimo.porcentaje_limite_no_salarial) : 40,
        tope_ibc_smmlv: ultimo ? Number(ultimo.tope_ibc_smmlv) : 25,
        uvt: dto.uvt,
      });
    }
    await this.paramNominaRepo.save(param);

    const reglasConUvt = (await this.impuestoRepo.find({ where: { empresa_id: dto.empresa_id } })).filter(
      (r) => Number((r as any).uvt_base_minima || 0) > 0,
    );
    for (const r of reglasConUvt) {
      r.base_minima = Math.round(Number((r as any).uvt_base_minima) * Number(dto.uvt));
    }
    if (reglasConUvt.length > 0) {
      await this.impuestoRepo.save(reglasConUvt);
    }

    return {
      empresa_id: dto.empresa_id,
      anio: dto.anio,
      uvt: Number(dto.uvt),
      reglas_recalculadas: reglasConUvt.length,
    };
  }

  async create(createDto: CreateImpuestoReglaDto): Promise<ImpuestoRegla> {
    const empresa = await this.empresaRepo.findOne({ where: { id: createDto.empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${createDto.empresa_id} no existe.`);
    }

    const existeCodigo = await this.impuestoRepo.findOne({
      where: { empresa_id: createDto.empresa_id, codigo: createDto.codigo },
    });
    if (existeCodigo) {
      throw new ConflictException(
        `Ya existe una regla de impuesto con el código '${createDto.codigo}' para esta empresa.`,
      );
    }

    await this.validarCuentaAuxiliar(createDto.cuenta_credito_id, createDto.empresa_id, 'crédito');

    if (createDto.cuenta_debito_id) {
      await this.validarCuentaAuxiliar(createDto.cuenta_debito_id, createDto.empresa_id, 'débito');
    }

    const uvtBase = Number(createDto.uvt_base_minima ?? 0);
    const baseCalculada =
      uvtBase > 0
        ? Math.round(uvtBase * (await this.resolverUvtVigente(createDto.empresa_id)))
        : (createDto.base_minima ?? 0);

    const regla = this.impuestoRepo.create({
      ...createDto,
      uvt_base_minima: uvtBase,
      base_minima: baseCalculada,
      activo: createDto.activo ?? true,
    });

    return await this.impuestoRepo.save(regla);
  }

  async findAll(filter: FilterImpuestoReglaDto): Promise<ImpuestoRegla[]> {
    const query = this.impuestoRepo
      .createQueryBuilder('regla')
      .leftJoinAndSelect('regla.cuenta_credito', 'cuenta_credito')
      .leftJoinAndSelect('regla.cuenta_debito', 'cuenta_debito')
      .where('regla.empresa_id = :empresa_id', { empresa_id: filter.empresa_id });

    if (filter.tipo_impuesto) {
      query.andWhere('regla.tipo_impuesto = :tipo', { tipo: filter.tipo_impuesto });
    }

    if (filter.activo !== undefined) {
      query.andWhere('regla.activo = :activo', { activo: filter.activo });
    }

    return await query
      .orderBy('regla.tipo_impuesto', 'ASC')
      .addOrderBy('regla.codigo', 'ASC')
      .getMany();
  }

  async findOne(id: string): Promise<ImpuestoRegla> {
    const regla = await this.impuestoRepo.findOne({
      where: { id },
      relations: {
        cuenta_credito: true,
        cuenta_debito: true,
      },
    });

    if (!regla) {
      throw new NotFoundException(`La regla de impuesto con ID ${id} no existe.`);
    }

    return regla;
  }

  async update(id: string, updateDto: UpdateImpuestoReglaDto): Promise<ImpuestoRegla> {
    const regla = await this.findOne(id);

    if (updateDto.cuenta_credito_id) {
      await this.validarCuentaAuxiliar(updateDto.cuenta_credito_id, regla.empresa_id, 'crédito');
    }

    if (updateDto.cuenta_debito_id) {
      await this.validarCuentaAuxiliar(updateDto.cuenta_debito_id, regla.empresa_id, 'débito');
    }

    Object.assign(regla, updateDto);
    if (Number((regla as any).uvt_base_minima || 0) > 0) {
      const uvtActual = await this.resolverUvtVigente(regla.empresa_id);
      regla.base_minima = Math.round(Number((regla as any).uvt_base_minima) * uvtActual);
    }
    return await this.impuestoRepo.save(regla);
  }

  async remove(id: string): Promise<void> {
    const regla = await this.findOne(id);
    await this.impuestoRepo.remove(regla);
  }

  /**
   * Siembra las reglas tributarias colombianas estándar para la empresa,
   * cruzando con las cuentas PUC sembradas automáticamente.
   */
  async sembrarReglasEstandar(empresa_id: string): Promise<ImpuestoRegla[]> {
    const empresa = await this.empresaRepo.findOne({ where: { id: empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${empresa_id} no existe.`);
    }

    // Buscamos las cuentas NIIF estándar en el PUC de la empresa
    const cuentas = await this.pucRepo.find({
      where: { empresa_id },
    });

    const cuentaPorCodigo = new Map(cuentas.map((c) => [c.codigo, c]));

    const buscarAuxiliar = (cod: string): PucCuenta | undefined => {
      const c = cuentaPorCodigo.get(cod);
      return c && c.permite_movimiento ? c : undefined;
    };

    const cCompras = buscarAuxiliar('236540');
    const cServicios = buscarAuxiliar('236525');
    const cHonorarios = buscarAuxiliar('236515');
    const cReteIva = buscarAuxiliar('2367') || buscarAuxiliar('236705');
    const cReteIca = buscarAuxiliar('2368') || buscarAuxiliar('236805');
    const cIvaVentas = buscarAuxiliar('240801') || buscarAuxiliar('240805');
    const cIvaCompras = buscarAuxiliar('240802') || buscarAuxiliar('240810');
    const uvtActual = await this.resolverUvtVigente(empresa_id);

    const reglasASembrar: Partial<ImpuestoRegla>[] = [];

    if (cCompras) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.RETEFUENTE,
        codigo: 'RETE_COMPRAS_2.5',
        nombre: 'Retención en la Fuente por Compras (Declarantes) 2.5%',
        descripcion: 'Aplica sobre compras generales a declarantes. Base mínima dinámica 27 UVT',
        porcentaje: 2.5,
        uvt_base_minima: 27,
        base_minima: Math.round(27 * uvtActual),
        cuenta_credito_id: cCompras.id,
        activo: true,
      });
    }

    if (cServicios) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.RETEFUENTE,
        codigo: 'RETE_SERVICIOS_4.0',
        nombre: 'Retención en la Fuente por Servicios Generales 4.0%',
        descripcion: 'Aplica a servicios generales. Base mínima dinámica 4 UVT',
        porcentaje: 4.0,
        uvt_base_minima: 4,
        base_minima: Math.round(4 * uvtActual),
        cuenta_credito_id: cServicios.id,
        activo: true,
      });
    }

    if (cHonorarios) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.RETEFUENTE,
        codigo: 'RETE_HONORARIOS_10.0',
        nombre: 'Retención en la Fuente por Honorarios y Consultoría 10.0%',
        descripcion: 'Aplica a personas jurídicas o naturales declarantes (sin base mínima)',
        porcentaje: 10.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cHonorarios.id,
        activo: true,
      });
    }

    if (cReteIca) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.RETEICA,
        codigo: 'RETEICA_BOGOTA_9.66',
        nombre: 'Retención de ICA Régimen Común 9.66 x 1.000 (0.966%)',
        descripcion: 'Tarifa general de servicios y comercio Bogotá D.C. Base mínima 4 UVT',
        porcentaje: 0.966,
        uvt_base_minima: 4,
        base_minima: Math.round(4 * uvtActual),
        cuenta_credito_id: cReteIca.id,
        activo: true,
      });
    }

    if (cReteIva) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.RETEIVA,
        codigo: 'RETEIVA_15',
        nombre: 'Retención de IVA 15% sobre valor del IVA',
        descripcion: 'Aplica sobre el valor del IVA cuando el comprador es Gran Contribuyente o Entidad Pública',
        porcentaje: 15.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cReteIva.id,
        activo: true,
      });
    }

    if (cIvaCompras) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.IVA,
        codigo: 'IVA_19_DESCONTABLE',
        nombre: 'IVA Descontable en Compras y Servicios 19.0%',
        descripcion: 'Impuesto sobre las ventas descontable tarifa general 19%',
        porcentaje: 19.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cIvaCompras.id,
        cuenta_debito_id: cIvaCompras.id,
        activo: true,
      });
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.IVA,
        codigo: 'IVA_5_DESCONTABLE',
        nombre: 'IVA Descontable Tarifa Diferencial 5.0%',
        descripcion: 'Impuesto sobre las ventas descontable tarifa diferencial 5%',
        porcentaje: 5.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cIvaCompras.id,
        cuenta_debito_id: cIvaCompras.id,
        activo: true,
      });
    }

    if (cIvaVentas) {
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.IVA,
        codigo: 'IVA_19_GENERADO',
        nombre: 'IVA Generado en Ventas de Bienes y Servicios 19.0%',
        descripcion: 'Impuesto sobre las ventas generado tarifa general 19%',
        porcentaje: 19.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cIvaVentas.id,
        activo: true,
      });
      reglasASembrar.push({
        empresa_id,
        tipo_impuesto: TipoImpuesto.IVA,
        codigo: 'IVA_5_GENERADO',
        nombre: 'IVA Generado en Ventas Tarifa 5.0%',
        descripcion: 'Impuesto sobre las ventas generado tarifa diferencial 5%',
        porcentaje: 5.0,
        uvt_base_minima: 0,
        base_minima: 0,
        cuenta_credito_id: cIvaVentas.id,
        activo: true,
      });
    }

    const resultado: ImpuestoRegla[] = [];
    for (const reglaData of reglasASembrar) {
      const existente = await this.impuestoRepo.findOne({
        where: { empresa_id, codigo: reglaData.codigo },
      });
      if (!existente) {
        const creada = this.impuestoRepo.create(reglaData);
        resultado.push(await this.impuestoRepo.save(creada));
      }
    }

    return resultado;
  }

  /**
   * Motor de Cálculo Tributario:
   * Evalúa base gravable vs bases mínimas legales, calcula retenciones/IVA
   * y genera las líneas contables sugeridas para la causación.
   */
  async calcularImpuestos(dto: CalcularImpuestosDto): Promise<CalculoImpuestosResultadoDto> {
    const empresa = await this.empresaRepo.findOne({ where: { id: dto.empresa_id } });
    if (!empresa) {
      throw new NotFoundException(`La empresa con ID ${dto.empresa_id} no existe.`);
    }

    const [tercero, uvtVigente] = await Promise.all([
      dto.tercero_id && this.terceroRepo?.findOne
        ? this.terceroRepo.findOne({ where: { id: dto.tercero_id, empresa_id: dto.empresa_id } })
        : Promise.resolve(null),
      this.resolverUvtVigente(dto.empresa_id, dto.anio_fiscal),
    ]);

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let totalIva = 0;
    let totalRetenciones = 0;
    let ivaBaseAcumulada = dto.iva_operacion !== undefined ? Number(dto.iva_operacion) : 0;
    const detalles: DetalleImpuestoCalculadoDto[] = [];
    const lineasSugeridas: LineaSugeridaDto[] = [];

    let yaAutoSembro = false;
    for (const item of dto.reglas) {
      const esUuid = uuidRegex.test(item.regla_id_o_codigo);
      let regla = await this.impuestoRepo.findOne({
        where: esUuid
          ? { id: item.regla_id_o_codigo, empresa_id: dto.empresa_id }
          : { codigo: item.regla_id_o_codigo, empresa_id: dto.empresa_id },
        relations: {
          cuenta_credito: true,
          cuenta_debito: true,
        },
      });

      if (!regla && !esUuid && !yaAutoSembro) {
        yaAutoSembro = true;
        try {
          await this.sembrarReglasEstandar(dto.empresa_id);
          regla = await this.impuestoRepo.findOne({
            where: { codigo: item.regla_id_o_codigo, empresa_id: dto.empresa_id },
            relations: {
              cuenta_credito: true,
              cuenta_debito: true,
            },
          });
        } catch {
          // Ignorar si no tiene PUC aún
        }
      }

      if (!regla) {
        throw new NotFoundException(
          `No se encontró la regla tributaria '${item.regla_id_o_codigo}' para esta empresa.`,
        );
      }

      if (!regla.activo) {
        continue;
      }

      const esCompra = dto.tipo_operacion === TipoOperacionTributaria.COMPRA_GASTO;
      const esIva = regla.tipo_impuesto === TipoImpuesto.IVA;
      const esReteIva = regla.tipo_impuesto === TipoImpuesto.RETEIVA;

      let base = item.base_especifica !== undefined ? Number(item.base_especifica) : Number(dto.subtotal);
      if (esReteIva && item.base_especifica === undefined) {
        base = dto.iva_operacion !== undefined ? Number(dto.iva_operacion) : ivaBaseAcumulada;
      }

      const uvtRegla = Number((regla as any).uvt_base_minima || 0);
      const baseMinima = uvtRegla > 0 ? Math.round(uvtRegla * uvtVigente) : Number(regla.base_minima);
      const porcentaje = Number(regla.porcentaje);

      let aplica = base >= baseMinima && (!esReteIva || base > 0);
      let motivoNoAplica: string | undefined;

      if (!aplica) {
        motivoNoAplica =
          esReteIva && base <= 0
            ? 'La operación no generó base de IVA para ReteIVA'
            : `Base ($${base.toLocaleString('es-CO')}) inferior a la base mínima legal ($${baseMinima.toLocaleString('es-CO')})`;
      } else if (
        regla.tipo_impuesto === TipoImpuesto.RETEFUENTE &&
        empresa.regimen_tributario === RegimenTributario.REGIMEN_SIMPLE
      ) {
        aplica = false;
        motivoNoAplica = esCompra
          ? 'Empresa en Régimen Simple (Art. 911 ET: no es agente retenedor de Retefuente Renta)'
          : 'Empresa en Régimen Simple (Art. 911 ET: ingresos no sujetos a Retefuente Renta)';
      } else if (tercero && esCompra) {
        const regimen = String(tercero.regimen_iva || '').toUpperCase();
        const terceroEsRst =
          Boolean((tercero as any).es_regimen_simple) ||
          String((tercero as any).responsabilidades_fiscales || '').toUpperCase().includes('O-47') ||
          regimen === 'REGIMEN_SIMPLE';
        if (regla.tipo_impuesto === TipoImpuesto.RETEFUENTE && terceroEsRst) {
          aplica = false;
          motivoNoAplica = 'Proveedor en Régimen Simple de Tributación RST (O-47 / Art. 911 ET)';
        } else if (regla.tipo_impuesto === TipoImpuesto.RETEFUENTE && tercero.es_autorretenedor) {
          aplica = false;
          motivoNoAplica = 'Proveedor Autorretenedor de Renta (no se practica Retefuente)';
        } else if ((esIva || esReteIva) && (regimen === 'NO_RESPONSABLE' || regimen === 'NO_RESPONSABLE_IVA')) {
          aplica = false;
          motivoNoAplica = 'Proveedor No Responsable de IVA';
        } else if (esReteIva && tercero.es_gran_contribuyente) {
          aplica = false;
          motivoNoAplica = 'No se practica ReteIVA a Gran Contribuyente';
        }
      }

      let valor = 0;
      if (aplica) {
        valor = Math.round(base * (porcentaje / 100) * 100) / 100;
        if (esIva && dto.iva_operacion === undefined) {
          ivaBaseAcumulada = Math.round((ivaBaseAcumulada + valor) * 100) / 100;
        }
      }

      let efecto: 'DEBITO' | 'CREDITO';
      let cuentaAfectada: PucCuenta;

      if (esCompra) {
        if (esIva) {
          efecto = 'DEBITO'; // IVA descontable
          cuentaAfectada = regla.cuenta_debito || regla.cuenta_credito;
          if (aplica) totalIva += valor;
        } else {
          efecto = 'CREDITO'; // Retención en la fuente practicada (pasivo por pagar a la DIAN)
          cuentaAfectada = regla.cuenta_credito;
          if (aplica) totalRetenciones += valor;
        }
      } else {
        // VENTA_INGRESO
        if (esIva) {
          efecto = 'CREDITO'; // IVA generado por pagar
          cuentaAfectada = regla.cuenta_credito;
          if (aplica) totalIva += valor;
        } else {
          efecto = 'DEBITO'; // Anticipo de retenciones a favor
          cuentaAfectada = regla.cuenta_debito || regla.cuenta_credito;
          if (aplica) totalRetenciones += valor;
        }
      }

      detalles.push({
        regla_id: regla.id,
        codigo: regla.codigo,
        nombre: regla.nombre,
        tipo_impuesto: regla.tipo_impuesto,
        porcentaje,
        base_calculo: base,
        base_minima: baseMinima,
        aplica,
        motivo_no_aplica: motivoNoAplica,
        valor,
        cuenta_afectada: {
          id: cuentaAfectada.id,
          codigo: cuentaAfectada.codigo,
          nombre: cuentaAfectada.nombre,
          efecto,
        },
      });

      if (aplica && valor > 0) {
        lineasSugeridas.push({
          cuenta_id: cuentaAfectada.id,
          cuenta_codigo: cuentaAfectada.codigo,
          cuenta_nombre: cuentaAfectada.nombre,
          debito: efecto === 'DEBITO' ? valor : 0,
          credito: efecto === 'CREDITO' ? valor : 0,
          base_impuesto: base,
          glosa_detalle: `${regla.nombre} (${porcentaje}%)`,
        });
      }
    }

    const subtotal = Number(dto.subtotal);
    totalIva = Math.round(totalIva * 100) / 100;
    totalRetenciones = Math.round(totalRetenciones * 100) / 100;
    const totalNeto = Math.round((subtotal + totalIva - totalRetenciones) * 100) / 100;

    return {
      subtotal,
      total_iva: totalIva,
      total_retenciones: totalRetenciones,
      total_neto: totalNeto,
      detalles,
      lineas_asiento_sugeridas: lineasSugeridas,
    };
  }

  private async validarCuentaAuxiliar(
    cuenta_id: string,
    empresa_id: string,
    rol: 'crédito' | 'débito',
  ): Promise<PucCuenta> {
    const cuenta = await this.pucRepo.findOne({
      where: { id: cuenta_id },
    });

    if (!cuenta) {
      throw new NotFoundException(`La cuenta PUC para ${rol} con ID ${cuenta_id} no existe.`);
    }

    if (cuenta.empresa_id !== empresa_id) {
      throw new BadRequestException(
        `La cuenta PUC '${cuenta.codigo} - ${cuenta.nombre}' no pertenece a la empresa indicada.`,
      );
    }

    if (!cuenta.permite_movimiento) {
      throw new BadRequestException(
        `La cuenta PUC '${cuenta.codigo} - ${cuenta.nombre}' es de nivel superior y no permite movimientos auxiliares.`,
      );
    }

    return cuenta;
  }
}
