import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, DataSource } from 'typeorm';
import { TipoIdentificacion } from './entities/tipo-identificacion.entity.js';
import { TipoPersona } from './entities/tipo-persona.entity.js';
import { RegimenFiscal } from './entities/regimen-fiscal.entity.js';
import { ClasificacionTercero } from './entities/clasificacion-tercero.entity.js';
import { TipoComprobanteConfig } from './entities/tipo-comprobante-config.entity.js';
import { MetodoPago } from './entities/metodo-pago.entity.js';
import { Departamento } from './entities/departamento.entity.js';
import { Municipio } from './entities/municipio.entity.js';
import { UnidadMedida } from './entities/unidad-medida.entity.js';
import { CategoriaArticulo } from './entities/categoria-articulo.entity.js';
import { Bodega } from './entities/bodega.entity.js';
import { TipoMovimiento } from './entities/tipo-movimiento.entity.js';
import { CategoriaActivoFijo } from './entities/categoria-activo-fijo.entity.js';
import { UbicacionActivoFijo } from './entities/ubicacion-activo-fijo.entity.js';
import { ActivoFijo } from '../activos-fijos/entities/activo-fijo.entity.js';
import { NominaConcepto } from './entities/nomina-concepto.entity.js';
import { NominaTipoContratoConfig } from './entities/nomina-tipo-contrato-config.entity.js';
import { TipoPasivoObligacion } from './entities/tipo-pasivo-obligacion.entity.js';
import { ReglaAprobacionCompra } from './entities/regla-aprobacion-compra.entity.js';
import { CentroCosto } from './entities/centro-costo.entity.js';
import {
  TIPOS_PASIVO_OBLIGACION_SEED,
  REGLAS_APROBACION_COMPRA_SEED,
} from './parametros-pasivos.seed.js';
import { NominaContrato } from '../nomina/entities/nomina-maestros.entity.js';
import { NominaDetalleConcepto } from '../nomina/entities/nomina-liquidacion.entity.js';
import {
  NOMINA_CONCEPTOS_SEED,
  NOMINA_TIPOS_CONTRATO_SEED,
} from './seeds/nomina-parametros.seed.js';
import { Tercero } from '../terceros/entities/tercero.entity.js';
import { Asiento } from '../asientos/entities/asiento.entity.js';
import { PagoCxp } from '../cxp/entities/pago-cxp.entity.js';
import {
  CreateTipoIdentificacionDto,
  CreateTipoPersonaDto,
  CreateRegimenFiscalDto,
  CreateClasificacionTerceroDto,
  CreateTipoComprobanteConfigDto,
  CreateMetodoPagoDto,
  CreateUnidadMedidaDto,
  CreateCategoriaArticuloDto,
  CreateBodegaDto,
  CreateTipoMovimientoDto,
  CreateCategoriaActivoDto,
  CreateUbicacionActivoDto,
  CreateConceptoNominaDto,
  CreateTipoContratoNominaDto,
  CreateTipoPasivoObligacionDto,
  CreateReglaAprobacionCompraDto,
  CreateCentroCostoDto,
  UpdateParametroDto,
} from './dto/parametro.dto.js';

@Injectable()
export class ParametrosService {
  private readonly logger = new Logger(ParametrosService.name);

  constructor(
    @InjectRepository(TipoIdentificacion)
    private readonly tipoIdRepo: Repository<TipoIdentificacion>,
    @InjectRepository(TipoPersona)
    private readonly tipoPersonaRepo: Repository<TipoPersona>,
    @InjectRepository(RegimenFiscal)
    private readonly regimenRepo: Repository<RegimenFiscal>,
    @InjectRepository(ClasificacionTercero)
    private readonly clasificacionRepo: Repository<ClasificacionTercero>,
    @InjectRepository(TipoComprobanteConfig)
    private readonly comprobanteRepo: Repository<TipoComprobanteConfig>,
    @InjectRepository(MetodoPago)
    private readonly metodoPagoRepo: Repository<MetodoPago>,
    @InjectRepository(Departamento)
    private readonly deptoRepo: Repository<Departamento>,
    @InjectRepository(Municipio)
    private readonly municipioRepo: Repository<Municipio>,
    @InjectRepository(UnidadMedida)
    private readonly unidadMedidaRepo: Repository<UnidadMedida>,
    @InjectRepository(CategoriaArticulo)
    private readonly categoriaArticuloRepo: Repository<CategoriaArticulo>,
    @InjectRepository(Bodega)
    private readonly bodegaRepo: Repository<Bodega>,
    @InjectRepository(TipoMovimiento)
    private readonly tipoMovimientoRepo: Repository<TipoMovimiento>,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    @InjectRepository(CategoriaActivoFijo)
    private readonly categoriaActivoRepo?: Repository<CategoriaActivoFijo>,
    @Optional()
    @InjectRepository(UbicacionActivoFijo)
    private readonly ubicacionActivoRepo?: Repository<UbicacionActivoFijo>,
    @Optional()
    @InjectRepository(NominaConcepto)
    private readonly nominaConceptoRepo?: Repository<NominaConcepto>,
    @Optional()
    @InjectRepository(NominaTipoContratoConfig)
    private readonly nominaTipoContratoRepo?: Repository<NominaTipoContratoConfig>,
    @Optional()
    @InjectRepository(TipoPasivoObligacion)
    private readonly tipoPasivoRepo?: Repository<TipoPasivoObligacion>,
    @Optional()
    @InjectRepository(ReglaAprobacionCompra)
    private readonly reglaAprobacionRepo?: Repository<ReglaAprobacionCompra>,
    @Optional()
    @InjectRepository(CentroCosto)
    private readonly centroCostoRepo?: Repository<CentroCosto>,
  ) {}

  /**
   * Siembra automática de catálogos paramétricos oficiales de Colombia (DUR 2420 / DIAN)
   */
  async sembrarSemillasGlobales(): Promise<void> {
    // 1. Tipos de Identificación
    const tiposIdSemilla = [
      { codigo: 'NIT', nombre: 'Número de Identificación Tributaria', codigo_dian: '31', aplica_digito_verificacion: true },
      { codigo: 'CC', nombre: 'Cédula de Ciudadanía', codigo_dian: '13', aplica_digito_verificacion: false },
      { codigo: 'CE', nombre: 'Cédula de Extranjería', codigo_dian: '22', aplica_digito_verificacion: false },
      { codigo: 'TI', nombre: 'Tarjeta de Identidad', codigo_dian: '12', aplica_digito_verificacion: false },
      { codigo: 'PASAPORTE', nombre: 'Pasaporte', codigo_dian: '41', aplica_digito_verificacion: false },
      { codigo: 'PPT', nombre: 'Permiso por Protección Temporal (PPT)', codigo_dian: '47', aplica_digito_verificacion: false },
    ];

    for (const t of tiposIdSemilla) {
      const existe = await this.tipoIdRepo.findOne({ where: { codigo: t.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.tipoIdRepo.save(this.tipoIdRepo.create({ ...t, empresa_id: null, es_sistema: true, activo: true }));
      } else if (existe.nombre?.includes('\uFFFD')) {
        existe.nombre = t.nombre;
        await this.tipoIdRepo.save(existe);
      }
    }

    // 2. Tipos de Persona
    const tiposPersonaSemilla = [
      { codigo: 'NATURAL', nombre: 'Persona Natural', exige_razon_social: false },
      { codigo: 'JURIDICA', nombre: 'Persona Jurídica', exige_razon_social: true },
    ];

    for (const tp of tiposPersonaSemilla) {
      const existe = await this.tipoPersonaRepo.findOne({ where: { codigo: tp.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.tipoPersonaRepo.save(this.tipoPersonaRepo.create({ ...tp, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 3. Regímenes Fiscales
    const regimenesSemilla = [
      { codigo: 'RESPONSABLE_IVA', nombre: 'Responsable de IVA (Régimen Común)', codigo_responsabilidad_dian: 'O-13', aplica_iva: true },
      { codigo: 'NO_RESPONSABLE_IVA', nombre: 'No Responsable de IVA (Régimen Simplificado)', codigo_responsabilidad_dian: 'R-99-PN', aplica_iva: false },
      { codigo: 'REGIMEN_SIMPLE', nombre: 'Régimen Simple de Tributación (RST)', codigo_responsabilidad_dian: 'O-47', aplica_iva: true },
      { codigo: 'GRAN_CONTRIBUYENTE', nombre: 'Gran Contribuyente', codigo_responsabilidad_dian: 'O-23', aplica_iva: true },
      { codigo: 'AUTORRETENEDOR', nombre: 'Autorretenedor en Renta', codigo_responsabilidad_dian: 'O-15', aplica_iva: true },
    ];

    for (const r of regimenesSemilla) {
      const existe = await this.regimenRepo.findOne({ where: { codigo: r.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.regimenRepo.save(this.regimenRepo.create({ ...r, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 4. Clasificaciones de Terceros
    const clasificacionesSemilla = [
      { codigo: 'CLIENTE', nombre: 'Cliente Comercial', color_badge: '#10b981' },
      { codigo: 'PROVEEDOR', nombre: 'Proveedor de Bienes o Servicios', color_badge: '#6366f1' },
      { codigo: 'EMPLEADO', nombre: 'Empleado / Nómina', color_badge: '#06b6d4' },
      { codigo: 'CONTRATISTA', nombre: 'Contratista de Prestación de Servicios', color_badge: '#f59e0b' },
      { codigo: 'ACCIONISTA', nombre: 'Socio o Accionista', color_badge: '#8b5cf6' },
      { codigo: 'ACREEDOR', nombre: 'Acreedor Varios', color_badge: '#ec4899' },
    ];

    for (const c of clasificacionesSemilla) {
      const existe = await this.clasificacionRepo.findOne({ where: { codigo: c.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.clasificacionRepo.save(this.clasificacionRepo.create({ ...c, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 5. Tipos de Comprobantes Contables
    const comprobantesSemilla = [
      { codigo: 'DIA', nombre: 'Comprobante de Diario', prefijo: 'DIA-' },
      { codigo: 'ING', nombre: 'Recibo de Caja / Ingreso', prefijo: 'RC-' },
      { codigo: 'EGR', nombre: 'Comprobante de Egreso / Pago', prefijo: 'CE-' },
      { codigo: 'CAU', nombre: 'Causación de Facturas', prefijo: 'CAU-' },
      { codigo: 'AJU', nombre: 'Ajuste Contable NIIF', prefijo: 'AJU-' },
      { codigo: 'APE', nombre: 'Balance de Apertura', prefijo: 'APE-' },
      { codigo: 'NC', nombre: 'Nota Crédito Contable', prefijo: 'NC-' },
      { codigo: 'ND', nombre: 'Nota Débito Contable', prefijo: 'ND-' },
    ];

    for (const comp of comprobantesSemilla) {
      const existe = await this.comprobanteRepo.findOne({ where: { codigo: comp.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.comprobanteRepo.save(this.comprobanteRepo.create({ ...comp, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 6. Métodos de Pago
    const metodosPagoSemilla = [
      { codigo: 'EFECTIVO', nombre: 'Efectivo / Caja General', codigo_dian: '10', exige_referencia: false },
      { codigo: 'TRANSFERENCIA', nombre: 'Transferencia Electrónica Bancaria', codigo_dian: '47', exige_referencia: true },
      { codigo: 'CONSIGNACION', nombre: 'Consignación en Cuenta', codigo_dian: '42', exige_referencia: true },
      { codigo: 'CHEQUE', nombre: 'Cheque Bancario', codigo_dian: '20', exige_referencia: true },
      { codigo: 'TARJETA_DEBITO', nombre: 'Tarjeta Débito / Datáfono', codigo_dian: '48', exige_referencia: true },
      { codigo: 'TARJETA_CREDITO', nombre: 'Tarjeta de Crédito', codigo_dian: '49', exige_referencia: true },
      { codigo: 'BILLETERA_DIGITAL', nombre: 'Billetera Digital (Nequi / Daviplata)', codigo_dian: '1', exige_referencia: true },
    ];

    for (const m of metodosPagoSemilla) {
      const existe = await this.metodoPagoRepo.findOne({ where: { codigo: m.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.metodoPagoRepo.save(this.metodoPagoRepo.create({ ...m, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 7. Departamentos DANE Oficiales (32 Departamentos + Bogotá D.C.)
    const deptosSemilla = [
      { codigo: '05', nombre: 'Antioquia' },
      { codigo: '08', nombre: 'Atlántico' },
      { codigo: '11', nombre: 'Bogotá, D.C.' },
      { codigo: '13', nombre: 'Bolívar' },
      { codigo: '15', nombre: 'Boyacá' },
      { codigo: '17', nombre: 'Caldas' },
      { codigo: '18', nombre: 'Caquetá' },
      { codigo: '19', nombre: 'Cauca' },
      { codigo: '20', nombre: 'Cesar' },
      { codigo: '23', nombre: 'Córdoba' },
      { codigo: '25', nombre: 'Cundinamarca' },
      { codigo: '27', nombre: 'Chocó' },
      { codigo: '41', nombre: 'Huila' },
      { codigo: '44', nombre: 'La Guajira' },
      { codigo: '47', nombre: 'Magdalena' },
      { codigo: '50', nombre: 'Meta' },
      { codigo: '52', nombre: 'Nariño' },
      { codigo: '54', nombre: 'Norte de Santander' },
      { codigo: '63', nombre: 'Quindío' },
      { codigo: '66', nombre: 'Risaralda' },
      { codigo: '68', nombre: 'Santander' },
      { codigo: '70', nombre: 'Sucre' },
      { codigo: '73', nombre: 'Tolima' },
      { codigo: '76', nombre: 'Valle del Cauca' },
      { codigo: '81', nombre: 'Arauca' },
      { codigo: '85', nombre: 'Casanare' },
      { codigo: '86', nombre: 'Putumayo' },
      { codigo: '88', nombre: 'Archipiélago de San Andrés, Providencia y Santa Catalina' },
      { codigo: '91', nombre: 'Amazonas' },
      { codigo: '94', nombre: 'Guainía' },
      { codigo: '95', nombre: 'Guaviare' },
      { codigo: '97', nombre: 'Vaupés' },
      { codigo: '99', nombre: 'Vichada' },
    ];

    for (const d of deptosSemilla) {
      const existe = await this.deptoRepo.findOne({ where: { codigo: d.codigo } });
      if (!existe) {
        await this.deptoRepo.save(this.deptoRepo.create({ ...d, pais_codigo: 'CO', activo: true }));
      }
    }

    // 8. Municipios DANE Oficiales (Capitales y Polos Comerciales de Colombia)
    const municipiosSemilla = [
      { codigo: '11001', nombre: 'Bogotá, D.C.', departamento_codigo: '11', departamento_nombre: 'Bogotá, D.C.' },
      { codigo: '05001', nombre: 'Medellín', departamento_codigo: '05', departamento_nombre: 'Antioquia' },
      { codigo: '05088', nombre: 'Bello', departamento_codigo: '05', departamento_nombre: 'Antioquia' },
      { codigo: '05360', nombre: 'Itagüí', departamento_codigo: '05', departamento_nombre: 'Antioquia' },
      { codigo: '05266', nombre: 'Envigado', departamento_codigo: '05', departamento_nombre: 'Antioquia' },
      { codigo: '05615', nombre: 'Rionegro', departamento_codigo: '05', departamento_nombre: 'Antioquia' },
      { codigo: '76001', nombre: 'Cali', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '76520', nombre: 'Palmira', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '76109', nombre: 'Buenaventura', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '76834', nombre: 'Tuluá', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '76111', nombre: 'Buga', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '76147', nombre: 'Cartago', departamento_codigo: '76', departamento_nombre: 'Valle del Cauca' },
      { codigo: '08001', nombre: 'Barranquilla', departamento_codigo: '08', departamento_nombre: 'Atlántico' },
      { codigo: '08758', nombre: 'Soledad', departamento_codigo: '08', departamento_nombre: 'Atlántico' },
      { codigo: '13001', nombre: 'Cartagena de Indias', departamento_codigo: '13', departamento_nombre: 'Bolívar' },
      { codigo: '68001', nombre: 'Bucaramanga', departamento_codigo: '68', departamento_nombre: 'Santander' },
      { codigo: '68276', nombre: 'Floridablanca', departamento_codigo: '68', departamento_nombre: 'Santander' },
      { codigo: '68307', nombre: 'Girón', departamento_codigo: '68', departamento_nombre: 'Santander' },
      { codigo: '68547', nombre: 'Piedecuesta', departamento_codigo: '68', departamento_nombre: 'Santander' },
      { codigo: '68081', nombre: 'Barrancabermeja', departamento_codigo: '68', departamento_nombre: 'Santander' },
      { codigo: '66001', nombre: 'Pereira', departamento_codigo: '66', departamento_nombre: 'Risaralda' },
      { codigo: '66170', nombre: 'Dosquebradas', departamento_codigo: '66', departamento_nombre: 'Risaralda' },
      { codigo: '17001', nombre: 'Manizales', departamento_codigo: '17', departamento_nombre: 'Caldas' },
      { codigo: '63001', nombre: 'Armenia', departamento_codigo: '63', departamento_nombre: 'Quindío' },
      { codigo: '47001', nombre: 'Santa Marta', departamento_codigo: '47', departamento_nombre: 'Magdalena' },
      { codigo: '54001', nombre: 'Cúcuta', departamento_codigo: '54', departamento_nombre: 'Norte de Santander' },
      { codigo: '73001', nombre: 'Ibagué', departamento_codigo: '73', departamento_nombre: 'Tolima' },
      { codigo: '52001', nombre: 'Pasto', departamento_codigo: '52', departamento_nombre: 'Nariño' },
      { codigo: '41001', nombre: 'Neiva', departamento_codigo: '41', departamento_nombre: 'Huila' },
      { codigo: '50001', nombre: 'Villavicencio', departamento_codigo: '50', departamento_nombre: 'Meta' },
      { codigo: '20001', nombre: 'Valledupar', departamento_codigo: '20', departamento_nombre: 'Cesar' },
      { codigo: '23001', nombre: 'Montería', departamento_codigo: '23', departamento_nombre: 'Córdoba' },
      { codigo: '70001', nombre: 'Sincelejo', departamento_codigo: '70', departamento_nombre: 'Sucre' },
      { codigo: '19001', nombre: 'Popayán', departamento_codigo: '19', departamento_nombre: 'Cauca' },
      { codigo: '15001', nombre: 'Tunja', departamento_codigo: '15', departamento_nombre: 'Boyacá' },
      { codigo: '15238', nombre: 'Duitama', departamento_codigo: '15', departamento_nombre: 'Boyacá' },
      { codigo: '15759', nombre: 'Sogamoso', departamento_codigo: '15', departamento_nombre: 'Boyacá' },
      { codigo: '44001', nombre: 'Riohacha', departamento_codigo: '44', departamento_nombre: 'La Guajira' },
      { codigo: '18001', nombre: 'Florencia', departamento_codigo: '18', departamento_nombre: 'Caquetá' },
      { codigo: '85001', nombre: 'Yopal', departamento_codigo: '85', departamento_nombre: 'Casanare' },
      { codigo: '27001', nombre: 'Quibdó', departamento_codigo: '27', departamento_nombre: 'Chocó' },
      { codigo: '81001', nombre: 'Arauca', departamento_codigo: '81', departamento_nombre: 'Arauca' },
      { codigo: '88001', nombre: 'San Andrés', departamento_codigo: '88', departamento_nombre: 'Archipiélago de San Andrés, Providencia y Santa Catalina' },
      { codigo: '86001', nombre: 'Mocoa', departamento_codigo: '86', departamento_nombre: 'Putumayo' },
      { codigo: '91001', nombre: 'Leticia', departamento_codigo: '91', departamento_nombre: 'Amazonas' },
      { codigo: '95001', nombre: 'San José del Guaviare', departamento_codigo: '95', departamento_nombre: 'Guaviare' },
      { codigo: '97001', nombre: 'Mitú', departamento_codigo: '97', departamento_nombre: 'Vaupés' },
      { codigo: '94001', nombre: 'Inírida', departamento_codigo: '94', departamento_nombre: 'Guainía' },
      { codigo: '99001', nombre: 'Puerto Carreño', departamento_codigo: '99', departamento_nombre: 'Vichada' },
      { codigo: '25754', nombre: 'Soacha', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25175', nombre: 'Chía', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25899', nombre: 'Zipaquirá', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25269', nombre: 'Facatativá', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25473', nombre: 'Mosquera', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25430', nombre: 'Madrid', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25286', nombre: 'Funza', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25290', nombre: 'Fusagasugá', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25307', nombre: 'Girardot', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25126', nombre: 'Cajicá', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
      { codigo: '25214', nombre: 'Cota', departamento_codigo: '25', departamento_nombre: 'Cundinamarca' },
    ];

    for (const mun of municipiosSemilla) {
      const existe = await this.municipioRepo.findOne({ where: { codigo: mun.codigo } });
      if (!existe) {
        await this.municipioRepo.save(this.municipioRepo.create({ ...mun, activo: true }));
      }
    }

    // 9. Unidades de Medida (Estándar DIAN / ISO)
    const unidadesMedidaSemilla = [
      { codigo: 'UND', nombre: 'Unidad', codigo_dian: '94' },
      { codigo: 'KGM', nombre: 'Kilogramo', codigo_dian: 'KGM' },
      { codigo: 'GRM', nombre: 'Gramo', codigo_dian: 'GRM' },
      { codigo: 'MTR', nombre: 'Metro', codigo_dian: 'MTR' },
      { codigo: 'LTR', nombre: 'Litro', codigo_dian: 'LTR' },
      { codigo: 'GLI', nombre: 'Galón', codigo_dian: 'GLI' },
      { codigo: 'CJ', nombre: 'Caja', codigo_dian: 'BX' },
      { codigo: 'PAQ', nombre: 'Paquete', codigo_dian: 'PK' },
      { codigo: 'SER', nombre: 'Servicio', codigo_dian: 'ZZ' },
    ];

    for (const u of unidadesMedidaSemilla) {
      const existe = await this.unidadMedidaRepo.findOne({ where: { codigo: u.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.unidadMedidaRepo.save(this.unidadMedidaRepo.create({ ...u, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 10. Categorías de Artículos & Cuentas Contables NIIF
    const categoriasSemilla = [
      {
        codigo: 'MERCANCIA',
        nombre: 'Mercancía para la Venta (Comercial)',
        cuenta_inventario: '143505',
        cuenta_costo_venta: '613505',
        cuenta_gasto: null,
      },
      {
        codigo: 'MATERIA_PRIMA',
        nombre: 'Materias Primas / Ingredientes',
        cuenta_inventario: '140505',
        cuenta_costo_venta: '710505',
        cuenta_gasto: null,
      },
      {
        codigo: 'INSUMO',
        nombre: 'Insumos y Repuestos Operativos',
        cuenta_inventario: '145505',
        cuenta_costo_venta: '613505',
        cuenta_gasto: '513505',
      },
      {
        codigo: 'SERVICIO',
        nombre: 'Servicios Profesionales / Mano de Obra',
        cuenta_inventario: null,
        cuenta_costo_venta: '613505',
        cuenta_gasto: '513505',
      },
      {
        codigo: 'CONSUMIBLE',
        nombre: 'Consumibles y Papelería de Oficina',
        cuenta_inventario: null,
        cuenta_costo_venta: null,
        cuenta_gasto: '519530',
      },
    ];

    for (const c of categoriasSemilla) {
      const existe = await this.categoriaArticuloRepo.findOne({ where: { codigo: c.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.categoriaArticuloRepo.save(this.categoriaArticuloRepo.create({ ...c, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 11. Bodegas de Almacenamiento
    const bodegasSemilla = [
      { codigo: 'BOD-01', nombre: 'Bodega Principal Central', responsable: 'Jefe de Almacén', direccion: 'Sede Principal' },
      { codigo: 'BOD-POS', nombre: 'Almacén Mostrador / Tienda POS', responsable: 'Cajero Principal', direccion: 'Punto de Venta' },
      { codigo: 'BOD-AV', nombre: 'Bodega de Averías y Garantías', responsable: 'Control de Calidad', direccion: 'Área Técnica' },
    ];

    for (const b of bodegasSemilla) {
      const existe = await this.bodegaRepo.findOne({ where: { codigo: b.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.bodegaRepo.save(this.bodegaRepo.create({ ...b, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 12. Tipos de Movimientos de Inventario
    const movimientosSemilla = [
      { codigo: 'ENT_COMPRA', nombre: 'Entrada por Compra / Factura Proveedor', naturaleza: 'ENTRADA', afecta_costo_promedio: true },
      { codigo: 'ENT_AJUSTE', nombre: 'Entrada por Ajuste / Sobrante Físico', naturaleza: 'ENTRADA', afecta_costo_promedio: true },
      { codigo: 'SAL_VENTA', nombre: 'Salida por Venta / Despacho a Cliente', naturaleza: 'SALIDA', afecta_costo_promedio: false },
      { codigo: 'SAL_CONSUMO', nombre: 'Salida por Consumo Interno / Muestras', naturaleza: 'SALIDA', afecta_costo_promedio: false },
      { codigo: 'SAL_MERMA', nombre: 'Salida por Avería / Merma / Vencimiento', naturaleza: 'SALIDA', afecta_costo_promedio: false },
      { codigo: 'TRASLADO', nombre: 'Traslado entre Bodegas', naturaleza: 'TRASLADO', afecta_costo_promedio: false },
      { codigo: 'DEV_PROVEEDOR', nombre: 'Devolución a Proveedor (Devolución en Compra)', naturaleza: 'SALIDA', afecta_costo_promedio: false },
      { codigo: 'DEV_CLIENTE', nombre: 'Devolución de Cliente (Devolución en Venta)', naturaleza: 'ENTRADA', afecta_costo_promedio: true },
    ];

    for (const m of movimientosSemilla) {
      const existe = await this.tipoMovimientoRepo.findOne({ where: { codigo: m.codigo, empresa_id: IsNull() } });
      if (!existe) {
        await this.tipoMovimientoRepo.save(this.tipoMovimientoRepo.create({ ...m, empresa_id: null, es_sistema: true, activo: true }));
      }
    }

    // 13 & 14. Categorías y Ubicaciones Físicas de Activos Fijos (NIC 16)
    await this.sembrarSemillasActivosFijos();

    // 15 & 16. Conceptos y Tipos de Contrato de Nómina Electrónica
    await this.sembrarSemillasNomina();

    // 17 & 18. Tipos de Pasivo/Obligación y Reglas de Aprobación de Compras/Pagos
    await this.sembrarSemillasPasivos();

    // 19. Centros de Costos Base (Administración, Ventas, Operación)
    await this.sembrarSemillasCentrosCosto();

    this.logger.log('🌱 Catálogos de tablas maestras oficiales DIAN, geografía DANE, inventarios, activos fijos, nómina, pasivos y centros de costos sembrados con éxito.');
  }

  async sembrarSemillasCentrosCosto(): Promise<void> {
    if (!this.centroCostoRepo) return;
    const base = [
      { codigo: 'CC-ADM', nombre: 'Administración General', tipo: 'ADMINISTRATIVO' },
      { codigo: 'CC-VTA', nombre: 'Ventas, Comercial & Mostrador POS', tipo: 'VENTAS' },
      { codigo: 'CC-OPE', nombre: 'Operación, Bodega & Logística', tipo: 'OPERATIVO' },
    ];
    for (const cc of base) {
      const existe = await this.centroCostoRepo.findOne({
        where: { codigo: cc.codigo, empresa_id: IsNull() },
      });
      if (!existe) {
        await this.centroCostoRepo.save(
          this.centroCostoRepo.create({
            ...cc,
            empresa_id: null,
            presupuesto_mensual: 0,
            es_sistema: true,
            activo: true,
          }),
        );
      }
    }
  }

  async sembrarSemillasPasivos(): Promise<void> {
    if (this.tipoPasivoRepo) {
      for (const tp of TIPOS_PASIVO_OBLIGACION_SEED) {
        const existe = await this.tipoPasivoRepo.findOne({
          where: { codigo: tp.codigo, empresa_id: IsNull() },
        });
        if (!existe) {
          await this.tipoPasivoRepo.save(
            this.tipoPasivoRepo.create({ ...tp, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }
    if (this.reglaAprobacionRepo) {
      for (const r of REGLAS_APROBACION_COMPRA_SEED) {
        const existe = await this.reglaAprobacionRepo.findOne({
          where: { codigo: r.codigo, empresa_id: IsNull() },
        });
        if (!existe) {
          await this.reglaAprobacionRepo.save(
            this.reglaAprobacionRepo.create({ ...r, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }
  }

  async sembrarSemillasNomina(): Promise<void> {
    if (this.nominaConceptoRepo) {
      for (const c of NOMINA_CONCEPTOS_SEED) {
        const existe = await this.nominaConceptoRepo.findOne({
          where: { codigo: c.codigo, empresa_id: IsNull() },
        });
        if (!existe) {
          await this.nominaConceptoRepo.save(
            this.nominaConceptoRepo.create({ ...c, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }

    if (this.nominaTipoContratoRepo) {
      for (const tc of NOMINA_TIPOS_CONTRATO_SEED) {
        const existe = await this.nominaTipoContratoRepo.findOne({
          where: { codigo: tc.codigo, empresa_id: IsNull() },
        });
        if (!existe) {
          await this.nominaTipoContratoRepo.save(
            this.nominaTipoContratoRepo.create({ ...tc, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }
  }

  async sembrarSemillasActivosFijos(): Promise<void> {
    if (this.categoriaActivoRepo) {
      const categoriasActivosSemilla = [
        { codigo: 'EQUIPO_COMPUTO', nombre: 'Equipo de Cómputo y Comunicación', vida_util_sugerida_meses: 60 },
        { codigo: 'EQUIPO_OFICINA', nombre: 'Muebles y Equipo de Oficina', vida_util_sugerida_meses: 120 },
        { codigo: 'MAQUINARIA_EQUIPO', nombre: 'Maquinaria y Equipo', vida_util_sugerida_meses: 120 },
        { codigo: 'FLOTA_TRANSPORTE', nombre: 'Flota y Equipo de Transporte', vida_util_sugerida_meses: 60 },
        { codigo: 'EDIFICACIONES', nombre: 'Construcciones y Edificaciones', vida_util_sugerida_meses: 240 },
        { codigo: 'OTROS', nombre: 'Otros Activos Fijos', vida_util_sugerida_meses: 60 },
      ];

      for (const ca of categoriasActivosSemilla) {
        const existe = await this.categoriaActivoRepo.findOne({ where: { codigo: ca.codigo, empresa_id: IsNull() } });
        if (!existe) {
          await this.categoriaActivoRepo.save(
            this.categoriaActivoRepo.create({ ...ca, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }

    if (this.ubicacionActivoRepo) {
      const ubicacionesActivosSemilla = [
        { codigo: 'SEDE-PRIN', nombre: 'Sede Principal', responsable: 'Administración General', direccion: 'Oficina Central' },
        { codigo: 'OFIC-ADMIN', nombre: 'Oficina Administrativa', responsable: 'Gerencia Administrativa', direccion: 'Área Administrativa' },
        { codigo: 'DATACENTER', nombre: 'Sala de Servidores / TI', responsable: 'Coordinación TI', direccion: 'Cuarto Técnico' },
        { codigo: 'BOD-GENERAL', nombre: 'Bodega / Almacén General', responsable: 'Jefe de Almacén', direccion: 'Zona Operativa' },
      ];

      for (const ua of ubicacionesActivosSemilla) {
        const existe = await this.ubicacionActivoRepo.findOne({ where: { codigo: ua.codigo, empresa_id: IsNull() } });
        if (!existe) {
          await this.ubicacionActivoRepo.save(
            this.ubicacionActivoRepo.create({ ...ua, empresa_id: null, es_sistema: true, activo: true }),
          );
        }
      }
    }
  }

  // ==========================================
  // CONSULTAS MULTI-TENANT COMBINADAS & USO
  // ==========================================

  /**
   * Consulta en tiempo real si los códigos del catálogo están siendo utilizados en registros operativos
   * (Terceros, Asientos Contables, Pagos/Recaudos, etc.)
   */
  async consultarConteosUso(catalogo: string, empresaId?: string): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!this.dataSource || typeof this.dataSource.getRepository !== 'function') {
      return map;
    }

    try {
      const normCat = catalogo.toLowerCase();

      if (normCat === 'tipos-identificacion') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('t.tipo_identificacion', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('t.tipo_identificacion');
        if (empresaId) qb.where('t.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo).toUpperCase(), Number(r.conteo));
        }
      } else if (normCat === 'tipos-persona') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('t.tipo_persona', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('t.tipo_persona');
        if (empresaId) qb.where('t.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo).toUpperCase(), Number(r.conteo));
        }
      } else if (normCat === 'regimenes-fiscales') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('t.regimen_iva', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('t.regimen_iva');
        if (empresaId) qb.where('t.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo).toUpperCase(), Number(r.conteo));
        }
      } else if (normCat === 'clasificaciones-tercero') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('SUM(CASE WHEN t.es_cliente THEN 1 ELSE 0 END)::int', 'cliente_count')
          .addSelect('SUM(CASE WHEN t.es_proveedor THEN 1 ELSE 0 END)::int', 'proveedor_count')
          .addSelect('SUM(CASE WHEN t.es_empleado THEN 1 ELSE 0 END)::int', 'empleado_count');
        if (empresaId) qb.where('t.empresa_id = :empresaId', { empresaId });
        const row = await qb.getRawOne();
        if (row) {
          map.set('CLIENTE', Number(row.cliente_count || 0));
          map.set('PROVEEDOR', Number(row.proveedor_count || 0));
          map.set('EMPLEADO', Number(row.empleado_count || 0));
        }
      } else if (normCat === 'tipos-comprobante') {
        const qb = this.dataSource
          .getRepository(Asiento)
          .createQueryBuilder('a')
          .select('a.tipo_comprobante', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('a.tipo_comprobante');
        if (empresaId) qb.where('a.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo).toUpperCase(), Number(r.conteo));
        }
      } else if (normCat === 'metodos-pago') {
        const qb = this.dataSource
          .getRepository(PagoCxp)
          .createQueryBuilder('p')
          .select('p.metodo_pago', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('p.metodo_pago');
        if (empresaId) qb.where('p.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo).toUpperCase(), Number(r.conteo));
        }
      } else if (normCat === 'departamentos') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('t.departamento_codigo', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .where('t.departamento_codigo IS NOT NULL')
          .groupBy('t.departamento_codigo');
        if (empresaId) qb.andWhere('t.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo), Number(r.conteo));
        }
      } else if (normCat === 'municipios') {
        const qb = this.dataSource
          .getRepository(Tercero)
          .createQueryBuilder('t')
          .select('t.codigo_municipio', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .where('t.codigo_municipio IS NOT NULL')
          .groupBy('t.codigo_municipio');
        if (empresaId) qb.andWhere('t.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          if (r.codigo) map.set(String(r.codigo), Number(r.conteo));
        }
      } else if (normCat === 'categorias-activos') {
        const qb = this.dataSource
          .getRepository(ActivoFijo)
          .createQueryBuilder('af')
          .select('af.categoria_id', 'categoria_id')
          .addSelect('af.categoria', 'categoria')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('af.categoria_id')
          .addGroupBy('af.categoria');
        if (empresaId) qb.where('af.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          const c = Number(r.conteo || 0);
          if (r.categoria_id) {
            map.set(String(r.categoria_id), (map.get(String(r.categoria_id)) || 0) + c);
          } else if (r.categoria) {
            const key = String(r.categoria).trim().toUpperCase();
            map.set(key, (map.get(key) || 0) + c);
          }
        }
      } else if (normCat === 'ubicaciones-activos') {
        const qb = this.dataSource
          .getRepository(ActivoFijo)
          .createQueryBuilder('af')
          .select('af.ubicacion_id', 'ubicacion_id')
          .addSelect('af.ubicacion_fisica', 'ubicacion_fisica')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('af.ubicacion_id')
          .addGroupBy('af.ubicacion_fisica');
        if (empresaId) qb.where('af.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          const c = Number(r.conteo || 0);
          if (r.ubicacion_id) {
            map.set(String(r.ubicacion_id), (map.get(String(r.ubicacion_id)) || 0) + c);
          } else if (r.ubicacion_fisica) {
            const key = `UBI:${String(r.ubicacion_fisica).trim().toUpperCase()}`;
            map.set(key, (map.get(key) || 0) + c);
          }
        }
      } else if (normCat === 'conceptos-nomina') {
        const qb = this.dataSource
          .getRepository(NominaDetalleConcepto)
          .createQueryBuilder('dc')
          .innerJoin('dc.detalle', 'det')
          .innerJoin('det.periodo', 'per')
          .select('dc.concepto_id', 'concepto_id')
          .addSelect('dc.codigo_concepto', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('dc.concepto_id')
          .addGroupBy('dc.codigo_concepto');
        if (empresaId) qb.where('per.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          const c = Number(r.conteo || 0);
          if (r.concepto_id) {
            map.set(String(r.concepto_id), (map.get(String(r.concepto_id)) || 0) + c);
          }
          if (r.codigo) {
            const key = String(r.codigo).trim().toUpperCase();
            map.set(key, (map.get(key) || 0) + c);
          }
        }
      } else if (normCat === 'tipos-contrato-nomina') {
        const qb = this.dataSource
          .getRepository(NominaContrato)
          .createQueryBuilder('nc')
          .select('nc.tipo_contrato_config_id', 'config_id')
          .addSelect('nc.tipo_contrato', 'codigo')
          .addSelect('COUNT(*)::int', 'conteo')
          .groupBy('nc.tipo_contrato_config_id')
          .addGroupBy('nc.tipo_contrato');
        if (empresaId) qb.where('nc.empresa_id = :empresaId', { empresaId });
        const rows = await qb.getRawMany();
        for (const r of rows) {
          const c = Number(r.conteo || 0);
          if (r.config_id) {
            map.set(String(r.config_id), (map.get(String(r.config_id)) || 0) + c);
          } else if (r.codigo) {
            const key = String(r.codigo).trim().toUpperCase();
            map.set(key, (map.get(key) || 0) + c);
          }
        }
      } else if (normCat === 'tipos-pasivo-obligacion') {
        const queries = [
          'SELECT tipo_pasivo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.cont_cuentas_por_pagar WHERE tipo_pasivo_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY tipo_pasivo_id',
          'SELECT tipo_pasivo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.tes_pagos_recurrentes WHERE tipo_pasivo_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY tipo_pasivo_id',
          'SELECT tipo_pasivo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.fin_obligaciones_financieras WHERE tipo_pasivo_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY tipo_pasivo_id',
        ];
        for (const sql of queries) {
          try {
            const rows = await this.dataSource.query(sql, empresaId ? [empresaId] : []);
            for (const r of rows || []) {
              if (r.ref_id) map.set(String(r.ref_id), (map.get(String(r.ref_id)) || 0) + Number(r.conteo || 0));
            }
          } catch {
            // Tabla aún no creada si el módulo está en construcción
          }
        }
      } else if (normCat === 'reglas-aprobacion-compra') {
        const queries = [
          'SELECT regla_aprobacion_id AS ref_id, COUNT(*)::int AS conteo FROM core.compras_ordenes WHERE regla_aprobacion_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY regla_aprobacion_id',
          'SELECT regla_aprobacion_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.tes_programaciones_pago WHERE regla_aprobacion_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY regla_aprobacion_id',
        ];
        for (const sql of queries) {
          try {
            const rows = await this.dataSource.query(sql, empresaId ? [empresaId] : []);
            for (const r of rows || []) {
              if (r.ref_id) map.set(String(r.ref_id), (map.get(String(r.ref_id)) || 0) + Number(r.conteo || 0));
            }
          } catch {
            // Tabla aún no creada
          }
        }
      } else if (normCat === 'centros-costo') {
        const queries = [
          'SELECT l.centro_costo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.cont_asientos_lineas l INNER JOIN contabilidad.cont_asientos a ON a.id = l.asiento_id WHERE l.centro_costo_id IS NOT NULL' +
            (empresaId ? ' AND a.empresa_id = $1' : '') +
            ' GROUP BY l.centro_costo_id',
          'SELECT centro_costo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.activos_fijos WHERE centro_costo_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY centro_costo_id',
          'SELECT centro_costo_id AS ref_id, COUNT(*)::int AS conteo FROM contabilidad.nom_contratos WHERE centro_costo_id IS NOT NULL' +
            (empresaId ? ' AND empresa_id = $1' : '') +
            ' GROUP BY centro_costo_id',
        ];
        for (const sql of queries) {
          try {
            const rows = await this.dataSource.query(sql, empresaId ? [empresaId] : []);
            for (const r of rows || []) {
              if (r.ref_id) map.set(String(r.ref_id), (map.get(String(r.ref_id)) || 0) + Number(r.conteo || 0));
            }
          } catch {
            // Tabla aún no creada
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`No se pudo verificar conteos de uso para ${catalogo}: ${err.message}`);
    }

    return map;
  }

  async listarTiposIdentificacion(empresaId?: string): Promise<any[]> {
    const qb = this.tipoIdRepo.createQueryBuilder('t');
    if (empresaId) {
      qb.where('t.empresa_id = :empresaId OR t.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('t.empresa_id IS NULL');
    }
    const items = await qb.orderBy('t.es_sistema', 'DESC').addOrderBy('t.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('tipos-identificacion', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async listarTiposPersona(empresaId?: string): Promise<any[]> {
    const qb = this.tipoPersonaRepo.createQueryBuilder('t');
    if (empresaId) {
      qb.where('t.empresa_id = :empresaId OR t.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('t.empresa_id IS NULL');
    }
    const items = await qb.orderBy('t.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('tipos-persona', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async listarRegimenesFiscales(empresaId?: string): Promise<any[]> {
    const qb = this.regimenRepo.createQueryBuilder('r');
    if (empresaId) {
      qb.where('r.empresa_id = :empresaId OR r.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('r.empresa_id IS NULL');
    }
    const items = await qb.orderBy('r.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('regimenes-fiscales', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async listarClasificaciones(empresaId?: string): Promise<any[]> {
    const qb = this.clasificacionRepo.createQueryBuilder('c');
    if (empresaId) {
      qb.where('c.empresa_id = :empresaId OR c.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('c.empresa_id IS NULL');
    }
    const items = await qb.orderBy('c.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('clasificaciones-tercero', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async listarTiposComprobante(empresaId?: string): Promise<any[]> {
    const qb = this.comprobanteRepo.createQueryBuilder('c');
    if (empresaId) {
      qb.where('c.empresa_id = :empresaId OR c.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('c.empresa_id IS NULL');
    }
    const items = await qb.orderBy('c.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('tipos-comprobante', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async listarMetodosPago(empresaId?: string): Promise<any[]> {
    const qb = this.metodoPagoRepo.createQueryBuilder('m');
    if (empresaId) {
      qb.where('m.empresa_id = :empresaId OR m.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('m.empresa_id IS NULL');
    }
    const items = await qb.orderBy('m.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('metodos-pago', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  // ==========================================
  // OPERACIONES DE CREACIÓN Y EDICIÓN
  // ==========================================

  async crearTipoIdentificacion(dto: CreateTipoIdentificacionDto): Promise<TipoIdentificacion> {
    const existe = await this.tipoIdRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de identificación con código '${dto.codigo}' ya existe.`);
    }
    return await this.tipoIdRepo.save(this.tipoIdRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async crearTipoPersona(dto: CreateTipoPersonaDto): Promise<TipoPersona> {
    const existe = await this.tipoPersonaRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de persona con código '${dto.codigo}' ya existe.`);
    }
    return await this.tipoPersonaRepo.save(this.tipoPersonaRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async crearRegimenFiscal(dto: CreateRegimenFiscalDto): Promise<RegimenFiscal> {
    const existe = await this.regimenRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El régimen fiscal con código '${dto.codigo}' ya existe.`);
    }
    return await this.regimenRepo.save(this.regimenRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async crearClasificacion(dto: CreateClasificacionTerceroDto): Promise<ClasificacionTercero> {
    const existe = await this.clasificacionRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La clasificación con código '${dto.codigo}' ya existe.`);
    }
    return await this.clasificacionRepo.save(this.clasificacionRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async crearTipoComprobante(dto: CreateTipoComprobanteConfigDto): Promise<TipoComprobanteConfig> {
    const existe = await this.comprobanteRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de comprobante con código '${dto.codigo}' ya existe.`);
    }
    return await this.comprobanteRepo.save(this.comprobanteRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async crearMetodoPago(dto: CreateMetodoPagoDto): Promise<MetodoPago> {
    const existe = await this.metodoPagoRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El método de pago con código '${dto.codigo}' ya existe.`);
    }
    return await this.metodoPagoRepo.save(this.metodoPagoRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }));
  }

  async listarDepartamentos(): Promise<Departamento[]> {
    return await this.deptoRepo.find({
      order: { nombre: 'ASC' },
    });
  }

  async buscarMunicipios(termino?: string, departamentoCodigo?: string): Promise<Municipio[]> {
    const qb = this.municipioRepo.createQueryBuilder('m');

    if (departamentoCodigo) {
      qb.andWhere('m.departamento_codigo = :departamentoCodigo', { departamentoCodigo });
    }

    if (termino && termino.trim().length > 0) {
      qb.andWhere('(LOWER(m.nombre) LIKE LOWER(:term) OR m.codigo LIKE :termRaw)', {
        term: `%${termino.trim()}%`,
        termRaw: `%${termino.trim()}%`,
      });
    }

    return await qb.orderBy('m.nombre', 'ASC').take(100).getMany();
  }

  // ==========================================
  // 9. UNIDADES DE MEDIDA
  // ==========================================
  async listarUnidadesMedida(empresaId?: string): Promise<any[]> {
    const qb = this.unidadMedidaRepo.createQueryBuilder('u');
    if (empresaId) {
      qb.where('u.empresa_id = :empresaId OR u.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('u.empresa_id IS NULL');
    }
    const items = await qb.orderBy('u.es_sistema', 'DESC').addOrderBy('u.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('unidades-medida', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearUnidadMedida(dto: CreateUnidadMedidaDto): Promise<UnidadMedida> {
    const existe = await this.unidadMedidaRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La unidad de medida con código '${dto.codigo}' ya existe.`);
    }
    return await this.unidadMedidaRepo.save(
      this.unidadMedidaRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }),
    );
  }

  // ==========================================
  // 10. CATEGORÍAS DE ARTÍCULOS
  // ==========================================
  async listarCategoriasArticulos(empresaId?: string): Promise<any[]> {
    const qb = this.categoriaArticuloRepo.createQueryBuilder('c');
    if (empresaId) {
      qb.where('c.empresa_id = :empresaId OR c.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('c.empresa_id IS NULL');
    }
    const items = await qb.orderBy('c.es_sistema', 'DESC').addOrderBy('c.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('categorias-articulos', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearCategoriaArticulo(dto: CreateCategoriaArticuloDto): Promise<CategoriaArticulo> {
    const existe = await this.categoriaArticuloRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La categoría de artículo con código '${dto.codigo}' ya existe.`);
    }
    return await this.categoriaArticuloRepo.save(
      this.categoriaArticuloRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }),
    );
  }

  // ==========================================
  // 11. BODEGAS DE ALMACENAMIENTO
  // ==========================================
  async listarBodegas(empresaId?: string): Promise<any[]> {
    const qb = this.bodegaRepo.createQueryBuilder('b');
    if (empresaId) {
      qb.where('b.empresa_id = :empresaId OR b.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('b.empresa_id IS NULL');
    }
    const items = await qb.orderBy('b.es_sistema', 'DESC').addOrderBy('b.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('bodegas', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearBodega(dto: CreateBodegaDto): Promise<Bodega> {
    const existe = await this.bodegaRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La bodega con código '${dto.codigo}' ya existe.`);
    }
    return await this.bodegaRepo.save(
      this.bodegaRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }),
    );
  }

  // ==========================================
  // 12. TIPOS DE MOVIMIENTO DE INVENTARIO
  // ==========================================
  async listarTiposMovimiento(empresaId?: string): Promise<any[]> {
    const qb = this.tipoMovimientoRepo.createQueryBuilder('m');
    if (empresaId) {
      qb.where('m.empresa_id = :empresaId OR m.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('m.empresa_id IS NULL');
    }
    const items = await qb.orderBy('m.es_sistema', 'DESC').addOrderBy('m.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('tipos-movimiento', empresaId);
    return items.map((item) => {
      const conteo = conteos.get(item.codigo.toUpperCase()) || 0;
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearTipoMovimiento(dto: CreateTipoMovimientoDto): Promise<TipoMovimiento> {
    const existe = await this.tipoMovimientoRepo.findOne({
      where: { codigo: dto.codigo.toUpperCase(), empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de movimiento con código '${dto.codigo}' ya existe.`);
    }
    return await this.tipoMovimientoRepo.save(
      this.tipoMovimientoRepo.create({ ...dto, codigo: dto.codigo.toUpperCase() }),
    );
  }

  // ==========================================
  // 13. CATEGORÍAS DE ACTIVOS FIJOS (NIC 16)
  // ==========================================
  async listarCategoriasActivos(empresaId?: string): Promise<any[]> {
    if (!this.categoriaActivoRepo) return [];
    const total = await this.categoriaActivoRepo.count();
    if (total === 0) {
      await this.sembrarSemillasActivosFijos();
    }

    const qb = this.categoriaActivoRepo.createQueryBuilder('c');
    if (empresaId) {
      qb.where('c.empresa_id = :empresaId OR c.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('c.empresa_id IS NULL');
    }
    const items = await qb.orderBy('c.es_sistema', 'DESC').addOrderBy('c.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('categorias-activos', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('categorias-activos', item, conteos);
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearCategoriaActivo(dto: CreateCategoriaActivoDto): Promise<CategoriaActivoFijo> {
    if (!this.categoriaActivoRepo) {
      throw new BadRequestException('Repositorio de categorías de activos no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.categoriaActivoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La categoría de activo con código '${codigoNorm}' ya existe.`);
    }
    return await this.categoriaActivoRepo.save(
      this.categoriaActivoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        empresa_id: dto.empresa_id || null,
        vida_util_sugerida_meses: dto.vida_util_sugerida_meses ?? null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  // ==========================================
  // 14. UBICACIONES FÍSICAS DE ACTIVOS FIJOS
  // ==========================================
  async listarUbicacionesActivos(empresaId?: string): Promise<any[]> {
    if (!this.ubicacionActivoRepo) return [];
    const total = await this.ubicacionActivoRepo.count();
    if (total === 0) {
      await this.sembrarSemillasActivosFijos();
    }

    const qb = this.ubicacionActivoRepo.createQueryBuilder('u');
    if (empresaId) {
      qb.where('u.empresa_id = :empresaId OR u.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('u.empresa_id IS NULL');
    }
    const items = await qb.orderBy('u.es_sistema', 'DESC').addOrderBy('u.codigo', 'ASC').getMany();
    const conteos = await this.consultarConteosUso('ubicaciones-activos', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('ubicaciones-activos', item, conteos);
      return {
        ...item,
        conteo_usos: conteo,
        en_uso: conteo > 0,
      };
    });
  }

  async crearUbicacionActivo(dto: CreateUbicacionActivoDto): Promise<UbicacionActivoFijo> {
    if (!this.ubicacionActivoRepo) {
      throw new BadRequestException('Repositorio de ubicaciones físicas de activos no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.ubicacionActivoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La ubicación física con código '${codigoNorm}' ya existe.`);
    }
    return await this.ubicacionActivoRepo.save(
      this.ubicacionActivoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        responsable: dto.responsable?.trim() || null,
        direccion: dto.direccion?.trim() || null,
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  private calcularConteoEntidad(catalogo: string, entidad: any, conteos: Map<string, number>): number {
    const codigoKey = String(entidad.codigo || '').trim().toUpperCase();
    const normCat = catalogo.toLowerCase();
    if (normCat === 'ubicaciones-activos') {
      const nombreKey = `UBI:${String(entidad.nombre || '').trim().toUpperCase()}`;
      const codigoUbiKey = `UBI:${codigoKey}`;
      return (
        (conteos.get(entidad.id) || 0) +
        (conteos.get(codigoKey) || 0) +
        (conteos.get(nombreKey) || 0) +
        (codigoUbiKey !== nombreKey ? conteos.get(codigoUbiKey) || 0 : 0)
      );
    }
    if (
      normCat === 'categorias-activos' ||
      normCat === 'conceptos-nomina' ||
      normCat === 'tipos-contrato-nomina' ||
      normCat === 'tipos-pasivo-obligacion' ||
      normCat === 'reglas-aprobacion-compra' ||
      normCat === 'centros-costo'
    ) {
      return (conteos.get(entidad.id) || 0) + (conteos.get(codigoKey) || 0);
    }
    return conteos.get(codigoKey) || conteos.get(entidad.codigo) || 0;
  }

  // ==========================================
  // 15. CONCEPTOS DE NÓMINA PARAMETRIZABLES
  // ==========================================
  async listarConceptosNomina(empresaId?: string): Promise<any[]> {
    if (!this.nominaConceptoRepo) return [];
    const total = await this.nominaConceptoRepo.count();
    if (total === 0) {
      await this.sembrarSemillasNomina();
    }

    const qb = this.nominaConceptoRepo.createQueryBuilder('c');
    if (empresaId) {
      qb.where('c.empresa_id = :empresaId OR c.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('c.empresa_id IS NULL');
    }
    const items = await qb
      .orderBy('c.naturaleza', 'ASC')
      .addOrderBy('c.es_sistema', 'DESC')
      .addOrderBy('c.codigo', 'ASC')
      .getMany();
    const conteos = await this.consultarConteosUso('conceptos-nomina', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('conceptos-nomina', item, conteos);
      return { ...item, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearConceptoNomina(dto: CreateConceptoNominaDto): Promise<NominaConcepto> {
    if (!this.nominaConceptoRepo) {
      throw new BadRequestException('Repositorio de conceptos de nómina no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.nominaConceptoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El concepto de nómina con código '${codigoNorm}' ya existe.`);
    }
    return await this.nominaConceptoRepo.save(
      this.nominaConceptoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        naturaleza: dto.naturaleza.trim().toUpperCase(),
        categoria_dian: dto.categoria_dian?.trim().toUpperCase() || 'OTRO',
        modo_calculo: dto.modo_calculo?.trim().toUpperCase() || 'VALOR_FIJO',
        factor_porcentaje: dto.factor_porcentaje ?? 1,
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  // ==========================================
  // 16. TIPOS DE CONTRATO LABORAL PARAMETRIZABLES
  // ==========================================
  async listarTiposContratoNomina(empresaId?: string): Promise<any[]> {
    if (!this.nominaTipoContratoRepo) return [];
    const total = await this.nominaTipoContratoRepo.count();
    if (total === 0) {
      await this.sembrarSemillasNomina();
    }

    const qb = this.nominaTipoContratoRepo.createQueryBuilder('tc');
    if (empresaId) {
      qb.where('tc.empresa_id = :empresaId OR tc.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('tc.empresa_id IS NULL');
    }
    const items = await qb
      .orderBy('tc.es_sistema', 'DESC')
      .addOrderBy('tc.codigo', 'ASC')
      .getMany();
    const conteos = await this.consultarConteosUso('tipos-contrato-nomina', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('tipos-contrato-nomina', item, conteos);
      return { ...item, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearTipoContratoNomina(dto: CreateTipoContratoNominaDto): Promise<NominaTipoContratoConfig> {
    if (!this.nominaTipoContratoRepo) {
      throw new BadRequestException('Repositorio de tipos de contrato no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.nominaTipoContratoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de contrato con código '${codigoNorm}' ya existe.`);
    }
    return await this.nominaTipoContratoRepo.save(
      this.nominaTipoContratoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  // ==========================================
  // 17. TIPOS DE PASIVO Y OBLIGACIONES PARAMETRIZABLES
  // ==========================================
  async listarTiposPasivoObligacion(empresaId?: string): Promise<any[]> {
    if (!this.tipoPasivoRepo) return [];
    const total = await this.tipoPasivoRepo.count();
    if (total === 0) await this.sembrarSemillasPasivos();

    const qb = this.tipoPasivoRepo.createQueryBuilder('tp');
    if (empresaId) {
      qb.where('tp.empresa_id = :empresaId OR tp.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('tp.empresa_id IS NULL');
    }
    const items = await qb
      .orderBy('tp.naturaleza_modulo', 'ASC')
      .addOrderBy('tp.es_sistema', 'DESC')
      .addOrderBy('tp.codigo', 'ASC')
      .getMany();
    const conteos = await this.consultarConteosUso('tipos-pasivo-obligacion', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('tipos-pasivo-obligacion', item, conteos);
      return { ...item, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearTipoPasivoObligacion(dto: CreateTipoPasivoObligacionDto): Promise<TipoPasivoObligacion> {
    if (!this.tipoPasivoRepo) {
      throw new BadRequestException('Repositorio de tipos de pasivo no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.tipoPasivoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El tipo de pasivo '${codigoNorm}' ya existe.`);
    }
    return await this.tipoPasivoRepo.save(
      this.tipoPasivoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        naturaleza_modulo: dto.naturaleza_modulo?.trim().toUpperCase() || 'CXP',
        prefijo_documento: dto.prefijo_documento?.trim().toUpperCase() || 'CAU',
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  // ==========================================
  // 18. REGLAS DE APROBACIÓN DE COMPRAS Y PAGOS
  // ==========================================
  async listarReglasAprobacionCompra(empresaId?: string): Promise<any[]> {
    if (!this.reglaAprobacionRepo) return [];
    const total = await this.reglaAprobacionRepo.count();
    if (total === 0) await this.sembrarSemillasPasivos();

    const qb = this.reglaAprobacionRepo.createQueryBuilder('ra');
    if (empresaId) {
      qb.where('ra.empresa_id = :empresaId OR ra.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('ra.empresa_id IS NULL');
    }
    const items = await qb
      .orderBy('ra.modulo', 'ASC')
      .addOrderBy('ra.monto_desde', 'ASC')
      .getMany();
    const conteos = await this.consultarConteosUso('reglas-aprobacion-compra', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('reglas-aprobacion-compra', item, conteos);
      return { ...item, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearReglaAprobacionCompra(dto: CreateReglaAprobacionCompraDto): Promise<ReglaAprobacionCompra> {
    if (!this.reglaAprobacionRepo) {
      throw new BadRequestException('Repositorio de reglas de aprobación no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.reglaAprobacionRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`La regla de aprobación '${codigoNorm}' ya existe.`);
    }
    return await this.reglaAprobacionRepo.save(
      this.reglaAprobacionRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        modulo: dto.modulo?.trim().toUpperCase() || 'COMPRAS_OC',
        rol_aprobador_requerido: dto.rol_aprobador_requerido.trim().toUpperCase(),
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  private obtenerRepositorioCatalogo(catalogo: string, incluirGeograficos = true): Repository<any> {
    switch (catalogo.toLowerCase()) {
      case 'tipos-identificacion':
        return this.tipoIdRepo;
      case 'tipos-persona':
        return this.tipoPersonaRepo;
      case 'regimenes-fiscales':
        return this.regimenRepo;
      case 'clasificaciones-tercero':
        return this.clasificacionRepo;
      case 'tipos-comprobante':
        return this.comprobanteRepo;
      case 'metodos-pago':
        return this.metodoPagoRepo;
      case 'departamentos':
        if (!incluirGeograficos) break;
        return this.deptoRepo;
      case 'municipios':
        if (!incluirGeograficos) break;
        return this.municipioRepo;
      case 'unidades-medida':
        return this.unidadMedidaRepo;
      case 'categorias-articulos':
        return this.categoriaArticuloRepo;
      case 'bodegas':
        return this.bodegaRepo;
      case 'tipos-movimiento':
        return this.tipoMovimientoRepo;
      case 'categorias-activos':
        if (this.categoriaActivoRepo) return this.categoriaActivoRepo;
        break;
      case 'ubicaciones-activos':
        if (this.ubicacionActivoRepo) return this.ubicacionActivoRepo;
        break;
      case 'conceptos-nomina':
        if (this.nominaConceptoRepo) return this.nominaConceptoRepo;
        break;
      case 'tipos-contrato-nomina':
        if (this.nominaTipoContratoRepo) return this.nominaTipoContratoRepo;
        break;
      case 'tipos-pasivo-obligacion':
        if (this.tipoPasivoRepo) return this.tipoPasivoRepo;
        break;
      case 'reglas-aprobacion-compra':
        if (this.reglaAprobacionRepo) return this.reglaAprobacionRepo;
        break;
      case 'centros-costo':
        if (this.centroCostoRepo) return this.centroCostoRepo;
        break;
    }
    throw new BadRequestException(`Catálogo desconocido o no disponible: '${catalogo}'`);
  }

  // ==========================================
  // 19. CENTROS DE COSTOS (CRUD CON PROTECCIÓN EN_USO)
  // ==========================================
  async listarCentrosCosto(empresaId?: string): Promise<any[]> {
    if (!this.centroCostoRepo) return [];
    const total = await this.centroCostoRepo.count();
    if (total === 0) await this.sembrarSemillasCentrosCosto();

    const qb = this.centroCostoRepo.createQueryBuilder('cc');
    if (empresaId) {
      qb.where('cc.empresa_id = :empresaId OR cc.empresa_id IS NULL', { empresaId });
    } else {
      qb.where('cc.empresa_id IS NULL');
    }
    const items = await qb
      .orderBy('cc.es_sistema', 'DESC')
      .addOrderBy('cc.codigo', 'ASC')
      .getMany();
    const conteos = await this.consultarConteosUso('centros-costo', empresaId);
    return items.map((item) => {
      const conteo = this.calcularConteoEntidad('centros-costo', item, conteos);
      return { ...item, conteo_usos: conteo, en_uso: conteo > 0 };
    });
  }

  async crearCentroCosto(dto: CreateCentroCostoDto): Promise<CentroCosto> {
    if (!this.centroCostoRepo) {
      throw new BadRequestException('Repositorio de centros de costos no disponible.');
    }
    const codigoNorm = dto.codigo.trim().toUpperCase();
    const existe = await this.centroCostoRepo.findOne({
      where: { codigo: codigoNorm, empresa_id: dto.empresa_id ? dto.empresa_id : IsNull() },
    });
    if (existe) {
      throw new ConflictException(`El centro de costos '${codigoNorm}' ya existe.`);
    }
    return await this.centroCostoRepo.save(
      this.centroCostoRepo.create({
        ...dto,
        codigo: codigoNorm,
        nombre: dto.nombre.trim(),
        tipo: dto.tipo?.trim().toUpperCase() || 'OPERATIVO',
        responsable: dto.responsable?.trim() || null,
        presupuesto_mensual: Number(dto.presupuesto_mensual || 0),
        empresa_id: dto.empresa_id || null,
        activo: dto.activo ?? true,
        es_sistema: false,
      }),
    );
  }

  // ==========================================
  // INACTIVACIÓN / ANULACIÓN Y ACTIVACIÓN (SOFT-DELETE)
  // ==========================================

  async cambiarEstado(catalogo: string, id: string, activo: boolean): Promise<any> {
    const repo = this.obtenerRepositorioCatalogo(catalogo, true);

    const entidad = await repo.findOne({ where: { id } });
    if (!entidad) {
      throw new NotFoundException(`Registro no encontrado en ${catalogo}`);
    }

    // VALIDACIÓN ESTRICTA DE INTEGRIDAD REFERENCIAL:
    // Si se intenta inactivar/anular (activo === false), verificar si está asociado a registros en el sistema
    if (!activo) {
      const conteos = await this.consultarConteosUso(catalogo, entidad.empresa_id || undefined);
      const conteo = this.calcularConteoEntidad(catalogo, entidad, conteos);
      if (conteo > 0) {
        throw new BadRequestException(
          `No es posible inactivar el parámetro '${entidad.nombre}' (${entidad.codigo}): actualmente está asociado a ${conteo} registro(s) en el sistema.`
        );
      }
    }

    entidad.activo = activo;
    return await repo.save(entidad);
  }

  // ==========================================
  // EDICIÓN DE PARÁMETROS MAESTROS
  // ==========================================

  async actualizarParametro(catalogo: string, id: string, dto: UpdateParametroDto): Promise<any> {
    const repo = this.obtenerRepositorioCatalogo(catalogo, false);

    const entidad = await repo.findOne({ where: { id } });
    if (!entidad) {
      throw new NotFoundException(`Registro no encontrado en ${catalogo}`);
    }

    // Si se intenta modificar el código y ya está en uso, bloquear la mutación del código
    if (dto.codigo && dto.codigo.trim().toUpperCase() !== entidad.codigo.toUpperCase()) {
      const nuevoCodigo = dto.codigo.trim().toUpperCase();
      const conteos = await this.consultarConteosUso(catalogo, entidad.empresa_id || undefined);
      const conteo = this.calcularConteoEntidad(catalogo, entidad, conteos);
      if (conteo > 0) {
        throw new BadRequestException(
          `No es posible cambiar el código '${entidad.codigo}' a '${dto.codigo}' porque está asociado a ${conteo} registro(s) en el sistema. Puede modificar su denominación o atributos.`
        );
      }
      const duplicado = await repo.findOne({
        where: {
          codigo: nuevoCodigo,
          empresa_id: entidad.empresa_id ? entidad.empresa_id : IsNull(),
        },
      });
      if (duplicado && duplicado.id !== entidad.id) {
        throw new ConflictException(`Ya existe otro registro en '${catalogo}' con código '${nuevoCodigo}'.`);
      }
      entidad.codigo = nuevoCodigo;
    }

    if (dto.nombre && dto.nombre.trim().length > 0) {
      entidad.nombre = dto.nombre.trim();
    }
    if (dto.codigo_dian !== undefined) {
      entidad.codigo_dian = dto.codigo_dian;
    }
    if (dto.aplica_digito_verificacion !== undefined) {
      entidad.aplica_digito_verificacion = dto.aplica_digito_verificacion;
    }
    if (dto.exige_razon_social !== undefined) {
      entidad.exige_razon_social = dto.exige_razon_social;
    }
    if (dto.codigo_responsabilidad_dian !== undefined) {
      entidad.codigo_responsabilidad_dian = dto.codigo_responsabilidad_dian;
    }
    if (dto.aplica_iva !== undefined) {
      entidad.aplica_iva = dto.aplica_iva;
    }
    if (dto.color_badge !== undefined) {
      entidad.color_badge = dto.color_badge;
    }
    if (dto.prefijo !== undefined) {
      entidad.prefijo = dto.prefijo;
    }
    if (dto.exige_referencia !== undefined) {
      entidad.exige_referencia = dto.exige_referencia;
    }
    if (dto.cuenta_inventario !== undefined) {
      entidad.cuenta_inventario = dto.cuenta_inventario;
    }
    if (dto.cuenta_costo_venta !== undefined) {
      entidad.cuenta_costo_venta = dto.cuenta_costo_venta;
    }
    if (dto.cuenta_gasto !== undefined) {
      entidad.cuenta_gasto = dto.cuenta_gasto;
    }
    if (dto.responsable !== undefined) {
      entidad.responsable = dto.responsable;
    }
    if (dto.direccion !== undefined) {
      entidad.direccion = dto.direccion;
    }
    if (dto.naturaleza !== undefined) {
      entidad.naturaleza = dto.naturaleza;
    }
    if (dto.afecta_costo_promedio !== undefined) {
      entidad.afecta_costo_promedio = dto.afecta_costo_promedio;
    }
    if (dto.vida_util_sugerida_meses !== undefined) {
      entidad.vida_util_sugerida_meses = dto.vida_util_sugerida_meses ?? null;
    }

    const camposNominaDirectos = [
      'categoria_dian',
      'modo_calculo',
      'factor_porcentaje',
      'es_constitutivo_salario',
      'afecta_ibc',
      'afecta_retefuente',
      'afecta_prestaciones',
      'cuenta_puc_codigo',
      'aplica_auxilio_transporte',
      'aplica_prestaciones_sociales',
      'aplica_vacaciones',
      'cotiza_salud_empleado',
      'cotiza_pension_empleado',
      'cotiza_pension_empleador',
      'cotiza_parafiscales',
      'cotiza_arl',
      'porcentaje_salud_empleador',
      'factor_ibc_porcentaje',
      'salario_minimo_smmlv',
      'es_salario_integral_defecto',
      'requiere_fecha_fin',
      'naturaleza_modulo',
      'cuenta_pasivo_codigo',
      'cuenta_gasto_o_interes_codigo',
      'cuenta_puente_codigo',
      'prefijo_documento',
      'requiere_documento_soporte',
      'modulo',
      'monto_desde',
      'monto_hasta',
      'rol_aprobador_requerido',
      'requiere_doble_aprobacion',
      'tipo',
      'presupuesto_mensual',
    ] as const;

    for (const campo of camposNominaDirectos) {
      if ((dto as any)[campo] !== undefined) {
        (entidad as any)[campo] = (dto as any)[campo];
      }
    }

    const guardado = await repo.save(entidad);

    // Sincronizar etiqueta denormalizada en ActivoFijo cuando se actualiza la ubicación física
    if (
      catalogo.toLowerCase() === 'ubicaciones-activos' &&
      this.dataSource &&
      typeof this.dataSource.getRepository === 'function'
    ) {
      await this.dataSource
        .getRepository(ActivoFijo)
        .update({ ubicacion_id: guardado.id }, { ubicacion_fisica: guardado.nombre })
        .catch(() => null);
    }

    return guardado;
  }

  // ==========================================
  // ELIMINACIÓN FÍSICA DE REGISTROS PERSONALIZADOS NO ASOCIADOS
  // ==========================================

  async eliminarParametro(catalogo: string, id: string): Promise<{ mensaje: string }> {
    const repo = this.obtenerRepositorioCatalogo(catalogo, false);
    const entidad = await repo.findOne({ where: { id } });
    if (!entidad) {
      throw new NotFoundException(`Registro no encontrado en ${catalogo}`);
    }
    if (entidad.es_sistema) {
      throw new BadRequestException(
        `El parámetro oficial '${entidad.nombre}' (${entidad.codigo}) es del sistema y no puede eliminarse; puede inactivarlo/anularlo si no tiene usos asociados.`,
      );
    }
    const conteos = await this.consultarConteosUso(catalogo, entidad.empresa_id || undefined);
    const conteo = this.calcularConteoEntidad(catalogo, entidad, conteos);
    if (conteo > 0) {
      throw new BadRequestException(
        `No es posible eliminar el parámetro '${entidad.nombre}' (${entidad.codigo}): actualmente está asociado a ${conteo} registro(s) en el sistema.`,
      );
    }
    await repo.remove(entidad);
    return { mensaje: `Parámetro '${entidad.nombre}' eliminado correctamente.` };
  }
}
