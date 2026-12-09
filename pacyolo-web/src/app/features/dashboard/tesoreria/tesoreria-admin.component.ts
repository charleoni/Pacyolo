import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import {
  TesoreriaService,
  CajaMenorItem,
  GastoCajaMenorItem,
  ArqueoCajaMenorItem,
  CuentaBancariaItem,
  ExtractoBancarioItem,
  ConciliacionBancariaItem,
} from '../../../core/services/tesoreria.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { ComprobanteImpresionModalComponent } from '../../../shared/components/comprobante-impresion-modal.component';
import { ActaArqueoImpresionModalComponent } from '../../../shared/components/acta-arqueo-impresion-modal.component';
import { ValeCajaMenorImpresionModalComponent } from '../../../shared/components/vale-caja-menor-impresion-modal.component';
import { ProgramadorPagosComponent } from './programador-pagos.component';
import { CentroPasivosComponent } from '../pasivos/centro-pasivos.component';
import { CajasMayoresComponent } from './cajas-mayores.component';
import { exportarCsv } from '../../../core/utils/export.util';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-tesoreria-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
    ActaArqueoImpresionModalComponent,
    ValeCajaMenorImpresionModalComponent,
    ProgramadorPagosComponent,
    CentroPasivosComponent,
    CajasMayoresComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- HEADER PRINCIPAL -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <div class="flex items-center gap-3">
            <span class="text-3xl">🏦</span>
            <div>
              <h1 class="text-2xl font-black text-white tracking-tight">Tesorería, Cajas Menores & Bancos</h1>
              <p class="text-sm text-slate-400">Control de fondos fijos, libro auxiliar de bancos (1110) y motor de conciliación bancaria NIIF (NIC 7)</p>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            (click)="cambiarPestana('cajas_mayores')"
            [class]="pestanaActiva() === 'cajas_mayores' ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30' : 'bg-slate-800 text-amber-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer">
            <span>🏪</span> Cajas Mayores & Z
          </button>
          <button
            (click)="cambiarPestana('cajas')"
            [class]="pestanaActiva() === 'cajas' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            <span>💵</span> Cajas Menores
          </button>
          <button
            (click)="cambiarPestana('bancos')"
            [class]="pestanaActiva() === 'bancos' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            <span>🏛️</span> Cuentas Bancarias
          </button>
          <button
            (click)="cambiarPestana('conciliacion')"
            [class]="pestanaActiva() === 'conciliacion' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            <span>⚖️</span> Conciliación Bancaria
          </button>
          <button
            (click)="cambiarPestana('programador')"
            [class]="pestanaActiva() === 'programador' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            <span>📅</span> Programador de Pagos
          </button>
          <button
            (click)="cambiarPestana('pasivos')"
            [class]="pestanaActiva() === 'pasivos' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            <span>🏦</span> Centro de Pasivos
          </button>
        </div>
      </div>

      <!-- PESTAÑA 0: CAJAS MAYORES, TURNOS POS & CUADRE Z -->
      @if (pestanaActiva() === 'cajas_mayores') {
        <app-cajas-mayores
          [terceros]="tercerosDisponibles()"
          [cuentasPuc]="cuentasPucDisponibles()"
          [cuentasBancarias]="cuentasBancarias()"
        />
      }

      <!-- ========================================================================= -->
      <!-- PESTAÑA 1: CAJAS MENORES -->
      <!-- ========================================================================= -->
      @if (pestanaActiva() === 'cajas') {
        <!-- Tarjetas de Resumen Cajas Menores -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg">
            <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Fondos Fijos Autorizados</span>
            <div class="text-2xl font-black text-white mt-1">\$ {{ totalFondoFijo() | number:'1.2-2' }}</div>
            <p class="text-xs text-indigo-400 mt-1">Cuentas 110510 asignadas</p>
          </div>
          <div class="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg">
            <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Efectivo Físico Disponible</span>
            <div class="text-2xl font-black text-emerald-400 mt-1">\$ {{ totalEfectivoDisponible() | number:'1.2-2' }}</div>
            <p class="text-xs text-slate-400 mt-1">Disponible para desembolsos menores</p>
          </div>
          <div class="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg">
            <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Vales Legalizados Pendientes</span>
            <div class="text-2xl font-black text-amber-400 mt-1">\$ {{ totalValesPendientes() | number:'1.2-2' }}</div>
            <p class="text-xs text-slate-400 mt-1">Listos para reintegro vía egreso bancario</p>
          </div>
        </div>

        <!-- Tabla de Cajas Menores -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <h2 class="text-lg font-bold text-white flex items-center gap-2">
              <span>💵</span> Catálogo de Cajas Menores
            </h2>
            <button
              (click)="abrirModalCrearCaja()"
              class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2">
              <span>+</span> Crear Caja Menor
            </button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-sm">
              <thead>
                <tr class="bg-slate-800/50 text-slate-400 text-xs uppercase tracking-wider border-b border-slate-800">
                  <th class="p-4">Código / Nombre</th>
                  <th class="p-4">Responsable (Custodio)</th>
                  <th class="p-4">Cuenta PUC</th>
                  <th class="p-4 text-right">Fondo Fijo</th>
                  <th class="p-4 text-right">Efectivo Disp.</th>
                  <th class="p-4 text-right">En Vales</th>
                  <th class="p-4 text-center">Estado</th>
                  <th class="p-4 text-center">Acciones Operativas</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60 text-slate-300">
                @for (caja of cajas(); track caja.id) {
                  <tr class="hover:bg-slate-800/30 transition-colors">
                    <td class="p-4">
                      <div class="font-bold text-white">{{ caja.codigo }}</div>
                      <div class="text-xs text-slate-400">{{ caja.nombre }}</div>
                    </td>
                    <td class="p-4">
                      <div class="font-medium text-slate-200">{{ caja.responsable?.nombre_completo || 'Sin asignar' }}</div>
                      <div class="text-xs text-slate-500">NIT: {{ caja.responsable?.numero_identificacion || 'N/A' }}</div>
                    </td>
                    <td class="p-4">
                      <span class="px-2.5 py-1 bg-slate-800 text-indigo-300 rounded-lg text-xs font-mono font-semibold">
                        {{ caja.cuenta_puc?.codigo || '110510' }}
                      </span>
                    </td>
                    <td class="p-4 text-right font-bold text-white">
                      <div>\$ {{ Number(caja.monto_fondo_fijo) | number:'1.2-2' }}</div>
                      @if (caja.tope_maximo_vale && Number(caja.tope_maximo_vale) > 0) {
                        <div class="text-[10px] font-mono text-cyan-400">Tope Vale: \$ {{ Number(caja.tope_maximo_vale) | number:'1.0-0' }}</div>
                      }
                    </td>
                    <td class="p-4 text-right">
                      <div class="font-bold text-emerald-400 font-mono">$ {{ Number(caja.saldo_actual_efectivo) | number:'1.2-2' }}</div>
                      <div class="text-[10px] text-slate-400 font-mono">
                        {{ (100 - calcularPorcentajeConsumo(caja)) }}% en caja
                      </div>
                    </td>
                    <td class="p-4 text-right">
                      <div class="font-bold text-amber-400 font-mono">$ {{ Number(caja.saldo_en_vales) | number:'1.2-2' }}</div>
                      <div class="flex items-center justify-end gap-1 mt-0.5">
                        <div class="w-14 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                          <div class="h-1.5 rounded-full" [style.width.%]="calcularPorcentajeConsumo(caja)" [class]="calcularColorConsumo(caja)"></div>
                        </div>
                        <span class="text-[10px] font-mono font-semibold" [class]="calcularPorcentajeConsumo(caja) >= 70 ? 'text-rose-400 font-bold' : 'text-slate-400'">
                          {{ calcularPorcentajeConsumo(caja) }}%
                        </span>
                      </div>
                    </td>
                    <td class="p-4 text-center">
                      <span class="px-2.5 py-1 rounded-full text-xs font-bold"
                        [class]="caja.estado === 'ABIERTA' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-700 text-slate-300'">
                        {{ caja.estado }}
                      </span>
                    </td>
                    <td class="p-4 text-center">
                      <div class="flex items-center justify-center gap-1.5">
                        <button
                          (click)="abrirModalGasto(caja)"
                          title="Registrar Vale de Gasto Menor"
                          class="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-semibold transition-all">
                          + Vale
                        </button>
                        <button
                          (click)="abrirModalArqueo(caja)"
                          title="Realizar Arqueo Físico de Caja"
                          class="px-2.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-semibold transition-all">
                          ⚖️ Arqueo
                        </button>
                        <button
                          (click)="abrirModalReembolso(caja)"
                          title="Reembolsar Caja Menor vía Egreso Bancario"
                          class="px-2.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold transition-all">
                          🔄 Reembolso
                        </button>
                        <button
                          (click)="verGastosCaja(caja)"
                          title="Historial de Gastos y Vales"
                          class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold transition-all">
                          📜 Vales
                        </button>
                        <button
                          (click)="abrirModalEditarCaja(caja)"
                          title="Editar Fondo / Tope Máximo Vale"
                          class="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg text-xs font-semibold transition-all cursor-pointer">
                          ✏️
                        </button>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="8" class="p-8 text-center text-slate-500">
                      No hay cajas menores registradas. Haga clic en "+ Crear Caja Menor" para constituir un fondo fijo.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- PESTAÑA 2: CUENTAS BANCARIAS & LIBRO AUXILIAR (VISTA INTEGRADA EN PANTALLA) -->
      <!-- ========================================================================= -->
      @if (pestanaActiva() === 'bancos') {
        <div class="space-y-6">
          <!-- Catálogo de Cuentas Bancarias Registradas -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div class="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 class="text-lg font-bold text-white flex items-center gap-2">
                  <span>🏛️</span> Cuentas Bancarias Registradas (PUC 1110)
                </h2>
                <p class="text-xs text-slate-400">Haga clic en cualquier cuenta para ver su libro auxiliar y kardex de movimientos contables en pantalla</p>
              </div>
              <button
                (click)="abrirModalCrearCuenta()"
                class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 cursor-pointer">
                <span>+</span> Registrar Cuenta Bancaria
              </button>
            </div>

            <div class="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              @for (cta of cuentasBancarias(); track cta.id) {
                <div
                  (click)="seleccionarCuentaParaLibro(cta)"
                  class="p-5 rounded-2xl transition-all shadow-md cursor-pointer border"
                  [class]="cuentaBancariaActiva()?.id === cta.id ? 'bg-slate-800/90 border-indigo-500 shadow-indigo-500/20 ring-1 ring-indigo-500' : 'bg-slate-800/40 border-slate-700/60 hover:border-slate-600'">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold uppercase tracking-wider text-indigo-400">{{ cta.tipo_cuenta }}</span>
                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="abrirModalEditarCuenta($event, cta)"
                        title="Editar Cuenta Bancaria"
                        class="px-2 py-0.5 bg-slate-900 hover:bg-slate-700 text-cyan-300 rounded text-[11px] cursor-pointer">
                        ✏️
                      </button>
                      <button
                        type="button"
                        (click)="toggleCuentaBancariaActiva($event, cta)"
                        title="Activar / Desactivar"
                        class="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                        [class]="cta.activa ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'">
                        {{ cta.activa ? 'ACTIVA' : 'INACTIVA' }}
                      </button>
                    </div>
                  </div>
                  <div class="text-xl font-black text-white mt-2">{{ cta.banco_nombre }}</div>
                  <div class="font-mono text-sm text-slate-300 mt-1">No. {{ cta.numero_cuenta }}</div>
                  <div class="text-xs text-slate-400 mt-2 flex items-center gap-2">
                    <span>PUC:</span>
                    <span class="font-mono text-indigo-300 font-semibold">{{ cta.cuenta_puc?.codigo || '1110' }} - {{ cta.cuenta_puc?.nombre }}</span>
                  </div>

                  <div class="mt-4 pt-3 border-t border-slate-700/60 flex items-center justify-between text-xs font-semibold">
                    <span [class]="cuentaBancariaActiva()?.id === cta.id ? 'text-indigo-300 font-bold flex items-center gap-1.5' : 'text-slate-400'">
                      @if (cuentaBancariaActiva()?.id === cta.id) {
                        <span>●</span> <span>Movimientos en Pantalla</span>
                      } @else {
                        <span>Ver Libro Auxiliar</span>
                      }
                    </span>
                    <span class="font-mono text-indigo-400">➔</span>
                  </div>
                </div>
              } @empty {
                <div class="col-span-3 p-8 text-center text-slate-500">
                  No hay cuentas bancarias configuradas. Registre su primera cuenta bancaria para conciliar extractos.
                </div>
              }
            </div>
          </div>

          <!-- PANEL PRINCIPAL DEL LIBRO AUXILIAR CONTABLE (EN PANTALLA, SIN MODALES) -->
          @if (cuentaBancariaActiva()) {
            <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
              <!-- Header del Libro Auxiliar -->
              <div class="p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-950/70">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="text-xl">📖</span>
                    <h3 class="text-lg font-bold text-white">
                      Libro Auxiliar Contable (1110) — {{ cuentaBancariaActiva()?.banco_nombre }}
                    </h3>
                    <span class="text-xs px-2.5 py-0.5 rounded font-mono font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                      {{ cuentaBancariaActiva()?.numero_cuenta }}
                    </span>
                  </div>
                  <p class="text-xs text-slate-400 mt-1">
                    Cuenta Auxiliar PUC: <span class="font-mono text-indigo-300 font-semibold">{{ cuentaBancariaActiva()?.cuenta_puc?.codigo }} - {{ cuentaBancariaActiva()?.cuenta_puc?.nombre }}</span> — Movimientos contabilizados del core ledger
                  </p>
                </div>

                <!-- Resumen Dinámico de Entradas / Salidas / Saldo en Libros -->
                <div class="flex flex-wrap items-center gap-3 text-xs">
                  <div class="bg-slate-900/90 border border-slate-800 px-3.5 py-2 rounded-xl">
                    <span class="text-slate-400 block text-[10px] uppercase font-bold">Total Entradas (Débitos)</span>
                    <span class="font-mono font-bold text-emerald-400 text-sm">
                      + $ {{ libroAuxiliarResumen().totalDebitos | number:'1.2-2' }}
                    </span>
                  </div>
                  <div class="bg-slate-900/90 border border-slate-800 px-3.5 py-2 rounded-xl">
                    <span class="text-slate-400 block text-[10px] uppercase font-bold">Total Salidas (Créditos)</span>
                    <span class="font-mono font-bold text-amber-400 text-sm">
                      - $ {{ libroAuxiliarResumen().totalCreditos | number:'1.2-2' }}
                    </span>
                  </div>
                  <div class="bg-slate-900/90 border border-slate-800 px-3.5 py-2 rounded-xl">
                    <span class="text-slate-400 block text-[10px] uppercase font-bold">Saldo Actual en Libros</span>
                    <span class="font-mono font-black text-indigo-300 text-sm">
                      $ {{ libroAuxiliarResumen().saldoFinalLibros | number:'1.2-2' }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Barra de Filtros Rápidos -->
              <div class="px-5 py-3 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="filtroLibroTipoComprobante.set('TODOS')"
                    [class]="filtroLibroTipoComprobante() === 'TODOS' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200'"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer">
                    Todos ({{ libroAuxiliarMovimientos().length }})
                  </button>
                  <button
                    type="button"
                    (click)="filtroLibroTipoComprobante.set('EGR')"
                    [class]="filtroLibroTipoComprobante() === 'EGR' ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40 shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200'"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer">
                    💸 Pagos & Egresos (EGR)
                  </button>
                  <button
                    type="button"
                    (click)="filtroLibroTipoComprobante.set('ING')"
                    [class]="filtroLibroTipoComprobante() === 'ING' ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200'"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer">
                    📥 Recaudos & Ingresos (ING)
                  </button>
                </div>

                <div class="flex items-center gap-3">
                  <span class="text-xs text-slate-400 font-mono">
                    Mostrando {{ movimientosLibroFiltrados().length }} asientos contables
                  </span>
                  <button
                    type="button"
                    (click)="exportarLibroBancosCsv()"
                    class="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-bold cursor-pointer">
                    📥 Exportar CSV
                  </button>
                </div>
              </div>

              <!-- Tabla de Asientos Contables del Libro Auxiliar -->
              <div class="overflow-x-auto">
                @if (cargandoLibroAuxiliar()) {
                  <div class="p-12 text-center text-slate-400 text-sm">Cargando libro auxiliar contable...</div>
                } @else {
                  <table class="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr class="bg-slate-950/70 text-slate-400 uppercase text-[11px] border-b border-slate-800 tracking-wider">
                        <th class="p-3.5">Fecha</th>
                        <th class="p-3.5">Comprobante</th>
                        <th class="p-3.5">Tercero / Beneficiario</th>
                        <th class="p-3.5">Concepto / Glosa</th>
                        <th class="p-3.5">Ref. Soporte</th>
                        <th class="p-3.5 text-right">Débito (+)</th>
                        <th class="p-3.5 text-right">Crédito (-)</th>
                        <th class="p-3.5 text-right font-bold">Saldo en Libros</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/60 text-slate-300">
                      @for (m of movimientosLibroFiltrados(); track m.id) {
                        <tr class="hover:bg-slate-800/40 transition">
                          <td class="p-3.5 font-mono text-slate-400 whitespace-nowrap">{{ m.fecha }}</td>
                          <td class="p-3.5 whitespace-nowrap">
                            <span class="px-2 py-0.5 rounded text-[10px] font-bold mr-1.5"
                              [class]="m.tipo_comprobante === 'EGR' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : m.tipo_comprobante === 'ING' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'">
                              {{ m.tipo_comprobante }}
                            </span>
                            <span class="font-mono font-bold text-white">{{ m.numero_comprobante }}</span>
                          </td>
                          <td class="p-3.5 font-medium text-slate-200 max-w-[180px] truncate" [title]="m.tercero || 'Sin tercero'">
                            {{ m.tercero || 'Sin tercero' }}
                          </td>
                          <td class="p-3.5 text-slate-300 max-w-xs truncate" [title]="m.glosa">
                            {{ m.glosa }}
                          </td>
                          <td class="p-3.5 font-mono text-slate-400 text-[11px]">
                            {{ m.documento_referencia || '-' }}
                          </td>
                          <td class="p-3.5 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                            {{ m.debito > 0 ? ('$ ' + (m.debito | number:'1.2-2')) : '-' }}
                          </td>
                          <td class="p-3.5 text-right font-mono font-bold text-amber-400 whitespace-nowrap">
                            {{ m.credito > 0 ? ('$ ' + (m.credito | number:'1.2-2')) : '-' }}
                          </td>
                          <td class="p-3.5 text-right font-mono font-black text-indigo-300 whitespace-nowrap">
                            $ {{ m.saldo_acumulado | number:'1.2-2' }}
                          </td>
                        </tr>
                      } @empty {
                        <tr>
                          <td colspan="8" class="p-12 text-center text-slate-500 text-sm">
                            No hay movimientos contables registrados para esta cuenta bancaria. Los pagos (EGR) y recaudos (ING) que realice aparecerán aquí automáticamente.
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                }
              </div>
            </div>
          }
        </div>
      }

      <!-- ========================================================================= -->
      <!-- PESTAÑA 3: CONCILIACIÓN BANCARIA A DOBLE COLUMNA -->
      <!-- ========================================================================= -->
      @if (pestanaActiva() === 'conciliacion') {
        <!-- Barra de Filtros y Acciones de Conciliación -->
        <div class="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div class="flex flex-wrap items-center gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Cuenta Bancaria</label>
              <select
                [ngModel]="cuentaSeleccionadaId()"
                (ngModelChange)="cuentaSeleccionadaId.set($event)"
                class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500">
                @for (c of cuentasBancarias(); track c.id) {
                  <option [value]="c.id">{{ c.banco_nombre }} - {{ c.numero_cuenta }}</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Año</label>
              <input
                type="number"
                [ngModel]="periodoAnio()"
                (ngModelChange)="periodoAnio.set($event)"
                class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm w-24 focus:outline-none focus:border-indigo-500" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Mes</label>
              <select
                [ngModel]="periodoMes()"
                (ngModelChange)="periodoMes.set(Number($event))"
                class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500">
                <option [value]="1">Enero</option>
                <option [value]="2">Febrero</option>
                <option [value]="3">Marzo</option>
                <option [value]="4">Abril</option>
                <option [value]="5">Mayo</option>
                <option [value]="6">Junio</option>
                <option [value]="7">Julio</option>
                <option [value]="8">Agosto</option>
                <option [value]="9">Septiembre</option>
                <option [value]="10">Octubre</option>
                <option [value]="11">Noviembre</option>
                <option [value]="12">Diciembre</option>
              </select>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              (click)="abrirModalImportarExtracto()"
              class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
              <span>📥</span> Importar Extracto
            </button>
            <button
              (click)="ejecutarConciliacion()"
              [disabled]="cargando()"
              class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2">
              <span>⚡</span> Ejecutar Conciliación
            </button>
          </div>
        </div>

        @if (conciliacionActual(); as conc) {
          <!-- Hoja Oficial de Conciliación a Doble Columna -->
          <div id="seccion-impresion-conciliacion" class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden p-6 space-y-6">
            <!-- Encabezado Membretado Oficial -->
            <div class="border-b border-slate-800 pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span class="text-xs font-mono text-indigo-400 font-bold">HOJA OFICIAL DE CONCILIACIÓN BANCARIA</span>
                <h3 class="text-2xl font-black text-white mt-1">{{ conc.cuenta_bancaria?.banco_nombre }} - {{ conc.cuenta_bancaria?.numero_cuenta }}</h3>
                <p class="text-xs text-slate-400">Período Fiscal: {{ conc.periodo_mes }}/{{ conc.periodo_anio }} | Consecutivo: {{ conc.consecutivo }}</p>
              </div>
              <div class="flex items-center gap-3">
                <button
                  (click)="imprimirConciliacion()"
                  class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2">
                  <span>🖨️</span> Imprimir Conciliación
                </button>
                @if (conc.estado === 'EN_PROCESO' && conc.diferencia_descuadre <= 0.05) {
                  <button
                    (click)="aprobarConciliacion(conc.id)"
                    class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-2">
                    <span>✅</span> Aprobar Conciliación
                  </button>
                }
              </div>
            </div>

            <!-- Banner de Estatus de Cuadre -->
            <div class="p-4 rounded-xl flex items-center justify-between"
              [class]="conc.diferencia_descuadre <= 0.05 ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border border-rose-500/30 text-rose-400'">
              <div class="flex items-center gap-3">
                <span class="text-2xl">{{ conc.diferencia_descuadre <= 0.05 ? '⚖️' : '⚠️' }}</span>
                <div>
                  <div class="font-bold text-sm">
                    {{ conc.diferencia_descuadre <= 0.05 ? 'CONCILIACIÓN MATEMÁTICAMENTE CUADRADA AL CENTAVO' : 'CONCILIACIÓN CON DESCUADRE PENDIENTE DE REVISIÓN' }}
                  </div>
                  <div class="text-xs opacity-80">
                    {{ conc.diferencia_descuadre <= 0.05 ? 'Saldos ajustados coinciden con tolerancia cero bajo NIIF' : 'Revise notas de extracto sin causar o partidas en tránsito' }}
                  </div>
                </div>
              </div>
              <div class="text-right">
                <span class="text-xs opacity-75">Diferencia Neta:</span>
                <div class="text-xl font-mono font-black">\$ {{ Number(conc.diferencia_descuadre) | number:'1.2-2' }}</div>
              </div>
            </div>

            <!-- Matriz a Doble Columna NIIF -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
              <!-- COLUMNA 1: EXTRACTO BANCARIO -->
              <div class="bg-slate-800/40 border border-slate-700/60 p-5 rounded-2xl space-y-4">
                <div class="flex items-center justify-between border-b border-slate-700/60 pb-3">
                  <h4 class="font-bold text-white text-sm flex items-center gap-2">
                    <span>🏦</span> Saldo en Extracto Bancario
                  </h4>
                  <span class="font-mono font-bold text-indigo-300">\$ {{ Number(conc.saldo_extracto_bancario) | number:'1.2-2' }}</span>
                </div>

                <div class="space-y-2 text-xs">
                  <div class="flex items-center justify-between text-slate-300">
                    <span>(+) Consignaciones en tránsito:</span>
                    <span class="font-mono font-bold text-emerald-400">\$ {{ Number(conc.total_consignaciones_en_transito) | number:'1.2-2' }}</span>
                  </div>
                  <div class="flex items-center justify-between text-slate-300">
                    <span>(-) Cheques girados y no cobrados:</span>
                    <span class="font-mono font-bold text-rose-400">-\$ {{ Number(conc.total_cheques_en_transito) | number:'1.2-2' }}</span>
                  </div>
                </div>

                <div class="pt-3 border-t border-slate-700/60 flex items-center justify-between font-bold text-sm">
                  <span class="text-white">(=) Saldo Conciliado de Bancos:</span>
                  <span class="font-mono text-emerald-400 font-black">\$ {{ Number(conc.saldo_conciliado_extracto) | number:'1.2-2' }}</span>
                </div>
              </div>

              <!-- COLUMNA 2: LIBROS CONTABLES -->
              <div class="bg-slate-800/40 border border-slate-700/60 p-5 rounded-2xl space-y-4">
                <div class="flex items-center justify-between border-b border-slate-700/60 pb-3">
                  <h4 class="font-bold text-white text-sm flex items-center gap-2">
                    <span>📚</span> Saldo en Libros Contables (1110)
                  </h4>
                  <span class="font-mono font-bold text-indigo-300">\$ {{ Number(conc.saldo_libros_contables) | number:'1.2-2' }}</span>
                </div>

                <div class="space-y-2 text-xs">
                  <div class="flex items-center justify-between text-slate-300">
                    <span>(+) Notas Crédito (abonos en extracto):</span>
                    <span class="font-mono font-bold text-emerald-400">\$ {{ Number(conc.total_notas_credito_pendientes) | number:'1.2-2' }}</span>
                  </div>
                  <div class="flex items-center justify-between text-slate-300">
                    <span>(-) Notas Débito (GMF 4x1000, comisiones):</span>
                    <span class="font-mono font-bold text-rose-400">-\$ {{ Number(conc.total_notas_debito_pendientes) | number:'1.2-2' }}</span>
                  </div>
                </div>

                <div class="pt-3 border-t border-slate-700/60 flex items-center justify-between font-bold text-sm">
                  <span class="text-white">(=) Saldo Conciliado de Libros:</span>
                  <span class="font-mono text-emerald-400 font-black">\$ {{ Number(conc.saldo_conciliado_libros) | number:'1.2-2' }}</span>
                </div>
              </div>
            </div>

            <!-- Desglose de Partidas Conciliatorias & Causación en 1 Clic -->
            <div class="pt-4 border-t border-slate-800">
              <h4 class="text-sm font-bold text-white mb-3 flex items-center gap-2">
                <span>📋</span> Partidas Conciliatorias Identificadas
              </h4>

              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="bg-slate-800 text-slate-400 uppercase tracking-wider">
                      <th class="p-3">Tipo de Partida</th>
                      <th class="p-3">Fecha</th>
                      <th class="p-3">Concepto / Descripción</th>
                      <th class="p-3">Referencia</th>
                      <th class="p-3 text-right">Valor</th>
                      <th class="p-3 text-center">Acción Rápida</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800 text-slate-300">
                    @for (p of conc.partidas; track p.id) {
                      <tr class="hover:bg-slate-800/40">
                        <td class="p-3 font-semibold">
                          <span class="px-2 py-0.5 rounded text-[10px]"
                            [class]="p.tipo_partida === 'MATCH_EXACTO' ? 'bg-emerald-500/10 text-emerald-400' : p.tipo_partida.includes('DEBITO') ? 'bg-amber-500/10 text-amber-400' : 'bg-indigo-500/10 text-indigo-400'">
                            {{ p.tipo_partida }}
                          </span>
                        </td>
                        <td class="p-3 font-mono">{{ p.fecha | date:'yyyy-MM-dd' }}</td>
                        <td class="p-3">{{ p.concepto }}</td>
                        <td class="p-3 font-mono text-slate-400">{{ p.referencia || '-' }}</td>
                        <td class="p-3 text-right font-mono font-bold text-white">\$ {{ Number(p.valor) | number:'1.2-2' }}</td>
                        <td class="p-3 text-center">
                          @if (p.tipo_partida === 'NOTA_DEBITO_PENDIENTE' && p.extracto_linea_id) {
                            <button
                              (click)="abrirModalCausarNota(p)"
                              class="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold transition-all">
                              ⚡ Causar en 1 Clic
                            </button>
                          } @else if (p.tipo_partida === 'MATCH_EXACTO') {
                            <span class="text-emerald-400 font-semibold">✓ Cruzado</span>
                          } @else {
                            <span class="text-slate-500">En tránsito</span>
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="p-4 text-center text-slate-500">No hay partidas conciliatorias pendientes.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Espacios Formales de Firma Reglamentaria NIIF -->
            <div class="pt-8 border-t border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6 text-center text-xs text-slate-400">
              <div class="border-t border-slate-700 pt-2">
                <div class="font-bold text-white">{{ conc.elaborado_por }}</div>
                <div>Elaboró / Auxiliar Contable</div>
              </div>
              <div class="border-t border-slate-700 pt-2">
                <div class="font-bold text-white">{{ conc.revisado_por || 'Pendiente de Revisión' }}</div>
                <div>Revisó / Contador Público TP</div>
              </div>
              <div class="border-t border-slate-700 pt-2">
                <div class="font-bold text-white">{{ conc.aprobado_por || 'Pendiente de Aprobación' }}</div>
                <div>Aprobó / Revisor Fiscal</div>
              </div>
            </div>
          </div>
        } @else {
          <div class="bg-slate-900 border border-slate-800 p-12 rounded-2xl shadow-xl text-center text-slate-500">
            <span class="text-4xl">⚖️</span>
            <h3 class="text-lg font-bold text-white mt-3">Sin Conciliación en Pantalla</h3>
            <p class="text-xs text-slate-400 mt-1 max-w-md mx-auto">Seleccione la cuenta bancaria, año y mes, y haga clic en "⚡ Ejecutar Conciliación" para contrastar el extracto oficial contra el libro auxiliar.</p>
          </div>
        }
      }

      <!-- PESTAÑA 4: PROGRAMADOR DE PAGOS, RECURRENTES, ANTICIPOS Y ACH -->
      @if (pestanaActiva() === 'programador') {
        <app-programador-pagos
          [cuentasBancarias]="cuentasBancarias()"
          [terceros]="tercerosDisponibles()"
          [cuentasPuc]="cuentasPucDisponibles()"
        />
      }

      <!-- PESTAÑA 5: CENTRO INTEGRAL DE PASIVOS & OBLIGACIONES FINANCIERAS -->
      @if (pestanaActiva() === 'pasivos') {
        <app-centro-pasivos
          [cuentasBancarias]="cuentasBancarias()"
          [terceros]="tercerosDisponibles()"
          [cuentasPuc]="cuentasPucDisponibles()"
        />
      }
    </div>

    <!-- ========================================================================= -->
    <!-- MODALES DE CREACIÓN Y EDICIÓN -->
    <!-- ========================================================================= -->

    <!-- MODAL 1: CREAR CAJA MENOR -->
    @if (modalCrearCajaAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span>💵</span> Nueva Caja Menor (Fondo Fijo 110510)
            </h3>
            <button (click)="modalCrearCajaAbierto.set(false)" class="text-slate-400 hover:text-white text-xl">✕</button>
          </div>

          <form [formGroup]="formCajaMenor" (ngSubmit)="guardarCajaMenor()" class="p-6 space-y-4">
            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Código</label>
                <input formControlName="codigo" placeholder="Ej: CM-01" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Monto Fondo Fijo ($)</label>
                <input type="number" formControlName="monto_fondo_fijo" placeholder="1000000" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Tope Máx. Vale ($)</label>
                <input type="number" formControlName="tope_maximo_vale" placeholder="0 = sin tope" class="w-full bg-slate-800 border border-slate-700 text-cyan-300 rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Nombre Descriptivo</label>
              <input formControlName="nombre" placeholder="Ej: Caja Menor Administración Central" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
            </div>

            <!-- Selector de Custodio Tercero con Modal Lookup -->
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Responsable / Custodio (Tercero)</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate">
                  {{ responsableSeleccionado() ? responsableSeleccionado()?.nombre_completo + ' (' + responsableSeleccionado()?.numero_identificacion + ')' : 'Seleccione un tercero responsable...' }}
                </div>
                <button
                  type="button"
                  (click)="modalTerceroVisible.set(true)"
                  class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all">
                  🔍 Buscar
                </button>
              </div>
            </div>

            <!-- Selector de Cuenta PUC de Caja Menor (110510) -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">
                1. Cuenta PUC de la Caja Menor (110510XX - Donde ingresa el efectivo)
              </label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  @if (cuentaPucCajaSeleccionada()) {
                    <span class="text-emerald-400 font-bold">[{{ cuentaPucCajaSeleccionada()?.codigo }}]</span> {{ cuentaPucCajaSeleccionada()?.nombre }}
                  } @else {
                    <span class="text-slate-500 italic">Seleccione cuenta auxiliar de caja (ej. 11051001)...</span>
                  }
                </div>
                <button
                  type="button"
                  (click)="modalPucCajaVisible.set(true)"
                  class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md">
                  🔍 Buscar Cuenta Caja
                </button>
              </div>
              <p class="text-[11px] text-slate-500 mt-1">
                Cuenta de activo donde se registrará el saldo en efectivo custodiado (Débito).
              </p>
            </div>

            <!-- Selector de Cuenta de Banco de Desembolso (1110) -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">
                2. Banco de Desembolso (1110XX - De donde sale el dinero)
              </label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  @if (cuentaPucBancoDesembolsoSeleccionada()) {
                    <span class="text-indigo-400 font-bold">[{{ cuentaPucBancoDesembolsoSeleccionada()?.codigo }}]</span> {{ cuentaPucBancoDesembolsoSeleccionada()?.nombre }}
                  } @else {
                    <span class="text-slate-500 italic">Opcional: Sin comprobante de apertura inmediato...</span>
                  }
                </div>
                <button
                  type="button"
                  (click)="modalPucBancoDesembolsoVisible.set(true)"
                  class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md">
                  🔍 Buscar Banco
                </button>
                @if (cuentaPucBancoDesembolsoSeleccionada()) {
                  <button
                    type="button"
                    (click)="limpiarBancoDesembolso()"
                    title="Quitar cuenta de banco"
                    class="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-all">
                    ✕
                  </button>
                }
              </div>
              <p class="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                @if (cuentaPucBancoDesembolsoSeleccionada()) {
                  <span class="text-emerald-400 font-semibold">⚡ Al guardar se generará automáticamente el Comprobante de Egreso (EGR) acreditando este banco.</span>
                } @else {
                  <span class="text-slate-500">Si seleccionas un banco se genera el comprobante de Egreso contable de inmediato. Si lo dejas vacío, solo se registra la caja.</span>
                }
              </p>
            </div>
            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button type="button" (click)="modalCrearCajaAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold">Cancelar</button>
              <button type="submit" [disabled]="formCajaMenor.invalid || !responsableSeleccionado() || !cuentaPucCajaSeleccionada()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30">Guardar Fondo Fijo</button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL 2: REGISTRAR VALE DE GASTO -->
    @if (modalGastoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span>🧾</span> Nuevo Vale de Gasto Menor — {{ cajaActiva()?.codigo }}
            </h3>
            <button (click)="modalGastoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl">✕</button>
          </div>

          <form [formGroup]="formGasto" (ngSubmit)="guardarGasto()" class="p-6 space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Fecha del Gasto</label>
                <input type="date" formControlName="fecha_gasto" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Factura / Soporte Ref.</label>
                <input formControlName="soporte_factura_ref" placeholder="Ej: FE-992 o Tiquete POS" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Concepto del Gasto</label>
              <input formControlName="concepto" placeholder="Ej: Compra elementos de cafetería y aseo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
            </div>

            <!-- Proveedor Tercero -->
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Proveedor / Beneficiario del Desembolso</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate">
                  {{ terceroGastoSeleccionado() ? (terceroGastoSeleccionado()?.razon_social || terceroGastoSeleccionado()?.nombre_completo) : 'Seleccione tercero proveedor...' }}
                </div>
                <button
                  type="button"
                  (click)="modalTerceroGastoVisible.set(true)"
                  class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all">
                  🔍 Buscar
                </button>
              </div>
            </div>

            <!-- Cuenta PUC de Gasto (51/52) -->
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Cuenta PUC de Gasto (51 / 52)</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  {{ cuentaPucGastoSeleccionada() ? cuentaPucGastoSeleccionada()?.codigo + ' - ' + cuentaPucGastoSeleccionada()?.nombre : 'Seleccione cuenta de gasto...' }}
                </div>
                <button
                  type="button"
                  (click)="modalPucGastoVisible.set(true)"
                  class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all">
                  🔍 Buscar
                </button>
              </div>
            </div>

            <!-- Valores -->
            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Subtotal ($)</label>
                <input type="number" formControlName="subtotal" (input)="recalcularTotalGasto()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">IVA ($)</label>
                <input type="number" formControlName="iva" (input)="recalcularTotalGasto()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">ReteFuente ($)</label>
                <input type="number" formControlName="retefuente" (input)="recalcularTotalGasto()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <div class="p-3 bg-slate-800/80 rounded-xl flex items-center justify-between">
              <span class="text-sm font-bold text-slate-300">Total a Desembolsar en Efectivo:</span>
              <span class="text-lg font-black font-mono text-emerald-400">\$ {{ formGasto.get('total')?.value || 0 | number:'1.2-2' }}</span>
            </div>

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button type="button" (click)="modalGastoAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold">Cancelar</button>
              <button type="submit" [disabled]="formGasto.invalid || !terceroGastoSeleccionado() || !cuentaPucGastoSeleccionada()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-600/30">Registrar Vale</button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL 3: ARQUEO DE CAJA MENOR CON COTEJO NIA 500 -->
    @if (modalArqueoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
            <div>
              <h3 class="text-lg font-bold text-white flex items-center gap-2">
                <span>⚖️</span> Acta de Arqueo Físico — {{ cajaActiva()?.nombre }} ({{ cajaActiva()?.codigo }})
              </h3>
              <p class="text-xs text-slate-400">Cotejo simultáneo de efectivo físico (billetes/monedas) y comprobantes/vales en gaveta</p>
            </div>
            <button (click)="modalArqueoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl px-2 py-1 cursor-pointer">✕</button>
          </div>

          <div class="p-6 space-y-5 overflow-y-auto flex-1">
            <!-- REJILLA DE 2 COLUMNAS: EFECTIVO (IZQ) Y VALES EN GAVETA (DER) -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
              
              <!-- COLUMNA 1: Desglose de Billetes y Monedas -->
              <div class="bg-slate-950/50 p-4 rounded-xl border border-slate-800 space-y-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span class="text-xs font-bold text-indigo-400 uppercase tracking-wider">1. Conteo de Efectivo Físico</span>
                  <span class="font-mono font-bold text-emerald-400 text-xs">$ {{ arqueoTotalFisico() | number:'1.2-2' }}</span>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <label class="block text-slate-400 mb-1">$100.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['100000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">$50.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['50000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">$20.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['20000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">$10.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['10000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">$5.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['5000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">$2.000 (Cant)</label>
                    <input type="number" min="0" [(ngModel)]="conteoBilletes['2000']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 font-mono" />
                  </div>
                </div>
                <div>
                  <label class="block text-slate-400 text-xs mb-1">Total Monedas Sueltas ($)</label>
                  <input type="number" min="0" [(ngModel)]="conteoBilletes['monedas']" (input)="recalcularArqueo()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-lg p-2 text-xs font-mono" />
                </div>
              </div>

              <!-- COLUMNA 2: Cotejo Físico de Vales en Gaveta (Evidencia NIA 500) -->
              <div class="bg-slate-950/50 p-4 rounded-xl border border-slate-800 flex flex-col space-y-3">
                <div class="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <span class="text-xs font-bold text-amber-400 uppercase tracking-wider block">2. Vales Físicos en Gaveta (NIA 500)</span>
                    <span class="text-[11px] text-slate-400">Verifique y marque los soportes presentes</span>
                  </div>
                  @if (valesPendientesArqueo().length > 0) {
                    <button
                      type="button"
                      (click)="marcarTodosValesArqueo(valesArqueoVerificadosIds().length !== valesPendientesArqueo().length)"
                      class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer">
                      {{ valesArqueoVerificadosIds().length === valesPendientesArqueo().length ? 'Deseleccionar todos' : 'Marcar todos' }}
                    </button>
                  }
                </div>

                @if (cargandoValesArqueo()) {
                  <div class="py-12 text-center text-slate-500 text-xs">Cargando vales en gaveta...</div>
                } @else {
                  <div class="flex-1 max-h-60 overflow-y-auto space-y-2 pr-1 divide-y divide-slate-800/60">
                    @for (v of valesPendientesArqueo(); track v.id) {
                      <label class="pt-2 first:pt-0 flex items-start gap-2.5 cursor-pointer hover:bg-slate-800/40 p-1.5 rounded-lg transition">
                        <input
                          type="checkbox"
                          [checked]="valesArqueoVerificadosIds().includes(v.id)"
                          (change)="toggleValeArqueo(v.id)"
                          class="mt-1 rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-amber-400" />
                        <div class="flex-1 min-w-0 text-xs">
                          <div class="flex items-center justify-between">
                            <span class="font-mono font-bold text-amber-300">{{ v.consecutivo }}</span>
                            <span class="font-mono font-bold text-emerald-400">$ {{ Number(v.total) | number:'1.2-2' }}</span>
                          </div>
                          <div class="text-[11px] text-slate-200 truncate font-medium">{{ v.concepto }}</div>
                          <div class="text-[10px] text-slate-400 flex items-center justify-between mt-0.5">
                            <span class="truncate max-w-[140px]">{{ v.tercero?.razon_social || v.tercero?.nombre_completo || 'Sin Tercero' }}</span>
                            <span class="font-mono text-slate-400">Ref: {{ v.soporte_factura_ref || 'S/R' }}</span>
                          </div>
                        </div>
                      </label>
                    } @empty {
                      <div class="py-12 text-center text-slate-500 text-xs italic">
                        No hay vales registrados pendientes de reembolso en gaveta (Fondo 100% en efectivo).
                      </div>
                    }
                  </div>

                  <div class="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                    <span class="text-slate-400">Verificados: {{ valesArqueoVerificadosIds().length }} de {{ valesPendientesArqueo().length }}</span>
                    <span class="font-mono font-bold text-amber-400">$ {{ totalValesVerificadosArqueo() | number:'1.2-2' }}</span>
                  </div>
                }
              </div>
            </div>

            <!-- Resumen Comparativo de Arqueo (Cuadratura del Fondo) -->
            <div class="bg-slate-800/80 p-4 rounded-xl space-y-3 border border-slate-700">
              <span class="text-xs font-bold text-indigo-300 uppercase tracking-wider block">Cuadratura y Conciliación del Fondo</span>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div class="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <span class="text-slate-400 block text-[11px]">Efectivo Físico:</span>
                  <span class="font-mono font-bold text-white text-sm">$ {{ arqueoTotalFisico() | number:'1.2-2' }}</span>
                </div>
                <div class="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <span class="text-slate-400 block text-[11px]">(+) Vales Verificados:</span>
                  <span class="font-mono font-bold text-amber-400 text-sm">$ {{ totalValesVerificadosArqueo() | number:'1.2-2' }}</span>
                </div>
                <div class="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <span class="text-slate-400 block text-[11px]">(=) Fondo Recontado:</span>
                  <span class="font-mono font-bold text-indigo-300 text-sm">$ {{ arqueoTotalFondo() | number:'1.2-2' }}</span>
                </div>
                <div class="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <span class="text-slate-400 block text-[11px]">Diferencia (Resultado):</span>
                  <span class="font-mono font-black text-sm"
                    [class]="arqueoDiferencia() === 0 ? 'text-emerald-400' : arqueoDiferencia() > 0 ? 'text-blue-400' : 'text-rose-400'">
                    {{ arqueoDiferencia() === 0 ? 'CUADRADO ($0.00)' : (arqueoDiferencia() > 0 ? 'SOBRANTE: +$' : 'FALTANTE: -$') + (Math.abs(arqueoDiferencia()) | number:'1.2-2') }}
                  </span>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Observaciones del Auditor</label>
                <textarea [(ngModel)]="arqueoObservaciones" rows="2" placeholder="Notas sobre el estado físico de billetes, justificantes de vales, etc." class="w-full bg-slate-900 border border-slate-700 text-white rounded-xl p-2.5 text-xs focus:outline-none focus:border-indigo-500"></textarea>
              </div>
            </div>
          </div>

          <div class="p-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-2">
            <button (click)="modalArqueoAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold cursor-pointer">Cerrar</button>
            <button (click)="guardarArqueo()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30 cursor-pointer">Sellar Acta de Arqueo</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 4: REEMBOLSO DE CAJA MENOR -->
    @if (modalReembolsoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-lg font-bold text-white flex items-center gap-2">
                <span>🔄</span> Reembolso de Caja Menor — {{ cajaActiva()?.codigo }}
              </h3>
              <p class="text-xs text-slate-400">Emisión de Comprobante de Egreso (EGR) y causación definitiva al banco</p>
            </div>
            <button (click)="modalReembolsoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl">✕</button>
          </div>

          <div class="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <!-- Selector de Cuenta Bancaria de Pago (Egreso) - Enterprise Lookup Pattern (Regla 1) -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">
                Cuenta Bancaria de Pago / Giro (PUC 1110) *
              </label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  @if (cuentaPucBancoReembolsoSeleccionada()) {
                    <span class="text-indigo-400 font-bold">[{{ cuentaPucBancoReembolsoSeleccionada()?.codigo }}]</span> {{ cuentaPucBancoReembolsoSeleccionada()?.nombre }}
                  } @else {
                    <span class="text-slate-500 italic">Haga clic en 'Buscar Banco' para seleccionar la cuenta de giro...</span>
                  }
                </div>
                <button
                  type="button"
                  (click)="modalPucBancoReembolsoVisible.set(true)"
                  class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer">
                  🔍 Buscar Banco
                </button>
                @if (cuentaPucBancoReembolsoSeleccionada()) {
                  <button
                    type="button"
                    (click)="limpiarBancoReembolso()"
                    title="Quitar cuenta bancaria"
                    class="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer">
                    ✕
                  </button>
                }
              </div>
              <p class="text-[11px] text-slate-400 mt-1">
                Cuenta bancaria auxiliar desde la cual se emitirá el Comprobante de Egreso (EGR) para reponer el fondo.
              </p>
            </div>

            <!-- Lista de Vales para Reembolsar con Selección -->
            <div>
              <span class="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 block">Seleccione los vales a reponer:</span>
              <div class="border border-slate-800 rounded-xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-800 text-xs">
                @for (v of valesParaReembolso(); track v.id) {
                  <label class="p-3 flex items-center justify-between hover:bg-slate-800/40 cursor-pointer transition-colors">
                    <div class="flex items-center gap-3">
                      <input type="checkbox" [checked]="valesSeleccionadosIds().includes(v.id)" (change)="toggleSeleccionVale(v.id)" class="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-indigo-500" />
                      <div>
                        <div class="font-bold text-white">{{ v.consecutivo }} - {{ v.concepto }}</div>
                        <div class="text-[11px] text-slate-400">{{ v.tercero?.razon_social || v.tercero?.nombre_completo }} | Ref: {{ v.soporte_factura_ref || 'S/R' }}</div>
                      </div>
                    </div>
                    <div class="font-mono font-bold text-emerald-400">\$ {{ Number(v.total) | number:'1.2-2' }}</div>
                  </label>
                } @empty {
                  <div class="p-6 text-center text-slate-500">No hay vales legalizados pendientes de reembolso.</div>
                }
              </div>
            </div>

            <div class="p-4 bg-slate-800/80 rounded-xl flex items-center justify-between border border-slate-700">
              <span class="text-sm font-bold text-slate-300">Total a Girar por Banco:</span>
              <span class="text-xl font-mono font-black text-emerald-400">\$ {{ totalReembolsoCalculado() | number:'1.2-2' }}</span>
            </div>

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button (click)="modalReembolsoAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold">Cancelar</button>
              <button
                (click)="ejecutarReembolso()"
                [disabled]="!cuentaBancoReembolsoId || valesSeleccionadosIds().length === 0"
                class="px-5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-600/30">
                Emitir Egreso y Reponer Fondo
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 5: IMPORTAR EXTRACTO BANCARIO (ESTÁNDAR MULTIBANCO COLOMBIA) -->
    @if (modalImportarExtractoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
          <!-- Cabecera -->
          <div class="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
            <div>
              <h3 class="text-lg font-bold text-white flex items-center gap-2">
                <span>📥</span> Importador Inteligente de Extractos Bancarios (Colombia)
              </h3>
              <p class="text-xs text-slate-400 mt-0.5">
                Compatible con Bancolombia, Davivienda, Banco de Bogotá, Aval, copiado directo desde Excel y archivos CSV / TXT.
              </p>
            </div>
            <button (click)="modalImportarExtractoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl">✕</button>
          </div>

          <form [formGroup]="formExtracto" (ngSubmit)="guardarExtracto()" class="p-6 space-y-5 overflow-y-auto flex-1">
            <!-- Parámetros del Período y Saldos -->
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-800/40 p-4 rounded-xl border border-slate-700/50">
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Año</label>
                <input type="number" formControlName="periodo_anio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Mes</label>
                <select formControlName="periodo_mes" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500">
                  <option [value]="1">Enero</option>
                  <option [value]="2">Febrero</option>
                  <option [value]="3">Marzo</option>
                  <option [value]="4">Abril</option>
                  <option [value]="5">Mayo</option>
                  <option [value]="6">Junio</option>
                  <option [value]="7">Julio</option>
                  <option [value]="8">Agosto</option>
                  <option [value]="9">Septiembre</option>
                  <option [value]="10">Octubre</option>
                  <option [value]="11">Noviembre</option>
                  <option [value]="12">Diciembre</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-400 mb-1">Saldo Inicial Extracto ($)</label>
                <input type="number" formControlName="saldo_inicial" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-xs font-semibold text-slate-400">Saldo Final Extracto ($)</label>
                  <button type="button" (click)="aplicarSaldoFinalSugerido()" class="text-[11px] text-indigo-400 hover:text-indigo-300 font-bold underline" title="Saldo Inicial + Créditos - Débitos">
                    ⚡ Autocalcular
                  </button>
                </div>
                <input type="number" formControlName="saldo_final" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <!-- Presets de Bancos y Métodos de Carga -->
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-slate-400">Banco / Formato:</span>
                  <div class="flex flex-wrap gap-1">
                    <button
                      type="button"
                      (click)="seleccionarPresetBanco('AUTO')"
                      [class]="bancoPresetExtracto() === 'AUTO' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
                      class="px-2.5 py-1 rounded-lg text-xs font-bold transition-all">
                      ✨ Auto-detectar
                    </button>
                    <button
                      type="button"
                      (click)="seleccionarPresetBanco('BANCOLOMBIA')"
                      [class]="bancoPresetExtracto() === 'BANCOLOMBIA' ? 'bg-amber-600 text-white shadow-sm' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
                      class="px-2.5 py-1 rounded-lg text-xs font-bold transition-all">
                      🟡 Bancolombia
                    </button>
                    <button
                      type="button"
                      (click)="seleccionarPresetBanco('DAVIVIENDA')"
                      [class]="bancoPresetExtracto() === 'DAVIVIENDA' ? 'bg-red-600 text-white shadow-sm' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
                      class="px-2.5 py-1 rounded-lg text-xs font-bold transition-all">
                      🔴 Davivienda
                    </button>
                    <button
                      type="button"
                      (click)="seleccionarPresetBanco('BOGOTA')"
                      [class]="bancoPresetExtracto() === 'BOGOTA' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
                      class="px-2.5 py-1 rounded-lg text-xs font-bold transition-all">
                      🔵 Banco de Bogotá / Aval
                    </button>
                    <button
                      type="button"
                      (click)="seleccionarPresetBanco('GENERICO')"
                      [class]="bancoPresetExtracto() === 'GENERICO' ? 'bg-slate-600 text-white shadow-sm' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
                      class="px-2.5 py-1 rounded-lg text-xs font-bold transition-all">
                      📋 Estándar PACYOLO
                    </button>
                  </div>
                </div>

                <!-- Botón Cargar Archivo -->
                <div>
                  <input #archivoInput type="file" accept=".csv,.txt,.tsv" (change)="cargarArchivoExtracto($event)" class="hidden" />
                  <button
                    type="button"
                    (click)="archivoInput.click()"
                    class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition-all flex items-center gap-1.5">
                    <span>📁</span> Subir Archivo (.csv / .txt)
                  </button>
                </div>
              </div>

              @if (nombreArchivoExtractoCargado()) {
                <div class="px-3 py-1.5 bg-indigo-950/40 border border-indigo-800/40 rounded-lg text-xs text-indigo-300 flex items-center justify-between">
                  <span>📄 Archivo activo: <strong>{{ nombreArchivoExtractoCargado() }}</strong></span>
                  <button type="button" (click)="nombreArchivoExtractoCargado.set('')" class="text-slate-400 hover:text-white">✕</button>
                </div>
              }

              <!-- Textarea de Movimientos -->
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-xs font-semibold text-slate-400">
                    Movimientos en Crudo (Pegar desde Excel o CSV)
                  </label>
                  <span class="text-[11px] text-slate-500 font-mono">Separadores: Tabulador (\t), Punto y coma (;), Coma (,)</span>
                </div>
                <textarea
                  [(ngModel)]="rawTextoExtracto"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="onTextoExtractoChange($event)"
                  rows="5"
                  placeholder="05/10/2026;Consignacion cliente ferreteria;44012;1500000;11500000&#10;15/10/2026;Pago cheque proveedor;1023;-450000;11050000&#10;31/10/2026;Cobro GMF 4x1000;GMF-10;-6000;11044000"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-xs font-mono focus:outline-none focus:border-indigo-500"></textarea>
              </div>
            </div>

            <!-- Estadísticas en Vivo del Extracto Parseado -->
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div class="bg-slate-800/60 border border-slate-700/60 p-3 rounded-xl text-center">
                <div class="text-[11px] text-slate-400">Total Movimientos</div>
                <div class="text-lg font-black text-white font-mono">{{ lineasExtractoParseadas().length }}</div>
              </div>
              <div class="bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-center">
                <div class="text-[11px] text-rose-300">Total Retiros (Débito)</div>
                <div class="text-lg font-black text-rose-400 font-mono">\$ {{ Number(totalDebitosExtractoParseado()) | number:'1.2-2' }}</div>
              </div>
              <div class="bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl text-center">
                <div class="text-[11px] text-emerald-300">Total Depósitos (Crédito)</div>
                <div class="text-lg font-black text-emerald-400 font-mono">\$ {{ Number(totalCreditosExtractoParseado()) | number:'1.2-2' }}</div>
              </div>
              <div class="bg-indigo-500/10 border border-indigo-500/30 p-3 rounded-xl text-center">
                <div class="text-[11px] text-indigo-300">Saldo Final Calculado</div>
                <div class="text-lg font-black text-indigo-400 font-mono">\$ {{ Number(saldoFinalExtractoSugerido()) | number:'1.2-2' }}</div>
              </div>
            </div>

            <!-- Vista Previa de Líneas Parseadas -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <h4 class="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span>👁️</span> Vista Previa de Datos Interpretados (Primeros registros)
                </h4>
                <span class="text-[11px] text-slate-400">Mostrando {{ lineasExtractoParseadas().slice(0, 8).length }} de {{ lineasExtractoParseadas().length }} registros</span>
              </div>

              <div class="border border-slate-800 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table class="w-full text-left text-xs">
                  <thead class="bg-slate-800/80 text-slate-400 sticky top-0">
                    <tr>
                      <th class="p-2 font-semibold">Fecha</th>
                      <th class="p-2 font-semibold">Concepto / Glosa</th>
                      <th class="p-2 font-semibold">Ref / Doc</th>
                      <th class="p-2 font-semibold text-center">Naturaleza Extracto</th>
                      <th class="p-2 font-semibold text-right">Valor (\$ COP)</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (item of lineasExtractoParseadas().slice(0, 15); track $index) {
                      <tr class="hover:bg-slate-800/30 transition-colors">
                        <td class="p-2 font-mono text-slate-300 whitespace-nowrap">{{ item.fecha }}</td>
                        <td class="p-2 text-white truncate max-w-xs" [title]="item.descripcion">{{ item.descripcion }}</td>
                        <td class="p-2 font-mono text-slate-400 whitespace-nowrap">{{ item.referencia || '-' }}</td>
                        <td class="p-2 text-center whitespace-nowrap">
                          <span
                            [class]="item.tipo_movimiento === 'DEBITO' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'"
                            class="px-2 py-0.5 rounded text-[10px] font-bold">
                            {{ item.tipo_movimiento === 'DEBITO' ? 'DÉBITO (Retiro)' : 'CRÉDITO (Abono)' }}
                          </span>
                        </td>
                        <td class="p-2 font-mono font-bold text-right whitespace-nowrap text-white">
                          \$ {{ Number(item.valor) | number:'1.2-2' }}
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="p-6 text-center text-slate-500">
                          No se han detectado movimientos válidos. Pegue datos o suba un archivo CSV del banco.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Footer / Acciones -->
            <div class="pt-4 border-t border-slate-800 flex items-center justify-between">
              <span class="text-xs text-slate-400">
                Se guardarán <strong class="text-indigo-400">{{ lineasExtractoParseadas().length }}</strong> movimientos en el extracto oficial.
              </span>
              <div class="flex items-center gap-2">
                <button type="button" (click)="modalImportarExtractoAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold transition-all">
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="lineasExtractoParseadas().length === 0"
                  class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2">
                  <span>📥</span> Cargar Extracto Oficial
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL 6: CAUSACIÓN EN 1 CLIC DE NOTA BANCARIA -->
    @if (modalCausarNotaAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span>⚡</span> Causar Nota Débito Bancaria en 1 Clic
            </h3>
            <button (click)="modalCausarNotaAbierto.set(false)" class="text-slate-400 hover:text-white text-xl">✕</button>
          </div>

          <div class="p-6 space-y-4 text-sm">
            <div class="p-3 bg-slate-800/80 rounded-xl border border-slate-700 space-y-1 text-xs">
              <div class="text-slate-400">Concepto en extracto: <span class="font-bold text-white">{{ partidaACausar()?.concepto }}</span></div>
              <div class="text-slate-400">Monto: <span class="font-mono font-bold text-emerald-400">\$ {{ Number(partidaACausar()?.valor) | number:'1.2-2' }}</span></div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Tipo de Deducción</label>
              <select [(ngModel)]="tipoNotaSeleccionada" (ngModelChange)="actualizarCuentaSugeridaNota($event)" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-500">
                <option value="GMF_4X1000">Gravamen Movimientos Financieros (4x1000 - 511595)</option>
                <option value="COMISION_BANCARIA">Comisiones y Cuotas de Manejo (530515)</option>
                <option value="INTERES_GANADO">Intereses Financieros Ganados (421005)</option>
              </select>
            </div>

            <!-- Cuenta Contrapartida -->
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Cuenta PUC de Imputación</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  {{ cuentaPucNotaSeleccionada() ? cuentaPucNotaSeleccionada()?.codigo + ' - ' + cuentaPucNotaSeleccionada()?.nombre : 'Seleccione cuenta...' }}
                </div>
                <button
                  type="button"
                  (click)="modalPucNotaVisible.set(true)"
                  class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all">
                  🔍 Buscar
                </button>
              </div>
            </div>

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button (click)="modalCausarNotaAbierto.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold">Cancelar</button>
              <button (click)="confirmarCausacionNota()" [disabled]="!cuentaPucNotaSeleccionada()" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-600/30">Generar Asiento y Conciliar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL: REGISTRAR CUENTA BANCARIA CORPORATIVA -->
    @if (modalCrearCuentaBancariaAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
            <div>
              <h3 class="text-lg font-bold text-white flex items-center gap-2">
                <span>🏦</span> Registrar Cuenta Bancaria Corporativa
              </h3>
              <p class="text-xs text-slate-400">Configuración de cuenta financiera vinculada al libro auxiliar (PUC 1110)</p>
            </div>
            <button (click)="modalCrearCuentaBancariaAbierto.set(false)" class="text-slate-400 hover:text-white text-xl px-2 py-1 cursor-pointer">✕</button>
          </div>

          <form [formGroup]="formCuentaBancaria" (ngSubmit)="guardarCuentaBancaria()" class="p-6 space-y-4">
            <!-- Entidad Bancaria -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Entidad Bancaria *</label>
              <input
                type="text"
                formControlName="banco_nombre"
                placeholder="Ej: Bancolombia, Davivienda, Banco de Bogotá..."
                class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm focus:outline-none focus:border-indigo-500" />
            </div>

            <!-- Tipo de Cuenta & Moneda -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Tipo de Cuenta *</label>
                <select
                  formControlName="tipo_cuenta"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm focus:outline-none focus:border-indigo-500">
                  <option value="CORRIENTE">Cuenta Corriente</option>
                  <option value="AHORROS">Cuenta de Ahorros</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Moneda</label>
                <input
                  type="text"
                  formControlName="moneda"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm font-mono focus:outline-none focus:border-indigo-500" />
              </div>
            </div>

            <!-- Número de Cuenta -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Número de Cuenta Bancaria *</label>
              <input
                type="text"
                formControlName="numero_cuenta"
                placeholder="Ej: 045-891234-90"
                class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm font-mono focus:outline-none focus:border-indigo-500" />
            </div>

            <!-- Cuenta PUC Auxiliar (1110) -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Cuenta PUC Auxiliar (1110 Bancos) *</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 truncate font-mono">
                  {{ cuentaPucNuevaCuentaSeleccionada() ? cuentaPucNuevaCuentaSeleccionada()?.codigo + ' - ' + cuentaPucNuevaCuentaSeleccionada()?.nombre : 'Seleccione cuenta del PUC...' }}
                </div>
                <button
                  type="button"
                  (click)="modalPucCuentaBancariaVisible.set(true)"
                  class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer">
                  🔍 Buscar
                </button>
              </div>
              <p class="text-[11px] text-slate-400 mt-1">Subcuenta auxiliar del activo donde se registrarán los débitos y créditos en libros.</p>
            </div>

            <!-- Descripción / Observaciones -->
            <div>
              <label class="block text-xs font-semibold text-slate-400 mb-1">Descripción / Uso Principal (Opcional)</label>
              <input
                type="text"
                formControlName="descripcion"
                placeholder="Ej: Cuenta recaudadora principal, nómina, etc."
                class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-xs focus:outline-none focus:border-indigo-500" />
            </div>

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                (click)="modalCrearCuentaBancariaAbierto.set(false)"
                class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-semibold cursor-pointer">
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="formCuentaBancaria.invalid || !cuentaPucNuevaCuentaSeleccionada()"
                class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30 cursor-pointer">
                Guardar Cuenta Bancaria
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- ========================================================================= -->
    <!-- MODALES LOOKUP (ENTERPRISE LOOKUP PATTERN) -->
    <!-- ========================================================================= -->

    <!-- Lookup Tercero para Custodio -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      titulo="Seleccionar Responsable / Custodio de Caja"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onResponsableSeleccionado($event)">
    </app-tercero-lookup-modal>

    <!-- Lookup Tercero para Proveedor Gasto -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroGastoVisible"
      titulo="Seleccionar Proveedor / Beneficiario del Gasto"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onTerceroGastoSeleccionado($event)">
    </app-tercero-lookup-modal>

    <!-- Lookup PUC para Cuenta Caja Menor -->
    <app-puc-lookup-modal
      [(visible)]="modalPucCajaVisible"
      titulo="Seleccionar Cuenta Auxiliar de Caja Menor (110510)"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaPucCajaSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- Lookup PUC para Cuenta Gasto -->
    <app-puc-lookup-modal
      [(visible)]="modalPucGastoVisible"
      titulo="Seleccionar Cuenta de Gasto (51 / 52)"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaPucGastoSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- Lookup PUC para Cuenta Nota Bancaria -->
    <app-puc-lookup-modal
      [(visible)]="modalPucNotaVisible"
      titulo="Seleccionar Cuenta Contrapartida de Nota Bancaria"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaPucNotaSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- Lookup PUC para Banco Desembolso Caja Menor -->
    <app-puc-lookup-modal
      [(visible)]="modalPucBancoDesembolsoVisible"
      titulo="Seleccionar Cuenta de Banco de Desembolso (1110)"
      [cuentas]="cuentasBancosDisponibles()"
      (cuentaSeleccionada)="onCuentaPucBancoDesembolsoSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- Lookup PUC para Banco Reembolso Caja Menor -->
    <app-puc-lookup-modal
      [(visible)]="modalPucBancoReembolsoVisible"
      titulo="Seleccionar Cuenta Bancaria de Giro (1110)"
      [cuentas]="cuentasBancosDisponibles()"
      (cuentaSeleccionada)="onCuentaPucBancoReembolsoSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- Lookup PUC para Cuenta Bancaria Nueva -->
    <app-puc-lookup-modal
      [(visible)]="modalPucCuentaBancariaVisible"
      titulo="Seleccionar Cuenta Auxiliar de Banco (1110)"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaPucNuevaCuentaSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- MODAL 6: VISOR Y KARDEX VIVO DE VALES DE CAJA MENOR (CONSOLA CUSTODIO) -->
    @if (modalHistorialValesAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <!-- Header Visor -->
          <div class="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
            <div>
              <h3 class="text-lg font-bold text-white flex items-center gap-2">
                <span>📋</span> Control de Vales & Soportes — {{ cajaActiva()?.codigo }} ({{ cajaActiva()?.nombre }})
              </h3>
              <p class="text-xs text-slate-400">Custodio: {{ cajaActiva()?.responsable?.nombre_completo }} — Consola en tiempo real de consumo y reembolsos</p>
            </div>
            <div class="flex items-center gap-2">
              <button
                (click)="abrirModalGasto(cajaActiva()!)"
                class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md">
                <span>➕</span> Nuevo Vale
              </button>
              <button
                (click)="modalHistorialValesAbierto.set(false)"
                class="text-slate-400 hover:text-white text-xl px-2 py-1">✕</button>
            </div>
          </div>

          <!-- Métricas del Fondo Fijo en el Visor -->
          <div class="p-5 border-b border-slate-800 bg-slate-900/60 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60">
              <span class="text-xs text-slate-400 font-semibold">Monto Fondo Fijo Asignado:</span>
              <div class="text-xl font-bold font-mono text-white mt-1">
                $ {{ Number(cajaActiva()?.monto_fondo_fijo || 0) | number:'1.2-2' }}
              </div>
            </div>

            <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60">
              <span class="text-xs text-slate-400 font-semibold">Efectivo Físico Disponible:</span>
              <div class="text-xl font-bold font-mono text-emerald-400 mt-1">
                $ {{ Number(cajaActiva()?.saldo_actual_efectivo || 0) | number:'1.2-2' }}
              </div>
              <div class="text-[11px] text-slate-400 mt-0.5">
                {{ ((Number(cajaActiva()?.saldo_actual_efectivo || 0) / Number(cajaActiva()?.monto_fondo_fijo || 1)) * 100) | number:'1.0-0' }}% en efectivo
              </div>
            </div>

            <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60">
              <span class="text-xs text-slate-400 font-semibold">Vales en Gaveta (Pendientes Reembolso):</span>
              <div class="text-xl font-bold font-mono text-amber-400 mt-1">
                $ {{ Number(cajaActiva()?.saldo_en_vales || 0) | number:'1.2-2' }}
              </div>
              <div class="text-[11px] text-amber-300 mt-0.5">
                {{ ((Number(cajaActiva()?.saldo_en_vales || 0) / Number(cajaActiva()?.monto_fondo_fijo || 1)) * 100) | number:'1.0-0' }}% gastado por reponer
              </div>
            </div>
          </div>

          <!-- Barra de Consumo Visual -->
          <div class="px-5 py-2.5 bg-slate-950/40 border-b border-slate-800">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-slate-400 font-semibold">Capacidad del Fondo:</span>
              <span class="font-mono text-slate-300">
                Gastado: {{ calcularPorcentajeConsumo(cajaActiva()!) }}%
              </span>
            </div>
            <div class="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
              <div
                class="h-2.5 rounded-full transition-all duration-500"
                [style.width.%]="calcularPorcentajeConsumo(cajaActiva()!)"
                [class]="calcularColorConsumo(cajaActiva()!)"></div>
            </div>
            @if (calcularPorcentajeConsumo(cajaActiva()!) >= 70) {
              <div class="mt-2 text-xs text-amber-400 flex items-center gap-1.5 font-medium">
                <span>⚠️</span>
                <span>El fondo ha superado el 70% de consumo. Se sugiere solicitar reembolso inmediato para mantener la liquidez operativa.</span>
              </div>
            }
          </div>

          <!-- Filtro de Estados de Vales -->
          <div class="px-5 pt-3 pb-2.5 bg-slate-900 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="filtroEstadoVales.set('LEGALIZADO')"
                [class]="filtroEstadoVales() === 'LEGALIZADO' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-700'"
                class="px-3 py-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                <span>📌 En Gaveta (Pendientes)</span>
                <span class="px-1.5 py-0.2 rounded-full bg-amber-500/30 text-amber-200 text-[10px] font-mono">{{ valesEnGavetaCount() }}</span>
                <span class="font-mono text-amber-300 text-[11px]">($ {{ valesEnGavetaTotal() | number:'1.2-2' }})</span>
              </button>

              <button
                type="button"
                (click)="filtroEstadoVales.set('REEMBOLSADO')"
                [class]="filtroEstadoVales() === 'REEMBOLSADO' ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-700'"
                class="px-3 py-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                <span>📦 Histórico Reembolsados</span>
                <span class="px-1.5 py-0.2 rounded-full bg-indigo-500/30 text-indigo-200 text-[10px] font-mono">{{ valesReembolsadosCount() }}</span>
              </button>

              <button
                type="button"
                (click)="filtroEstadoVales.set('TODOS')"
                [class]="filtroEstadoVales() === 'TODOS' ? 'bg-slate-700 text-white border-slate-500 shadow-sm' : 'bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-700'"
                class="px-3 py-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
                <span>🔍 Todos ({{ gastosCajaSeleccionada().length }})</span>
              </button>
            </div>
            <span class="text-xs text-slate-400 font-mono">
              Mostrando: {{ valesFiltrados().length }} de {{ gastosCajaSeleccionada().length }}
            </span>
          </div>

          <!-- Tabla de Vales -->
          <div class="p-5 flex-1 overflow-y-auto">
            @if (cargandoVales()) {
              <div class="p-8 text-center text-slate-400 text-sm">Cargando vales y registros de la caja...</div>
            } @else {
              <table class="w-full text-left text-xs text-slate-300">
                <thead class="sticky top-0 bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                  <tr>
                    <th class="py-2.5 px-3">No. Vale</th>
                    <th class="py-2.5 px-3">Fecha</th>
                    <th class="py-2.5 px-3">Beneficiario / Tercero</th>
                    <th class="py-2.5 px-3">Concepto / Destino</th>
                    <th class="py-2.5 px-3">Soporte Ref.</th>
                    <th class="py-2.5 px-3 text-right">Valor ($)</th>
                    <th class="py-2.5 px-3 text-center">Estado</th>
                    <th class="py-2.5 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/60">
                  @for (v of valesFiltrados(); track v.id) {
                    <tr class="hover:bg-slate-800/40 transition">
                      <td class="py-2.5 px-3 font-mono font-bold text-indigo-400">{{ v.consecutivo }}</td>
                      <td class="py-2.5 px-3 font-mono text-slate-400">{{ v.fecha_gasto }}</td>
                      <td class="py-2.5 px-3 font-medium text-slate-200">{{ v.tercero?.razon_social || v.tercero?.nombre_completo || 'Sin tercero' }}</td>
                      <td class="py-2.5 px-3 text-slate-300 max-w-xs truncate" [title]="v.concepto">{{ v.concepto }}</td>
                      <td class="py-2.5 px-3 font-mono text-slate-400">{{ v.soporte_factura_ref || 'S/R' }}</td>
                      <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">
                        $ {{ Number(v.total) | number:'1.2-2' }}
                      </td>
                      <td class="py-2.5 px-3 text-center">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold"
                          [class]="v.estado === 'REEMBOLSADO' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'">
                          {{ v.estado }}
                        </span>
                      </td>
                      <td class="py-2.5 px-3 text-right whitespace-nowrap">
                        <div class="inline-flex items-center gap-1.5">
                          <button
                            (click)="imprimirVale(v)"
                            class="px-2.5 py-1 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition">
                            <span>🖨️</span>
                            <span>Recibo</span>
                          </button>
                          @if (v.estado !== 'ANULADO' && v.estado !== 'REEMBOLSADO') {
                            <button
                              (click)="anularVale(v)"
                              title="Anular Vale (LIFO - Reversa contable)"
                              class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold cursor-pointer transition">
                              🚫 Anular
                            </button>
                          }
                        </div>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="8" class="p-8 text-center text-slate-500">
                        {{ filtroEstadoVales() === 'LEGALIZADO' ? 'No hay vales pendientes en gaveta por reembolsar (Fondo 100% en efectivo).' : 'No se encontraron vales con el filtro seleccionado.' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>

          <!-- Pie del Modal -->
          <div class="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between">
            <span class="text-xs text-slate-400 font-mono">
              Total Vales Registrados: {{ gastosCajaSeleccionada().length }}
            </span>
            <div class="flex items-center gap-2">
              <button
                (click)="modalHistorialValesAbierto.set(false)"
                class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold">
                Cerrar
              </button>
              <button
                (click)="abrirModalReembolsoDesdeVisor()"
                [disabled]="Number(cajaActiva()?.saldo_en_vales || 0) <= 0"
                class="px-5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-amber-600/30 flex items-center gap-1.5 cursor-pointer">
                <span>🔄</span>
                <span>Solicitar Reembolso de Vales</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL DE IMPRESIÓN OFICIAL DEL ACTA DE ARQUEO -->
    <app-acta-arqueo-impresion-modal
      [(visible)]="modalImprimirArqueoVisible"
      [arqueo]="arqueoParaImprimir()"
      [caja]="cajaActiva()"
    />

    <!-- MODAL DE IMPRESIÓN OFICIAL DEL RECIBO DE CAJA MENOR -->
    <app-vale-caja-menor-impresion-modal
      [(visible)]="modalImprimirValeVisible"
      [vale]="valeParaImprimir()"
      [caja]="cajaActiva()"
    />
  `,
})
export class TesoreriaAdminComponent implements OnInit {
  public readonly authService = inject(AuthService);
  private readonly tesoreriaService = inject(TesoreriaService);
  private readonly notificaciones = inject(NotificationService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  // Expose Math and Number to template
  readonly Math = Math;
  readonly Number = Number;

  // Estado reactivo con Signals
  pestanaActiva = signal<'cajas_mayores' | 'cajas' | 'bancos' | 'conciliacion' | 'programador' | 'pasivos'>('cajas');
  cajaEditandoId = signal<string | null>(null);
  cuentaEditandoId = signal<string | null>(null);
  cargando = signal<boolean>(false);

  cajas = signal<CajaMenorItem[]>([]);
  cuentasBancarias = signal<CuentaBancariaItem[]>([]);
  conciliacionActual = signal<ConciliacionBancariaItem | null>(null);

  // Catálogos para Modales de Búsqueda Avanzada
  tercerosDisponibles = signal<TerceroItem[]>([]);
  cuentasPucDisponibles = signal<CuentaPucLookupItem[]>([]);

  // Filtros de conciliación
  cuentaSeleccionadaId = signal<string>('');
  periodoAnio = signal<number>(2026);
  periodoMes = signal<number>(10);

  // Modales Principales
  modalCrearCajaAbierto = signal<boolean>(false);
  modalCrearCuentaBancariaAbierto = signal<boolean>(false);
  modalGastoAbierto = signal<boolean>(false);
  modalArqueoAbierto = signal<boolean>(false);
  modalReembolsoAbierto = signal<boolean>(false);
  modalImportarExtractoAbierto = signal<boolean>(false);
  modalCausarNotaAbierto = signal<boolean>(false);

  // Visibilidad Modales Lookup
  modalTerceroVisible = signal<boolean>(false);
  modalTerceroGastoVisible = signal<boolean>(false);
  modalPucCajaVisible = signal<boolean>(false);
  modalPucGastoVisible = signal<boolean>(false);
  modalPucNotaVisible = signal<boolean>(false);
  modalPucBancoDesembolsoVisible = signal<boolean>(false);
  modalPucBancoReembolsoVisible = signal<boolean>(false);
  modalPucCuentaBancariaVisible = signal<boolean>(false);
  cuentaPucBancoDesembolsoSeleccionada = signal<CuentaPucLookupItem | null>(null);
  cuentaPucBancoReembolsoSeleccionada = signal<CuentaPucLookupItem | null>(null);
  cuentaPucNuevaCuentaSeleccionada = signal<CuentaPucLookupItem | null>(null);

  // Libro Auxiliar Bancario Integrado (En pantalla)
  cuentaBancariaActiva = signal<CuentaBancariaItem | null>(null);
  libroAuxiliarMovimientos = signal<any[]>([]);
  libroAuxiliarResumen = signal<{
    totalDebitos: number;
    totalCreditos: number;
    saldoFinalLibros: number;
  }>({ totalDebitos: 0, totalCreditos: 0, saldoFinalLibros: 0 });
  cargandoLibroAuxiliar = signal<boolean>(false);
  filtroLibroTipoComprobante = signal<string>('TODOS');

  // Formularios reactivos
  formCajaMenor: FormGroup;
  formCuentaBancaria: FormGroup;
  formGasto: FormGroup;
  formExtracto: FormGroup;

  // Selecciones temporales
  responsableSeleccionado = signal<TerceroItem | null>(null);
  cuentaPucCajaSeleccionada = signal<CuentaPucLookupItem | null>(null);
  cajaActiva = signal<CajaMenorItem | null>(null);
  terceroGastoSeleccionado = signal<TerceroItem | null>(null);
  cuentaPucGastoSeleccionada = signal<CuentaPucLookupItem | null>(null);
  cuentaPucNotaSeleccionada = signal<CuentaPucLookupItem | null>(null);

  // Vales & Arqueos Impresión State
  modalHistorialValesAbierto = signal<boolean>(false);
  gastosCajaSeleccionada = signal<GastoCajaMenorItem[]>([]);
  cargandoVales = signal<boolean>(false);
  valeParaImprimir = signal<GastoCajaMenorItem | null>(null);
  modalImprimirValeVisible = signal<boolean>(false);
  arqueoParaImprimir = signal<ArqueoCajaMenorItem | null>(null);
  modalImprimirArqueoVisible = signal<boolean>(false);

  // Filtro en Visor de Vales
  filtroEstadoVales = signal<'TODOS' | 'LEGALIZADO' | 'REEMBOLSADO'>('LEGALIZADO');

  // Arqueo State
  conteoBilletes: Record<string, number> = {
    '100000': 0,
    '50000': 0,
    '20000': 0,
    '10000': 0,
    '5000': 0,
    '2000': 0,
    monedas: 0,
  };
  arqueoTotalFisico = signal<number>(0);
  arqueoTotalFondo = signal<number>(0);
  arqueoDiferencia = signal<number>(0);
  arqueoObservaciones = '';

  // Vales en Gaveta para Arqueo
  valesPendientesArqueo = signal<GastoCajaMenorItem[]>([]);
  valesArqueoVerificadosIds = signal<string[]>([]);
  cargandoValesArqueo = signal<boolean>(false);

  // Reembolso State
  valesParaReembolso = signal<GastoCajaMenorItem[]>([]);
  valesSeleccionadosIds = signal<string[]>([]);
  cuentaBancoReembolsoId = '';

  // Extracto & Parser Bancario Colombia State
  rawTextoExtracto = '';
  nombreArchivoExtractoCargado = signal<string>('');
  bancoPresetExtracto = signal<string>('AUTO');
  lineasExtractoParseadas = signal<{
    fecha: string;
    descripcion: string;
    referencia: string;
    tipo_movimiento: 'DEBITO' | 'CREDITO';
    valor: number;
    valido: boolean;
    error?: string;
  }[]>([]);

  totalDebitosExtractoParseado = computed(() =>
    this.lineasExtractoParseadas()
      .filter((l) => l.valido && l.tipo_movimiento === 'DEBITO')
      .reduce((acc, l) => acc + l.valor, 0),
  );

  totalCreditosExtractoParseado = computed(() =>
    this.lineasExtractoParseadas()
      .filter((l) => l.valido && l.tipo_movimiento === 'CREDITO')
      .reduce((acc, l) => acc + l.valor, 0),
  );

  saldoFinalExtractoSugerido = computed(() => {
    const ini = Number(this.formExtracto?.get('saldo_inicial')?.value || 0);
    return ini + this.totalCreditosExtractoParseado() - this.totalDebitosExtractoParseado();
  });

  // Causación Nota State
  partidaACausar = signal<any | null>(null);
  tipoNotaSeleccionada = 'GMF_4X1000';

  // Computed properties
  totalFondoFijo = computed(() =>
    this.cajas().reduce((acc, c) => acc + Number(c.monto_fondo_fijo || 0), 0),
  );
  totalEfectivoDisponible = computed(() =>
    this.cajas().reduce((acc, c) => acc + Number(c.saldo_actual_efectivo || 0), 0),
  );
  totalValesPendientes = computed(() =>
    this.cajas().reduce((acc, c) => acc + Number(c.saldo_en_vales || 0), 0),
  );

  valesFiltrados = computed(() => {
    const f = this.filtroEstadoVales();
    const items = this.gastosCajaSeleccionada();
    if (f === 'TODOS') return items;
    return items.filter((v) => v.estado === f);
  });

  valesEnGavetaCount = computed(
    () => this.gastosCajaSeleccionada().filter((v) => v.estado === 'LEGALIZADO').length
  );
  valesEnGavetaTotal = computed(() =>
    this.gastosCajaSeleccionada()
      .filter((v) => v.estado === 'LEGALIZADO')
      .reduce((acc, v) => acc + Number(v.total || 0), 0)
  );
  valesReembolsadosCount = computed(
    () => this.gastosCajaSeleccionada().filter((v) => v.estado === 'REEMBOLSADO').length
  );

  totalValesVerificadosArqueo = computed(() => {
    const ids = new Set(this.valesArqueoVerificadosIds());
    return this.valesPendientesArqueo()
      .filter((v) => ids.has(v.id))
      .reduce((acc, v) => acc + Number(v.total || 0), 0);
  });

  movimientosLibroFiltrados = computed(() => {
    const f = this.filtroLibroTipoComprobante();
    const movs = this.libroAuxiliarMovimientos();
    if (f === 'TODOS') return movs;
    return movs.filter((m) => m.tipo_comprobante === f);
  });

  readonly cuentasBancosDisponibles = computed(() => {
    const idsBancos = new Set(
      this.cuentasBancarias()
        .map((cb) => cb.cuenta_puc?.id)
        .filter(Boolean)
    );
    return this.cuentasPucDisponibles().filter(
      (c) => c.codigo.startsWith('1110') || idsBancos.has(c.id)
    );
  });

  totalReembolsoCalculado = computed(() => {
    const seleccionados = this.valesSeleccionadosIds();
    return this.valesParaReembolso()
      .filter((v) => seleccionados.includes(v.id))
      .reduce((acc, v) => acc + Number(v.total || 0), 0);
  });

  constructor() {
    this.formCajaMenor = this.fb.group({
      codigo: ['', Validators.required],
      nombre: ['', Validators.required],
      monto_fondo_fijo: [1000000, [Validators.required, Validators.min(1000)]],
      tope_maximo_vale: [0],
      cuenta_banco_origen_id: [''],
    });

    this.formCuentaBancaria = this.fb.group({
      banco_nombre: ['', Validators.required],
      tipo_cuenta: ['CORRIENTE', Validators.required],
      numero_cuenta: ['', Validators.required],
      cuenta_puc_id: ['', Validators.required],
      moneda: ['COP', Validators.required],
      descripcion: [''],
    });

    this.formGasto = this.fb.group({
      fecha_gasto: [new Date().toISOString().split('T')[0], Validators.required],
      soporte_factura_ref: [''],
      concepto: ['', Validators.required],
      subtotal: [0, [Validators.required, Validators.min(1)]],
      iva: [0],
      retefuente: [0],
      total: [0, [Validators.required, Validators.min(1)]],
    });

    this.formExtracto = this.fb.group({
      periodo_anio: [2026, Validators.required],
      periodo_mes: [10, Validators.required],
      saldo_inicial: [0, Validators.required],
      saldo_final: [0, Validators.required],
    });
  }

  ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab');
      if (tab === 'cajas_mayores' || tab === 'cajas' || tab === 'bancos' || tab === 'conciliacion' || tab === 'programador' || tab === 'pasivos') {
        this.pestanaActiva.set(tab);
      }
    });
    this.cargarDatos();
    this.cargarCatalogos();
  }

  cambiarPestana(p: 'cajas_mayores' | 'cajas' | 'bancos' | 'conciliacion' | 'programador' | 'pasivos') {
    this.pestanaActiva.set(p);
  }

  cargarDatos() {
    this.cargando.set(true);
    this.tesoreriaService.listarCajasMenores().subscribe({
      next: (data) => this.cajas.set(data),
      error: (err) => this.notificaciones.error('Error al cargar cajas menores', err.message),
    });

    this.tesoreriaService.listarCuentasBancarias().subscribe({
      next: (data) => {
        this.cuentasBancarias.set(data);
        if (data.length > 0) {
          if (!this.cuentaSeleccionadaId()) {
            this.cuentaSeleccionadaId.set(data[0].id);
          }
          if (!this.cuentaBancariaActiva()) {
            this.seleccionarCuentaParaLibro(data[0]);
          }
        }
        this.cargando.set(false);
      },
      error: (err) => {
        this.notificaciones.error('Error al cargar cuentas bancarias', err.message);
        this.cargando.set(false);
      },
    });
  }

  cargarCatalogos() {
    const emp = this.authService.empresaActiva();
    const query = emp?.empresa_id ? `?empresa_id=${emp.empresa_id}` : '';

    this.http.get<TerceroItem[]>(`${environment.apiUrl}/terceros${query}`).subscribe({
      next: (t) => this.tercerosDisponibles.set(t || []),
    });

    this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${query}`).subscribe({
      next: (cuentas) => this.cuentasPucDisponibles.set(cuentas || []),
      error: () => {
        this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc${query}`).subscribe({
          next: (cuentas) => this.cuentasPucDisponibles.set(cuentas || []),
        });
      }
    });
  }

  // ==========================================
  // LOGICA CAJAS MENORES
  // ==========================================

  abrirModalCrearCaja() {
    this.cajaEditandoId.set(null);
    this.formCajaMenor.reset({ monto_fondo_fijo: 1000000, tope_maximo_vale: 0 });
    this.responsableSeleccionado.set(null);
    this.cuentaPucCajaSeleccionada.set(null);
    this.cuentaPucBancoDesembolsoSeleccionada.set(null);
    this.modalCrearCajaAbierto.set(true);
  }

  abrirModalEditarCaja(caja: any) {
    this.cajaEditandoId.set(caja.id);
    this.formCajaMenor.patchValue({
      codigo: caja.codigo,
      nombre: caja.nombre,
      monto_fondo_fijo: Number(caja.monto_fondo_fijo || 0),
      tope_maximo_vale: Number(caja.tope_maximo_vale || 0),
    });
    this.responsableSeleccionado.set(caja.responsable || null);
    this.cuentaPucCajaSeleccionada.set(caja.cuenta_puc || null);
    this.cuentaPucBancoDesembolsoSeleccionada.set(null);
    this.modalCrearCajaAbierto.set(true);
  }

  onResponsableSeleccionado(t: TerceroItem) {
    this.responsableSeleccionado.set(t);
    this.modalTerceroVisible.set(false);
  }

  onCuentaPucCajaSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucCajaSeleccionada.set(p);
    this.modalPucCajaVisible.set(false);
  }

  onCuentaPucBancoDesembolsoSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucBancoDesembolsoSeleccionada.set(p);
    this.formCajaMenor.patchValue({ cuenta_banco_origen_id: p.id });
    this.modalPucBancoDesembolsoVisible.set(false);
  }

  limpiarBancoDesembolso() {
    this.cuentaPucBancoDesembolsoSeleccionada.set(null);
    this.formCajaMenor.patchValue({ cuenta_banco_origen_id: '' });
  }

  guardarCajaMenor() {
    if (this.formCajaMenor.invalid || !this.responsableSeleccionado() || !this.cuentaPucCajaSeleccionada()) return;

    const formVal = this.formCajaMenor.value;
    const bancoId = this.cuentaPucBancoDesembolsoSeleccionada()?.id || (formVal.cuenta_banco_origen_id ? formVal.cuenta_banco_origen_id : null);

    const payload: any = {
      codigo: formVal.codigo?.trim(),
      nombre: formVal.nombre?.trim(),
      monto_fondo_fijo: Number(formVal.monto_fondo_fijo),
      tope_maximo_vale: Number(formVal.tope_maximo_vale || 0),
      responsable_id: this.responsableSeleccionado()?.id,
      cuenta_puc_id: this.cuentaPucCajaSeleccionada()?.id,
    };

    if (formVal.observaciones && formVal.observaciones.trim() !== '') {
      payload.observaciones = formVal.observaciones.trim();
    }

    if (bancoId && bancoId.trim() !== '') {
      payload.cuenta_banco_origen_id = bancoId.trim();
    }

    const editId = this.cajaEditandoId();
    if (editId) {
      this.tesoreriaService
        .actualizarCajaMenor(editId, {
          nombre: payload.nombre,
          monto_fondo_fijo: payload.monto_fondo_fijo,
          tope_maximo_vale: payload.tope_maximo_vale,
        })
        .subscribe({
          next: () => {
            this.notificaciones.success('Caja Menor Actualizada', 'Se actualizaron los parámetros del fondo fijo.');
            this.modalCrearCajaAbierto.set(false);
            this.cargarDatos();
          },
          error: (err) => this.notificaciones.error('Error al actualizar caja menor', err.error?.message || err.message),
        });
      return;
    }

    this.tesoreriaService.crearCajaMenor(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Caja Menor Constituida', `Se creó la caja ${res.codigo} con fondo de $${Number(res.monto_fondo_fijo).toLocaleString()}`);
        this.modalCrearCajaAbierto.set(false);
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error al constituir caja menor', err.error?.message || err.message),
    });
  }

  // ==========================================
  // LOGICA GASTOS
  // ==========================================

  abrirModalGasto(caja: CajaMenorItem) {
    this.cajaActiva.set(caja);
    this.formGasto.reset({
      fecha_gasto: new Date().toISOString().split('T')[0],
      subtotal: 0,
      iva: 0,
      retefuente: 0,
      total: 0,
    });
    this.terceroGastoSeleccionado.set(null);
    this.cuentaPucGastoSeleccionada.set(null);
    this.modalGastoAbierto.set(true);
  }

  onTerceroGastoSeleccionado(t: TerceroItem) {
    this.terceroGastoSeleccionado.set(t);
    this.modalTerceroGastoVisible.set(false);
  }

  onCuentaPucGastoSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucGastoSeleccionada.set(p);
    this.modalPucGastoVisible.set(false);
  }

  onCuentaPucNotaSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucNotaSeleccionada.set(p);
    this.modalPucNotaVisible.set(false);
  }

  recalcularTotalGasto() {
    const subtotal = Number(this.formGasto.get('subtotal')?.value || 0);
    const iva = Number(this.formGasto.get('iva')?.value || 0);
    const rete = Number(this.formGasto.get('retefuente')?.value || 0);
    const total = Math.max(0, subtotal + iva - rete);
    this.formGasto.patchValue({ total });
  }

  guardarGasto() {
    if (this.formGasto.invalid || !this.terceroGastoSeleccionado() || !this.cuentaPucGastoSeleccionada()) return;
    const caja = this.cajaActiva();
    if (!caja) return;

    const payload = {
      ...this.formGasto.value,
      caja_menor_id: caja.id,
      tercero_id: this.terceroGastoSeleccionado()?.id,
      cuenta_gasto_id: this.cuentaPucGastoSeleccionada()?.id,
    };

    this.tesoreriaService.registrarGastoCaja(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Vale de Gasto Legalizado', `Se registró el vale ${res.consecutivo} por \$ {{ res.total | number:'1.2-2' }}`);
        this.modalGastoAbierto.set(false);
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error al registrar gasto', err.error?.message || err.message),
    });
  }

  verGastosCaja(caja: CajaMenorItem) {
    this.cajaActiva.set(caja);
    this.filtroEstadoVales.set('LEGALIZADO');
    this.cargandoVales.set(true);
    this.modalHistorialValesAbierto.set(true);
    this.tesoreriaService.listarGastosCaja(caja.id).subscribe({
      next: (gastos) => {
        this.gastosCajaSeleccionada.set(gastos || []);
        this.cargandoVales.set(false);
      },
      error: () => this.cargandoVales.set(false),
    });
  }

  imprimirVale(v: GastoCajaMenorItem) {
    this.valeParaImprimir.set(v);
    this.modalImprimirValeVisible.set(true);
  }

  async anularVale(v: GastoCajaMenorItem) {
    const motivo = await this.notificaciones.prompt({
      title: `Anular Vale ${v.consecutivo}`,
      message: 'Ingresa el motivo de anulación del vale (se reintegrará el saldo al efectivo de caja y se reversará contablemente):',
      confirmText: 'Anular Vale',
      cancelText: 'Cancelar',
      intent: 'danger',
    });
    if (!motivo || motivo.trim().length < 4) return;
    this.tesoreriaService.anularGastoCajaMenor(v.id, motivo.trim()).subscribe({
      next: () => {
        this.notificaciones.success('Vale Anulado', `El vale ${v.consecutivo} fue anulado exitosamente.`);
        if (this.cajaActiva()) this.verGastosCaja(this.cajaActiva()!);
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error al anular vale', err.error?.message || err.message),
    });
  }

  abrirModalReembolsoDesdeVisor() {
    this.modalHistorialValesAbierto.set(false);
    if (this.cajaActiva()) {
      this.abrirModalReembolso(this.cajaActiva()!);
    }
  }

  calcularPorcentajeConsumo(caja: CajaMenorItem): number {
    if (!caja) return 0;
    const fondo = Number(caja.monto_fondo_fijo || 0);
    if (fondo <= 0) return 0;
    const vales = Number(caja.saldo_en_vales || 0);
    return Math.min(100, Math.round((vales / fondo) * 100));
  }

  calcularColorConsumo(caja: CajaMenorItem): string {
    const pct = this.calcularPorcentajeConsumo(caja);
    if (pct >= 75) return 'bg-rose-500';
    if (pct >= 50) return 'bg-amber-500';
    return 'bg-emerald-500';
  }

  // ==========================================
  // LOGICA ARQUEO
  // ==========================================

  abrirModalArqueo(caja: CajaMenorItem) {
    this.cajaActiva.set(caja);
    this.conteoBilletes = {
      '100000': 0,
      '50000': 0,
      '20000': 0,
      '10000': 0,
      '5000': 0,
      '2000': 0,
      monedas: 0,
    };
    this.arqueoObservaciones = '';
    this.valesPendientesArqueo.set([]);
    this.valesArqueoVerificadosIds.set([]);
    this.cargandoValesArqueo.set(true);

    this.tesoreriaService.listarGastosCaja(caja.id, 'LEGALIZADO').subscribe({
      next: (vales) => {
        const items = vales || [];
        this.valesPendientesArqueo.set(items);
        this.valesArqueoVerificadosIds.set(items.map((v) => v.id));
        this.cargandoValesArqueo.set(false);
        this.recalcularArqueo();
      },
      error: () => {
        this.cargandoValesArqueo.set(false);
        this.recalcularArqueo();
      },
    });

    this.recalcularArqueo();
    this.modalArqueoAbierto.set(true);
  }

  toggleValeArqueo(id: string) {
    const actuales = this.valesArqueoVerificadosIds();
    if (actuales.includes(id)) {
      this.valesArqueoVerificadosIds.set(actuales.filter((x) => x !== id));
    } else {
      this.valesArqueoVerificadosIds.set([...actuales, id]);
    }
    this.recalcularArqueo();
  }

  marcarTodosValesArqueo(marcar: boolean) {
    if (marcar) {
      this.valesArqueoVerificadosIds.set(this.valesPendientesArqueo().map((v) => v.id));
    } else {
      this.valesArqueoVerificadosIds.set([]);
    }
    this.recalcularArqueo();
  }

  recalcularArqueo() {
    const totalFisico =
      Number(this.conteoBilletes['100000'] || 0) * 100000 +
      Number(this.conteoBilletes['50000'] || 0) * 50000 +
      Number(this.conteoBilletes['20000'] || 0) * 20000 +
      Number(this.conteoBilletes['10000'] || 0) * 10000 +
      Number(this.conteoBilletes['5000'] || 0) * 5000 +
      Number(this.conteoBilletes['2000'] || 0) * 2000 +
      Number(this.conteoBilletes['monedas'] || 0);

    const vales = this.totalValesVerificadosArqueo();
    const fondoFijo = Number(this.cajaActiva()?.monto_fondo_fijo || 0);

    this.arqueoTotalFisico.set(totalFisico);
    this.arqueoTotalFondo.set(totalFisico + vales);
    this.arqueoDiferencia.set(totalFisico + vales - fondoFijo);
  }

  guardarArqueo() {
    const caja = this.cajaActiva();
    if (!caja) return;

    const payload = {
      caja_menor_id: caja.id,
      fecha_arqueo: new Date().toISOString(),
      desglose_efectivo: this.conteoBilletes,
      total_efectivo_fisico: this.arqueoTotalFisico(),
      vales_ids: this.valesArqueoVerificadosIds(),
      observaciones: this.arqueoObservaciones,
    };

    this.tesoreriaService.registrarArqueo(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Acta de Arqueo Sellada con Éxito', `Resultado: ${res.resultado}. Total fondo contado: ${Number(res.total_fondo_contado).toLocaleString()}`);
        this.modalArqueoAbierto.set(false);
        this.arqueoParaImprimir.set(res);
        this.modalImprimirArqueoVisible.set(true);
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error al guardar arqueo', err.error?.message || err.message),
    });
  }

  // ==========================================
  // LOGICA REEMBOLSO
  // ==========================================

  abrirModalReembolso(caja: CajaMenorItem) {
    this.cajaActiva.set(caja);
    this.cuentaBancoReembolsoId = '';
    this.cuentaPucBancoReembolsoSeleccionada.set(null);
    this.valesSeleccionadosIds.set([]);
    this.tesoreriaService.listarGastosCaja(caja.id, 'LEGALIZADO').subscribe({
      next: (vales) => {
        this.valesParaReembolso.set(vales);
        this.valesSeleccionadosIds.set(vales.map((v) => v.id));
        this.modalReembolsoAbierto.set(true);
      },
    });
  }

  onCuentaPucBancoReembolsoSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucBancoReembolsoSeleccionada.set(p);
    this.cuentaBancoReembolsoId = p.id;
    this.modalPucBancoReembolsoVisible.set(false);
  }

  limpiarBancoReembolso() {
    this.cuentaPucBancoReembolsoSeleccionada.set(null);
    this.cuentaBancoReembolsoId = '';
  }

  toggleSeleccionVale(id: string) {
    const actuales = this.valesSeleccionadosIds();
    if (actuales.includes(id)) {
      this.valesSeleccionadosIds.set(actuales.filter((vId) => vId !== id));
    } else {
      this.valesSeleccionadosIds.set([...actuales, id]);
    }
  }

  ejecutarReembolso() {
    const caja = this.cajaActiva();
    if (!caja || !this.cuentaBancoReembolsoId || this.valesSeleccionadosIds().length === 0) return;

    const payload = {
      caja_menor_id: caja.id,
      fecha_egreso: new Date().toISOString().split('T')[0],
      cuenta_banco_pago_id: this.cuentaBancoReembolsoId,
      gastos_ids: this.valesSeleccionadosIds(),
    };

    this.tesoreriaService.reembolsarCaja(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Egreso de Reembolso Emitido', `Comprobante ${res.asiento?.numero_comprobante} por \$ {{ res.totalReembolsado | number:'1.2-2' }}`);
        this.modalReembolsoAbierto.set(false);
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error al reembolsar caja', err.error?.message || err.message),
    });
  }

  // ==========================================
  // LOGICA CUENTAS BANCARIAS & LIBRO AUXILIAR
  // ==========================================

  abrirModalCrearCuenta() {
    this.cuentaEditandoId.set(null);
    this.formCuentaBancaria.reset({
      tipo_cuenta: 'CORRIENTE',
      moneda: 'COP',
    });
    this.cuentaPucNuevaCuentaSeleccionada.set(null);
    this.modalCrearCuentaBancariaAbierto.set(true);
  }

  abrirModalEditarCuenta(ev: Event, cta: CuentaBancariaItem) {
    ev.stopPropagation();
    this.cuentaEditandoId.set(cta.id);
    this.formCuentaBancaria.patchValue({
      banco_nombre: cta.banco_nombre,
      tipo_cuenta: cta.tipo_cuenta,
      numero_cuenta: cta.numero_cuenta,
      moneda: cta.moneda || 'COP',
      descripcion: cta.descripcion || '',
      cuenta_puc_id: cta.cuenta_puc?.id || '',
    });
    this.cuentaPucNuevaCuentaSeleccionada.set((cta.cuenta_puc as any) || null);
    this.modalCrearCuentaBancariaAbierto.set(true);
  }

  toggleCuentaBancariaActiva(ev: Event, cta: CuentaBancariaItem) {
    ev.stopPropagation();
    this.tesoreriaService.actualizarCuentaBancaria(cta.id, { activa: !cta.activa }).subscribe({
      next: () => this.cargarDatos(),
      error: (err) => this.notificaciones.error('Error al actualizar cuenta', err.error?.message || err.message),
    });
  }

  onCuentaPucNuevaCuentaSeleccionada(p: CuentaPucLookupItem) {
    this.cuentaPucNuevaCuentaSeleccionada.set(p);
    this.formCuentaBancaria.patchValue({ cuenta_puc_id: p.id });
    this.modalPucCuentaBancariaVisible.set(false);
  }

  guardarCuentaBancaria() {
    if (this.formCuentaBancaria.invalid || !this.cuentaPucNuevaCuentaSeleccionada()) return;

    const formVal = this.formCuentaBancaria.value;
    const payload: any = {
      banco_nombre: formVal.banco_nombre?.trim(),
      tipo_cuenta: formVal.tipo_cuenta,
      numero_cuenta: formVal.numero_cuenta?.trim(),
      cuenta_puc_id: this.cuentaPucNuevaCuentaSeleccionada()?.id,
      moneda: formVal.moneda || 'COP',
    };

    if (formVal.descripcion && formVal.descripcion.trim() !== '') {
      payload.descripcion = formVal.descripcion.trim();
    }

    const editId = this.cuentaEditandoId();
    if (editId) {
      this.tesoreriaService.actualizarCuentaBancaria(editId, payload).subscribe({
        next: () => {
          this.notificaciones.success('Cuenta Bancaria Actualizada', 'Se actualizaron los datos de la cuenta bancaria.');
          this.modalCrearCuentaBancariaAbierto.set(false);
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error al actualizar cuenta bancaria', err.error?.message || err.message),
      });
      return;
    }

    this.tesoreriaService.crearCuentaBancaria(payload).subscribe({
      next: (res) => {
        this.notificaciones.success(
          'Cuenta Bancaria Registrada',
          `Se configuró la cuenta ${res.banco_nombre} No. ${res.numero_cuenta} asociada a la cuenta PUC ${this.cuentaPucNuevaCuentaSeleccionada()?.codigo}`
        );
        this.modalCrearCuentaBancariaAbierto.set(false);
        this.cargarDatos();
      },
      error: (err) => {
        this.notificaciones.error('Error al registrar cuenta bancaria', err.error?.message || err.message);
      },
    });
  }

  seleccionarCuentaParaLibro(cta: CuentaBancariaItem) {
    this.cuentaBancariaActiva.set(cta);
    this.cargandoLibroAuxiliar.set(true);
    this.tesoreriaService.obtenerLibroAuxiliar(cta.id).subscribe({
      next: (data) => {
        this.libroAuxiliarResumen.set({
          totalDebitos: Number(data.totalDebitos || 0),
          totalCreditos: Number(data.totalCreditos || 0),
          saldoFinalLibros: Number(data.saldoFinalLibros || 0),
        });
        this.libroAuxiliarMovimientos.set(data.movimientos || []);
        this.cargandoLibroAuxiliar.set(false);
      },
      error: () => this.cargandoLibroAuxiliar.set(false),
    });
  }

  abrirLibroAuxiliar(cta: CuentaBancariaItem) {
    this.seleccionarCuentaParaLibro(cta);
  }

  // ==========================================
  // LOGICA CONCILIACION BANCARIA
  // ==========================================

  abrirModalImportarExtracto() {
    this.formExtracto.patchValue({
      periodo_anio: this.periodoAnio(),
      periodo_mes: this.periodoMes(),
      saldo_inicial: 5000000,
      saldo_final: 6044000,
    });
    this.nombreArchivoExtractoCargado.set('');
    this.bancoPresetExtracto.set('AUTO');
    this.rawTextoExtracto = `05/10/2026;Consignacion cliente ferreteria;44012;1500000;11500000\n15/10/2026;Pago cheque proveedor;1023;-450000;11050000\n31/10/2026;Cobro GMF 4x1000;GMF-10;-6000;11044000`;
    this.procesarTextoExtracto(this.rawTextoExtracto);
    this.modalImportarExtractoAbierto.set(true);
  }

  onTextoExtractoChange(val: string) {
    this.rawTextoExtracto = val;
    this.procesarTextoExtracto(val);
  }

  seleccionarPresetBanco(preset: string) {
    this.bancoPresetExtracto.set(preset);
    this.procesarTextoExtracto(this.rawTextoExtracto);
  }

  aplicarSaldoFinalSugerido() {
    const sugerido = this.saldoFinalExtractoSugerido();
    this.formExtracto.patchValue({ saldo_final: sugerido });
    this.notificaciones.info('Saldo Final Autocalculado', `Saldo calculado: \$ ${sugerido.toLocaleString('es-CO')}`);
  }

  cargarArchivoExtracto(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];
    this.nombreArchivoExtractoCargado.set(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      const contenido = e.target?.result as string;
      this.rawTextoExtracto = contenido;
      this.procesarTextoExtracto(contenido);
      this.notificaciones.success('Archivo Cargado', `Se leyó el archivo "${file.name}" exitosamente.`);
    };
    reader.onerror = () => {
      this.notificaciones.error('Error', 'No se pudo leer el archivo seleccionado');
    };
    reader.readAsText(file);
  }

  normalizarFechaColombiana(rawFecha: string): string {
    if (!rawFecha) return new Date().toISOString().split('T')[0];
    const limpia = rawFecha.trim().replace(/['"]/g, '');

    const matchIso = limpia.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (matchIso) {
      const y = matchIso[1];
      const m = matchIso[2].padStart(2, '0');
      const d = matchIso[3].padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    const matchCol = limpia.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (matchCol) {
      const d = matchCol[1].padStart(2, '0');
      const m = matchCol[2].padStart(2, '0');
      const y = matchCol[3];
      return `${y}-${m}-${d}`;
    }

    const dObj = new Date(limpia);
    if (!isNaN(dObj.getTime())) {
      return dObj.toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  }

  limpiarNumeroColombiano(rawMonto: string): { valor: number; esNegativo: boolean } {
    if (!rawMonto) return { valor: 0, esNegativo: false };
    let str = rawMonto.trim().replace(/[$COP\s]/gi, '');

    let esNegativo = false;
    if (str.startsWith('-') || str.endsWith('-')) {
      esNegativo = true;
      str = str.replace(/-/g, '');
    } else if (str.startsWith('(') && str.endsWith(')')) {
      esNegativo = true;
      str = str.slice(1, -1);
    }

    const tienePunto = str.includes('.');
    const tieneComa = str.includes(',');

    if (tienePunto && tieneComa) {
      if (str.lastIndexOf('.') < str.lastIndexOf(',')) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (tieneComa && !tienePunto) {
      const partes = str.split(',');
      if (partes.length === 2 && partes[1].length <= 2) {
        str = str.replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (tienePunto && !tieneComa) {
      const partes = str.split('.');
      if (partes.length > 2 || (partes.length === 2 && partes[1].length === 3)) {
        str = str.replace(/\./g, '');
      }
    }

    const num = parseFloat(str);
    return {
      valor: isNaN(num) ? 0 : Math.abs(num),
      esNegativo: esNegativo || num < 0,
    };
  }

  procesarTextoExtracto(texto?: string) {
    const raw = texto !== undefined ? texto : this.rawTextoExtracto;
    if (!raw || !raw.trim()) {
      this.lineasExtractoParseadas.set([]);
      return;
    }

    const lineas = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const preset = this.bancoPresetExtracto();
    const parseadas: {
      fecha: string;
      descripcion: string;
      referencia: string;
      tipo_movimiento: 'DEBITO' | 'CREDITO';
      valor: number;
      valido: boolean;
      error?: string;
    }[] = [];

    const headersPalabras = ['fecha', 'date', 'descrip', 'concepto', 'saldo', 'debito', 'credito', 'retiro', 'deposito', 'valor', 'monto', 'referencia', 'documento'];

    for (const linea of lineas) {
      let delim = ',';
      if (linea.includes('\t')) delim = '\t';
      else if (linea.includes(';')) delim = ';';
      else if (linea.includes('|')) delim = '|';

      const tokens = linea.split(delim).map((t) => t.trim().replace(/^["']|["']$/g, ''));
      if (tokens.length < 2) continue;

      const esEncabezado = tokens.some((t) => headersPalabras.includes(t.toLowerCase()));
      if (esEncabezado) continue;

      const fechaNorm = this.normalizarFechaColombiana(tokens[0]);
      let descripcion = '';
      let referencia = '';
      let tipo: 'DEBITO' | 'CREDITO' = 'CREDITO';
      let valor = 0;

      if (preset === 'BANCOLOMBIA') {
        descripcion = tokens[1] || 'Movimiento Bancolombia';
        referencia = tokens[2] || '';
        const n = this.limpiarNumeroColombiano(tokens[3]);
        valor = n.valor;
        tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
      } else if (preset === 'DAVIVIENDA') {
        descripcion = tokens[1] || 'Movimiento Davivienda';
        referencia = tokens[2] || '';
        const ret = this.limpiarNumeroColombiano(tokens[3]);
        const dep = this.limpiarNumeroColombiano(tokens[4]);
        if (ret.valor > 0) {
          tipo = 'DEBITO';
          valor = ret.valor;
        } else {
          tipo = 'CREDITO';
          valor = dep.valor;
        }
      } else if (preset === 'BOGOTA') {
        descripcion = tokens[1] || 'Movimiento Banco de Bogotá';
        referencia = tokens[2] || '';
        const tokTipo = (tokens[3] || '').toUpperCase();
        const n = this.limpiarNumeroColombiano(tokens[4] || tokens[3]);
        valor = n.valor;
        if (tokTipo === '-' || tokTipo.includes('D') || tokTipo.includes('RET')) {
          tipo = 'DEBITO';
        } else if (tokTipo === '+' || tokTipo.includes('C') || tokTipo.includes('ABO')) {
          tipo = 'CREDITO';
        } else {
          tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
        }
      } else if (preset === 'GENERICO') {
        descripcion = tokens[1] || 'Movimiento bancario';
        referencia = tokens[2] || '';
        const tokTipo = (tokens[3] || '').toUpperCase();
        tipo = tokTipo.includes('DEB') || tokTipo === 'D' ? 'DEBITO' : 'CREDITO';
        valor = this.limpiarNumeroColombiano(tokens[4]).valor;
      } else {
        // MODO AUTO
        descripcion = tokens[1] || 'Movimiento bancario';
        if (tokens.length === 3) {
          const n = this.limpiarNumeroColombiano(tokens[2]);
          valor = n.valor;
          tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
        } else if (tokens.length === 4) {
          const tok2 = tokens[2].toUpperCase();
          if (tok2.includes('DEB') || tok2.includes('CRED') || tok2 === 'D' || tok2 === 'C') {
            tipo = tok2.includes('DEB') || tok2 === 'D' ? 'DEBITO' : 'CREDITO';
            valor = this.limpiarNumeroColombiano(tokens[3]).valor;
          } else {
            referencia = tokens[2];
            const n = this.limpiarNumeroColombiano(tokens[3]);
            valor = n.valor;
            tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
          }
        } else if (tokens.length === 5) {
          const tok3 = tokens[3].toUpperCase();
          if (tok3.includes('DEB') || tok3.includes('CRED') || tok3 === 'D' || tok3 === 'C') {
            referencia = tokens[2];
            tipo = tok3.includes('DEB') || tok3 === 'D' ? 'DEBITO' : 'CREDITO';
            valor = this.limpiarNumeroColombiano(tokens[4]).valor;
          } else {
            const nRetiro = this.limpiarNumeroColombiano(tokens[2]);
            const nDeposito = this.limpiarNumeroColombiano(tokens[3]);
            if (nRetiro.valor > 0 && nDeposito.valor === 0) {
              tipo = 'DEBITO';
              valor = nRetiro.valor;
            } else if (nDeposito.valor > 0 && nRetiro.valor === 0) {
              tipo = 'CREDITO';
              valor = nDeposito.valor;
            } else {
              referencia = tokens[2];
              const n = this.limpiarNumeroColombiano(tokens[3]);
              valor = n.valor;
              tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
            }
          }
        } else if (tokens.length >= 6) {
          referencia = tokens[2];
          const ret = this.limpiarNumeroColombiano(tokens[3]);
          const dep = this.limpiarNumeroColombiano(tokens[4]);
          if (ret.valor > 0) {
            tipo = 'DEBITO';
            valor = ret.valor;
          } else if (dep.valor > 0) {
            tipo = 'CREDITO';
            valor = dep.valor;
          } else {
            const n = this.limpiarNumeroColombiano(tokens[3]);
            valor = n.valor;
            tipo = n.esNegativo ? 'DEBITO' : 'CREDITO';
          }
        }
      }

      const descUpper = (descripcion + ' ' + referencia).toUpperCase();
      if (
        descUpper.includes('GMF') ||
        descUpper.includes('4X1000') ||
        descUpper.includes('COMISION') ||
        descUpper.includes('IVA COM') ||
        descUpper.includes('CHEQUE PAG') ||
        descUpper.includes('RETIRO CAJ') ||
        descUpper.includes('COMPRA POS')
      ) {
        tipo = 'DEBITO';
      } else if (
        descUpper.includes('CONSIGNACION') ||
        descUpper.includes('ABONO') ||
        descUpper.includes('INTERES GAN') ||
        descUpper.includes('RENDIMIENTO')
      ) {
        tipo = 'CREDITO';
      }

      parseadas.push({
        fecha: fechaNorm,
        descripcion: descripcion || 'Movimiento bancario',
        referencia: referencia || '',
        tipo_movimiento: tipo,
        valor: Math.round(valor * 100) / 100,
        valido: valor > 0 && !!fechaNorm,
      });
    }

    this.lineasExtractoParseadas.set(parseadas);
  }

  guardarExtracto() {
    if (!this.cuentaSeleccionadaId()) {
      this.notificaciones.error('Seleccione Cuenta', 'Debe seleccionar una cuenta bancaria');
      return;
    }

    const lineasValidas = this.lineasExtractoParseadas()
      .filter((l) => l.valido && l.valor > 0)
      .map((l) => ({
        fecha: l.fecha,
        descripcion: l.descripcion,
        referencia: l.referencia,
        tipo_movimiento: l.tipo_movimiento,
        valor: l.valor,
      }));

    if (lineasValidas.length === 0) {
      this.notificaciones.error('Sin Movimientos', 'No hay movimientos válidos detectados para importar.');
      return;
    }

    const payload = {
      cuenta_bancaria_id: this.cuentaSeleccionadaId(),
      periodo_anio: Number(this.formExtracto.get('periodo_anio')?.value),
      periodo_mes: Number(this.formExtracto.get('periodo_mes')?.value),
      fecha_corte: new Date().toISOString().split('T')[0],
      saldo_inicial: Number(this.formExtracto.get('saldo_inicial')?.value),
      saldo_final: Number(this.formExtracto.get('saldo_final')?.value),
      nombre_archivo: this.nombreArchivoExtractoCargado() || `extracto_${this.periodoAnio()}_${this.periodoMes()}.csv`,
      lineas: lineasValidas,
    };

    this.tesoreriaService.importarExtracto(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Extracto Importado', `Se importaron ${res.lineas?.length || 0} movimientos bancarios exitosamente.`);
        this.modalImportarExtractoAbierto.set(false);
      },
      error: (err) => this.notificaciones.error('Error al importar extracto', err.error?.message || err.message),
    });
  }

  ejecutarConciliacion() {
    if (!this.cuentaSeleccionadaId()) {
      this.notificaciones.error('Error', 'Seleccione una cuenta bancaria');
      return;
    }

    this.cargando.set(true);

    this.tesoreriaService.listarExtractos(this.cuentaSeleccionadaId()).subscribe({
      next: (extractos) => {
        const ext = extractos.find(
          (e) => e.periodo_anio === Number(this.periodoAnio()) && e.periodo_mes === Number(this.periodoMes()),
        );

        if (!ext) {
          this.cargando.set(false);
          this.notificaciones.warning('Extracto Requerido', `No se encontró un extracto importado para ${this.periodoMes()}/${this.periodoAnio()}. Importe el extracto primero.`);
          return;
        }

        const payload = {
          cuenta_bancaria_id: this.cuentaSeleccionadaId(),
          extracto_id: ext.id,
          periodo_anio: Number(this.periodoAnio()),
          periodo_mes: Number(this.periodoMes()),
          fecha_conciliacion: new Date().toISOString().split('T')[0],
        };

        this.tesoreriaService.ejecutarConciliacion(payload).subscribe({
          next: (conc) => {
            this.conciliacionActual.set(conc);
            this.cargando.set(false);
            if (conc.diferencia_descuadre <= 0.05) {
              this.notificaciones.success('Conciliación Exitosa', 'La conciliación bancaria está completamente cuadrada al centavo ($0.00)');
            } else {
              this.notificaciones.warning('Partidas Pendientes', `La conciliación presenta una diferencia de descuadre de \$ {{ conc.diferencia_descuadre | number:'1.2-2' }}`);
            }
          },
          error: (err) => {
            this.cargando.set(false);
            this.notificaciones.error('Error en conciliación', err.error?.message || err.message);
          },
        });
      },
      error: (err) => {
        this.cargando.set(false);
        this.notificaciones.error('Error al verificar extracto', err.message);
      },
    });
  }

  abrirModalCausarNota(partida: any) {
    this.partidaACausar.set(partida);
    this.tipoNotaSeleccionada = partida.concepto?.toLowerCase().includes('gmf') || partida.concepto?.toLowerCase().includes('4x1000') ? 'GMF_4X1000' : 'COMISION_BANCARIA';
    this.actualizarCuentaSugeridaNota(this.tipoNotaSeleccionada);
    this.modalCausarNotaAbierto.set(true);
  }

  actualizarCuentaSugeridaNota(tipo: string) {
    if (tipo === 'GMF_4X1000') {
      this.cuentaPucNotaSeleccionada.set({
        id: 'puc-gmf',
        codigo: '511595',
        nombre: 'Gravamen a los Movimientos Financieros (4x1000)',
      } as any);
    } else if (tipo === 'COMISION_BANCARIA') {
      this.cuentaPucNotaSeleccionada.set({
        id: 'puc-comision',
        codigo: '530515',
        nombre: 'Comisiones y Gastos Bancarios',
      } as any);
    } else {
      this.cuentaPucNotaSeleccionada.set({
        id: 'puc-interes',
        codigo: '421005',
        nombre: 'Intereses Financieros Ganados',
      } as any);
    }
  }

  confirmarCausacionNota() {
    const p = this.partidaACausar();
    if (!p || !this.cuentaPucNotaSeleccionada()) return;

    const payload = {
      cuenta_bancaria_id: this.cuentaSeleccionadaId(),
      extracto_linea_id: p.extracto_linea_id,
      fecha_asiento: new Date().toISOString().split('T')[0],
      tipo_nota: this.tipoNotaSeleccionada,
      cuenta_contrapartida_id: this.cuentaPucNotaSeleccionada()?.id,
    };

    this.tesoreriaService.causarNotaBancaria(payload).subscribe({
      next: (res) => {
        this.notificaciones.success('Nota Bancaria Causada', `Se generó comprobante ${res.asiento?.numero_comprobante} y se concilió la partida.`);
        this.modalCausarNotaAbierto.set(false);
        this.ejecutarConciliacion();
      },
      error: (err) => this.notificaciones.error('Error al causar nota', err.error?.message || err.message),
    });
  }

  aprobarConciliacion(id: string) {
    this.tesoreriaService.aprobarConciliacion(id).subscribe({
      next: (conc) => {
        this.conciliacionActual.set(conc);
        this.notificaciones.success('Conciliación Aprobada', 'La conciliación ha sido aprobada con estatus oficial para revisoría fiscal.');
      },
      error: (err) => this.notificaciones.error('Error al aprobar', err.error?.message || err.message),
    });
  }

  exportarLibroBancosCsv() {
    const cta = this.cuentaBancariaActiva();
    if (!cta) return;
    exportarCsv(
      `libro_auxiliar_${cta.numero_cuenta}_${new Date().toISOString().slice(0, 10)}.csv`,
      this.movimientosLibroFiltrados().map((m: any) => ({
        Fecha: m.fecha_contable,
        Comprobante: m.numero_comprobante,
        Tipo: m.tipo_comprobante,
        Concepto: m.glosa || m.descripcion || '',
        Debito: Number(m.debito || 0),
        Credito: Number(m.credito || 0),
        Saldo: Number(m.saldo_acumulado || 0),
      })),
    );
  }

  imprimirConciliacion() {
    imprimirElementoAislado('seccion-impresion-conciliacion', 'Hoja Oficial de Conciliación Bancaria');
  }
}
