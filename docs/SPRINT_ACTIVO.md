# ⏱️ PACYOLO — Tablero de Sprint Activo & Control de Avance
## Documento Operativo de Gestión Ágil (Ritmo: Bloques de ~2 Horas)

*Ubicación:* `C:\proyectos\PACYOLO\docs\SPRINT_ACTIVO.md`  
*Arquitectura Maestra:* `C:\proyectos\PACYOLO\docs\ARQUITECTURA_ERP_PACYOLO.md`  
*Regla de Ritmo:* Base diaria de 2 horas. Si en una jornada se dispone de más tiempo, se adelantan tareas del backlog y se actualiza este registro de inmediato.  
*Rama Activa:* `sprint/16-nomina-electronica-enterprise-dian-ugpp`  
*Última Versión Publicada:* `v0.15.0-sprint15` (Cerrada y Certificada)

---

## 🗺️ HOJA DE RUTA ESTRUCTURADA (SPRINTS 20 – 23)
Planificación paso a paso para consolidar PACYOLO al 100% de rigor contable, auditoría inmutable WORM y operatividad dual (**Tienda de Barrio / Microempresa Ágil** ↔ **Empresa Corporativa Full**):
- **Sprint 20 `[COMPLETADO — 2026-12-08]`:** Auditoría Inmutable WORM (anti-SuperAdmin) + SHA-256 Full-Payload + Cobertura 100% Transaccional, Centros de Costos (`core_centros_costo`), Seguridad RBAC Operativa (`CAJERO_POS`, `VENDEDOR`, `ALMACENISTA`, `NOMINA_OPERADOR`), Modo Dual (`TIENDA_PYME` vs `EMPRESA_FULL`) y Tablero Gerencial Vivo.
- **Sprint 21 `[COMPLETADO — 2026-12-08]`:** POS Retail & Tienda 2.0 Multisector (Panadería, Tienda de Barrio, Peluquería, Ferretería y Restaurante) + Inventario Perecedero FEFO (Fiado Rápido con Cupo + Abono `RC`, Cuentas en Espera/Mesas/Pre-Cuenta, Atajos Teclado, Multi-Presentación/Fracciones/Combos, Lotes FEFO, Conteo Físico Rápido, Etiquetas Código de Barras y Compra/Gasto Express de Mostrador).
- **Sprint 22 `[COMPLETADO — 2026-12-08]`:** Facturación Electrónica DIAN Ventas (UBL 2.1, CUFE SHA-384, QR y Resoluciones DIAN con Vigencia operables también en modo local `SIN_AUTORIZACION` sin credenciales previas DIAN) + Ciclo Comercial B2B (`Cotización → Pedido → Remisión → Factura`), Listas de Precios por Canal/Volumen (`inv_listas_precios`) y Recaudo Multi-Factura en 1 solo `RC-XXXX`.
- **Sprint 23 `[COMPLETADO — 2026-12-08]`:** Control Corporativo Avanzado (Presupuestos Contables vs. Ejecución por Centro de Costos, Amortización Automática de Diferidos Grupo 17 con LIFO, Asientos Contables Recurrentes, Exportación Nativa `.xlsx` Multi-Hoja, Régimen Simple `RST` Art. 911 ET / F2593 y Envío Masivo por Email de Certificados y Desprendibles de Nómina).
- **Sprint 24 `[COMPLETADO — 2026-12-08]`:** Endurecimiento Pre-Producción, Consistencia UI, Nota Débito Ventas (`ND`) & Automatización (migración de `22` archivos a `environment.apiUrl`, Lazy Loading `loadComponent` en `app.routes.ts`, lookup de artículos en lotes FEFO, bootstrap multi-tenant completo, DataSource de migraciones + `DB_SYNCHRONIZE` por entorno, `NotaDebitoVenta` con CUDE/LIFO, `AutoSchedulerService` configurable y pruebas unitarias frontend/backend).

---

## 🎯 SPRINT 23: Control Corporativo Avanzado (Presupuestos, Diferidos, Recurrentes, XLSX, RST & Envío Masivo) `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Completar la hoja de ruta corporativa avanzada de PACYOLO con ejecución presupuestal por centro de costos, amortización mensual automática de diferidos (Grupo 17) con reversión LIFO, automatización de asientos contables recurrentes, generador nativo `.xlsx` multi-hoja (backend + frontend sin dependencias externas), soporte integral al Régimen Simple de Tributación (`RST` / Formulario 2593) y despacho masivo por correo electrónico de certificados tributarios y desprendibles de nómina.

### 📋 Desglose de Micro-Tareas Sprint 23 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **23.1** | Presupuestos vs. Ejecución Real & `.xlsx` Multi-Hoja | Entidades `PresupuestoContable` y `PresupuestoContableLinea` en [presupuesto-contable.entity.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/cierres/entities/presupuesto-contable.entity.ts), [presupuestos.service.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/cierres/presupuestos.service.ts) con cruce contra Libro Mayor por centro de costos, generador OOXML [xlsx.helper.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/common/xlsx.helper.ts) + `exportarXlsxMultiHoja` en [export.util.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/core/utils/export.util.ts) y panel [presupuestos-panel.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/cierres/presupuestos-panel.component.ts). | 2h | `[X]` Completado | 2026-12-08 |
| **23.2** | Amortización Automática de Diferidos Grupo 17 | Entidades `DiferidoAmortizable` y `AmortizacionDiferidoMov` en [diferido-amortizable.entity.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/activos-fijos/entities/diferido-amortizable.entity.ts), motor mensual `CAU` + reversión LIFO en [diferidos.service.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/activos-fijos/diferidos.service.ts) / [diferidos.controller.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/activos-fijos/diferidos.controller.ts) y vista [diferidos-panel.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/activos-fijos/diferidos-panel.component.ts). | 2h | `[X]` Completado | 2026-12-08 |
| **23.3** | Asientos Contables Recurrentes | Entidades `AsientoRecurrente` y `AsientoRecurrenteLinea` ([asiento-recurrente.entity.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/asientos/entities/asiento-recurrente.entity.ts)), servicio [asientos-recurrentes.service.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/asientos/asientos-recurrentes.service.ts) con validación partida doble, ejecución individual/lote vencidos y protección `en_uso` + modal [asientos-recurrentes-modal.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/asientos/asientos-recurrentes-modal.component.ts). | 2h | `[X]` Completado | 2026-12-08 |
| **23.4** | Régimen Simple `RST` (F2593) & Envío Masivo por Email | `RegimenTributario.REGIMEN_SIMPLE` + exoneración Art. 911 ET en `ImpuestosService`, tabla editable `TarifaRst` + `liquidarAnticipoRst2593` en `DeclaracionesService`, [rst-panel.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/tributario/rst-panel.component.ts), generalización SMTP en `MailService` y despacho masivo en `ExogenaCertificadosService` y `NominaService`. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 22: Facturación Electrónica DIAN (UBL 2.1/CUFE/QR), Ciclo B2B, Listas de Precios & Recaudo Multi-Factura `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Completar la operatividad comercial empresarial con facturación electrónica UBL 2.1 lista tanto para empresas ya habilitadas ante DIAN como para negocios sin autorización activa (`SIN_AUTORIZACION` local con CUFE/QR/XML descargable), ciclo documental completo B2B (`Cotización → Pedido → Remisión → Factura`), tarifas escalonadas por canal/volumen y recaudos consolidados multi-factura en un único recibo oficial `RC-XXXX`.

### 📋 Desglose de Micro-Tareas Sprint 22 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **22.1** | Resoluciones DIAN, CUFE SHA-384, QR & XML UBL 2.1 | Entidad `ResolucionDian` (`ventas_resoluciones_dian`) con validación de vigencia/rango y protección `en_uso`; ambientes `SIN_AUTORIZACION`, `PRUEBAS_HABILITACION` y `PRODUCCION`; helper [ventas-ubl.helper.ts](file:///C:/proyectos/Pacyolo/pacyolo-backend/src/ventas/ventas-ubl.helper.ts) con CUFE SHA-384 y `<Invoice>` UBL 2.1 + endpoint `GET /ventas/:id/xml-ubl` + modal [resoluciones-dian-modal.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/ventas/resoluciones-dian-modal.component.ts). | 2h | `[X]` Completado | 2026-12-08 |
| **22.2** | Ciclo Comercial B2B (`Cotización → Pedido → Remisión → Factura`) | Entidades `DocumentoComercialB2B` y `DocumentoComercialB2BLinea` (`ventas_documentos_b2b`); despacho físico en `REMISION` con descarga de Kardex + asiento costo `6135/1435`, y conversión a `FACTURA_VENTA` evitando doble costo/descarga; componente [b2b-pipeline.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/ventas/b2b-pipeline.component.ts) con impresión formal. | 2h | `[X]` Completado | 2026-12-08 |
| **22.3** | Listas de Precios por Canal y Escalas de Volumen | Entidades `ListaPrecio` (`inv_listas_precios`) y `ListaPrecioItem` (`inv_listas_precios_items`) con CRUD protegido por `en_uso`, cotizador por tramos `cantidad_minima` o `%` global (`/inventarios/listas-precios/:id/cotizar`), asignación por defecto en `Tercero` y selectores en Factura Formal, POS y B2B via [listas-precios-modal.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/inventarios/listas-precios-modal.component.ts). | 2h | `[X]` Completado | 2026-12-08 |
| **22.4** | Recaudo Multi-Factura en 1 `RC-XXXX` & Pruebas Unitarias | Endpoint `POST /cxc/recaudos-multiples` generando 1 solo `Asiento ING` y 1 solo consecutivo `RC-XXXX` compartido entre múltiples CxC; modal e impresión consolidada [recaudo-multi-modal.component.ts](file:///C:/proyectos/Pacyolo/pacyolo-web/src/app/features/dashboard/cxc/recaudo-multi-modal.component.ts) + pruebas unitarias Vitest en `Ventas`, `Inventarios` y `CxC`. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 21: POS Retail & Tienda 2.0 Multisector + Inventario Perecedero FEFO `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Llevar el modo Tienda/PyME (`TIENDA_PYME`) y el punto de venta (`POS 2.0`) al estándar operativo completo para **Panaderías, Tiendas de Barrio, Peluquerías/Salones, Ferreterías y Restaurantes/Cafeterías** sin código quemado: multi-presentación, ventas fraccionadas, combos/recetas descontables, notas por línea, propina voluntaria, cuentas en espera/mesas con pre-cuenta, fiado rápido con cupo y abono en caja, lotes FEFO, conteo físico rápido, etiquetas con código de barras y compra/gasto express de mostrador.

### 📋 Desglose de Micro-Tareas Sprint 21 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **21.1** | Lotes Perecederos FEFO, Conteo Físico & Etiquetas SVG | Entidad `LoteArticulo` (`inv_lotes`), descuento automático FEFO (`fecha_vencimiento ASC`) en `VentasService` + reingreso en anulación, captura de lote en `EntradaAlmacen`, alertas semaforizadas (`/inventarios/lotes/alertas-vencimiento`), Conteo Físico Rápido (`POST /inventarios/conteo-fisico` generando `SOBRANTE`/`FALTANTE_MERMA` con Kardex y `AJU`) y modal `EtiquetasBarrasModalComponent` imprimible. | 2h | `[X]` Completado | 2026-12-08 |
| **21.2** | Multi-Presentación, Fracciones & Recetas/Combos | Entidades `PresentacionArticulo` (`inv_presentaciones`, con código de barras, factor de conversión, precio y protección `en_uso`) y `ComboComponente` (`inv_combos_componentes`); flags `maneja_lotes`, `permite_fraccion` y `es_combo` en `Articulo`; descarga proporcional de componentes e ingredientes en `VentasService` y modal `PresentacionesComboModalComponent`. | 2h | `[X]` Completado | 2026-12-08 |
| **21.3** | POS 2.0 Multisector, Espera/Mesas, Cupo Fiado & Atajos | Entidad `PosCuentaEspera` (`pos_cuentas_espera`) con pre-cuenta/comanda 80mm; campos `aplica_cupo_credito`/`cupo_credito`/`dias_credito` en `Tercero` con validación estricta y botón **Recibir Abono Fiado (RC)** en POS; atajos `F2`/`F4`/`F8`/`F9`/`F10`/`Esc`, selector inline de presentación, fracciones (`+0.25`/`+0.5`), nota por línea, propina voluntaria y **+ Cliente Rápido**. | 2h | `[X]` Completado | 2026-12-08 |
| **21.4** | Compra / Gasto Express de Mostrador & Pruebas Unitarias | Endpoint `POST /compras/gasto-express` (`GX-XXXX` en `EGR` con ingreso directo a Kardex en modo `COMPRA_INVENTARIO` o imputación PUC 51/52 en `GASTO_OPERATIVO`, auditable WORM) + `GastoExpressModalComponent` imprimible desde POS y pruebas unitarias Vitest en `InventariosService` y `VentasService`. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 20: Auditoría WORM 100%, Centros de Costos, RBAC Operativo, Modo Dual & Tablero Vivo `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Blindar la trazabilidad inmutable de cada transacción en `core_audit_logs` incluso frente a `SUPER_ADMIN` o SQL directo (Trigger PostgreSQL WORM + SHA-256 V2 sobre payload completo), completar el CRUD faltante de Centros de Costos, habilitar roles operativos y modo dual `TIENDA_PYME` vs `EMPRESA_FULL`, y reemplazar el tablero estático por métricas gerenciales reales.

### 📋 Desglose de Micro-Tareas Sprint 20 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **20.1** | Auditoría Inmutable WORM (vs SuperAdmin) & Cobertura 100% | Trigger PostgreSQL `BEFORE UPDATE/DELETE/TRUNCATE` (WORM) en `core.core_audit_logs`; Hash SHA-256 `V2` incluyendo `datos_anteriores`/`datos_nuevos`/actor + bloqueo de concurrencia `pg_advisory_xact_lock`; verificación de continuidad en `AuditoriaController` y `AuditoriaSustantivaService`; cobertura 100% en `AuditInterceptor` + trazabilidad explícita con snapshots `antes/después` en `Asientos`, `Terceros`, `Empresas`, `Usuarios`, `Compras` y `Parametros`; UI verificadora y CSV en `AuditoriaComponent`. | 2h | `[X]` Completado | 2026-12-08 |
| **20.2** | CRUD Centros de Costos (`core_centros_costo`) & Regla `en_uso` | Entidad `CentroCosto`, CRUD completo en `ParametrosModule` con protección `en_uso` (asientos, activos, contratos nómina), siembra automática multi-tenant (`CC-ADM`, `CC-VTA`, `CC-OPE`), catálogo en `TablasMaestrasComponent`, y selector por línea en `CrearAsientoModalComponent` conectado al reporte `EstadosFinancierosService.resultadosPorCentroCostos`. | 2h | `[X]` Completado | 2026-12-08 |
| **20.3** | RBAC Operativo (`CAJERO_POS`+) & Modo Dual Tienda/Empresa | Ampliar `RolUsuario` (`CAJERO_POS`, `VENDEDOR`, `ALMACENISTA`, `NOMINA_OPERADOR`) con `@Roles(...)` en todos los controladores; agregar `perfil_operativo` (`TIENDA_PYME` / `EMPRESA_FULL`) en `Empresa` + JWT/sesión + selector en `EmpresasAdminComponent`; menú adaptativo Tienda vs ERP Full en `DashboardLayoutComponent`. | 2h | `[X]` Completado | 2026-12-08 |
| **20.4** | Tablero Gerencial Vivo (`ResumenComponent`) | Endpoint `GET /empresas/:id/tablero-ejecutivo` con KPIs reales (ventas hoy/mes, saldo caja/bancos, CxC vencida, CxP por vencer, stock crítico, turnos POS abiertos y últimas pistas de auditoría) y tarjeta adaptativa en `ResumenComponent`. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 19: POS Ágil, Cajas Mayores/Menores, Tesorería 360°, Flujos de Caja & Reportes Gerenciales `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Llevar el ciclo comercial y de tesorería al mismo estándar integral del ERP (`Ventas & POS Rápido → Recibos de Caja RC-XXXX & Anticipos 280505 → Cajas Mayores/Turnos Z & Cajas Menores LIFO → Traslados & Pago Nómina desde Tesorería → Flujos de Caja NIC 7 + Proyectado → Informes Comparativos, Centros de Costo, Comerciales y Exportación Excel/CSV`), manteniendo cero datos quemados y protección referencial (`en_uso`).

### 📋 Desglose de Micro-Tareas Sprint 19 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **19.1** | POS Ágil, Factura Formal, Pagos Mixtos & Impuestos Ventas | Componente POS rápido (`Enter` por código/barras, Consumidor Final, calculadora vueltas, pagos mixtos multi-cuenta, sugerencia automática Retefuente/ReteICA/ReteIVA vía `ImpuestosService`, Tiquete 80mm + Factura carta) y registro fiel de medio/cuenta destino en `VentasService`. | 2h | `[X]` Completado | 2026-12-08 |
| **19.2** | Recibos `RC-XXXX`, Anticipos 2805, Cajas Mayores & Menores LIFO | Consecutivo y consulta global de Recibos de Caja (`RC-XXXX`) + impresión formal + `AnticipoCliente` (`280505`); **Cajas Mayores & Turnos POS** (`teso_cajas_mayores`, apertura, cuadre/Arqueo Z diario); anulación LIFO y tope parametrizable en Cajas Menores; Traslados Caja ↔ Banco y Acta de Conciliación Bancaria imprimible. | 2h | `[X]` Completado | 2026-12-08 |
| **19.3** | Tesorería + Nómina, Flujos de Caja NIC 7 & Proyectado 360° | Integrar `NOMINA` (`cont_nomina_periodos`) en Agenda y Lotes `EGR` de `ProgramadorPagosService`; completar Flujos de Efectivo NIC 7 (desglose capital de trabajo, amortizaciones y Método Directo sobre movimientos reales `1105/1110`); Flujo de Caja Proyectado (CxC vs Pasivos/Nómina/Créditos) y Diario de Tesorería. | 2h | `[X]` Completado | 2026-12-08 |
| **19.4** | Informes Gerenciales Mínimos, Comparativos & Exportación CSV | Exportación universal CSV/Excel (`export.util.ts`) en Cierres, Carteras, Inventarios y Ventas; Estados Comparativos (`ESF`/`ERI`), Resultados por Centro de Costos, Balance por Tercero Global, Notas Analíticas NIIF, e Informes Comerciales/Márgenes/Informe Z en Ventas. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 18: Abastecimiento Integral, Programador de Pagos, Tesorería & Gestión Unificada de Pasivos `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Consolidar el ciclo completo de Abastecimiento y Manejo Integral de Pasivos (`Compras → Inventarios → CxP → Programador de Pagos / Tesorería → Impuestos → Centro de Pasivos & Obligaciones Financieras`) sin datos quemados: todas las entidades maestras/reglas parametrizables desde CRUD con protección referencial (`en_uso`), integridad contable LIFO (Pilar 5) y trazabilidad fiscal.

### 📋 Desglose de Micro-Tareas Sprint 18 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :-: | :-: | :-: |
| **18.1** | Saneamiento Crítico CxP ↔ Inventarios ↔ Compras | Corregir `obtenerResumenCartera` (`PAGADA_PARCIAL` + excluir `ANULADA`), unicidad de factura `(empresa_id, tercero_id, numero_factura_proveedor)`, anulación LIFO de causación CxP, `NotaCreditoCxp` + sincronización bidireccional desde `DEVOLUCION_PROVEEDOR` (con reversión proporcional de IVA/retenciones), pasivo puente `Recibido No Facturado` y bloqueo LIFO al cancelar `OC`. | 2h | `[X]` Completado | 2026-12-08 |
| **18.2** | Catálogos CRUD, Gobernanza OC, 3-Way Match & Doc Soporte | Nuevos catálogos CRUD en `Parámetros` con `en_uso` y bloqueo de eliminación/inactivación (`tipos-pasivo-obligacion`, `reglas-aprobacion-compra`), aprobación por roles/montos sin umbrales quemados, cruce 3 vías (*Three-Way Match* OC ↔ Entrada ↔ Factura), compras multi-concepto, vista previa tributaria en vivo y Documento Soporte DIAN (`DS-XXXX`). | 2h | `[X]` Completado | 2026-12-08 |
| **18.3** | Programador de Pagos, Recurrentes, Anticipos & ACH | Agenda unificada de vencimientos (CxP + Recurrentes + Impuestos + Nómina + Créditos), CRUD de pagos recurrentes (`tes_pagos_recurrentes`), simulador liquidez vs cartera, flujo de aprobación de lotes (`tes_programaciones_pago`), anticipos a proveedores (`133005`) y pronto pago (`421040`), ejecución masiva `EGR` y exportación ACH bancaria. | 2h | `[X]` Completado | 2026-12-08 |
| **18.4** | Centro Integral de Pasivos & Obligaciones Financieras | CRUD de créditos/leasing (`fin_obligaciones_financieras` + cuotas) con tabla de amortización, causación de intereses (`5305`) y pago `EGR` con protección referencial; Tablero Unificado de Pasivos por edades vs liquidez disponible y Cuadre Auxiliar de Pasivos vs Balance (`21`/`22`/`23`/`24`/`25`). | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 17: Cumplimiento Tributario Integral, Auditoría Pre-Fiscal & Exógena DIAN (Res. 000162) `[COMPLETADO — 2026-12-08]`
- **Objetivo del Sprint:** Elevar el módulo tributario, el motor de impuestos y los módulos fuente (Ventas, Compras, Inventarios, CxP, Tesorería, Terceros y Nómina) al estándar real requerido por la DIAN para liquidar impuestos sin errores (F300 IVA, F350 Retefuente, ICA/ReteICA, Renta F110) y generar Información Exógena válida para Prevalidador DIAN (Resolución 000162).

### 📋 Desglose de Micro-Tareas Sprint 17 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :--- | :-: | :-: |
| **17.1** | Saneamiento Tributario en Módulos Fuente | Parametrizar `ImpuestosService` con topes dinámicos en UVT y jerarquía fiscal de `Tercero` (Autorretenedor, Gran Contribuyente, Régimen IVA, base ReteIVA = IVA). Asegurar `base_impuesto` en `Ventas` (`2408`, `1355`, `NC` reversando retenciones), `Compras`/`Inventarios`/`CxP` (IVA real por tarifa de línea y devoluciones) y `Tesorería` (Cajas Menores). Excluir nóminas `ANULADA` en `2276` y `Formulario 220`. | 2h | `[X]` Completado | 2026-12-08 |
| **17.2** | Auditoría Pre-Tributaria, Códigos DIAN & Mapeos Multi-Concepto | Crear motor de Pre-Auditoría Tributaria (asientos `2408`/`2365`/`2367`/`2368`/`1355` sin `tercero_id` o `base_impuesto`, terceros incompletos para Exógena). Convertir tipos ID DIAN (`31`,`13`,`22`,`12`,`41`), desglosar nombres/apellidos/país/dirección y permitir mapeos multi-concepto PUC → Exógena excluyendo `5105` laboral y depreciaciones/provisiones del `1001`. | 2h | `[X]` Completado | 2026-12-08 |
| **17.3** | Declaraciones DIAN Completas + Pago `EGR`, Períodos & LIFO | F300 por subcuentas/tarifas (`19%`, `5%`, exento, excluido, devoluciones) y arrastre de saldo a favor; F350 completo sin doble Autorretención; F110 con anticipos/retenciones `1355`; flujo contable de Pago (`EGR`), bloqueo por períodos cerrados (`PeriodosService`) y anulación LIFO (Pilar 5). | 2h | `[X]` Completado | 2026-12-08 |
| **17.4** | Exógena DIAN Oficial Res. 000162, Cuadre & Certificados PDF | XML oficial DIAN por formato (`1001` cruzado con retenciones `2365`/`2367`, `1003`, `1005`, `1006`, `1007`, `1008`, `1009`, `1011`, `1012`, `2276` completo), reporte de cuadre Exógena vs Balance/PyG/F350/F300 y emisión formal imprimible de Certificados de Retención y Formulario 220. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 16: Nómina Electrónica Enterprise (PyMEs & Mega Empresas — CST / UGPP / DIAN) `[CERRADO & CERTIFICADO]`
- **Objetivo del Sprint:** Evolucionar el módulo base de nómina (Sprint 13) hacia una solución de grado empresarial apta tanto para micro/pequeñas empresas como para mega empresas (100 a 10,000+ empleados), con estricto cumplimiento laboral colombiano (CST, Ley 2101, Ley 1393, Ley 2277), fiscalización UGPP, contabilización analítica por empleado/centro de costos y transmisión real de Nómina Electrónica ante la DIAN (Resolución 000013 / Anexo Técnico v1.0).

### 📋 Desglose de Micro-Tareas Sprint 16 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :--- | :-: | :-: |
| **16.1** | Contratos Laborales Completos & Tipos de Contrato | Exponer en UI/API todos los campos contractuales (`es_salario_integral` con validación piso `>= 13 SMMLV`, `aplica_auxilio_transporte`, `centro_costo_id`, entidades SS: EPS/AFP/ARL/CCF, `fecha_fin_contrato` y alertas de preaviso Art. 46 CST 30 días). Diferenciar `APRENDIZAJE_SENA` (etapa lectiva vs productiva) y `PRACTICAS`. Agregar edición auditada (`PATCH /nomina/contratos/:id`), historial salarial, búsqueda paginada e importación masiva CSV/Excel de contratos. | 2h | `[X]` Completado | 2026-12-08 |
| **16.2** | Motor de Novedades, Ley 2101 & Control UGPP (Ley 1393) | Calcular horas extras y recargos por **cantidad de horas** con divisor horario **Ley 2101 de 2021** (`240`→`230`→`220`→`210` h/mes) y factores legales (`1.25`, `1.75`, `0.35`, `2.00`, `2.50`). Modelar **incapacidades** (EPS 66.67%, ARL 100%, días iniciales), **licencias** (maternidad, paternidad, luto, no remuneradas) y **vacaciones** (disfrutadas/compensadas) diferenciando días trabajados vs días cotizados PILA. Implementar **pagos no salariales (Art. 128 CST)** con regla del **40% Ley 1393** al IBC, **tope máximo 25 SMMLV** y descuentos por cuotas (préstamos, libranzas, embargos). | 2h | `[X]` Completado | 2026-12-08 |
| **16.3** | Retefuente Ley 2277, Liquidación Definitiva & Prima Exactas | Implementar Retefuente Art. 383 **Procedimiento 1 y 2**, dependientes/medicina prepagada/vivienda/AFC y tope exento **`790 UVT` anuales (Ley 2277)**. Corregir `liquidarDefinitivaContrato` a **año comercial 360 días**: excluir `APRENDIZAJE_SENA`, base con auxilio de transporte (`<= 2 SMMLV`) y promedio variable en Cesantías/Prima, cortes exactos (`01/01` cesantías, semestre prima, vacaciones descontando disfrutadas), último salario del período, asistente de **Indemnización Art. 64 CST**, previsualización y **Acta Imprimible de Liquidación Definitiva (Pilar 2)**. Prorratear **Prima Semestral** por días trabajados desde ingreso. | 2h | `[X]` Completado | 2026-12-08 |
| **16.4** | Contabilidad Analítica Enterprise, Períodos & Anulación LIFO | Contabilizar `CAU` con **`tercero_id` por empleado** (habilitando saldos individuales, **Formulario 220** y **Exógena 2276** exactos) y **`centro_costo_id`** diferenciando cuentas `5105` (Admin), `5205` (Ventas) y `7205` (Costo Operación). Causar pasivos de Seguridad Social/Parafiscales por Tercero Administradora (EPS/AFP/ARL/CCF/SENA/ICBF). Ajustar liquidación definitiva para evitar saldo negativo en `2610`. Integrar validación de período abierto (`PeriodosService`) y anulación auditada LIFO (`ANULADA`, Pilar 5). | 2h | `[X]` Completado | 2026-12-08 (Pasivo SS por tercero empleado; LIFO + Períodos OK) |
| **16.5** | Escala Mega Empresa: Importador Masivo, PILA & Bancos ACH | Carga masiva CSV/Excel de novedades mensuales y rejilla paginada a 60 FPS (`TablePaginationComponent`) en Angular. Generador oficial de **Archivo Plano PILA (Resolución 2388)** para operadores (SOI, MiPlanilla, Simple, Aportes en Línea) y archivo de **Dispersión Bancaria Masiva (ACH / PAB)** con cuentas bancarias por empleado. | 2h | `[X]` Completado | 2026-12-08 |
| **16.6** | Nómina Electrónica Real DIAN (Res. 000013 / Anexo v1.0) | Generador XML completo `<NominaIndividual TipoXML="102">` (consolidando nóminas quincenales Q1+Q2 en reporte mensual por empleado) y `<NominaIndividualDeAjuste TipoXML="103">` (Reemplazo y Eliminación), con todos los nodos DIAN (`Periodo`, `ProveedorXML`, `CodigoQR`, `Devengados`, `Deducciones`, `Pago`) y CUNE SHA-384 oficial con `SoftwarePIN`. Firma digital **XAdES-EPES** (`.p12/.pfx`), empaquetado ZIP y transmisión SOAP DIAN (`SendTestSetAsync` / `SendNominaSync`) con `TrackId` y `ApplicationResponse`. | 2h | `[X]` Completado | 2026-12-08 |

---

## 🎯 SPRINT 10: Tesorería, Cajas Menores & Conciliación Bancaria `[CERRADO & CERTIFICADO]`
- **Objetivo del Sprint:** Desarrollar el módulo integral de tesorería y gestión de liquidez bajo estricto rigor NIIF (NIC 7 - Estado de Flujos de Efectivo y NIIF 9) y los **4 Pilares de Gobernanza Contable Total de PACYOLO**:
  1. **Gestión de Cajas Menores (Fondo Fijo):**
     - Apertura y constitución de fondo fijo de caja menor (`110510`) con asignación de custodio responsable, centro de costos y monto máximo autorizado.
     - Legalización de gastos menores con comprobantes de soporte, retenciones aplicadas, imputación a cuentas de gastos (`51/52`) e IVA descontable (`2408`).
     - Reposición periódica / Reintegro de caja menor mediante Comprobante de Egreso bancario (`EGR`) restaurando el fondo fijo.
     - Arqueos periódicos y sorpresivos de caja menor: acta formal de conteo físico de billetes y monedas, determinación automática de sobrantes (`4295`) o faltantes (cuenta por cobrar al custodio `1365` o gasto no deducible `5395`).
  2. **Cuentas Bancarias & Libro Auxiliar de Bancos:**
     - Catálogo maestro de cuentas bancarias (Corrientes y de Ahorros) vinculadas a sus respectivas cuentas auxiliares PUC (`111005`, `111010`) con control de número de cuenta, entidad financiera y saldo en libros en tiempo real.
     - Registro de traslados de fondos interbancarios o consignaciones de caja a bancos con Comprobante de Diario.
  3. **Motor Inteligente de Conciliación Bancaria:**
     - Importador y parser configurable de extractos bancarios oficiales en Excel (`.xlsx`) y CSV de los principales bancos de Colombia (Bancolombia, Davivienda, Banco de Bogotá, etc.).
     - Algoritmo de cruce y emparejamiento automático (Matching) entre los movimientos del extracto y las partidas registradas en el libro auxiliar de bancos (por fecha, importe y número de referencia).
     - Identificación y clasificación clara de partidas conciliatorias:
       - Partidas en libros no en extracto: Cheques girados y no cobrados, consignaciones en tránsito.
       - Partidas en extracto no en libros: Notas débito (GMF 4x1000, comisiones bancarias, cuotas de manejo, retiros) y Notas crédito (intereses ganados, transferencias recibidas no identificadas).
  4. **Causación Automática de Notas Bancarias en 1 Clic:**
     - Módulo de causación ágil para registrar de inmediato los débitos bancarios del extracto con su respectivo Comprobante de Diario:
       $$\text{Gravamen a los Movimientos Financieros (4x1000)}: \quad \text{Débito 511595} \longleftrightarrow \text{Crédito 1110}$$
       $$\text{Comisiones y Cuotas de Manejo}: \quad \text{Débito 530515} \longleftrightarrow \text{Crédito 1110}$$
  5. **Informe Oficial & Hoja de Conciliación Bancaria:**
     - Reporte a doble columna: **Saldo en Extracto Bancario $\longleftrightarrow$ Saldo en Libros Contables**, con detalle de partidas conciliatorias, conciliación cuadrada al centavo y espacios reglamentarios de firma (Elaboró, Revisó, Revisor Fiscal / Auditor).
     - Formato de vista previa e impresión membretada formal y exportación a Excel/PDF.
  6. **Gobernanza de los 4 Pilares Documentales & Frontend Reactivo (Angular Signals):**
     - Asientos contables automáticos con partida doble equilibrada y no alterabilidad destructiva.
     - Pistas de auditoría (`aud_pistas`) en cada arqueo, reposición y conciliación.
     - Modales de búsqueda rápida tipo Enterprise Lookup Pattern (sin selects nativos para cuentas, terceros o centros de costo).

---

### 📋 Desglose de Micro-Tareas Sprint 10 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :--- | :-: | :-: |
| **10.1** | Modelo de Datos: Tesorería & Conciliación | Entidades TypeORM relacionales en PostgreSQL (`teso_cajas_menores`, `teso_cajas_menores_gastos`, `teso_cajas_menores_arqueos`, `teso_cuentas_bancarias`, `teso_extractos_bancarios`, `teso_conciliaciones_bancarias`, `teso_conciliaciones_partidas`) con constraints multi-tenant y auditoría. | 2h | `[X]` Completado | 2026-10-29 |
| **10.2** | Motor de Cajas Menores & Legalización | Servicios backend para constitución de fondo fijo (`110510`), causación de gastos menores con retenciones/IVA y reposición periódica vía Comprobante de Egreso (`EGR`). | 2h | `[X]` Completado | 2026-10-29 |
| **10.3** | Módulo de Arqueos de Caja Menor | Servicio de arqueos físicos: desglose de monedas/billetes, comparación contra saldo contable, acta de arqueo y causación automática de sobrantes (`4295`) o faltantes (`1365`/`5395`). | 2h | `[X]` Completado | 2026-10-29 |
| **10.4** | Cuentas Bancarias & Libro Auxiliar | Gestión de cuentas corrientes/ahorros vinculadas al PUC (`1110`), consulta de saldo en tiempo real y libro auxiliar bancario con filtros por fecha y tercero. | 2h | `[X]` Completado | 2026-10-29 |
| **10.5** | Parser e Importador de Extractos Bancarios | Servicio de importación de extractos (CSV / Excel) para bancos colombianos con validación de estructura, mapeo de columnas y prevención de duplicados. | 2h | `[X]` Completado | 2026-10-29 |
| **10.6** | Algoritmo de Matching & Cruce Conciliatorio | Motor de cruce automático extracto vs auxiliar contable por fecha, valor y referencia, con detección de partidas conciliatorias (cheques en tránsito, consignaciones pendientes). | 2h | `[X]` Completado | 2026-10-29 |
| **10.7** | Causación Rápida de Notas Bancarias | Endpoints para generación en 1 clic de asientos de GMF (4x1000 - `5115`), comisiones (`530515`) e intereses (`4210`), conciliando la partida automáticamente. | 2h | `[X]` Completado | 2026-10-29 |
| **10.8** | Frontend Web: Tesorería, Cajas & Conciliador | Módulo Angular reactivo con Signals: vistas de gestión de cajas menores, formulario de arqueo, visor de extractos, matriz de conciliación a doble columna e impresión formal membretada. | 2h | `[X]` Completado | 2026-10-29 |

---

## 🔮 Backlog Estratégico de Sprints Futuros (Arquitectura ERP PACYOLO)

### 📌 SPRINT 11: Libros Oficiales Registrados, Cierres Contables & Los 5 Estados Financieros NIIF `[CERRADO & CERTIFICADO]`
- **Objetivo del Sprint:** Implementar el núcleo de gobierno contable periódico, libros oficiales de comercio y generación de los 5 estados financieros bajo estricto rigor NIIF (NIC 1, NIC 7, NIC 8, NIC 21) y los **4 Pilares de Gobernanza Contable Total de PACYOLO**:
  1. **Control de Períodos Contables & Candado de Seguridad:**
     - Entidad `PeriodoContable` con estados: `ABIERTO`, `CERRADO_MENSUAL`, `BLOQUEADO_AUDITORIA`.
     - Validación en guard/service contable para rechazar cualquier inserción, modificación o anulación de comprobantes en períodos con candado activo.
  2. **Motor de Cierre Anual NIIF (Comprobante `CIE` al 31 de Diciembre):**
     - Liquidación automática y cancelación de saldos de cuentas de resultado (Clases 4, 5, 6, 7) contra la cuenta intermedia `590505 Ganancias y Pérdidas`.
     - Traspaso a cuentas patrimoniales definitivas: `360505 Utilidad del Ejercicio` o `361005 Pérdida del Ejercicio`.
     - Reseteo de saldos de resultado para el siguiente ejercicio y continuidad de saldos de balance (1, 2, 3).
  3. **Motor de Reexpresión y Diferencia en Cambio NIIF (NIC 21):**
     - Ajuste mensual de cuentas en moneda extranjera según TRM oficial de cierre contra cuentas `530525` (Gasto DxC) o `421020` (Ingreso DxC).
  4. **Motor de Agregación Jerárquica del PUC (Niveles 1 a 5):**
     - Capacidad de rollup y consolidación dinámica a nivel de:
       - Nivel 1: Clase (1 dígito)
       - Nivel 2: Grupo (2 dígitos)
       - Nivel 3: Cuenta (4 dígitos)
       - Nivel 4: Subcuenta (6 dígitos)
       - Nivel 5: Auxiliar analítico por Tercero (8-10 dígitos).
  5. **Libros Oficiales de Comercio Registrados (Código de Comercio & Revisoría Fiscal):**
     - Libro Mayor y Balances mensual (Saldos iniciales, movimientos débitos/créditos y saldos finales).
     - Libro Diario Columnario mensual clasificado por tipo de comprobante (`ING`, `EGR`, `FAC`, `NC`, `ND`, `CAU`, `CIE`).
     - Libro de Inventarios y Balances anual.
     - Libro Auxiliar Integral con trazabilidad de tercero (NIT), comprobante, fecha, detalle y saldo progresivo.
  6. **Generador Oficial de los 5 Estados Financieros NIIF (NIC 1 / NIC 7):**
     - Estado de Situación Financiera (ESF) clasificado (Corriente / No Corriente).
     - Estado de Resultado Integral (ERI con desglose de utilidad bruta, operacional, antes de impuestos y ORI).
     - Estado de Cambios en el Patrimonio (variaciones de capital, reservas y resultados).
     - Estado de Flujos de Efectivo (NIC 7: Método Directo e Indirecto).
     - Notas y Revelaciones a los Estados Financieros.
  7. **Frontend Reactivo con Angular Signals & Exportación/Impresión Membretada Formal:**
     - Tablero de períodos contables con botón de bloqueo/desbloqueo auditado.
     - Asistente de Cierre Anual con previsualización del asiento `CIE`.
     - Visor interactivo de libros oficiales con selector de nivel (1 al 5) y drill-down.
     - Visor y descargador de Estados Financieros comparativos listos para firmas reglamentarias.

---

### 📋 Desglose de Micro-Tareas Sprint 11 (Estimación: Bloques de ~2 Horas)

| # | Bloque | Tarea / Entregable Técnico | Estimado | Estado | Fecha Realización |
| :-: | :--- | :--- | :--- | :--- | :-: |
| **11.1** | Modelo de Datos: Períodos Contables & Candado | Entidades `PeriodoContable` y `CierreEjercicio` en PostgreSQL (`contabilidad`) con validación de candado en `AsientosService`. | 2h | `[X]` Completado | 2026-12-04 |
| **11.2** | Motor de Cierre Anual NIIF (`CIE`) & Pre-Cierre Mensual | Servicio de checklist de pre-cierre mensual, liquidación automática de cuentas nominales contra `590505` y generación atómica del Comprobante `CIE` hacia `360505`/`361005`. | 2h | `[X]` Completado | 2026-12-04 |
| **11.3** | Motor de Diferencia en Cambio (NIC 21) | Servicio de reexpresión de saldos en moneda extranjera según TRM de fin de mes con asiento automático en `530525`/`421020`. | 2h | `[X]` Completado | 2026-12-04 |
| **11.4** | Motor de Consultas Jerárquicas del PUC (1-5) | Algoritmo optimizado de agregación por Clase, Grupo, Cuenta, Subcuenta y Auxiliar con soporte para drill-down analítico por tercero. | 2h | `[X]` Completado | 2026-12-04 |
| **11.5** | Libros Oficiales: Mayor y Balances & Diario Columnario | Endpoints y generadores de Libro Mayor y Balances y Libro Diario Columnario con formato oficial exigido por Revisoría Fiscal. | 2h | `[X]` Completado | 2026-12-04 |
| **11.6** | Libros Oficiales: Auxiliar Integral & Inventarios | Servicio de Libro Auxiliar Integral con saldo continuo por tercero/cuenta y Libro de Inventarios y Balances anual. | 2h | `[X]` Completado | 2026-12-04 |
| **11.7** | Los 5 Estados Financieros NIIF (NIC 1 / NIC 7) | Endpoints de cálculo de Situación Financiera, Resultado Integral, Cambios en Patrimonio, Flujos de Efectivo y Notas de revelación. | 2h | `[X]` Completado | 2026-12-04 |
| **11.8** | Frontend Angular: Cierres, Libros & Estados Financieros | Componentes Angular Signals: Panel de control de períodos, Asistente de Cierre Anual, Visor multinivel de Libros y Visor de Estados Financieros membretados. | 2h | `[X]` Completado | 2026-12-04 |
- **Cierre y Bloqueo de Períodos Mensuales (Candado Contable):** Bloqueo formal de fechas auditado para blindar meses presentados o declarados ante modificaciones o inserciones extemporáneas.
- **Motor de Cierre Anual NIIF (Comprobante `CIE` al 31 de Diciembre):**
  - Cancelación automática de todas las cuentas nominales de resultado (Clase 4 Ingresos Débito, Clase 5 Gastos Crédito, Clases 6 y 7 Costos Crédito) contra la cuenta intermedia `590505 Ganancias y Pérdidas`.
  - Traslado automático a Patrimonio: Débito `5905` $\longleftrightarrow$ Crédito `360505 Utilidad del Ejercicio` (o Débito `361005 Pérdida` $\longleftrightarrow$ Crédito `5905`).
  - Saldo en cero para cuentas de resultado el 1 de enero y apertura de saldos iniciales de balance (1, 2, 3).
- **Diferencia en Cambio NIIF (NIC 21):** Reexpresión mensual de activos y pasivos en moneda extranjera según TRM de cierre oficial (`530525` vs `421020`).
- **Árbol Jerárquico Multinivel del PUC:** Selector de profundidad dinámica para reportes:
  - Nivel 1: Clase (1 dígito)
  - Nivel 2: Grupo (2 dígitos)
  - Nivel 3: Cuenta (4 dígitos)
  - Nivel 4: Subcuenta (6 dígitos)
  - Nivel 5: Auxiliar de detalle analítico (8 a 10 dígitos) con drill-down interactivo.
- **Los 5 Estados Financieros Oficiales NIIF (NIC 1 / DUR 2420):**
  1. Estado de Situación Financiera clasificado (Corriente / No Corriente).
  2. Estado de Resultado Integral (ERI con desglose de P&G y ORI).
  3. Estado de Cambios en el Patrimonio (conciliación de variaciones de capital, reservas y utilidades).
  4. Estado de Flujos de Efectivo (NIC 7: Métodos Directo e Indirecto con actividades de operación, inversión y financiación).
  5. Notas y Revelaciones a los Estados Financieros (resumen de políticas y desglose analítico).
- **Libros Oficiales Registrados (Código de Comercio y Revisoría Fiscal):**
  - Libro Mayor y Balances mensual.
  - Libro Diario Columnario mensual por tipo de comprobante.
  - Libro de Inventarios y Balances anual.
  - Libro Auxiliar Integral por Cuenta Contable y Tercero (NIT).

### 📌 SPRINT 12: Activos Fijos & Propiedad, Planta y Equipo (NIC 16) `[CERRADO & CERTIFICADO]`
- **Ficha Técnica de Activos:** Códigos de placa, ubicación física, centro de costos, proveedor, factura base, valor de salvamento y vida útil NIIF (`[X]` Completado 2026-12-04).
- **Motor de Depreciación Mensual Automática:** Asiento de fin de mes `Débito 5160 / 5260 <-> Crédito 1592` (`[X]` Completado 2026-12-04).
- **Deterioro y Bajas:** Retiro por obsolescencia, deterioro NIC 36 y cálculo de utilidad/pérdida en enajenación de activos fijos (`[X]` Completado 2026-12-04).
- **Frontend Angular (Signals + Enterprise Lookup + Impresión Ficha Técnica):** Vista `/dashboard/activos-fijos` (`[X]` Completado 2026-12-04).

### 📌 SPRINT 13: Nómina Electrónica & Seguridad Social (UGPP / DIAN) `[CERRADO & CERTIFICADO]`
- **Contratos Laborales & Devengos:** Sueldo básico, auxilio de transporte, horas extras diurnas/nocturnas/festivas, recargos y bonificaciones (`[X]` Completado 2026-12-04).
- **Deducciones de Ley:** Salud (4%), Pensión (4%), Fondo de Solidaridad Pensional, retención en la fuente laboral Art. 383 (`[X]` Completado 2026-12-04).
- **Aportes Patronales & Provisiones:** EPS patronal (con exoneración Art. 114-1), Pensión (12%), ARL (I–V), Parafiscales y provisión de Cesantías, Intereses, Prima y Vacaciones (`[X]` Completado 2026-12-04).
- **Contabilización Automática & Transmisión DIAN:** Asiento `CAU` de nómina, pago `EGR`, Desprendible imprimible y generación XML / CUNE SHA-384 (`[X]` Completado 2026-12-04).

### ✅ SPRINT 14: Módulo Tributario, Liquidación de Impuestos & Información Exógena DIAN (Medios Magnéticos) — [CERRADO & CERTIFICADO]
- [X] **Mapeo de PUC a Conceptos DIAN:** Configuración de cuentas auxiliares hacia los conceptos de información exógena (`ExogenaMapeoPuc`, lookup PUC, cuantías menores). Completado 2026-12-04.
- [X] **Borradores de Declaraciones Tributarias Oficiales:** Completado 2026-12-04.
  - [X] Formulario 300 (IVA bimestral/cuatrimestral): bases gravadas (19%, 5%), exentas, excluidas, IVA generado vs descontable, con cruce contable de cuenta `2408`.
  - [X] Formulario 350 (Retención en la Fuente mensual): compras, servicios, honorarios, arrendamientos, salarios y **Autorretención Especial Decreto 2201**.
  - [X] Declaración de **ICA territorial y ReteICA** (según municipio DANE y actividades gravadas).
  - [X] **Provisión Impuesto de Renta F110** con verificación de **Tasa Mínima de Tributación (TTD 15% - Ley 2277/2022)**.
- [X] **Motor de Información Exógena Nacional DIAN (Medios Magnéticos):** Completado 2026-12-04.
  - [X] Generación, agrupación automática de **Cuantías Menores (`222222222`)**, y exportación en **XML (esquema DIAN) + CSV**:
    - Formato 1001: Pagos o abonos en cuenta y retenciones practicadas.
    - Formato 1003: Retenciones en la fuente que le practicaron a la empresa.
    - Formato 1005 / 1006: IVA descontable e IVA generado e Impoconsumo.
    - Formato 1007: Ingresos propios recibidos en el ejercicio.
    - Formato 1008 / 1009: Saldos de Cuentas por Cobrar (CxC) y Cuentas por Pagar (CxP) a 31 de diciembre.
    - Formato 1010: Información de socios, accionistas, comuneros o cooperados.
    - Formato 1011 / 1012: Información de declaraciones y saldos en cuentas bancarias.
    - Formato 2276: Certificado de ingresos y retenciones por rentas de trabajo (nómina).
- [X] **Certificados Tributarios:** Certificados imprimibles de Retefuente, ReteIVA, ReteICA y **Formulario 220** (empleados desde `NominaDetalle`) con impresión formal membretada. Completado 2026-12-04.

### ✅ SPRINT 15: Auditoría Contable, Exportación XBRL (Supersociedades) & Certificación Enterprise — [CERRADO & CERTIFICADO]
- [X] **Taxonomía XBRL Oficial:** Exportación XML compatible con STORM / XBRL Express (Supersociedades) para **Grupo 1 (NIIF Plenas)** y **Grupo 2 (NIIF Pymes)** con carátula institucional, contextos y mapeo configurable PUC → XBRL. Completado 2026-12-04.
- [X] **Motor de Pruebas Sustantivas de Revisoría Fiscal:** Verificación automatizada de **Partida Doble (Sumas Iguales)** al 100%, **Continuidad de Consecutivos**, **Cuadre Contabilidad vs. Auxiliares** (CxC, CxP, Inventarios, Activos Fijos) y **Banderas Rojas (Red Flags)**. Completado 2026-12-04.
- [X] **Certificación de Inmutabilidad SHA-256:** Cadena criptográfica encadenada (`secuencia_cadena`, `hash_anterior`, `hash_registro`) en `core_audit_logs` y emisión de **Certificado de Auditoría Enterprise** imprimible con dictamen y puntaje de salud contable. Completado 2026-12-04.

---

## 📜 Historial de Sprints Cerrados

### ✅ SPRINT 9: Facturación Comercial, POS Mostrador, Costeo NIC 2, Notas Crédito NIIF 15 & Cartera CxC (COMPLETADO 100%)
- **Versión de Cierre:** `v0.9.0-sprint9` (29/10/2026).
- **Rama:** `sprint/09-ventas-pos-costeo-cxc` (Fusionada en `develop` y `main`).
- **Logros:**
  - **Facturación Comercial Estándar (`FAC`) & Tiquete POS:** Emisión oficial, liquidación tributaria (IVA 0%, 5%, 19%, INC 8%, retenciones 1355) y medios de pago mixtos (Efectivo + Bancos + Saldo a Crédito).
  - **Costeo Automático de Ventas en Kardex (NIC 2):** Salida a costo promedio ponderado móvil, afectación de existencias por bodega y comprobante automático `Débito 61 <-> Crédito 14`.
  - **Notas Crédito NIIF (`NC-XXXX`):** Motor de reversión no destructiva (devolución física total, parcial y ajustes de precio) con doble asiento contable (comercial en `4175` y costeo en `1435 vs 6135`), reingreso a bodega original y destino financiero (cartera `1305`, dinero `1105/1110` o saldo a favor `2805`).
  - **Módulo de Cartera CxC (NIIF 9) & Pronto Pago:** Control de exigibilidad corriente vs vencida, Recibos de Caja (`ING`) con descuento financiero condicionado (`530535`) sin alterar la base de IVA facturada a la DIAN.
  - **Reportes Analíticos de Cartera:** Estado de Cuenta por Cliente, Extracto Cronológico de Cargos vs Abonos y Matriz de Antigüedad por Edades (Corriente, 1-30, 31-60, 61-90, +90 días).
  - **Gobernanza de los 4 Pilares Documentales & Calidad:** Contabilización obligatoria con estricta partida doble, pistas de auditoría inmutables, impresión membretada formal, 88 pruebas unitarias aprobadas al 100% y build Angular sin errores.

### ✅ SPRINT 8: Artículos, Compras, Entradas de Almacén, Kardex NIIF & CxP Analítico (COMPLETADO 100%)
- **Versión de Cierre:** `v0.8.0-sprint8` (28/10/2026).
- **Rama:** `sprint/08-articulos-inventarios-cxp` (Fusionada en `develop` y `main`).
- **Logros:**
  - **Catálogo Maestro de Artículos (NIC 2):** Soporte de inventariables, servicios y consumibles, impuestos (IVA/INC), cuentas contables y SKU.
  - **Tablas Paramétricas Dinámicas:** Unidades de medida (DIAN/ISO), categorías, bodegas y tipos de movimiento relacionales.
  - **Circuito de Abastecimiento & Compras:** Órdenes de Compra (`OC`), Entradas de Almacén (`EA`) con entregas parciales y cruce de factura de proveedor.
  - **Kardex Multibodega & Promedio Ponderado Móvil:** Valuación en tiempo real bajo NIC 2, control de existencias y notas de ajuste justificadas.
  - **Devoluciones a Proveedor y Cliente:** Vínculo con nota de entrada base, reversión a orden de compra, rechazo por factura pagada o stock cero y contabilización contraria con IVA.
  - **Causación de CxP & Reportes Analíticos:** Estado de Cuenta por Proveedor, Extracto Cronológico y Matriz de Cartera por Edades (0-30, 31-60, 61-90, +90 días).
  - **Gobernanza Contable:** Erradicación de selects tradicionales con Enterprise Lookup Pattern (`PucLookupModal`, `TerceroLookupModal`, `OrdenCompraLookupModal`), 4 Pilares Documentales y 85 pruebas unitarias aprobadas al 100%.

### ✅ SPRINT 7: Tablas Maestras Dinámicas, Integridad Referencial & Reestructuración de Navegación (COMPLETADO 100%)
- **Versión de Cierre:** `v0.7.0-sprint7` (18/10/2026).
- **Rama:** `sprint/07-tablas-maestras-dinamicas`.
