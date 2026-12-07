# Plan Maestro de Pruebas Integrales (UAT) — Módulo de Activos Fijos y Propiedad, Planta y Equipo (NIC 16 / NIC 36)

Este plan cubre de extremo a extremo todas las operaciones posibles en el módulo **Activos Fijos** de **PACYOLO** (`/dashboard/activos-fijos`), verificando simultáneamente:
1. Operación funcional en la interfaz Angular (Signals, Lookup Modals, paginación y validación DTO).
2. Contabilización automática por partida doble (`CAU` y `AJU`) y protección de integridad causal (Pilares 1–5).
3. Recálculo NIIF de depreciación mensual, deterioro NIC 36, enajenación con utilidad/pérdida, bajas, reversiones LIFO y anulaciones.
4. Conciliación contable en **Auditoría Enterprise (`Propiedad Planta y Equipo Neto (15)`)**, **Libro Diario** e **Impresión Formal de Hoja de Vida**.

---

## 0. Pre-requisitos y Preparación de Datos Base

1. **Período Contable Abierto:** Verificar en **Contabilidad → Períodos** que el mes de prueba (ej. `Año 2026`, `Mes 12` o el mes actual) esté en estado `ABIERTO`.
2. **Cuentas PUC NIIF disponibles (auto-sembradas en la empresa):**
   - `1528` (o subcuenta `152805` creada si deseas más detalle): **Equipo de Computación y Comunicación** (Naturaleza Débito).
   - `1524`: **Equipo de Oficina** (Naturaleza Débito).
   - `1592`: **Depreciación Acumulada** (Naturaleza Crédito / Valuación de Activo).
   - `1599`: **Provisiones / Deterioro Acumulado PPE** (Naturaleza Crédito / Valuación de Activo).
   - `5160`: **Gasto Depreciación** (Naturaleza Débito).
   - `5199`: **Gasto Pérdida por Deterioro PPE** (Naturaleza Débito).
   - `424540`: **Utilidad en Venta de Propiedad, Planta y Equipo** (Naturaleza Crédito).
   - `531035`: **Pérdida en Venta y Retiro de Bienes** (Naturaleza Débito).
   - `11100501` (**Bancos Moneda Nacional**) y `220505` / `233595` (**Proveedores / Acreedores Varios**) como contrapartidas.
   > **Nota:** Si tu tenant ya existía antes de esta actualización, al abrir `/dashboard/activos-fijos` el backend auto-siembra automáticamente cualquier cuenta PPE/Deterioro/Enajenación faltante del catálogo base (`1516`, `1520`, `1540`, `1599`, `4245`, `424540`, `5199`, `5310`, `531035`).
3. **Tercero Comprador (para Escenario 8):** Tener creado un cliente o tercero en **Contabilidad → Terceros** (ej. NIT `900555444` - `Inversiones del Sur S.A.S.`).
4. **Regla de Cálculos Esperados:** Usaremos cifras exactas divisibles para validar cada peso en pantalla y en el Libro Diario.

---

## Matriz Completa de Pruebas (13 Escenarios)

### Prueba 0 — CRUD Paramétrico de Categorías y Ubicaciones Físicas e Integridad Referencial
- **Objetivo:** Verificar que **Categoría** y **Ubicación Física** en Activos Fijos no son campos quemados ni texto libre desconectado, sino catálogos paramétricos administrados desde **Parámetros del Sistema**, con protección estricta contra anulación, eliminación o mutación de código cuando están asociados a un activo.
- **Dónde:** `Configuración → Parámetros del Sistema` (`/dashboard/parametros`) → Grupo **🏢 Activos Fijos (NIC 16)**:
  1. **Categorías de Activos Fijos** (`categorías-activos`):
     - Clic en **+ Nuevo Registro** → Código `EQUIPO_LAB`, Nombre `Equipos de Laboratorio QA`, Vida útil sugerida `48` meses → **Guardar**.
     - Probar **✏️ Editar** (antes de asociar): cambiar nombre a `Equipos Especiales QA` y guardar → luego regresar a `Equipos de Laboratorio QA`.
     - Probar **Anular** y luego **Reactivar** en una segunda categoría de prueba sin usos (`TEMP_CAT`, `Categoría Temporal`), confirmando que mientras está inactiva **no aparece** en el selector del formulario de Activos Fijos, y que **🗑️ Eliminar** funciona cuando no es oficial del sistema ni tiene asociaciones.
  2. **Ubicaciones Físicas (Activos)** (`ubicaciones-activos`):
     - Clic en **+ Nuevo Registro** → Código `LAB-QA`, Nombre `Laboratorio QA Piso 2`, Responsable `Ana María Gómez`, Dirección `Torre B - Piso 2` → **Guardar**.
- **Prueba de Integridad Referencial (al asociar en Activos Fijos):**
  1. Ir a `Contabilidad → Activos Fijos → + Nuevo Activo` y seleccionar Categoría `EQUIPO_LAB` (observar que sugiere `48` meses de vida útil automáticamente) y Ubicación Física `LAB-QA`. Guardar un activo (o usar `ACT-QA-01` de la Prueba 1).
  2. Regresar a `Parámetros del Sistema → Activos Fijos (NIC 16)`:
     - **Esperado:** Tanto `EQUIPO_LAB` como `LAB-QA` muestran el badge **`1 en uso`**.
     - El botón de anulación muestra **`🔒 Bloqueado`** y está deshabilitado (`disabled`), el botón **`🗑️` (Eliminar)** queda bloqueado, y el backend (`PATCH /parametros/.../estado` o `POST .../anular` o `DELETE`) responde `400 Bad Request` si se intenta invocar directamente.
     - Al pulsar **✏️ Editar** sobre la ubicación asociada, el campo **Código** está protegido (`🔒 Asociado (1 usos)`), mientras que editar el **Nombre** o **Responsable** actualiza correctamente y sincroniza el nombre visible en los activos vinculados.

---

### Prueba 1 — Alta de Activo con Contabilización Automática (`CAU`) y Validación Contable
- **Objetivo:** Verificar que al adquirir e incorporar un activo nuevo desde el ERP, nazca tanto su ficha técnica como el comprobante contable `CAU`, evitando descuadres en Auditoría Enterprise.
- **Dónde:** `Contabilidad → Activos Fijos → + Nuevo Activo`
- **Datos a ingresar:**
  - Código: `ACT-QA-01`
  - Nombre: `Servidor Rack Enterprise QA`
  - Categoría: `EQUIPO_COMPUTO` | Responsable / Ubicación: `TI / Datacenter`
  - Fecha Adquisición: `2026-12-01` (o día `01` del mes abierto) | Fecha Inicio Depreciación: misma fecha
  - Costo Adquisición: `12,500,000` | Valor Residual (Salvamento): `500,000` | Vida Útil (meses): `60`
  - Marcar **Contabilizar adquisición automáticamente (`CAU`)**: **Activado (✔)**
  - Cuenta Activo PPE: `1528` (Equipo de Computación y Comunicación)
  - Cuenta Depreciación Acumulada: `1592`
  - Cuenta Gasto Depreciación: `5160`
  - Cuenta Deterioro Acumulado (Opcional): `1599`
  - Contrapartida Adquisición: `11100501` (Bancos) o `220505` (Proveedores)
- **Resultado esperado:**
  - Tarjeta creada con estado `ACTIVO`, `Valor en Libros = $12,500,000`, `Dep. Acum. = $0`, cuota mensual proyectada `($12,500,000 - $500,000) / 60 = $200,000/mes`.
  - Se visualiza el chip/consecutivo de asiento `CAU-XXXX` en la ficha de movimiento `ALTA`.
  - En **Contabilidad → Libro Diario**, existe `CAU-XXXX`:
    - Débito `1528`: `$12,500,000`
    - Crédito `11100501` (o `220505`): `$12,500,000`

---

### Prueba 2 — Alta de Activo por Migración / Saldo Inicial (Sin Comprobante `CAU`)
- **Objetivo:** Validar el ingreso de activos históricos cuyo costo ya reside en el saldo inicial de contabilidad (`APE`).
- **Pre-requisito contable (para mantener Auditoría Enterprise en `$0.00`):**
  - En **Contabilidad → Libro Diario → + Nuevo Comprobante Manual**, si la cuenta `1524` todavía está en `$0.00`, registrar un comprobante tipo **`APE`** (Apertura) por `$3,600,000` (Débito `1524` `$3,600,000` ↔ Crédito `3105` Capital Suscrito y Pagado `$3,600,000`).
- **Dónde:** `Contabilidad → Activos Fijos → + Nuevo Activo`
- **Datos a ingresar:**
  - Código: `ACT-QA-02` | Nombre: `Escritorio Ejecutivo Gerencia`
  - Categoría: `MUEBLES_ENSERES` | Costo: `3,600,000` | Salvamento: `0` | Vida Útil: `36` meses
  - **Desmarcar** *Contabilizar adquisición automáticamente (`CAU`)*.
  - Cuentas: Activo `1524`, Dep. Acum. `1592`, Gasto `5160`.
- **Resultado esperado:**
  - El campo de contrapartida desaparece dinámicamente y no se exige para guardar.
  - Se crea `ACT-QA-02` con estado `ACTIVO`, `Valor en Libros = $3,600,000` y movimiento `ALTA` con `asiento_id = null` (sin generar comprobante duplicado).
  - En el modal de edición posterior de este activo (antes de depreciarlo), los campos económicos siguen editables.

---

### Prueba 3 — Edición Protegida vs. Edición Libre (Integridad Histórica)
- **Objetivo:** Verificar que los campos administrativos puedan actualizarse siempre, pero los parámetros económicos queden bloqueados si el activo ya tiene asiento de alta o depreciaciones/movimientos.
- **Acciones:**
  1. Abrir **✏️ Editar** sobre `ACT-QA-01` (que tiene `CAU-XXXX`).
     - **Esperado:** Campos `costo_adquisicion`, `valor_residual`, `vida_util_meses`, `fecha_adquisicion` y `cuenta_activo_id` están **deshabilitados** con alerta informativa; los campos `nombre`, `categoria`, `ubicacion`, `responsable`, `serial` y `placa_inventario` sí permiten editarse (ej. cambiar ubicación a `Sala Servidores Piso 2`) y guardan vía `PATCH /activos-fijos/:id`.
  2. Abrir **✏️ Editar** sobre `ACT-QA-02` (sin asiento `CAU` y sin depreciaciones).
     - **Esperado:** Permite ajustar `vida_util_meses` (ej. cambiar de `36` a `48` meses → nueva cuota `3,600,000 / 48 = $75,000/mes`) y volver a dejarla en `36` (`$100,000/mes`).
  3. **Prueba Negativa (API/DTO):** Intentar editar un valor negativo o enviar `PATCH` directo sobre `costo_adquisicion` de `ACT-QA-01` → **Esperado:** Backend responde `400 Bad Request` impidiendo mutación estructural.

---

### Prueba 4 — Prueba Negativa de Cuentas PUC y Validación de Reglas NIIF
- **Objetivo:** Confirmar que no se permiten inconsistencias financieras o cuentas de otro tenant.
- **Acciones:**
  1. En `+ Nuevo Activo`, intentar guardar con `Valor Residual = 15,000,000` y `Costo = 10,000,000` → **Esperado:** Error `400`: el valor residual no puede superar o igualar el costo cuando hay depreciación/inconsistencia o alerta de validación en frontend.
  2. Intentar guardar con cuenta de gasto `5160` en el campo de Activo o sin seleccionar las 3 cuentas obligatorias → **Esperado:** Botón bloqueado / error claro sin permitir envío.

---

### Prueba 5 — Depreciación Mensual en Lote (Línea Recta) + Prevención de Duplicidad
- **Objetivo:** Ejecutar el proceso batch de cierre mensual de depreciación para todos los activos elegibles y verificar el asiento `AJU`.
- **Dónde:** Botón **📉 Depreciar Mes** en barra superior de Activos Fijos.
- **Datos a ingresar:**
  - Año: `2026` | Mes: `12` (mismo período abierto de `ACT-QA-01` y `ACT-QA-02`)
  - Fecha Comprobante: `2026-12-31` (o último día del mes)
- **Cálculo esperado:**
  - `ACT-QA-01`: `($12,500,000 - $500,000) / 60 = $200,000` → `Dep. Acum. = $200,000`, `Valor en Libros = $12,300,000`.
  - `ACT-QA-02`: `($3,600,000 - $0) / 36 = $100,000` → `Dep. Acum. = $100,000`, `Valor en Libros = $3,500,000`.
  - Comprobante `AJU-XXXX`:
    - Débito `5160`: `$300,000` (`$200,000 + $100,000`)
    - Crédito `1592`: `$300,000`
- **Prueba Negativa (Idempotencia / Duplicidad):**
  - Volver a ejecutar **📉 Depreciar Mes** para el mismo año `2026` y mes `12`.
  - **Esperado:** El backend informa `400 Bad Request` (`No hay activos activos pendientes por depreciar para 2026-12`) porque todos los activos elegibles ya tienen corrida `DEPRECIACION` en ese período. No duplica asiento.

---

### Prueba 6 — Reversión LIFO de Depreciación Mensual
- **Objetivo:** Validar que un error de cierre mensual pueda reversarse limpiamente, siempre que sea el **último** período depreciado (LIFO).
- **Dónde:** Modal **📉 Depreciar Mes → pestaña/sección ↩️ Reversar Depreciación Mensual** (o botón **↩️ Reversar Depreciación**).
- **Acciones:**
  1. Indicar Año `2026`, Mes `12` y Motivo `Corrección prueba UAT cierre diciembre`.
  2. Confirmar reversión.
- **Resultado esperado:**
  - El comprobante `AJU-XXXX` queda **ANULADO** en Libro Diario (reversible vía subsistema Activos Fijos).
  - Se registran movimientos `REVERSO_DEPRECIACION` en el historial de `ACT-QA-01` y `ACT-QA-02`.
  - `ACT-QA-01` vuelve a `Dep. Acum. = $0` y `Valor en Libros = $12,500,000`; `ACT-QA-02` vuelve a `Dep. Acum. = $0` y `Valor en Libros = $3,600,000`.
  3. **Volver a correr Prueba 5 (`2026-12`):** Como el período fue reversado, el sistema **sí permite** volver a depreciar `2026-12` generando un nuevo `AJU-XXXX` por `$300,000`. (Dejar `2026-12` depreciado para las siguientes pruebas).

---

### Prueba 7 — Deterioro de Valor (NIC 36) + Recálculo Prospectivo de Depreciación (NIC 16.63)
- **Objetivo:** Registrar una pérdida por deterioro sobre `ACT-QA-01` y validar: (a) asiento contable `5199` vs `1599`, (b) actualización de valor en libros, y (c) recálculo prospectivo de la cuota de depreciación sobre los meses restantes.
- **Estado previo de `ACT-QA-01`:** Costo `$12,500,000`, Salvamento `$500,000`, Vida útil `60` meses, Depreciado `1` mes (`$200,000`), Valor en Libros actual `$12,300,000`, Meses restantes: `59`.
- **Dónde:** En la fila de `ACT-QA-01`, botón **⚠️ Deterioro**.
- **Datos a ingresar:**
  - Fecha movimiento: `2026-12-31`
  - Valor del deterioro: `5,900,000` (escogido exactamente divisible entre `59` meses restantes)
  - Cuenta Gasto Deterioro: `5199` (Pérdida por Deterioro PPE)
  - Cuenta Deterioro Acumulado: `1599` (Provisiones / Deterioro Acumulado PPE)
  - Observaciones: `Daño físico parcial fuente redundante servidor`
- **Resultado esperado:**
  - `ACT-QA-01` actualiza `Deterioro Acumulado = $5,900,000` y `Valor en Libros = $12,300,000 - $5,900,000 = $6,400,000`.
  - Comprobante `AJU-XXXX`:
    - Débito `5199`: `$5,900,000`
    - Crédito `1599`: `$5,900,000`
  - **Validación NIC 16.63 (Recálculo prospectivo):** La nueva base depreciable restante es `Valor en Libros ($6,400,000) - Salvamento ($500,000) = $5,900,000` dividida en `59` meses restantes = **`$100,000/mes`** (antes era `$200,000/mes`).
  - *Opcional si deseas comprobar la cuota:* Abrir el siguiente mes contable (`2027-01`) y correr **Depreciar Mes `2027-01`** → la cuota de `ACT-QA-01` debe ser exactamente **`$100,000`**, no `$200,000`.
- **Prueba Negativa:** Intentar registrar otro deterioro por `$10,000,000` (superior a valor en libros - salvamento) → **Esperado:** Rechazo `400 Bad Request`.

---

### Prueba 8 — Enajenación / Venta con Pérdida y Cancelación de Deterioro (`1599`)
- **Objetivo:** Vender `ACT-QA-01` por debajo de su valor en libros y verificar que el asiento cancele **tanto** la Depreciación Acumulada (`1592`) **como** el Deterioro Acumulado (`1599`) además del Costo (`1528`), reconociendo la pérdida en `531035`.
- **Estado previo de `ACT-QA-01`:** (si solo depreciaste `2026-12`): Costo `$12,500,000`, Dep. Acum. `$200,000`, Det. Acum. `$5,900,000`, Valor en Libros `$6,400,000`.
- **Dónde:** Fila `ACT-QA-01` → **🏷️ Baja / Venta**.
- **Datos a ingresar:**
  - Tipo operación: `VENTA`
  - Fecha baja/venta: `2026-12-31`
  - Valor de Venta: `5,000,000` (Pérdida esperada = `$6,400,000 - $5,000,000 = $1,400,000`)
  - Tercero / Comprador: Seleccionar tercero `900555444` (`Inversiones del Sur S.A.S.`) vía Lookup
  - Cuenta Ingreso / Banco: `11100501`
  - Cuenta Utilidad en Venta: `424540`
  - Cuenta Pérdida en Baja/Venta: `531035`
  - Observaciones: `Venta equipo servidor con falla fuente`
- **Resultado esperado:**
  - Estado del activo cambia a `VENDIDO` con `Valor en Libros = $0`.
  - Comprobante contable en Libro Diario con partida doble exacta (`$12,500,000 = $12,500,000`):
    - Débito `11100501` (Bancos): `$5,000,000`
    - Débito `1592` (Dep. Acum. cancelada): `$200,000`
    - Débito `1599` (Deterioro Acum. cancelado): `$5,900,000`
    - Débito `531035` (Pérdida en venta PPE): `$1,400,000`
    - Crédito `1528` (Costo histórico dado de baja): `$12,500,000`

---

### Prueba 9 — Enajenación / Venta con Utilidad (`424540`)
- **Objetivo:** Vender un activo por encima de su valor en libros y verificar reconocimiento de utilidad en `424540`.
- **Estado previo de `ACT-QA-02`:** Costo `$3,600,000`, Dep. Acum. `$100,000`, Deterioro `$0`, Valor en Libros `$3,500,000`.
- **Dónde:** Fila `ACT-QA-02` → **🏷️ Baja / Venta**.
- **Datos a ingresar:**
  - Tipo: `VENTA` | Fecha: `2026-12-31`
  - Valor Venta: `4,200,000` (Utilidad esperada = `$4,200,000 - $3,500,000 = $700,000`)
  - Banco: `11100501` | Utilidad: `424540` | Pérdida: `531035`
- **Resultado esperado:**
  - Estado cambia a `VENDIDO`, `Valor en Libros = $0`.
  - Comprobante contable (`$4,300,000 = $4,300,000`):
    - Débito `11100501` (Bancos): `$4,200,000`
    - Débito `1592` (Dep. Acum. cancelada): `$100,000`
    - Crédito `1524` (Costo histórico): `$3,600,000`
    - Crédito `424540` (Utilidad en venta PPE): `$700,000`

---

### Prueba 10 — Baja Física / Obsolescencia sin Valor de Venta (`BAJA_OBSOLESCENCIA`)
- **Objetivo:** Dar de baja un activo siniestrado u obsoleto sin contraprestación en dinero, reconociendo el saldo neto pendiente en `531035`.
- **Preparación:** Crear `ACT-QA-03` (`Impresora Térmica`, Categoría `EQUIPO_COMPUTO`, Costo `1,000,000`, Salvamento `0`, Vida útil `10`, Contabilizar Alta `✔` contra `11100501`, cuenta `1528`/`1592`/`5160`).
- **Dónde:** Fila `ACT-QA-03` → **🏷️ Baja / Venta**.
- **Datos a ingresar:**
  - Tipo: `BAJA_OBSOLESCENCIA` | Fecha: `2026-12-31`
  - Cuenta Pérdida en Baja: `531035`
  - Observaciones: `Cortocircuito irreparable`
- **Resultado esperado:**
  - Estado cambia a `DADO_DE_BAJA`, `Valor en Libros = $0`.
  - Comprobante contable:
    - Débito `531035`: `$1,000,000`
    - Crédito `1528`: `$1,000,000`

---

### Prueba 11 — Anulación de Alta Sin Historial vs. Bloqueo LIFO (Pilar 5)
- **Objetivo:** Verificar que un activo recién creado sin depreciaciones/deterioro/baja pueda anularse reversando su comprobante `CAU`, mientras que uno con historial quede protegido.
- **Acciones:**
  1. **Bloqueo LIFO (Prueba Negativa):** Intentar pulsar **🚫 Anular** sobre `ACT-QA-01` o `ACT-QA-02` (o sobre un activo nuevo al que se le haya aplicado una depreciación).
     - **Esperado:** El sistema bloquea o responde `400 Bad Request` indicando que primero debe reversar depreciaciones/movimientos posteriores (Pilar 5).
  2. **Anulación Válida:** Crear `ACT-QA-04` (`Silla Ergonómica Error`, Costo `800,000`, Contabilizar Alta `✔` con `1524` vs `220505`). Sin depreciarlo, pulsar **🚫 Anular** e ingresar motivo `Registro duplicado en ficha`.
     - **Esperado:**
       - `ACT-QA-04` pasa a estado **`ANULADO`** y `Valor en Libros = $0`.
       - Su asiento de alta `CAU-XXXX` pasa automáticamente a estado `ANULADO` en Libro Diario.
       - Se registra movimiento `ANULACION` y pista inmutable en `aud_pistas`.
  3. **Protección Libro Diario (Pilar 5):** Ir a **Contabilidad → Libro Diario**, localizar un comprobante originado por Activos Fijos (`origen_sistema = 'ACTIVOS_FIJOS'`) e intentar anularlo directamente desde Libro Diario → **Esperado:** El Libro Diario prohíbe anular asientos de subsistemas y exige hacerlo desde Activos Fijos.

---

### Prueba 12 — Hoja de Vida Imprimible, Seguridad Multi-Tenant y Cuadre Final en Auditoría Enterprise
- **Objetivo:** Verificar trazabilidad documental, aislamiento multi-tenant y cuadre contable al centavo.
- **Acciones:**
  1. **Impresión Formal:** En el modal **👁️ Detalle** de `ACT-QA-01`, hacer clic en **🖨️ Imprimir Hoja de Vida**.
     - **Esperado:** Vista previa membretada con datos fiscales de la empresa, código, serial/placa, costo histórico, valor residual, vida útil, depreciación acumulada, deterioro acumulado, valor en libros, tabla cronológica completa de movimientos (`ALTA`, `DEPRECIACION`, `DETERIORO`, `VENTA`) con su número de comprobante `CAU`/`AJU` y 3 líneas de firma (**Elaboró / Responsable**, **Revisó / Contabilidad**, **Aprobó / Gerencia**).
  2. **Filtros y Paginación:** Probar filtro por texto (`ACT-QA`), por categoría y por estado (`ACTIVO`, `VENDIDO`, `DADO_DE_BAJA`, `ANULADO`) en la tabla principal.
  3. **Auditoría Enterprise & ESF (`0.00` de Descuadre):**
     - Ir a **Auditoría Enterprise → Conciliación Automática de Auxiliares**.
     - Verificar la fila **Propiedad Planta y Equipo Neto (15)**:
       - `Saldo Contable (PUC 15)` debe coincidir **exactamente** (`Diferencia = $0.00`) con `Saldo Auxiliar Activos Fijos` (`ACTIVO` + `TOTALMENTE_DEPRECIADO`, excluyendo `VENDIDO`, `DADO_DE_BAJA`, `ANULADO`).
       - *(Nota: Si la empresa tenía saldos históricos previos de prueba antes de ejecutar este plan sin ficha en `act_activos_fijos`, recuerda que las adquisiciones nuevas y sus depreciaciones/bajas aquí probadas mantienen diferencia neta `$0.00`).*
  4. **Aislamiento Multi-Tenant:** Si tienes dos empresas (`Tenant A` y `Tenant B`), cambiar de empresa desde el selector/login y recargar `/dashboard/activos-fijos` → **Esperado:** Ningún activo ni cuenta PUC de `Tenant A` aparece en `Tenant B`.

---

## Criterio de Aprobación Global
- 100% de los comprobantes `CAU` y `AJU` generados cuadran en partida doble (`Débito == Crédito`).
- Ninguna acción destructiva usa popups nativos (`alert`/`confirm`/`prompt`); todas emplean el sistema interno de notificaciones y modales.
- Toda operación crítica queda auditada en `aud_pistas` con usuario y timestamp.
