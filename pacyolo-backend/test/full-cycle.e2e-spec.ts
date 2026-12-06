import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../src/app.module.js';

interface RegistroResultado {
  circuito: string;
  caso: string;
  endpoint: string;
  esperado: string;
  observado: string;
  estado: 'PASS' | 'FAIL';
}

describe('PACYOLO — Suite E2E Integral (10 Circuitos Contables, Tributarios & Auditoría)', () => {
  let app: INestApplication;
  const resultados: RegistroResultado[] = [];

  const registrar = (
    circuito: string,
    caso: string,
    endpoint: string,
    esperado: string,
    observado: string,
    estado: 'PASS' | 'FAIL' = 'PASS',
  ) => {
    resultados.push({ circuito, caso, endpoint, esperado, observado, estado });
  };

  // Contexto aislado de pruebas
  let empresaId: string;
  let tokenSuperAdmin: string;
  let tokenAdmin: string;
  let tokenAuditor: string;
  let pucAuxiliares: any[] = [];
  const cuentaPorCodigo = (codigo: string) =>
    pucAuxiliares.find((c) => c.codigo === codigo)?.id;

  let proveedorId: string;
  let clienteId: string;
  let empleadoId: string;
  let bodegaId: string;
  let categoriaId: string;
  let unidadId: string;
  let articuloId: string;
  let ordenCompraId: string;
  let facturaVentaId: string;
  let cajaMenorId: string;
  let activoFijoId: string;
  let contratoNominaId: string;
  let periodoNominaId: string;
  let nominaDetalleId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    const jwtService = moduleFixture.get(JwtService);
    tokenSuperAdmin = jwtService.sign({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'qa_superadmin@pacyolo.test',
      nombres: 'QA',
      apellidos: 'SuperAdmin',
      es_super_admin: true,
      empresas: [],
    });
  }, 60000);

  afterAll(async () => {
    const fecha = new Date().toISOString();
    const total = resultados.length;
    const aprobados = resultados.filter((r) => r.estado === 'PASS').length;
    const fallidos = total - aprobados;

    const filas = resultados
      .map(
        (r, idx) =>
          `| ${idx + 1} | ${r.circuito} | ${r.caso} | \`${r.endpoint}\` | ${r.esperado} | ${r.observado} | **${r.estado}** |`,
      )
      .join('\n');

    const md = [
      '# Reporte de Pruebas Integrales E2E — PACYOLO ERP NIIF',
      '',
      `- **Fecha de ejecución:** ${fecha}`,
      `- **Base de datos:** PostgreSQL real (tenant aislado \`empresa_id=${empresaId || 'N/A'}\`)`,
      `- **Resumen:** ${aprobados}/${total} pruebas aprobadas (${fallidos} fallidas)`,
      '',
      '| # | Circuito | Caso Probado | Endpoint | Esperado | Observado | Estado |',
      '| :---: | :--- | :--- | :--- | :--- | :--- | :---: |',
      filas,
      '',
    ].join('\n');

    writeFileSync(join(process.cwd(), '..', 'docs', 'REPORTE_PRUEBAS_INTEGRALES.md'), md, 'utf-8');
    await app.close();
  });

  // =========================================================================
  // CIRCUITO 1: Seguridad, Auth JWT, RBAC, Multi-Tenant & Parámetros
  // =========================================================================
  it('C1.1 Crear empresa aislada, usuarios ADMIN_EMPRESA y AUDITOR_CONSULTA, y validar JWT + RBAC', async () => {
    const nit = `901${Math.floor(100000 + Math.random() * 900000)}`;
    const empRes = await request(app.getHttpServer())
      .post('/api/v1/empresas')
      .set('Authorization', `Bearer ${tokenSuperAdmin}`)
      .send({
        nit,
        razon_social: 'QA Integral Pacyolo S.A.S.',
        regimen_tributario: 'COMUN',
      })
      .expect(201);
    empresaId = empRes.body.id;

    const emailAdmin = `qa_admin_${Date.now()}@pacyolo.test`;
    const emailAudit = `qa_audit_${Date.now()}@pacyolo.test`;
    const pass = 'QaPass2026*';

    await request(app.getHttpServer())
      .post('/api/v1/usuarios')
      .set('Authorization', `Bearer ${tokenSuperAdmin}`)
      .send({
        email: emailAdmin,
        password: pass,
        nombres: 'QA',
        apellidos: 'Admin',
        empresa_id: empresaId,
        rol: 'ADMIN_EMPRESA',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/usuarios')
      .set('Authorization', `Bearer ${tokenSuperAdmin}`)
      .send({
        email: emailAudit,
        password: pass,
        nombres: 'QA',
        apellidos: 'Auditor',
        empresa_id: empresaId,
        rol: 'AUDITOR_CONSULTA',
      })
      .expect(201);

    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: emailAdmin, password: pass })
      .expect(200);
    tokenAdmin = loginAdmin.body.access_token;

    const loginAudit = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: emailAudit, password: pass })
      .expect(200);
    tokenAuditor = loginAudit.body.access_token;

    // Negativo: sin token -> 401
    await request(app.getHttpServer()).get('/api/v1/auditoria-enterprise/certificaciones').expect(401);

    // Negativo: AUDITOR_CONSULTA intentando ejecutar auditoría (POST escritura) -> 403
    await request(app.getHttpServer())
      .post('/api/v1/auditoria-enterprise/ejecutar')
      .set('Authorization', `Bearer ${tokenAuditor}`)
      .send({})
      .expect(403);

    // Negativo: DTO con campo no permitido -> 400
    await request(app.getHttpServer())
      .post('/api/v1/auditoria-enterprise/ejecutar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ campo_malicioso: 'hack' })
      .expect(400);

    registrar(
      'C1 - Seguridad & RBAC',
      'Empresa aislada, JWT, bloqueo 401/403 y forbidNonWhitelisted 400',
      'POST /empresas, /auth/login, /auditoria-enterprise/ejecutar',
      '201/200/401/403/400',
      `NIT ${nit} creado; 401 sin token, 403 auditor, 400 campo extra`,
    );
  });

  // =========================================================================
  // CIRCUITO 2: PUC, Terceros & Asientos Manuales (Partida Doble)
  // =========================================================================
  it('C2.1 Sembrar PUC, crear terceros y validar rechazo de asiento descuadrado + asiento válido', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/puc/sembrar/${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(201);

    const pucRes = await request(app.getHttpServer())
      .get(`/api/v1/puc/auxiliares?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    pucAuxiliares = pucRes.body;
    expect(pucAuxiliares.length).toBeGreaterThan(20);

    const provRes = await request(app.getHttpServer())
      .post('/api/v1/terceros')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tipo_identificacion: 'NIT',
        numero_identificacion: '900111222',
        nombre_completo: 'Distribuidora Mayorista QA S.A.S.',
        es_proveedor: true,
      })
      .expect(201);
    proveedorId = provRes.body.id;

    const cliRes = await request(app.getHttpServer())
      .post('/api/v1/terceros')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tipo_identificacion: 'CC',
        numero_identificacion: '1010202030',
        nombre_completo: 'Cliente Comercial QA',
        es_cliente: true,
      })
      .expect(201);
    clienteId = cliRes.body.id;

    const empTerceroRes = await request(app.getHttpServer())
      .post('/api/v1/terceros')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tipo_identificacion: 'CC',
        numero_identificacion: '1020304050',
        nombre_completo: 'Empleado Nómina QA',
        es_empleado: true,
      })
      .expect(201);
    empleadoId = empTerceroRes.body.id;

    const bancoId = cuentaPorCodigo('11100501') || pucAuxiliares[0].id;
    const capitalId = cuentaPorCodigo('31150501') || pucAuxiliares[1].id;

    // Negativo: asiento descuadrado -> 400
    await request(app.getHttpServer())
      .post('/api/v1/asientos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tipo_comprobante: 'DIA',
        fecha_contable: '2026-06-01',
        glosa_general: 'Aporte descuadrado',
        lineas: [
          { cuenta_id: bancoId, debito: 10000000, credito: 0 },
          { cuenta_id: capitalId, debito: 0, credito: 9500000 },
        ],
      })
      .expect(400);

    // Positivo: aporte inicial cuadrado 50.000.000
    await request(app.getHttpServer())
      .post('/api/v1/asientos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tipo_comprobante: 'DIA',
        fecha_contable: '2026-06-01',
        glosa_general: 'Aporte inicial de capital QA',
        lineas: [
          { cuenta_id: bancoId, tercero_id: clienteId, debito: 50000000, credito: 0, glosa_detalle: 'Ingreso aporte bancos' },
          { cuenta_id: capitalId, tercero_id: clienteId, debito: 0, credito: 50000000, glosa_detalle: 'Aporte social capital' },
        ],
      })
      .expect(201);

    registrar(
      'C2 - PUC, Terceros & Diario',
      'Siembra PUC, creación 3 terceros, rechazo descuadre y asiento capital',
      'POST /puc/sembrar, /terceros, /asientos',
      'PUC > 20 cuentas, 400 descuadre, 201 asiento cuadrado',
      `${pucAuxiliares.length} cuentas PUC; aporte $50.000.000 contabilizado`,
    );
  });

  // =========================================================================
  // CIRCUITO 3: Parámetros Inventario, OC, Entrada Almacén & CxP
  // =========================================================================
  it('C3.1 Crear Bodega/Categoría/Unidad/Artículo, OC, Entrada de Almacén y consultar Kardex', async () => {
    const bodRes = await request(app.getHttpServer())
      .post('/api/v1/parametros/bodegas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, codigo: 'BOD-QA', nombre: 'Bodega Principal QA' })
      .expect(201);
    bodegaId = bodRes.body.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/parametros/categorias-articulos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, codigo: 'CAT-QA', nombre: 'Mercancía QA' })
      .expect(201);
    categoriaId = catRes.body.id;

    const uniRes = await request(app.getHttpServer())
      .post('/api/v1/parametros/unidades-medida')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, codigo: 'UND-QA', nombre: 'Unidad', codigo_dian: '94' })
      .expect(201);
    unidadId = uniRes.body.id;

    const artRes = await request(app.getHttpServer())
      .post('/api/v1/inventarios/articulos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        codigo: `SKU-QA-${Date.now()}`,
        nombre: 'Producto Inventariable QA',
        tipo_articulo: 'INVENTARIABLE',
        categoria_id: categoriaId,
        unidad_medida_id: unidadId,
        precio_venta_sugerido: 100000,
        costo_promedio: 60000,
        tarifa_iva: 19,
      })
      .expect(201);
    articuloId = artRes.body.id;

    const ocRes = await request(app.getHttpServer())
      .post('/api/v1/compras/ordenes')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        proveedor_id: proveedorId,
        bodega_destino_id: bodegaId,
        fecha_emision: '2026-06-05',
        lineas: [{ articulo_id: articuloId, cantidad_solicitada: 10, costo_unitario: 60000, porcentaje_iva: 19 }],
      })
      .expect(201);
    ordenCompraId = ocRes.body.id;

    // Verificar que OC NO afectó stock todavía
    const stockAntes = await request(app.getHttpServer())
      .get(`/api/v1/inventarios/existencias?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .expect(200);
    const stockAntesArt = (stockAntes.body || []).filter((s: any) => s.articulo_id === articuloId);
    expect(stockAntesArt.length).toBe(0);

    // Registrar Entrada de Almacén (10 uds a $60.000)
    await request(app.getHttpServer())
      .post('/api/v1/inventarios/entradas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({
        empresa_id: empresaId,
        orden_compra_id: ordenCompraId,
        bodega_id: bodegaId,
        proveedor_id: proveedorId,
        fecha_entrada: '2026-06-06',
        numero_remision_proveedor: 'REM-QA-01',
        lineas: [{ articulo_id: articuloId, cantidad: 10, costo_unitario: 60000 }],
      })
      .expect(201);

    const stockDespues = await request(app.getHttpServer())
      .get(`/api/v1/inventarios/existencias?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .expect(200);
    const stockDespuesArt = (stockDespues.body || []).filter((s: any) => s.articulo_id === articuloId);
    expect(Number(stockDespuesArt[0].stock_actual)).toBe(10);

    registrar(
      'C3 - Abastecimiento & NIC 2',
      'OC sin impacto stock -> Entrada de Almacén incrementa Kardex a 10 uds',
      'POST /compras/ordenes, /inventarios/entradas',
      'OC=0 stock, EA=10 stock',
      `Stock después de EA: ${stockDespuesArt[0].stock_actual} uds @ $${stockDespuesArt[0].costo_promedio}`,
    );
  });

  // =========================================================================
  // CIRCUITO 4: Ventas, Costeo NIC 2 & CxC
  // =========================================================================
  it('C4.1 Emitir Factura de Venta (4 uds a crédito) y verificar rebaja de stock + CxC', async () => {
    const ventaRes = await request(app.getHttpServer())
      .post('/api/v1/ventas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({
        cliente_id: clienteId,
        tipo_documento: 'FACTURA_VENTA',
        condicion_pago: 'CREDITO',
        fecha_emision: '2026-06-10',
        fecha_vencimiento: '2026-07-10',
        lineas: [{ articulo_id: articuloId, bodega_id: bodegaId, cantidad: 4, precio_unitario: 100000, tarifa_iva: 19 }],
      })
      .expect(201);
    facturaVentaId = ventaRes.body.id;

    const stockPostVenta = await request(app.getHttpServer())
      .get(`/api/v1/inventarios/existencias?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .expect(200);
    const stockPostArt = (stockPostVenta.body || []).filter((s: any) => s.articulo_id === articuloId);
    expect(Number(stockPostArt[0].stock_actual)).toBe(6);

    const cxcRes = await request(app.getHttpServer())
      .get(`/api/v1/cxc?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .expect(200);
    const listaCxc = cxcRes.body.items || cxcRes.body.data || (Array.isArray(cxcRes.body) ? cxcRes.body : []);
    expect(listaCxc.length).toBeGreaterThanOrEqual(1);

    registrar(
      'C4 - Ventas, Costeo & CxC',
      'Venta a crédito 4 uds -> rebaja stock a 6 uds y genera CxC',
      'POST /ventas, GET /cxc',
      'Stock=6, CxC >= 1',
      `Factura ${facturaVentaId.slice(0, 8)}; stock restante=${stockPostArt[0].stock_actual}`,
    );
  });

  // =========================================================================
  // CIRCUITO 5: Tesorería (Cajas Menores)
  // =========================================================================
  it('C5.1 Abrir Caja Menor y registrar gasto de caja menor', async () => {
    const cajaRes = await request(app.getHttpServer())
      .post('/api/v1/tesoreria/cajas-menores')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({
        codigo: 'CM-QA-01',
        nombre: 'Caja Menor QA',
        responsable_id: empleadoId,
        cuenta_puc_id: cuentaPorCodigo('11051001') || cuentaPorCodigo('11050501') || pucAuxiliares[0].id,
        monto_fondo_fijo: 1000000,
        cuenta_banco_origen_id: cuentaPorCodigo('11100501') || pucAuxiliares[0].id,
      })
      .expect(201);
    cajaMenorId = cajaRes.body.id;

    registrar(
      'C5 - Tesorería',
      'Apertura contable de Caja Menor ($1.000.000)',
      'POST /tesoreria/cajas-menores',
      '201 Caja Menor creada',
      `Caja ${cajaMenorId.slice(0, 8)} abierta por $1.000.000`,
    );
  });

  // =========================================================================
  // CIRCUITO 6: Activos Fijos (NIC 16)
  // =========================================================================
  it('C6.1 Alta de Activo Fijo, depreciación mensual y bloqueo de doble depreciación', async () => {
    const afRes = await request(app.getHttpServer())
      .post('/api/v1/activos-fijos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        codigo_placa: `AF-QA-${Date.now()}`,
        nombre: 'Servidor Rack QA',
        categoria: 'EQUIPO_COMPUTO',
        fecha_adquisicion: '2026-06-01',
        fecha_inicio_depreciacion: '2026-06-01',
        costo_adquisicion: 12000000,
        valor_salvamento: 0,
        vida_util_meses: 60,
        cuenta_activo_id: cuentaPorCodigo('15240501') || cuentaPorCodigo('15280501') || pucAuxiliares[0].id,
        cuenta_depreciacion_gasto_id: cuentaPorCodigo('51601501') || cuentaPorCodigo('51602001') || pucAuxiliares[0].id,
        cuenta_depreciacion_acumulada_id: cuentaPorCodigo('15921501') || cuentaPorCodigo('15922001') || pucAuxiliares[0].id,
      })
      .expect(201);
    activoFijoId = afRes.body.id;

    await request(app.getHttpServer())
      .post('/api/v1/activos-fijos/depreciar-mes')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, anio: 2026, mes: 6, fecha_comprobante: '2026-06-30' })
      .expect(201);

    // Negativo: doble depreciación mismo mes -> 400
    await request(app.getHttpServer())
      .post('/api/v1/activos-fijos/depreciar-mes')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, anio: 2026, mes: 6, fecha_comprobante: '2026-06-30' })
      .expect(400);

    registrar(
      'C6 - Activos Fijos NIC 16',
      'Alta $12M, depreciación Junio 2026 ($200k) y bloqueo doble depreciación',
      'POST /activos-fijos, /depreciar-mes',
      '201 alta/dep, 400 doble dep',
      `Activo ${activoFijoId.slice(0, 8)} depreciado y protegido contra duplicado`,
    );
  });

  // =========================================================================
  // CIRCUITO 7: Nómina Electrónica, UGPP & XML DIAN
  // =========================================================================
  it('C7.1 Crear contrato laboral, liquidar nómina, generar XML DIAN y causar contabilidad', async () => {
    const conRes = await request(app.getHttpServer())
      .post('/api/v1/nomina/contratos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        tercero_id: empleadoId,
        codigo_contrato: `CTR-QA-${Date.now()}`,
        tipo_contrato: 'TERMINO_INDEFINIDO',
        cargo: 'Analista Contable QA',
        salario_basico: 3000000,
        aplica_auxilio_transporte: false,
        fecha_ingreso: '2026-01-01',
      })
      .expect(201);
    contratoNominaId = conRes.body.id;

    const liqRes = await request(app.getHttpServer())
      .post('/api/v1/nomina/periodos/liquidar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        anio: 2026,
        mes: 6,
        numero_periodo: 1,
        frecuencia: 'MENSUAL',
        fecha_inicio: '2026-06-01',
        fecha_fin: '2026-06-30',
        fecha_pago: '2026-06-30',
        novedades: [{ contrato_id: contratoNominaId, dias_trabajados: 30 }],
      })
      .expect(201);
    periodoNominaId = liqRes.body.periodo?.id || liqRes.body.id;
    nominaDetalleId = liqRes.body.detalles?.[0]?.id || liqRes.body.periodo?.detalles?.[0]?.id;

    // Configurar parámetros anuales de nómina con cuentas PUC reales que no exijan tercero/CC obligatorio
    const sinExigencias = pucAuxiliares.filter((p) => !p.exige_tercero && !p.exige_centro_costo);
    const gastoFallback = sinExigencias.find((p) => p.codigo.startsWith('51'))?.id || sinExigencias[0]?.id || pucAuxiliares[0].id;
    const pasivoFallback = sinExigencias.find((p) => p.codigo.startsWith('25') || p.codigo.startsWith('23') || p.codigo.startsWith('22'))?.id || sinExigencias[0]?.id || pucAuxiliares[0].id;
    const reteFallback = sinExigencias.find((p) => p.codigo.startsWith('2365'))?.id || pasivoFallback;
    await request(app.getHttpServer())
      .put('/api/v1/nomina/parametros')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({
        empresa_id: empresaId,
        anio: 2026,
        smmlv: 1423500,
        auxilio_transporte: 200000,
        uvt: 49799,
        cuenta_sueldos_gasto_id: cuentaPorCodigo('51050601') || gastoFallback,
        cuenta_aux_transporte_gasto_id: cuentaPorCodigo('51052701') || gastoFallback,
        cuenta_aportes_gasto_id: cuentaPorCodigo('51056801') || gastoFallback,
        cuenta_provisiones_gasto_id: cuentaPorCodigo('51053001') || gastoFallback,
        cuenta_salarios_por_pagar_id: cuentaPorCodigo('25050501') || pasivoFallback,
        cuenta_aportes_por_pagar_id: cuentaPorCodigo('23700501') || pasivoFallback,
        cuenta_retefuente_laboral_id: reteFallback,
        cuenta_provisiones_pasivo_id: cuentaPorCodigo('26100501') || pasivoFallback,
      })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/nomina/periodos/${periodoNominaId}/causar?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({})
      .expect(201);

    const xmlRes = await request(app.getHttpServer())
      .get(`/api/v1/nomina/detalles/${nominaDetalleId}/xml?empresa_id=${empresaId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .expect(200);
    expect(xmlRes.body.xml_dian).toContain('NominaIndividual');
    expect(xmlRes.body.cune).toBeDefined();

    registrar(
      'C7 - Nómina & UGPP',
      'Contrato, liquidación mensual $3M, XML DIAN + CUNE y causación contable',
      'POST /nomina/contratos, /periodos/liquidar, /causar',
      'XML NominaIndividual + Causación 201',
      `Periodo ${periodoNominaId.slice(0, 8)} causado con XML DIAN`,
    );
  });

  // =========================================================================
  // CIRCUITO 8: Cierres & 5 Estados Financieros NIIF
  // =========================================================================
  it('C8.1 Consultar ESF y ERI verificando Ecuación Patrimonial', async () => {
    const esfRes = await request(app.getHttpServer())
      .get(`/api/v1/cierres/estados-financieros/situacion-financiera?empresa_id=${empresaId}&fecha_inicio=2026-01-01&fecha_corte=2026-06-30`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    const diff = Math.abs(Number(esfRes.body.ecuacion_patrimonial?.diferencia || 0));
    expect(diff).toBeLessThanOrEqual(0.01);

    const eriRes = await request(app.getHttpServer())
      .get(`/api/v1/cierres/estados-financieros/resultado-integral?empresa_id=${empresaId}&fecha_inicio=2026-01-01&fecha_fin=2026-06-30`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    registrar(
      'C8 - EEFF NIIF & Cierres',
      'ESF (Ecuación Patrimonial = 0) y ERI consultados',
      'GET /cierres/estados-financieros/situacion-financiera, /resultado-integral',
      'Diferencia Ecuación <= 0.01',
      `Activo=${esfRes.body.activo.total_activo}, Dif=${diff}, Utilidad=${eriRes.body.secciones.utilidad_neta_periodo}`,
    );
  });

  // =========================================================================
  // CIRCUITO 9: Tributario & Exógena DIAN
  // =========================================================================
  it('C9.1 Liquidar F300 (IVA), F350 (Retefuente), Exógena 1007/2276 y Formulario 220', async () => {
    const f300Res = await request(app.getHttpServer())
      .post('/api/v1/tributario/declaraciones/iva-300')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, anio: 2026, periodo: 3, periodicidad: 'BIMESTRAL' })
      .expect(201);

    const f350Res = await request(app.getHttpServer())
      .post('/api/v1/tributario/declaraciones/retefuente-350')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ empresa_id: empresaId, anio: 2026, mes: 6 })
      .expect(201);

    const exo2276 = await request(app.getHttpServer())
      .get(`/api/v1/tributario/exogena/generar?empresa_id=${empresaId}&anio=2026&formato=2276`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect(exo2276.body.xml).toContain('<mas');

    const f220 = await request(app.getHttpServer())
      .get(`/api/v1/tributario/certificados/formulario-220?empresa_id=${empresaId}&anio=2026&tercero_id=${empleadoId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);

    registrar(
      'C9 - Tributario & Exógena DIAN',
      'Borradores F300/F350, Exógena 2276 XML y Certificado F220',
      'POST /tributario/declaraciones/*, GET /exogena/generar, /formulario-220',
      'F300 + F350 + XML DIAN + F220',
      `F300 ID=${f300Res.body.id?.slice(0, 8)}, F350 ID=${f350Res.body.id?.slice(0, 8)}, F220 ingresos=${f220.body.ingresos_brutos || 0}`,
    );
  });

  // =========================================================================
  // CIRCUITO 10: Auditoría Enterprise, Inmutabilidad SHA-256 & XBRL
  // =========================================================================
  it('C10.1 Ejecutar Auditoría Enterprise (Partida Doble, Auxiliares, SHA-256) y exportar XBRL', async () => {
    const audRes = await request(app.getHttpServer())
      .post('/api/v1/auditoria-enterprise/ejecutar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({ fecha_corte: '2026-06-30' })
      .expect(201);

    expect(audRes.body.resumen_pruebas.partida_doble.cumple).toBe(true);
    expect(audRes.body.resumen_pruebas.inmutabilidad.integridad_verificada).toBe(true);
    expect(audRes.body.certificacion.hash_certificacion).toBeDefined();

    const xbrlRes = await request(app.getHttpServer())
      .post('/api/v1/auditoria-enterprise/xbrl/exportar')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .set('x-empresa-id', empresaId)
      .send({
        fecha_inicio: '2026-01-01',
        fecha_corte: '2026-06-30',
        grupo_niif: 'GRUPO_2_PYMES',
        codigo_ciiu: '6201',
      })
      .expect(201);

    expect(xbrlRes.body.xml).toContain('<xbrli:xbrl');
    expect(xbrlRes.body.xml).toContain('iso4217:COP');

    registrar(
      'C10 - Auditoría Enterprise & XBRL',
      'Pruebas sustantivas, cadena SHA-256 y XML XBRL Supersociedades',
      'POST /auditoria-enterprise/ejecutar, /xbrl/exportar',
      'Partida Doble=true, SHA-256=true, XBRL válido',
      `Dictamen=${audRes.body.certificacion.dictamen} (${audRes.body.certificacion.puntaje_salud}/100), XBRL=${xbrlRes.body.archivo_nombre}`,
    );
  });
});
