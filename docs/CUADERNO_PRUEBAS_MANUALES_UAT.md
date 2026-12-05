# Cuaderno Maestro de Pruebas Manuales (UAT) — Ejercicio Contable Completo de Empresa en PACYOLO

Este cuaderno simula **1 mes completo de operación real de una empresa colombiana** desde cero hasta el cierre, declaraciones tributarias y auditoría final. Cada ejercicio indica **dónde hacerlo**, **qué digitar**, **qué asiento contable y efecto en inventario/cartera/bancos debe devolver el sistema**, y **cómo validar el Balance de Prueba al final**.

---

## ESCENARIO BASE: "COMERCIALIZADORA ANDINA QA S.A.S."

### Módulo 0 — Acceso, Multi-Tenant & Bootstrap Inicial
- **Dónde:** Pantalla de Login (`http://localhost:4200`) → Botón superior **Empresas** (o API `POST /api/v1/empresas`) y **Seguridad → Usuarios**.
- **Qué hacer:**
  1. Probar el **CAPTCHA de 5 dígitos** ingresando un código errado → **Esperado:** Error de validación y recarga automática del SVG.
  2. Probar el **ojito (`👁️`/`🙈`)** y entrar con los 5 dígitos correctos. Si el usuario tiene varias empresas, seleccionar la empresa en el paso **Selecciona la Empresa (Tenant)**.
  3. Verificar arriba a la derecha **☀️ Claro / 🌙 Oscuro** y **🔑 Cambiar Clave**.
- **Qué debe haber heredado la empresa nueva:** PUC NIIF completo, Reglas Tributarias (`IVA_19_DESCONTABLE`, `IVA_19_GENERADO`, `RETEFUENTE_*`, `RETEICA`) y Plantillas de Mapeo (`COMPRA_INVENTARIO`, `VENTA_MERCANCIA`).

---

## MÓDULO 1 — Aporte Inicial de Capital (Libro Diario)
- **Dónde:** `Contabilidad → Libro Diario → + Nuevo Comprobante`
- **Qué hacer:** Registrar el aporte inicial de socios por **`$100,000,000`** en bancos.
  - Tipo: `DIA` (Diario) | Fecha: primer día del mes | Glosa: `Aporte inicial de capital social`.
  - Línea 1: Cuenta `11100501` (Bancos) | Tercero: Socio | **Débito:** `$100,000,000`
  - Línea 2: Cuenta `31150501` (Aportes Sociales) | Tercero: Socio | **Crédito:** `$100,000,000`
  - **Prueba Negativa:** Intentar guardar con Crédito `$99,000,000` → **Esperado:** Rechazo por partida doble.
- **Resultado esperado:** Comprobante contabilizado. En Balance: `11100501 = $100,000,000`, `31150501 = $100,000,000`.

---

## MÓDULO 2 — Maestros: Terceros (con PDF RUT), Bodega & Artículos
1. **Terceros (`Contabilidad → Terceros`):**
   - Clic en **+ Ficha Completa** → Clic en **📄 Importar PDF RUT** y subir un PDF real del RUT DIAN → **Esperado:** Autocompleta NIT, DV, razón social, dirección, email, CIIU y régimen.
   - Crear/verificar 3 terceros:
     - **Proveedor:** Persona Jurídica, Régimen Responsable de IVA (`900111222`).
     - **Cliente:** Persona Jurídica o Natural (`1010202030`).
     - **Empleado:** Persona Natural (`1020304050`).
2. **Parámetros e Inventarios (`Parámetros` y `Abastecimiento & Stock → Artículos`):**
   - Crear Bodega `BOD-01` (`Bodega Principal`), Categoría `MERC` y Unidad `UND`.
   - Crear artículo inventariable **`PROD-01`** (`Portátil Empresarial`, IVA `19%`, Costo ref. `$100,000`, Precio venta `$180,000`).

---

## MÓDULO 3 — Compras, Entrada de Almacén, Causación CxP, Devolución y Pago

### 3.1 Orden de Compra (Compromiso Comercial)
- **Dónde:** `Abastecimiento & Stock → Compras → + Nueva Orden de Compra`
- **Datos:** Proveedor `900111222` | Condición: `CREDITO (30 días)` | `20` uds de `PROD-01` a `$100,000` (`IVA 19%`).
- **Esperado:** Total OC = `$2,380,000`. **Kardex sigue en `0` uds** y **Libro Diario no tiene asiento** (la OC no mueve contabilidad ni stock).

### 3.2 Entrada de Almacén (Recepción Física NIC 2)
- **Dónde:** `Abastecimiento & Stock → Inventarios → Entradas de Almacén → + Nueva Entrada`
- **Datos:** Vincular a la OC anterior, recibir las `20` uds a `$100,000`.
- **Esperado:**
  - Stock en Bodega `BOD-01`: **`20` uds** @ costo promedio **`$100,000`**.
  - Kardex valorizado: **`$2,000,000`**.

### 3.3 Causación de Factura en CxP (con IVA, Retefuente y ReteICA)
- **Dónde:** `Abastecimiento & Stock → Compras → Botón Causar en CxP` (sobre la OC).
- **Datos:** Factura `FAC-PROV-001` | Plantilla: `COMPRA_INVENTARIO`.
- **Asiento Contable Esperado (`CAU`):**
  - Débito `1435` (Inventarios): **`$2,000,000`**
  - Débito `2408` (IVA Descontable 19%): **`$380,000`**
  - Crédito `236540` (Retefuente Compras 2.5%): **`$50,000`**
  - Crédito `2368` (ReteICA si aplica, ej. 9.66‰): **`$19,320`** *(si aplica municipio/régimen)*
  - Crédito `220505` (Proveedores Nacionales): **`$2,310,680`** *(o `$2,330,000` sin ReteICA)*
  - **Sumas Iguales:** Débito `$2,380,000` = Crédito `$2,380,000`.
- **Prueba Negativa (Anti-Anulación Huérfana):** Intentar anular la Entrada de Almacén después de haberla causado/vendido → **Esperado:** El sistema bloquea la anulación.

### 3.4 Devolución de Compra a Proveedor (`2` unidades)
- **Dónde:** `Abastecimiento & Stock → Inventarios → Devoluciones / Notas de Ajuste` (o desde la Entrada de Almacén).
- **Datos:** Devolver **`2` uds** de `PROD-01` (`$200,000` + IVA `$38,000` - Retefuente `$5,000` - ReteICA `$1,932` = `$231,068`).
- **Esperado:**
  - Stock baja de `20` a **`18` uds** (Kardex valorizado = `$1,800,000`).
  - Asiento inverso disminuyendo `1435` (`-$200,000`), `2408` (`-$38,000`), `236540` (`-$5,000`), `2368` (`-$1,932`) y reduciendo la deuda en `220505` (saldo CxP = **`$2,079,612`**).

### 3.5 Pago a Proveedor (Comprobante de Egreso `EGR`)
- **Dónde:** `Abastecimiento & Stock → Cuentas por Pagar (CxP) → Botón Pagar`
- **Datos:** Pagar el saldo pendiente (`$2,079,612`) desde Cuenta Bancaria `11100501`.
- **Asiento Contable Esperado (`EGR`):**
  - Débito `220505` (Proveedores): **`$2,079,612`**
  - Crédito `11100501` (Bancos): **`$2,079,612`**
- **Validación:** Saldo CxP del proveedor queda en **`$0.00`** (`PAGADA_TOTAL`), y al imprimir el `EGR` sale membretado en 1 hoja sin desbordes.

---

## MÓDULO 4 — Ventas, Costeo NIC 2, Devolución (Nota Crédito) y Recaudo CxC

### 4.1 Factura de Venta a Crédito (`10` unidades)
- **Dónde:** `Ventas & Cartera → Ventas / POS → + Nueva Factura`
- **Datos:** Cliente `1010202030` | Condición: `CREDITO` | `10` uds de `PROD-01` a `$180,000` (`IVA 19%`).
- **Doble Asiento Contable Esperado:**
  1. **Asiento Comercial:**
     - Débito `13050501` (Clientes CxC): **`$2,142,000`**
     - Crédito `4135` (Ingresos Comercio): **`$1,800,000`**
     - Crédito `2408` (IVA Generado 19%): **`$342,000`**
  2. **Asiento de Costeo Automático NIC 2:**
     - Débito `6135` (Costo de Ventas): **`$1,000,000`** (`10 uds * $100,000`)
     - Crédito `1435` (Inventarios): **`$1,000,000`**
- **Kardex Esperado:** Baja de `18` a **`8` uds** (`$800,000`).

### 4.2 Devolución en Ventas — Nota Crédito NIIF (`2` unidades)
- **Dónde:** `Ventas & Cartera → Ventas / POS → Notas Crédito → + Nueva Nota Crédito`
- **Datos:** Sobre la factura anterior, motivo `DEVOLUCION_PARCIAL`, cantidad **`2` uds**, destino `CARTERA`.
- **Doble Asiento Contable Esperado (`NC`):**
  1. **Reversión Comercial:**
     - Débito `4175` (Devoluciones en Ventas): **`$360,000`**
     - Débito `2408` (IVA Generado revertido): **`$68,400`**
     - Crédito `13050501` (Disminuye CxC): **`$428,400`** → Nuevo saldo CxC = **`$1,713,600`**.
  2. **Reingreso a Kardex (Costeo):**
     - Débito `1435` (Inventarios): **`$200,000`**
     - Crédito `6135` (Costo de Ventas): **`$200,000`** → Stock sube de `8` a **`10` uds** (`$1,000,000`).

### 4.3 Recaudo de Cartera CxC con Descuento por Pronto Pago
- **Dónde:** `Ventas & Cartera → Cuentas por Cobrar (CxC) → Registrar Recaudo`
- **Datos:** Recaudar el saldo (`$1,713,600`) con **Descuento Financiero Pronto Pago = `$50,000`** (Banco recibe **`$1,663,600`**).
- **Asiento Contable Esperado (`ING`):**
  - Débito `11100501` (Bancos): **`$1,663,600`**
  - Débito `530535` (Descuento Comercial Condicionado): **`$50,000`**
  - Crédito `13050501` (Clientes CxC): **`$1,713,600`**
- **Validación clave:** El IVA de la factura (`$342,000 - $68,400 = $273,600`) **NO cambia**; la CxC queda en **`$0.00`**.

---

## MÓDULO 5 — Tesorería: Caja Menor, Vales, Bloqueos y Arqueo
- **Dónde:** `Tesorería & Bancos → Cajas Menores`
- **Qué hacer:**
  1. **Abrir Caja Menor:** Fondo fijo **`$1,000,000`** desde Banco `11100501` (`Débito 110510` vs `Crédito 11100501`).
  2. **Registrar Vale de Gasto:** `$120,000` por papelería (`519530` Papelería) al tercero proveedor.
  3. **Prueba Negativa:** Intentar anular la apertura de la caja menor teniendo el vale activo → **Esperado:** Bloqueo estricto (anti-anulación huérfana).
  4. **Arqueo de Caja Menor:** Contar efectivo físico `$880,000` + vales `$120,000` = `$1,000,000` → Diferencia `$0.00` → Imprimir **Acta Oficial de Arqueo**.
  5. **Reembolso:** Generar reembolso por `$120,000` (`EGR` contra Banco).

---

## MÓDULO 6 — Activos Fijos (NIC 16 / NIC 36)
- **Dónde:** `Contabilidad → Activos Fijos`
- **Qué hacer:**
  1. **Alta de Activo:** `Equipo Cómputo` | Costo: **`$12,000,000`** | Vida útil: `60 meses` | Salvamento: `$0` | Seleccionar **Cuenta Contrapartida de Alta** (`11100501` Banco o `220505` Proveedor) → **Esperado:** Asiento `Débito 1524/1528 $12,000,000` vs `Crédito 1110/2205 $12,000,000`.
  2. **Depreciación del Mes:** Ejecutar depreciación mensual → **Esperado:** Asiento `Débito 5160 $200,000` vs `Crédito 1592 $200,000`. Valor en libros = **`$11,800,000`**.
  3. **Prueba Negativa:** Intentar depreciar el mismo mes otra vez → **Esperado:** Bloqueo `400` (evita doble depreciación).
  4. **Deterioro NIC 36 (Opcional):** Registrar deterioro de `$300,000` → Valor en libros baja a `$11,500,000`.

---

## MÓDULO 7 — Nómina Electrónica Completa (Comisiones + Horas Extras + Prestaciones + Pago)
- **Dónde:** `Contabilidad → Nómina Electrónica`
- **Datos del Contrato (`Empleado 1020304050`):**
  - Salario básico: **`$2,000,000`** | Aplica auxilio de transporte: **Sí (`$200,000`)** | Riesgo ARL: `I`.
- **Novedades al Liquidar el Mes:**
  - Días trabajados: `30`
  - **Horas Extras Diurnas:** **`$150,000`**
  - **Comisiones / Bonificaciones:** **`$350,000`**
- **Cálculo Esperado:**
  - **Total Devengado:** `$2,000,000 + $150,000 + $350,000 + $200,000 (Aux) =` **`$2,700,000`**
  - **IBC Seguridad Social** (excluye auxilio): **`$2,500,000`**
  - **Deducciones Empleado:** Salud `4% ($100,000)` + Pensión `4% ($100,000)` = **`$200,000`**
  - **Neto a Pagar al Empleado:** **`$2,500,000`**
  - **Provisiones Prestaciones Sociales (sobre `$2,700,000` / base vacaciones `$2,000,000`):** Prima `8.33%`, Cesantías `8.33%`, Intereses `1%` mensual sobre cesantías, Vacaciones `4.17%`.
- **Acciones:**
  1. **Causar Nómina (`CAU`):** Genera comprobante contable (`5105` Sueldos/Extras/Comisiones/Aportes/Provisiones vs `2505` Salarios por Pagar `$2,500,000`, `2370` Aportes SS, `2610` Provisiones) y **XML DIAN + CUNE**.
  2. **Pagar Nómina (`EGR`):** Desde el botón **Pagar Nómina** seleccionando Banco `11100501` → Genera `Débito 2505 $2,500,000` vs `Crédito 11100501 $2,500,000`.
  3. **Descargar XML DIAN** e imprimir **Desprendible de Nómina**.

---

## MÓDULO 8 — Validación del Balance de Prueba, Libros Oficiales y 5 EEFF NIIF
- **Dónde:** `Contabilidad → Cierres, Libros & EEFF`
- **Qué verificar en el Balance Jerárquico / Mayor y Balances y ESF:**
  1. **Ecuación Patrimonial:** `Activo = Pasivo + Patrimonio` (**Diferencia = `$0.00`**).
  2. **Saldos Verificados por Cuenta:**
     - `1435 Inventarios`: **`$1,000,000`** (`10` uds restantes @ `$100,000` tras comprar 20, devolver 2, vender 10 y recibir NC de 2).
     - `1305 Clientes CxC`: **`$0.00`** (tras recaudo con pronto pago).
     - `2205 Proveedores CxP`: **`$0.00`** (tras pago de `$2,079,612`).
     - `2408 IVA Netos`: IVA Generado neto (`$342,000 - $68,400 = $273,600`) menos IVA Descontable neto (`$380,000 - $38,000 = $342,000`) = **Saldo a favor `$68,400`**.
     - `1524 / 1592 PPE Neto`: **`$11,800,000`** (o `$11,500,000` si registraste deterioro).
     - `2505 Salarios por Pagar`: **`$0.00`** (ya pagada la nómina).
  3. **Imprimir Libro Oficial NIIF:** Verificar que no aparezca la columna `Ver NITs` y que las cifras quepan en una sola línea.
  4. **Prueba Negativa de Cierre:** Cerrar el mes y luego intentar crear un asiento en ese mes cerrado → **Esperado:** Bloqueado.

---

## MÓDULO 9 — Tributario, Declaraciones y Exógena DIAN
- **Dónde:** `Contabilidad → Tributario & Exógena`
- **Qué hacer y verificar:**
  1. **Formulario 300 (IVA):** Liquidar el bimestre → Debe reflejar exactamente el cruce de `2408` (Generado `$273,600` vs Descontable `$342,000`).
  2. **Formulario 350 (Retención en la Fuente):** Liquidar el mes → Debe reflejar las retenciones practicadas en compras (`$50,000 - $5,000 = $45,000`) + Autorretención especial Decreto 2201 si aplica.
  3. **Exógena DIAN:** Generar Formato `1001` (Pagos) y `2276` (Nómina) y descargar **XML** y **CSV**.
  4. **Certificado F220 / Retefuente:** Seleccionar al empleado / proveedor con el **Lookup Modal** e imprimir certificado membretado.

---

## MÓDULO 10 — Gran Prueba Final: Auditoría Enterprise & XBRL Supersociedades
- **Dónde:** `Contabilidad → Auditoría & XBRL`
- **Qué hacer:**
  1. Clic en **⚡ Ejecutar Auditoría Completa & Certificar**.
  2. **Resultado Esperado:**
     - **Puntaje:** **`100 / 100`** — Dictamen **`LIMPIO`**.
     - **Partida Doble:** `100% Cuadrado`.
     - **Cadena SHA-256:** `Cadena Íntegra`.
     - **Cuadre Contabilidad vs. Auxiliares:** Los 4 módulos (`CxC 1305`, `CxP 22/2335`, `Inventarios 1435`, `PPE 15`) con **Diferencia `0.00` — `✅ Cuadra`**.
  3. Clic en **🖨️ Imprimir Dictamen & Certificado**.
  4. Pestaña **🧬 Exportación XBRL** → Seleccionar `Grupo 2 - NIIF para Pymes` → **Generar Instancia XBRL XML** → Descargar XML y verificar que los totales de `Assets`, `Liabilities`, `Equity` y `Revenue` coinciden con el ESF y ERI.
