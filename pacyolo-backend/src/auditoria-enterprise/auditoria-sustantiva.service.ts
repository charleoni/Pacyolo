import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { In, Repository } from 'typeorm';
import { Asiento, AsientoLinea, EstadoAsiento } from '../asientos/entities/asiento.entity.js';
import { CuentaPorCobrar, EstadoCuentaPorCobrar } from '../cxc/entities/cuenta-por-cobrar.entity.js';
import { CuentaPorPagar, EstadoCuentaPorPagar } from '../cxp/entities/cuenta-por-pagar.entity.js';
import { SaldoBodega } from '../inventarios/entities/saldo-bodega.entity.js';
import { ActivoFijo, EstadoActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { PeriodoContable, EstadoPeriodo } from '../cierres/entities/periodo-contable.entity.js';
import { AuditoriaLog } from '../auditoria/entities/auditoria-log.entity.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { Empresa } from '../empresas/entities/empresa.entity.js';
import { CertificacionAuditoria } from './entities/xbrl-mapeo.entity.js';

export interface HallazgoAuditoria {
  categoria: 'PARTIDA_DOBLE' | 'CONSECUTIVOS' | 'CUADRE_AUXILIAR' | 'RED_FLAG' | 'INMUTABILIDAD';
  severidad: 'CRITICA' | 'ALTA' | 'MEDIA' | 'INFORMATIVA';
  titulo: string;
  detalle: string;
  referencia?: string;
}

@Injectable()
export class AuditoriaSustantivaService {
  constructor(
    @InjectRepository(Asiento)
    private readonly asientoRepo: Repository<Asiento>,
    @InjectRepository(AsientoLinea)
    private readonly lineaRepo: Repository<AsientoLinea>,
    @InjectRepository(CuentaPorCobrar)
    private readonly cxcRepo: Repository<CuentaPorCobrar>,
    @InjectRepository(CuentaPorPagar)
    private readonly cxpRepo: Repository<CuentaPorPagar>,
    @InjectRepository(SaldoBodega)
    private readonly saldoBodegaRepo: Repository<SaldoBodega>,
    @InjectRepository(ActivoFijo)
    private readonly activoFijoRepo: Repository<ActivoFijo>,
    @InjectRepository(PeriodoContable)
    private readonly periodoRepo: Repository<PeriodoContable>,
    @InjectRepository(AuditoriaLog)
    private readonly auditRepo: Repository<AuditoriaLog>,
    @InjectRepository(Empresa)
    private readonly empresaRepo: Repository<Empresa>,
    @InjectRepository(CertificacionAuditoria)
    private readonly certificacionRepo: Repository<CertificacionAuditoria>,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  async verificarPartidaDoble(empresaId: string) {
    const asientos = await this.asientoRepo.find({
      where: { empresa_id: empresaId },
      relations: { lineas: true },
      order: { fecha_contable: 'ASC' },
    });

    const descuadrados: HallazgoAuditoria[] = [];
    let totalDebitos = 0;
    let totalCreditos = 0;

    for (const a of asientos) {
      const deb = (a.lineas || []).reduce((acc, l) => acc + Number(l.debito || 0), 0);
      const cre = (a.lineas || []).reduce((acc, l) => acc + Number(l.credito || 0), 0);
      totalDebitos += deb;
      totalCreditos += cre;

      if (Math.abs(deb - cre) > 0.01) {
        descuadrados.push({
          categoria: 'PARTIDA_DOBLE',
          severidad: 'CRITICA',
          titulo: `Asiento descuadrado ${a.tipo_comprobante}-${a.numero_comprobante}`,
          detalle: `Débitos (${deb.toFixed(2)}) ≠ Créditos (${cre.toFixed(2)})`,
          referencia: a.id,
        });
      }
    }

    return {
      total_asientos_revisados: asientos.length,
      asientos_descuadrados: descuadrados.length,
      total_debitos: Number(totalDebitos.toFixed(2)),
      total_creditos: Number(totalCreditos.toFixed(2)),
      diferencia_global: Number((totalDebitos - totalCreditos).toFixed(2)),
      cumple: descuadrados.length === 0 && Math.abs(totalDebitos - totalCreditos) <= 0.01,
      hallazgos: descuadrados,
    };
  }

  async verificarContinuidadConsecutivos(empresaId: string) {
    const asientos = await this.asientoRepo.find({
      where: { empresa_id: empresaId },
      select: {
        id: true,
        tipo_comprobante: true,
        numero_comprobante: true,
        fecha_contable: true,
      },
      order: { tipo_comprobante: 'ASC', created_at: 'ASC' },
    });

    const porTipo = new Map<string, number[]>();
    const vistos = new Set<string>();
    const hallazgos: HallazgoAuditoria[] = [];

    for (const a of asientos) {
      const tipo = String(a.tipo_comprobante);
      const clave = `${tipo}::${a.numero_comprobante}`;
      if (vistos.has(clave)) {
        hallazgos.push({
          categoria: 'CONSECUTIVOS',
          severidad: 'ALTA',
          titulo: `Consecutivo duplicado ${tipo}-${a.numero_comprobante}`,
          detalle: `Se encontró más de un asiento con el mismo consecutivo en fecha ${a.fecha_contable}`,
          referencia: a.id,
        });
      }
      vistos.add(clave);

      const match = String(a.numero_comprobante || '').match(/(\d+)$/);
      if (match) {
        const num = Number(match[1]);
        const list = porTipo.get(tipo) || [];
        list.push(num);
        porTipo.set(tipo, list);
      }
    }

    for (const [tipo, nums] of porTipo.entries()) {
      const ordenados = Array.from(new Set(nums)).sort((a, b) => a - b);
      for (let i = 1; i < ordenados.length; i++) {
        if (ordenados[i] - ordenados[i - 1] > 1) {
          hallazgos.push({
            categoria: 'CONSECUTIVOS',
            severidad: 'MEDIA',
            titulo: `Salto de consecutivo en tipo ${tipo}`,
            detalle: `Salto detectado entre ${ordenados[i - 1]} y ${ordenados[i]}`,
          });
        }
      }
    }

    return {
      tipos_evaluados: porTipo.size,
      total_hallazgos: hallazgos.length,
      cumple: hallazgos.length === 0,
      hallazgos,
    };
  }

  async verificarCuadreAuxiliares(empresaId: string, fechaCorte?: string) {
    const qb = this.lineaRepo
      .createQueryBuilder('l')
      .innerJoin('l.asiento', 'a')
      .innerJoin('l.cuenta', 'p')
      .select('p.codigo', 'codigo')
      .addSelect('COALESCE(SUM(l.debito), 0)', 'debitos')
      .addSelect('COALESCE(SUM(l.credito), 0)', 'creditos')
      .where('a.empresa_id = :empresaId', { empresaId })
      .andWhere('a.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(a.origen_documento_tipo IS NULL OR a.origen_documento_tipo <> 'REVERSION_NIIF')");

    if (fechaCorte) {
      qb.andWhere('a.fecha_contable <= :fechaCorte', { fechaCorte });
    }

    const saldosPuc = await qb.groupBy('p.codigo').getRawMany();

    const saldoPrefijo = (prefijos: string[], naturalezaDebito: boolean) => {
      let total = 0;
      for (const r of saldosPuc) {
        const cod = String(r.codigo || '');
        if (prefijos.some((pr) => cod.startsWith(pr))) {
          const deb = Number(r.debitos || 0);
          const cre = Number(r.creditos || 0);
          total += naturalezaDebito ? deb - cre : cre - deb;
        }
      }
      return Number(total.toFixed(2));
    };

    const [cxcRows, cxpRows, invRows, afRows] = await Promise.all([
      this.cxcRepo
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.saldo_pendiente), 0)', 'total')
        .where('c.empresa_id = :empresaId', { empresaId })
        .andWhere('c.estado != :anulado', { anulado: EstadoCuentaPorCobrar.ANULADA })
        .getRawOne(),
      this.cxpRepo
        .createQueryBuilder('p')
        .select('COALESCE(SUM(p.saldo_pendiente), 0)', 'total')
        .where('p.empresa_id = :empresaId', { empresaId })
        .andWhere('p.estado != :anulado', { anulado: EstadoCuentaPorPagar.ANULADA })
        .getRawOne(),
      this.saldoBodegaRepo
        .createQueryBuilder('s')
        .select('COALESCE(SUM(s.stock_actual * s.costo_promedio), 0)', 'total')
        .where('s.empresa_id = :empresaId', { empresaId })
        .getRawOne(),
      this.activoFijoRepo
        .createQueryBuilder('af')
        .select('COALESCE(SUM(af.valor_en_libros), 0)', 'total')
        .where('af.empresa_id = :empresaId', { empresaId })
        .andWhere('af.estado NOT IN (:...estadosRetirados)', {
          estadosRetirados: [
            EstadoActivoFijo.DADO_DE_BAJA,
            EstadoActivoFijo.VENDIDO,
            EstadoActivoFijo.ANULADO,
          ],
        })
        .getRawOne(),
    ]);

    const comparativos = [
      {
        modulo: 'Cartera CxC (1305)',
        saldo_contable: saldoPrefijo(['1305'], true),
        saldo_auxiliar: Number(Number(cxcRows?.total || 0).toFixed(2)),
      },
      {
        modulo: 'Proveedores CxP (22 / 2335)',
        saldo_contable: saldoPrefijo(['22', '2335'], false),
        saldo_auxiliar: Number(Number(cxpRows?.total || 0).toFixed(2)),
      },
      {
        modulo: 'Inventarios (1435)',
        saldo_contable: saldoPrefijo(['1435'], true),
        saldo_auxiliar: Number(Number(invRows?.total || 0).toFixed(2)),
      },
      {
        modulo: 'Propiedad Planta y Equipo Neto (15)',
        saldo_contable: saldoPrefijo(['15'], true),
        saldo_auxiliar: Number(Number(afRows?.total || 0).toFixed(2)),
      },
    ].map((c) => ({
      ...c,
      diferencia: Number((c.saldo_contable - c.saldo_auxiliar).toFixed(2)),
      cuadra: Math.abs(c.saldo_contable - c.saldo_auxiliar) <= 1,
    }));

    const hallazgos: HallazgoAuditoria[] = comparativos
      .filter((c) => !c.cuadra)
      .map((c) => ({
        categoria: 'CUADRE_AUXILIAR',
        severidad: 'ALTA',
        titulo: `Descuadre contable vs auxiliar en ${c.modulo}`,
        detalle: `Contabilidad: ${c.saldo_contable.toFixed(2)} | Auxiliar: ${c.saldo_auxiliar.toFixed(2)} | Diferencia: ${c.diferencia.toFixed(2)}`,
      }));

    return {
      comparativos,
      cumple: hallazgos.length === 0,
      hallazgos,
    };
  }

  async detectarBanderasRojas(empresaId: string) {
    const hallazgos: HallazgoAuditoria[] = [];

    const sinTercero = await this.lineaRepo
      .createQueryBuilder('l')
      .innerJoin('l.asiento', 'a')
      .innerJoin('l.cuenta', 'p')
      .select(['a.id', 'a.tipo_comprobante', 'a.numero_comprobante', 'p.codigo'])
      .where('a.empresa_id = :empresaId', { empresaId })
      .andWhere('a.estado = :estado', { estado: EstadoAsiento.CONTABILIZADO })
      .andWhere("(a.origen_documento_tipo IS NULL OR a.origen_documento_tipo <> 'REVERSION_NIIF')")
      .andWhere('p.exige_tercero = true')
      .andWhere('l.tercero_id IS NULL')
      .limit(25)
      .getRawMany();

    for (const r of sinTercero) {
      hallazgos.push({
        categoria: 'RED_FLAG',
        severidad: 'ALTA',
        titulo: `Movimiento sin tercero obligatorio en cuenta ${r.p_codigo}`,
        detalle: `Comprobante ${r.a_tipo_comprobante}-${r.a_numero_comprobante} requiere tercero`,
        referencia: r.a_id,
      });
    }

    const periodosCerrados = await this.periodoRepo.find({
      where: {
        empresa_id: empresaId,
        estado: In([EstadoPeriodo.CERRADO_MENSUAL, EstadoPeriodo.BLOQUEADO_AUDITORIA]),
      },
    });
    if (periodosCerrados.length > 0) {
      const llavesCerradas = new Set(
        periodosCerrados.map((p) => `${p.anio}-${String(p.mes).padStart(2, '0')}`),
      );
      const asientos = await this.asientoRepo.find({
        where: { empresa_id: empresaId, estado: EstadoAsiento.CONTABILIZADO },
        select: {
          id: true,
          fecha_contable: true,
          tipo_comprobante: true,
          numero_comprobante: true,
          created_at: true,
        },
      });
      for (const a of asientos) {
        const periodoAsiento = String(a.fecha_contable).slice(0, 7);
        if (llavesCerradas.has(periodoAsiento) && String(a.tipo_comprobante) !== 'CIE') {
          const periodoObj = periodosCerrados.find(
            (p) => `${p.anio}-${String(p.mes).padStart(2, '0')}` === periodoAsiento,
          );
          if (periodoObj?.cerrado_at && a.created_at > periodoObj.cerrado_at) {
            hallazgos.push({
              categoria: 'RED_FLAG',
              severidad: 'CRITICA',
              titulo: `Asiento registrado después del cierre de ${periodoAsiento}`,
              detalle: `Comprobante ${a.tipo_comprobante}-${a.numero_comprobante} creado el ${a.created_at.toISOString()}`,
              referencia: a.id,
            });
          }
        }
      }
    }

    const hoy = new Date().toISOString().slice(0, 10);
    const futuros = await this.asientoRepo
      .createQueryBuilder('a')
      .where('a.empresa_id = :empresaId', { empresaId })
      .andWhere('a.fecha_contable > :hoy', { hoy })
      .getMany();

    for (const f of futuros) {
      hallazgos.push({
        categoria: 'RED_FLAG',
        severidad: 'MEDIA',
        titulo: `Asiento con fecha futura (${f.fecha_contable})`,
        detalle: `Comprobante ${f.tipo_comprobante}-${f.numero_comprobante}`,
        referencia: f.id,
      });
    }

    return {
      total_alertas: hallazgos.length,
      cumple: hallazgos.length === 0,
      hallazgos,
    };
  }

  async verificarInmutabilidadAuditorias(empresaId: string) {
    const logs = await this.auditRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'ASC', id: 'ASC' },
    });

    let logsConCadena = 0;
    let logsLegacy = 0;
    const hallazgos: HallazgoAuditoria[] = [];
    let hashPrevio: string | null = null;
    let seqPrevia: number | null = null;

    for (const log of logs) {
      if (!log.hash_registro || !log.secuencia_cadena || !log.hash_anterior) {
        logsLegacy += 1;
        continue;
      }
      logsConCadena += 1;
      const seqActual = Number(log.secuencia_cadena);

      if (hashPrevio !== null && seqPrevia !== null && seqActual === seqPrevia + 1 && log.hash_anterior !== hashPrevio) {
        hallazgos.push({
          categoria: 'INMUTABILIDAD',
          severidad: 'CRITICA',
          titulo: `Ruptura de enlace criptográfico en pista #${log.secuencia_cadena}`,
          detalle: `hash_anterior no coincide con el registro previo de la cadena`,
          referencia: log.id,
        });
      }

      const esV2 = (log as any).hash_version === 'V2';
      const hashEsperado: string = esV2
        ? this.auditoriaService.calcularHashPistaV2({
            empresa_id: log.empresa_id,
            usuario_id: log.usuario_id,
            usuario_email: log.usuario_email,
            rol_actor: (log as any).rol_actor ?? null,
            ip_address: log.ip_address,
            metodo_http: log.metodo_http,
            accion: log.accion,
            modulo: log.modulo,
            entidad_id: log.entidad_id,
            ruta: log.ruta,
            status_code: log.status_code,
            datos_anteriores: log.datos_anteriores ?? null,
            datos_nuevos: log.datos_nuevos ?? null,
            secuencia_cadena: log.secuencia_cadena,
            hash_anterior: log.hash_anterior,
          })
        : this.auditoriaService.calcularHashPista({
            empresa_id: log.empresa_id,
            usuario_id: log.usuario_id,
            accion: log.accion,
            modulo: log.modulo,
            entidad_id: log.entidad_id,
            ruta: log.ruta,
            secuencia_cadena: log.secuencia_cadena,
            hash_anterior: log.hash_anterior,
          });

      if (hashEsperado !== log.hash_registro) {
        hallazgos.push({
          categoria: 'INMUTABILIDAD',
          severidad: 'CRITICA',
          titulo: `Alteración detectada en pista de auditoría #${log.secuencia_cadena}`,
          detalle: `Hash almacenado (${log.hash_registro.slice(0, 12)}...) no coincide con SHA-256 recalculado`,
          referencia: log.id,
        });
      }

      hashPrevio = log.hash_registro;
      seqPrevia = seqActual;
    }

    return {
      total_registros: logs.length,
      registros_sellados_sha256: logsConCadena,
      registros_legacy_sin_sello: logsLegacy,
      integridad_verificada: hallazgos.length === 0,
      hallazgos,
    };
  }

  async ejecutarYCertificar(
    empresaId: string,
    usuarioId: string | null,
    fechaCorte?: string,
  ) {
    const corte = fechaCorte || new Date().toISOString().slice(0, 10);
    const [empresa, partidaDoble, consecutivos, auxiliares, banderasRojas, inmutabilidad] =
      await Promise.all([
        this.empresaRepo.findOne({ where: { id: empresaId } }),
        this.verificarPartidaDoble(empresaId),
        this.verificarContinuidadConsecutivos(empresaId),
        this.verificarCuadreAuxiliares(empresaId, corte),
        this.detectarBanderasRojas(empresaId),
        this.verificarInmutabilidadAuditorias(empresaId),
      ]);

    const todosHallazgos: HallazgoAuditoria[] = [
      ...partidaDoble.hallazgos,
      ...consecutivos.hallazgos,
      ...auxiliares.hallazgos,
      ...banderasRojas.hallazgos,
      ...inmutabilidad.hallazgos,
    ];

    const criticos = todosHallazgos.filter((h) => h.severidad === 'CRITICA').length;
    const altos = todosHallazgos.filter((h) => h.severidad === 'ALTA').length;
    const medios = todosHallazgos.filter((h) => h.severidad === 'MEDIA').length;

    const puntaje = Math.max(0, 100 - criticos * 25 - altos * 10 - medios * 3);
    const dictamen =
      criticos > 0 ? 'CRITICO' : todosHallazgos.length > 0 ? 'CON_SALVEDADES' : 'LIMPIO';

    const resumenPruebas = {
      partida_doble: partidaDoble,
      consecutivos,
      cuadre_auxiliares: auxiliares,
      banderas_rojas: banderasRojas,
      inmutabilidad,
      total_hallazgos: todosHallazgos.length,
    };

    const consecutivo = `AUD-${corte.replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;
    const hashCertificacion = createHash('sha256')
      .update(`${empresaId}|${consecutivo}|${corte}|${puntaje}|${dictamen}|${todosHallazgos.length}`)
      .digest('hex');

    const certificacion = this.certificacionRepo.create({
      empresa_id: empresaId,
      consecutivo,
      fecha_corte: corte,
      puntaje_salud: puntaje,
      dictamen,
      hash_certificacion: hashCertificacion,
      resumen_pruebas: resumenPruebas,
      emitido_por: usuarioId,
    });
    const guardada = await this.certificacionRepo.save(certificacion);

    await this.auditoriaService.registrarLog({
      empresa_id: empresaId,
      usuario_id: usuarioId,
      accion: 'CERTIFICAR_AUDITORIA',
      modulo: 'AUDITORIA_ENTERPRISE',
      entidad_id: guardada.id,
      ruta: '/auditoria-enterprise/ejecutar',
      metodo_http: 'POST',
      datos_nuevos: { consecutivo, puntaje, dictamen, hallazgos: todosHallazgos.length },
    });

    return {
      certificacion: guardada,
      empresa: empresa
        ? {
            razon_social: empresa.razon_social,
            nit: `${empresa.nit}${empresa.dv ? `-${empresa.dv}` : ''}`,
            direccion: (empresa as any).direccion || '',
            telefono: empresa.telefono || '',
          }
        : null,
      hallazgos: todosHallazgos,
      resumen_pruebas: resumenPruebas,
    };
  }

  async listarCertificaciones(empresaId: string) {
    return this.certificacionRepo.find({
      where: { empresa_id: empresaId },
      order: { created_at: 'DESC' },
      take: 25,
    });
  }
}
