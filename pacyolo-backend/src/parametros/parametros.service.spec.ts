import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ParametrosService } from './parametros.service.js';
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
import { NominaConcepto } from './entities/nomina-concepto.entity.js';
import { NominaTipoContratoConfig } from './entities/nomina-tipo-contrato-config.entity.js';
import { TipoPasivoObligacion } from './entities/tipo-pasivo-obligacion.entity.js';
import { ReglaAprobacionCompra } from './entities/regla-aprobacion-compra.entity.js';

describe('ParametrosService', () => {
  let service: ParametrosService;
  let mockRepo: any;

  beforeEach(async () => {
    mockRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation((dto) => dto),
      save: vi.fn().mockImplementation(async (entity) => ({ id: 'mock-uuid', ...entity })),
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        addOrderBy: vi.fn().mockReturnThis(),
        take: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ParametrosService,
        { provide: getRepositoryToken(TipoIdentificacion), useValue: mockRepo },
        { provide: getRepositoryToken(TipoPersona), useValue: mockRepo },
        { provide: getRepositoryToken(RegimenFiscal), useValue: mockRepo },
        { provide: getRepositoryToken(ClasificacionTercero), useValue: mockRepo },
        { provide: getRepositoryToken(TipoComprobanteConfig), useValue: mockRepo },
        { provide: getRepositoryToken(MetodoPago), useValue: mockRepo },
        { provide: getRepositoryToken(Departamento), useValue: mockRepo },
        { provide: getRepositoryToken(Municipio), useValue: mockRepo },
        { provide: getRepositoryToken(UnidadMedida), useValue: mockRepo },
        { provide: getRepositoryToken(CategoriaArticulo), useValue: mockRepo },
        { provide: getRepositoryToken(Bodega), useValue: mockRepo },
        { provide: getRepositoryToken(TipoMovimiento), useValue: mockRepo },
        { provide: getRepositoryToken(CategoriaActivoFijo), useValue: mockRepo },
        { provide: getRepositoryToken(UbicacionActivoFijo), useValue: mockRepo },
        { provide: getRepositoryToken(NominaConcepto), useValue: mockRepo },
        { provide: getRepositoryToken(NominaTipoContratoConfig), useValue: mockRepo },
        { provide: getRepositoryToken(TipoPasivoObligacion), useValue: mockRepo },
        { provide: getRepositoryToken(ReglaAprobacionCompra), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<ParametrosService>(ParametrosService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  it('debe sembrar semillas globales si no existen', async () => {
    await service.sembrarSemillasGlobales();
    expect(mockRepo.save).toHaveBeenCalled();
  });

  it('debe crear un nuevo tipo de identificación personalizado', async () => {
    const res = await service.crearTipoIdentificacion({
      codigo: 'PPT',
      nombre: 'Permiso Especial',
      aplica_digito_verificacion: false,
    });
    expect(res).toBeDefined();
    expect(res.codigo).toBe('PPT');
  });

  it('debe listar tipos de comprobante combinando defaults globales y de empresa', async () => {
    const res = await service.listarTiposComprobante('empresa-123');
    expect(res).toEqual([]);
    expect(mockRepo.createQueryBuilder).toHaveBeenCalled();
  });

  it('debe activar o inactivar un parámetro existente si no está en uso', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'mock-id', codigo: 'CC', nombre: 'Cédula', activo: true });
    const res = await service.cambiarEstado('tipos-identificacion', 'mock-id', false);
    expect(res.activo).toBe(false);
  });

  it('debe rechazar la inactivación con BadRequestException si el parámetro está en uso', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'mock-id', codigo: 'NIT', nombre: 'NIT', activo: true });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['NIT', 5]]));

    await expect(service.cambiarEstado('tipos-identificacion', 'mock-id', false)).rejects.toThrow(
      'No es posible inactivar el parámetro'
    );
  });

  it('debe actualizar los atributos de un parámetro', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'mock-id', codigo: 'CC', nombre: 'Cédula', activo: true });
    const res = await service.actualizarParametro('tipos-identificacion', 'mock-id', {
      nombre: 'Cédula de Ciudadanía Colombiana',
      codigo_dian: '13',
    });
    expect(res).toBeDefined();
    expect(res.nombre).toBe('Cédula de Ciudadanía Colombiana');
  });

  it('debe rechazar modificar el código si el parámetro está en uso', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'mock-id', codigo: 'NIT', nombre: 'NIT', activo: true });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['NIT', 10]]));

    await expect(
      service.actualizarParametro('tipos-identificacion', 'mock-id', {
        codigo: 'NIT_NUEVO',
      })
    ).rejects.toThrow('No es posible cambiar el código');
  });

  it('debe listar departamentos oficiales DANE', async () => {
    const res = await service.listarDepartamentos();
    expect(res).toEqual([]);
    expect(mockRepo.find).toHaveBeenCalled();
  });

  it('debe buscar municipios oficiales DANE por término o departamento', async () => {
    const res = await service.buscarMunicipios('Bogotá', '11');
    expect(res).toEqual([]);
    expect(mockRepo.createQueryBuilder).toHaveBeenCalled();
  });

  it('debe crear y listar unidades de medida oficiales DIAN/ISO', async () => {
    const creado = await service.crearUnidadMedida({ codigo: 'UND', nombre: 'Unidad', codigo_dian: '94' });
    expect(creado).toBeDefined();
    expect(creado.codigo).toBe('UND');

    const lista = await service.listarUnidadesMedida('emp-1');
    expect(lista).toBeDefined();
  });

  it('debe crear y listar categorías de artículos con cuentas NIIF', async () => {
    const creado = await service.crearCategoriaArticulo({
      codigo: 'MERCANCIA',
      nombre: 'Mercancía Venta',
      cuenta_inventario: '143505',
    });
    expect(creado).toBeDefined();
    expect(creado.codigo).toBe('MERCANCIA');

    const lista = await service.listarCategoriasArticulos('emp-1');
    expect(lista).toBeDefined();
  });

  it('debe crear y listar bodegas de almacenamiento', async () => {
    const creado = await service.crearBodega({ codigo: 'BOD-01', nombre: 'Bodega Principal' });
    expect(creado).toBeDefined();
    expect(creado.codigo).toBe('BOD-01');

    const lista = await service.listarBodegas('emp-1');
    expect(lista).toBeDefined();
  });

  it('debe crear y listar tipos de movimientos de inventario', async () => {
    const creado = await service.crearTipoMovimiento({ codigo: 'ENT_COMPRA', nombre: 'Entrada Compra', naturaleza: 'ENTRADA' });
    expect(creado).toBeDefined();
    expect(creado.codigo).toBe('ENT_COMPRA');

    const lista = await service.listarTiposMovimiento('emp-1');
    expect(lista).toBeDefined();
  });

  it('debe crear, editar, bloquear anulación si está asociado y eliminar si es personalizado libre en activos fijos', async () => {
    mockRepo.count = vi.fn().mockResolvedValue(1);
    mockRepo.remove = vi.fn().mockResolvedValue({});

    const cat = await service.crearCategoriaActivo({
      empresa_id: 'emp-1',
      codigo: 'EQUIPO_LAB',
      nombre: 'Equipos de Laboratorio',
      vida_util_sugerida_meses: 84,
    });
    expect(cat.codigo).toBe('EQUIPO_LAB');

    const ubi = await service.crearUbicacionActivo({
      empresa_id: 'emp-1',
      codigo: 'LAB-SUR',
      nombre: 'Laboratorio Sede Sur',
      responsable: 'Jefe Laboratorio',
    });
    expect(ubi.codigo).toBe('LAB-SUR');

    // Simular categoría asociada a 2 activos: debe bloquear anulación y cambio de código
    mockRepo.findOne.mockResolvedValueOnce({
      id: 'cat-1',
      empresa_id: 'emp-1',
      codigo: 'EQUIPO_LAB',
      nombre: 'Equipos de Laboratorio',
      activo: true,
      es_sistema: false,
    });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['cat-1', 2]]));
    await expect(service.cambiarEstado('categorias-activos', 'cat-1', false)).rejects.toThrow(
      'No es posible inactivar el parámetro',
    );

    mockRepo.findOne.mockResolvedValueOnce({
      id: 'ubi-1',
      empresa_id: 'emp-1',
      codigo: 'LAB-SUR',
      nombre: 'Laboratorio Sede Sur',
      activo: true,
      es_sistema: false,
    });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['ubi-1', 1]]));
    await expect(service.eliminarParametro('ubicaciones-activos', 'ubi-1')).rejects.toThrow(
      'No es posible eliminar el parámetro',
    );

    // Si no está asociado y no es del sistema, permite eliminar
    mockRepo.findOne.mockResolvedValueOnce({
      id: 'ubi-2',
      empresa_id: 'emp-1',
      codigo: 'LAB-TEMP',
      nombre: 'Laboratorio Temporal',
      activo: true,
      es_sistema: false,
    });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map());
    const elim = await service.eliminarParametro('ubicaciones-activos', 'ubi-2');
    expect(elim.mensaje).toContain('eliminado correctamente');
  });

  it('debe crear, editar y proteger conceptos de nómina y tipos de contrato parametrizables', async () => {
    const concepto = await service.crearConceptoNomina({
      empresa_id: 'emp-1',
      codigo: 'BONO_METAS',
      nombre: 'Bonificación por Metas',
      naturaleza: 'DEVENGO',
      categoria_dian: 'BONIFICACION',
      modo_calculo: 'VALOR_FIJO',
      factor_porcentaje: 1,
      es_constitutivo_salario: false,
      afecta_ibc: false,
    });
    expect(concepto.codigo).toBe('BONO_METAS');
    expect(concepto.es_constitutivo_salario).toBe(false);

    const tipoContrato = await service.crearTipoContratoNomina({
      empresa_id: 'emp-1',
      codigo: 'MEDIO_TIEMPO',
      nombre: 'Contrato Medio Tiempo',
      codigo_dian: '1',
      salario_minimo_smmlv: 0.5,
      requiere_fecha_fin: true,
    });
    expect(tipoContrato.codigo).toBe('MEDIO_TIEMPO');

    mockRepo.findOne.mockResolvedValueOnce({
      id: 'con-1',
      empresa_id: 'emp-1',
      codigo: 'BONO_METAS',
      nombre: 'Bonificación por Metas',
      activo: true,
      es_sistema: false,
    });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['con-1', 3]]));
    await expect(service.cambiarEstado('conceptos-nomina', 'con-1', false)).rejects.toThrow(
      'No es posible inactivar el parámetro',
    );
  });

  it('debe crear y proteger referencialmente tipos-pasivo-obligacion y reglas-aprobacion-compra (18.2)', async () => {
    const tipoPasivo = await service.crearTipoPasivoObligacion({
      empresa_id: 'emp-1',
      codigo: 'FACTORING_BANCO',
      nombre: 'Factoring Confirming Bancario',
      naturaleza_modulo: 'FINANCIERO',
      cuenta_pasivo_codigo: '210595',
      prefijo_documento: 'FAC',
    });
    expect(tipoPasivo.codigo).toBe('FACTORING_BANCO');

    const regla = await service.crearReglaAprobacionCompra({
      empresa_id: 'emp-1',
      codigo: 'OC_MEDIANA',
      nombre: 'OC Mediana',
      modulo: 'COMPRAS_OC',
      monto_desde: 1000000,
      monto_hasta: 10000000,
      rol_aprobador_requerido: 'CONTADOR_LIDER',
      requiere_doble_aprobacion: true,
    });
    expect(regla.codigo).toBe('OC_MEDIANA');

    mockRepo.findOne.mockResolvedValueOnce({
      id: 'tp-1',
      empresa_id: 'emp-1',
      codigo: 'FACTORING_BANCO',
      nombre: 'Factoring Confirming Bancario',
      activo: true,
      es_sistema: false,
    });
    vi.spyOn(service, 'consultarConteosUso').mockResolvedValueOnce(new Map([['tp-1', 4]]));
    await expect(service.eliminarParametro('tipos-pasivo-obligacion', 'tp-1')).rejects.toThrow(
      /está asociado a 4 registro/,
    );
  });
});
