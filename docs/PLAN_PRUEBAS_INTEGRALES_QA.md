# Plan Maestro de Pruebas Integrales (QA Contable, Tributario & ERP) — PACYOLO

Este documento define la matriz oficial de verificación **End-to-End (E2E)** de **PACYOLO**, diseñada bajo criterios de **Revisoría Fiscal, NIIF Colombia, Normativa Tributaria DIAN y Aseguramiento de Calidad Enterprise**.

---

## 1. Arquitectura de Validación

1. **Suite E2E Automatizada contra PostgreSQL Real (`pacyolo-backend/test/full-cycle.e2e-spec.ts`):**
   - Levanta la aplicación NestJS completa (`AppModule`) con `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) y prefijo `/api/v1`.
   - Crea una empresa de pruebas aislada (`NIT 901999888`) con usuarios de distintos roles (`ADMIN_EMPRESA`, `AUXILIAR_CONTABLE`, `AUDITOR_CONSULTA`) y ejecuta los **10 Circuitos Integrales** en orden cronológico real.
   - Emite automáticamente el archivo **`docs/REPORTE_PRUEBAS_INTEGRALES.md`** con el resultado real de cada caso, cifras contables verificadas y estado (`PASS` / `FAIL`).
2. **Validación UI / Documental en Navegador (`pacyolo-web`):**
   - Verifica Lookup Modals (PUC/Terceros), alertas propias (`NotificationService`), impresión formal membretada y descarga de XML/CSV.

---

## 2. Matriz de los 10 Circuitos Integrales

| Circuito | Módulo(s) | Casos Positivos & Negativos | Invariantes Contables / Tributarios |
| :--- | :--- | :--- | :--- |
| **C1** | Auth, RBAC, Multi-Tenant & Parámetros | Login JWT, rechazo sin token (`401`), rechazo DTO con campos extra (`400`), bloqueo de escritura para `AUDITOR_CONSULTA` (`403`), aislamiento por `empresa_id`, consulta de tablas maestras | Cero fuga de datos entre empresas; RBAC estricto |
| **C2** | PUC, Terceros, Impuestos & Libro Diario | Precarga/creación PUC, creación de terceros (cliente, proveedor, empleado, socio), rechazo de asiento descuadrado (`400`), rechazo de cuenta con tercero obligatorio sin tercero (`400`), creación de asiento válido | Sumas Iguales (`Débito = Crédito`) |
| **C3** | Abastecimiento, Inventarios NIC 2 & CxP | Creación de Artículo y Bodega; Orden de Compra `OC` (no afecta stock ni PUC); Entrada de Almacén `EA` (sí afecta stock y costo promedio móvil); Causación `CxP` con IVA descontable + Retefuente; Pago `EGR`; **Negativo:** bloqueo de anulación de `EA` con stock comprometido | `OC` = 0 impacto contable; Kardex valorado = `1435` |
| **C4** | Ventas, POS, Costeo NIC 2, NC & CxC | Venta comercial / factura (`4135` + `2408` + `1305` + costeo `6135` vs `1435`); Nota Crédito devolución parcial; Recaudo `ING` con descuento pronto pago (`530535`) | Base IVA inalterada por descuento financiero; saldo `1305` = auxiliar CxC |
| **C5** | Tesorería (Cajas Menores & Bancos) | Apertura de caja menor, registro de vale, **Negativo:** bloqueo de anulación de apertura con vales activos, arqueo y reembolso | Cuadre físico + vales = fondo asignado |
| **C6** | Activos Fijos (NIC 16 / NIC 36) | Alta de activo (`1524`), depreciación mensual (`5160` vs `1592`), **Negativo:** bloqueo de doble depreciación en el mismo período, deterioro NIC 36 y baja | Valor en libros `15` neto = auxiliar Activos Fijos |
| **C7** | Nómina Electrónica, UGPP & Prestaciones | Creación de empleado + parámetros nómina, liquidación periódica (devengados, salud, pensión, retención), provisión prestaciones (prima, cesantías, intereses, vacaciones), generación XML DIAN + CUNE y causación contable | CUNE SHA-384 válido; provisiones causadas en `25`/`26` |
| **C8** | Cierres, NIC 21, Libros & 5 EEFF NIIF | Pre-cierre mensual, bloqueo de asiento en período cerrado, cierre anual `CIE`, consulta de ESF, ERI, ECP, Flujos NIC 7 y Libros Oficiales | Ecuación Patrimonial `Activo = Pasivo + Patrimonio` |
| **C9** | Tributario & Información Exógena DIAN | Liquidación F300 (IVA), F350 (Retefuente + Autorretención Decreto 2201), ICA Territorial, Provisión Renta F110 (TTD 15%); Exógena `1001`/`1007`/`2276` con Cuantías Menores (`222222222`), XML/CSV y Formulario 220 | Cruce exacto entre saldos contables (`2408`, `2365`) y borradores fiscales |
| **C10** | Auditoría Enterprise & XBRL Supersociedades | Ejecución integral `POST /auditoria-enterprise/ejecutar`, validación de Partida Doble, Consecutivos, Cuadre de 4 Auxiliares, Banderas Rojas, Cadena SHA-256 en `core_audit_logs`, Dictamen e Instancia XML XBRL (Grupo 1 / Grupo 2) | Cadena SHA-256 íntegra; XML XBRL `<xbrli:xbrl>` válido |

---

## 3. Protocolo de Validación UI / Documental (Manual en Navegador)

1. **Enterprise Lookup Pattern:** Verificar que en Asientos, Compras, Ventas, Tributario y Auditoría XBRL la selección de PUC y Terceros abra el modal de búsqueda instantánea sin `<select>` nativos masivos.
2. **Notificaciones Propias:** Confirmar que errores de validación y éxitos muestren banners estilizados (`NotificationService`) y nunca `window.alert`/`confirm`.
3. **Impresión Formal Membretada:** Probar vista de impresión en Comprobante de Diario, Estado de Cuenta CxC/CxP, Certificado Retefuente / F220 y Dictamen de Auditoría Enterprise (datos fiscales, consecutivo, totales y firmas).
4. **Descargas XML / CSV:** Descargar y abrir el XML de Nómina DIAN, XML/CSV de Exógena DIAN y XML XBRL Supersociedades.
