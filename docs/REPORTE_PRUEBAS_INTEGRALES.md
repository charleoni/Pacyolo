# Reporte de Pruebas Integrales E2E — PACYOLO ERP NIIF

- **Fecha de ejecución:** 2026-12-05T01:16:20.648Z
- **Base de datos:** PostgreSQL real (tenant aislado `empresa_id=a8286efa-a05d-4148-bf5b-74b3bb55b166`)
- **Resumen:** 10/10 pruebas aprobadas (0 fallidas)

| # | Circuito | Caso Probado | Endpoint | Esperado | Observado | Estado |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| 1 | C1 - Seguridad & RBAC | Empresa aislada, JWT, bloqueo 401/403 y forbidNonWhitelisted 400 | `POST /empresas, /auth/login, /auditoria-enterprise/ejecutar` | 201/200/401/403/400 | NIT 901794912 creado; 401 sin token, 403 auditor, 400 campo extra | **PASS** |
| 2 | C2 - PUC, Terceros & Diario | Siembra PUC, creación 3 terceros, rechazo descuadre y asiento capital | `POST /puc/sembrar, /terceros, /asientos` | PUC > 20 cuentas, 400 descuadre, 201 asiento cuadrado | 40 cuentas PUC; aporte $50.000.000 contabilizado | **PASS** |
| 3 | C3 - Abastecimiento & NIC 2 | OC sin impacto stock -> Entrada de Almacén incrementa Kardex a 10 uds | `POST /compras/ordenes, /inventarios/entradas` | OC=0 stock, EA=10 stock | Stock después de EA: 10.00 uds @ $60000.00 | **PASS** |
| 4 | C4 - Ventas, Costeo & CxC | Venta a crédito 4 uds -> rebaja stock a 6 uds y genera CxC | `POST /ventas, GET /cxc` | Stock=6, CxC >= 1 | Factura 5f9cc90b; stock restante=6.00 | **PASS** |
| 5 | C5 - Tesorería | Apertura contable de Caja Menor ($1.000.000) | `POST /tesoreria/cajas-menores` | 201 Caja Menor creada | Caja 345f427a abierta por $1.000.000 | **PASS** |
| 6 | C6 - Activos Fijos NIC 16 | Alta $12M, depreciación Junio 2026 ($200k) y bloqueo doble depreciación | `POST /activos-fijos, /depreciar-mes` | 201 alta/dep, 400 doble dep | Activo 17d1d130 depreciado y protegido contra duplicado | **PASS** |
| 7 | C7 - Nómina & UGPP | Contrato, liquidación mensual $3M, XML DIAN + CUNE y causación contable | `POST /nomina/contratos, /periodos/liquidar, /causar` | XML NominaIndividual + Causación 201 | Periodo 20b31da7 causado con XML DIAN | **PASS** |
| 8 | C8 - EEFF NIIF & Cierres | ESF (Ecuación Patrimonial = 0) y ERI consultados | `GET /cierres/estados-financieros/situacion-financiera, /resultado-integral` | Diferencia Ecuación <= 0.01 | Activo=-3914560, Dif=0, Utilidad=-3990560 | **PASS** |
| 9 | C9 - Tributario & Exógena DIAN | Borradores F300/F350, Exógena 2276 XML y Certificado F220 | `POST /tributario/declaraciones/*, GET /exogena/generar, /formulario-220` | F300 + F350 + XML DIAN + F220 | F300 ID=075104c5, F350 ID=72e2d644, F220 ingresos=0 | **PASS** |
| 10 | C10 - Auditoría Enterprise & XBRL | Pruebas sustantivas, cadena SHA-256 y XML XBRL Supersociedades | `POST /auditoria-enterprise/ejecutar, /xbrl/exportar` | Partida Doble=true, SHA-256=true, XBRL válido | Dictamen=CON_SALVEDADES (80/100), XBRL=XBRL_Supersociedades_901794912_2026-06-30.xml | **PASS** |
