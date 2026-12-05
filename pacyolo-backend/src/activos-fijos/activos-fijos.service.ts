import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { ActivoFijo, EstadoActivoFijo } from './entities/activo-fijo.entity.js';
import {
  DepreciacionActivo,
  MovimientoActivoFijo,
  TipoMovimientoActivo,
} from './entities/depreciacion-movimiento.entity.js';
import { PucCuenta } from '../puc/entities/puc.entity.js';
import { AsientosService } from '../asientos/asientos.service.js';
import { TipoComprobante } from '../asientos/entities/asiento.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import {
  CreateActivoFijoDto,
  EjecutarDepreciacionMensualDto,
  RegistrarDeterioroDto,
  RegistrarBajaActivoDto,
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
  ) {}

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

  /**
   * Crea un activo fijo con su ficha técnica NIIF (NIC 16) y opcionalmente contabiliza el alta.
   */
  async crearActivo(dto: CreateActivoFijoDto, usuario?: any): Promise<ActivoFijo> {
    if (dto.valor_salvamento >= dto.costo_adquisicion) {
      throw new BadRequestException(
        'El valor de salvamento debe ser menor al costo de adquisición.',
      );
    }

    const existente = await this.activoRepo.findOne({
      where: { empresa_id: dto.empresa_id, codigo_placa: dto.codigo_placa.trim() },
    });
    if (existente) {
      throw new ConflictException(
        `Ya existe un activo fijo con la placa [${dto.codigo_placa}] en esta empresa.`,
      );
    }

    let asientoAltaId: string | null = null;
    if (dto.contabilizar_alta) {
      if (!dto.cuenta_contrapartida_alta_id) {
        throw new BadRequestException(
          'Debe seleccionar la cuenta contrapartida (ej. Banco 1110 o Proveedor 2205/2380) para contabilizar el alta.',
        );
      }

      const asiento = await this.asientosService.create({
        empresa_id: dto.empresa_id,
        tipo_comprobante: TipoComprobante.CAU,
        fecha_contable: dto.fecha_adquisicion,
        glosa_general: `Alta de Activo Fijo [${dto.codigo_placa}] ${dto.nombre}`,
        origen_sistema: 'ACTIVOS_FIJOS',
        origen_documento_tipo: 'ALTA_ACTIVO_FIJO',
        origen_documento_id: `ALTA-${dto.empresa_id}-${dto.codigo_placa.trim()}`,
        created_by: usuario?.id || usuario?.sub,
        lineas: [
          {
            cuenta_id: dto.cuenta_activo_id,
            tercero_id: dto.proveedor_id,
            centro_costo_id: dto.centro_costo_id,
            debito: dto.costo_adquisicion,
            credito: 0,
            glosa_detalle: `Activación PPE ${dto.codigo_placa} - ${dto.nombre}`,
            documento_referencia: dto.factura_compra_ref || dto.codigo_placa,
          },
          {
            cuenta_id: dto.cuenta_contrapartida_alta_id,
            tercero_id: dto.proveedor_id,
            centro_costo_id: dto.centro_costo_id,
            debito: 0,
            credito: dto.costo_adquisicion,
            glosa_detalle: `Contrapartida compra activo fijo ${dto.codigo_placa}`,
            documento_referencia: dto.factura_compra_ref || dto.codigo_placa,
          },
        ],
      });
      asientoAltaId = asiento.id;
    }

    const activo = this.activoRepo.create({
      empresa_id: dto.empresa_id,
      codigo_placa: dto.codigo_placa.trim(),
      nombre: dto.nombre.trim(),
      descripcion: dto.descripcion,
      categoria: dto.categoria,
      ubicacion_fisica: dto.ubicacion_fisica,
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
      created_by: usuario?.id || usuario?.sub || null,
    });

    const guardado = await this.activoRepo.save(activo);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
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
      },
    });

    return guardado;
  }

  async listarActivos(empresaId: string): Promise<ActivoFijo[]> {
    return await this.activoRepo.find({
      where: { empresa_id: empresaId },
      relations: {
        proveedor: true,
        cuenta_activo: true,
        cuenta_depreciacion_gasto: true,
        cuenta_depreciacion_acumulada: true,
      },
      order: { codigo_placa: 'ASC' },
    });
  }

  async obtenerDetalleActivo(empresaId: string, id: string) {
    const activo = await this.activoRepo.findOne({
      where: { id, empresa_id: empresaId },
      relations: {
        proveedor: true,
        cuenta_activo: true,
        cuenta_depreciacion_gasto: true,
        cuenta_depreciacion_acumulada: true,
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
   * Motor de Depreciación Mensual Automática (Línea Recta NIIF - NIC 16)
   * Genera un único asiento AJU consolidado Débito 5160/5260 <-> Crédito 1592.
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

      const baseOriginal = Number(activo.costo_adquisicion) - salvamento;
      const cuotaTeorica = Number((baseOriginal / Number(activo.vida_util_meses)).toFixed(2));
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

    // Agrupar líneas contables por par de cuentas (Gasto 5160/5260 vs Acumulada 1592)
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

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_comprobante,
      glosa_general: `Depreciación Mensual PPE (NIC 16) - Período ${dto.anio}-${String(dto.mes).padStart(2, '0')} (${calculos.length} activos)`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: 'DEPRECIACION_MENSUAL',
      origen_documento_id: `${dto.empresa_id}-${dto.anio}-${dto.mes}`,
      created_by: usuario?.id || usuario?.sub,
      lineas: lineasAsiento,
    });

    const registrosDep: DepreciacionActivo[] = [];
    for (const c of calculos) {
      c.activo.depreciacion_acumulada = c.nuevaAcumulada;
      c.activo.valor_en_libros = c.nuevoValorLibros;
      if (c.agotado) {
        c.activo.estado = EstadoActivoFijo.TOTALMENTE_DEPRECIADO;
      }
      await this.activoRepo.save(c.activo);

      const dep = this.depreciacionRepo.create({
        empresa_id: dto.empresa_id,
        activo_fijo_id: c.activo.id,
        anio: dto.anio,
        mes: dto.mes,
        valor_depreciado: c.cuota,
        depreciacion_acumulada_resultante: c.nuevaAcumulada,
        valor_libros_resultante: c.nuevoValorLibros,
        asiento_id: asiento.id,
        created_by: usuario?.id || usuario?.sub || null,
      });
      registrosDep.push(await this.depreciacionRepo.save(dep));
    }

    const totalDepreciado = Number(
      calculos.reduce((acc, c) => acc + c.cuota, 0).toFixed(2),
    );

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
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
      activo.estado === EstadoActivoFijo.VENDIDO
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

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_movimiento,
      glosa_general: `Deterioro de Valor NIC 36 Activo [${activo.codigo_placa}] ${activo.nombre}`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: 'DETERIORO_ACTIVO',
      origen_documento_id: `DET-${activo.id}-${Date.now()}`,
      created_by: usuario?.id || usuario?.sub,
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

    activo.deterioro_acumulado = Number(
      (Number(activo.deterioro_acumulado) + dto.valor_deterioro).toFixed(2),
    );
    activo.valor_en_libros = Number((valorLibros - dto.valor_deterioro).toFixed(2));
    await this.activoRepo.save(activo);

    const mov = this.movimientoRepo.create({
      empresa_id: dto.empresa_id,
      activo_fijo_id: activo.id,
      tipo_movimiento: TipoMovimientoActivo.DETERIORO,
      fecha_movimiento: new Date(dto.fecha_movimiento),
      valor_movimiento: dto.valor_deterioro,
      utilidad_o_perdida: -dto.valor_deterioro,
      asiento_id: asiento.id,
      observaciones: dto.observaciones,
      created_by: usuario?.id || usuario?.sub || null,
    });
    const movGuardado = await this.movimientoRepo.save(mov);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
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
      activo.estado === EstadoActivoFijo.VENDIDO
    ) {
      throw new BadRequestException('El activo fijo ya fue dado de baja o vendido.');
    }

    const costo = Number(activo.costo_adquisicion);
    const depAcum = Number(activo.depreciacion_acumulada);
    const detAcum = Number(activo.deterioro_acumulado);
    const valorLibros = Number((costo - depAcum - detAcum).toFixed(2));
    const valorVenta = dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA ? Number(dto.valor_venta || 0) : 0;

    if (dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA && !dto.cuenta_ingreso_venta_o_banco_id) {
      throw new BadRequestException(
        'Debe seleccionar la cuenta de Banco/Caja o CxC donde ingresa el valor de la venta.',
      );
    }

    const utilidadOPerdida = Number((valorVenta - valorLibros).toFixed(2));
    const lineas: Array<{
      cuenta_id: string;
      tercero_id?: string;
      debito: number;
      credito: number;
      glosa_detalle: string;
      documento_referencia: string;
    }> = [];

    // 1. Retiro del costo histórico (Crédito 15XX) y reversión de depreciación acumulada (Débito 1592)
    lineas.push({
      cuenta_id: activo.cuenta_activo_id,
      tercero_id: dto.tercero_id,
      debito: 0,
      credito: costo,
      glosa_detalle: `Retiro costo histórico activo ${activo.codigo_placa}`,
      documento_referencia: activo.codigo_placa,
    });

    if (depAcum > 0) {
      lineas.push({
        cuenta_id: activo.cuenta_depreciacion_acumulada_id,
        tercero_id: dto.tercero_id,
        debito: depAcum,
        credito: 0,
        glosa_detalle: `Cancelación depreciación acumulada ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    // Si existía deterioro acumulado, sumarlo al débito contra la misma cuenta de deterioro o depreciación acumulada si aplica
    if (detAcum > 0) {
      lineas.push({
        cuenta_id: activo.cuenta_depreciacion_acumulada_id,
        tercero_id: dto.tercero_id,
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
        tercero_id: dto.tercero_id,
        debito: valorVenta,
        credito: 0,
        glosa_detalle: `Ingreso por enajenación activo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    // 3. Diferencia: Utilidad (4245) o Pérdida (5310) en retiro/venta
    if (utilidadOPerdida > 0.01) {
      const cuentaUtilidad = dto.cuenta_utilidad_venta_id
        ? await this.pucRepo.findOne({ where: { id: dto.cuenta_utilidad_venta_id, empresa_id: dto.empresa_id } })
        : await this.buscarCuentaAuxiliarPorPrefijo(dto.empresa_id, ['424540', '4245'], '4245');

      if (!cuentaUtilidad) {
        throw new BadRequestException(
          'No se encontró cuenta PUC de Utilidad en Venta de PPE (4245) para contabilizar la ganancia.',
        );
      }

      lineas.push({
        cuenta_id: cuentaUtilidad.id,
        tercero_id: dto.tercero_id,
        debito: 0,
        credito: utilidadOPerdida,
        glosa_detalle: `Utilidad en venta de activo fijo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    } else if (utilidadOPerdida < -0.01) {
      const cuentaPerdida = dto.cuenta_perdida_baja_id
        ? await this.pucRepo.findOne({ where: { id: dto.cuenta_perdida_baja_id, empresa_id: dto.empresa_id } })
        : await this.buscarCuentaAuxiliarPorPrefijo(dto.empresa_id, ['531035', '5310'], '5310');

      if (!cuentaPerdida) {
        throw new BadRequestException(
          'No se encontró cuenta PUC de Pérdida en Retiro/Baja de PPE (5310) para contabilizar la pérdida.',
        );
      }

      lineas.push({
        cuenta_id: cuentaPerdida.id,
        tercero_id: dto.tercero_id,
        debito: Math.abs(utilidadOPerdida),
        credito: 0,
        glosa_detalle: `Pérdida en baja/venta de activo fijo ${activo.codigo_placa}`,
        documento_referencia: activo.codigo_placa,
      });
    }

    const asiento = await this.asientosService.create({
      empresa_id: dto.empresa_id,
      tipo_comprobante: TipoComprobante.AJU,
      fecha_contable: dto.fecha_baja,
      glosa_general: `${dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA ? 'Enajenación' : 'Baja por Obsolescencia'} Activo [${activo.codigo_placa}] ${activo.nombre}`,
      origen_sistema: 'ACTIVOS_FIJOS',
      origen_documento_tipo: dto.tipo_baja,
      origen_documento_id: `BAJA-${activo.id}`,
      created_by: usuario?.id || usuario?.sub,
      lineas,
    });

    activo.estado =
      dto.tipo_baja === TipoBajaActivo.ENAJENACION_VENTA
        ? EstadoActivoFijo.VENDIDO
        : EstadoActivoFijo.DADO_DE_BAJA;
    activo.valor_en_libros = 0;
    await this.activoRepo.save(activo);

    const mov = this.movimientoRepo.create({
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
      created_by: usuario?.id || usuario?.sub || null,
    });
    const movGuardado = await this.movimientoRepo.save(mov);

    await this.auditoriaService.registrarLog({
      empresa_id: dto.empresa_id,
      usuario_id: usuario?.id || usuario?.sub || null,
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
