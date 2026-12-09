import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink, ActivatedRoute } from '@angular/router';
import {
  CierresService,
  PeriodoResumenItem,
  PreCierreMensualResult,
  CierreEjercicioItem,
  EstadoPeriodo,
} from '../../../core/services/cierres.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { DiferenciaCambioPanelComponent } from './diferencia-cambio-panel.component';
import { PresupuestosPanelComponent } from './presupuestos-panel.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { exportarCsv } from '../../../core/utils/export.util';

import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-cierres-libros-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PucLookupModalComponent,
    DiferenciaCambioPanelComponent,
    PresupuestosPanelComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- ENCABEZADO -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>📊</span> Cierres Contables, Libros Oficiales & Estados Financieros NIIF
          </h1>
          <p class="text-sm text-slate-400">
            Control de períodos mensuales, cierre anual CIE, libros oficiales de comercio y los 5 EEFF bajo NIC 1 / NIC 7
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            (click)="cambiarPestana('periodos')"
            [class]="pestanaActiva() === 'periodos' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            🔒 Períodos & Pre-Cierre
          </button>
          <button
            (click)="cambiarPestana('cierre_anual')"
            [class]="pestanaActiva() === 'cierre_anual' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            🏁 Cierre Anual (CIE)
          </button>
          <button
            (click)="cambiarPestana('diferencia_cambio')"
            [class]="pestanaActiva() === 'diferencia_cambio' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            💱 Diferencia Cambio (NIC 21)
          </button>
          <button
            (click)="cambiarPestana('libros')"
            [class]="pestanaActiva() === 'libros' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            📚 Libros Oficiales & PUC 1-5
          </button>
          <button
            (click)="cambiarPestana('estados_financieros')"
            [class]="pestanaActiva() === 'estados_financieros' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            📑 5 Estados Financieros NIIF
          </button>
          <button
            (click)="cambiarPestana('presupuestos')"
            [class]="pestanaActiva() === 'presupuestos' ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            📈 Presupuestos vs. Real
          </button>
        </div>
      </div>

      @if (pestanaActiva() === 'presupuestos') {
        <app-presupuestos-panel />
      }

      <!-- ========================================================= -->
      <!-- PESTAÑA 1: PERÍODOS CONTABLES & PRE-CIERRE MENSUAL        -->
      <!-- ========================================================= -->
      @if (pestanaActiva() === 'periodos') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 class="text-lg font-bold text-white">Calendario de Períodos Contables — Año {{ anioSeleccionado() }}</h2>
              <p class="text-xs text-slate-400">Candado de seguridad mensual contra asientos o anulaciones extemporáneas</p>
            </div>
            <div class="flex items-center gap-2">
              <label class="text-xs text-slate-400 font-semibold">Año Fiscal:</label>
              <input
                type="number"
                [ngModel]="anioSeleccionado()"
                (ngModelChange)="anioSeleccionado.set($event); cargarPeriodos()"
                class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-1.5 text-sm font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          @if (anioTieneCierreAnual()) {
            <div class="p-4 bg-indigo-950/50 border border-indigo-500/40 rounded-xl text-xs text-indigo-200 flex items-center justify-between gap-3">
              <div>
                <strong class="text-white">🔒 Ejercicio Fiscal {{ anioSeleccionado() }} Cerrado (CIE Ejecutado)</strong>
                <p class="text-indigo-300/80 mt-0.5">
                  Este año cuenta con Cierre Anual NIIF ejecutado. Todos sus períodos quedan protegidos contra reaperturas o modificaciones contables.
                </p>
              </div>
              <span class="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-200 font-mono font-bold shrink-0">INMUTABLE</span>
            </div>
          }

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            @for (p of periodos(); track p.mes) {
              <div class="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-white text-sm">{{ nombreMes(p.mes) }} {{ p.anio }}</span>
                  <span
                    class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                    [class]="p.estado === 'ABIERTO'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : p.estado === 'CERRADO_MENSUAL'
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/20'"
                  >
                    {{ p.estado }}
                  </span>
                </div>

                @if (p.motivo_cierre_reapertura) {
                  <p class="text-[11px] text-slate-400 truncate" [title]="p.motivo_cierre_reapertura">
                    {{ p.motivo_cierre_reapertura }}
                  </p>
                }

                <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-700/50">
                  <button
                    (click)="ejecutarPreCierre(p.mes)"
                    class="flex-1 px-2.5 py-1.5 bg-slate-700/70 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    🔍 Pre-Cierre
                  </button>
                  @if (p.estado === 'ABIERTO') {
                    <button
                      (click)="cerrarMes(p.mes)"
                      [disabled]="anioTieneCierreAnual()"
                      class="flex-1 px-2.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-40 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                    >
                      🔒 Cerrar Mes
                    </button>
                  } @else if (p.estado === 'CERRADO_MENSUAL') {
                    <button
                      (click)="sellarAuditoria(p.mes)"
                      class="px-2.5 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                      title="Bloqueo definitivo de Revisoría Fiscal / Auditoría"
                    >
                      🛡️ Sellar
                    </button>
                    <button
                      (click)="reabrirPeriodo(p.mes, p.estado)"
                      [disabled]="anioTieneCierreAnual()"
                      class="px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                    >
                      🔓 Reabrir
                    </button>
                  } @else {
                    <button
                      (click)="reabrirPeriodo(p.mes, p.estado)"
                      [disabled]="anioTieneCierreAnual()"
                      class="flex-1 px-2.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-semibold transition cursor-pointer"
                    >
                      🔓 Reabrir Auditoría
                    </button>
                  }
                </div>
              </div>
            }
          </div>

          @if (preCierreActual()) {
            <div class="bg-slate-950/70 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 class="text-base font-bold text-white">
                    Checklist de Pre-Cierre NIIF: {{ nombreMes(preCierreActual()!.mes) }} {{ preCierreActual()!.anio }}
                  </h3>
                  <p class="text-xs text-slate-400">Validación integral de integridad contable, depreciación NIC 16, conciliación NIC 7 y orden cronológico</p>
                </div>
                <div class="flex items-center gap-2">
                  <span
                    class="px-3 py-1 rounded-full text-xs font-bold"
                    [class]="preCierreActual()!.puede_cerrar ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'"
                  >
                    {{ preCierreActual()!.puede_cerrar ? 'APTO PARA CIERRE MENSUAL' : 'CON BLOQUEOS PENDIENTES' }}
                  </span>
                  @if (preCierreActual()!.puede_cerrar && preCierreActual()!.estado_actual === 'ABIERTO' && !anioTieneCierreAnual()) {
                    <button
                      (click)="cerrarMes(preCierreActual()!.mes)"
                      class="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      🔒 Confirmar Cierre Mes
                    </button>
                  }
                </div>
              </div>

              <!-- KPIs Financieros y Controles Normativos -->
              <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                  <span class="text-slate-400">Comprobantes Contabilizados</span>
                  <div class="text-lg font-mono font-bold text-white">{{ preCierreActual()!.checklist.comprobantes_contabilizados }}</div>
                </div>
                <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                  <span class="text-slate-400">Descuadre Partida Doble</span>
                  <div class="text-lg font-mono font-bold"
                    [class]="preCierreActual()!.checklist.descuadre_total <= 0.01 ? 'text-emerald-400' : 'text-rose-400'">
                    $ {{ preCierreActual()!.checklist.descuadre_total | number:'1.2-2' }}
                  </div>
                </div>
                <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                  <span class="text-slate-400">Ingresos del Mes</span>
                  <div class="text-lg font-mono font-bold text-indigo-300">
                    $ {{ preCierreActual()!.resumen_resultados_mes.ingresos | number:'1.2-2' }}
                  </div>
                </div>
                <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                  <span class="text-slate-400">Resultado Neto del Mes</span>
                  <div class="text-lg font-mono font-bold"
                    [class]="preCierreActual()!.resumen_resultados_mes.resultado_neto >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                    $ {{ preCierreActual()!.resumen_resultados_mes.resultado_neto | number:'1.2-2' }}
                  </div>
                </div>
              </div>

              <!-- Semáforo de Controles NIIF -->
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold text-white">Borradores Pendientes</div>
                    <div class="text-[11px] text-slate-400">
                      Asientos: {{ preCierreActual()!.checklist.asientos_en_borrador }} · Integración: {{ preCierreActual()!.checklist.borradores_integracion_pendientes }}
                    </div>
                  </div>
                  @if (preCierreActual()!.checklist.asientos_en_borrador === 0 && preCierreActual()!.checklist.borradores_integracion_pendientes === 0) {
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">✅ OK</span>
                  } @else {
                    <a routerLink="/dashboard/borradores" class="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold">Revisar →</a>
                  }
                </div>

                <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold text-white">Depreciación PPE (NIC 16)</div>
                    <div class="text-[11px] text-slate-400">
                      {{ preCierreActual()!.checklist.activos_elegibles_depreciacion }} activo(s) elegible(s) · {{ preCierreActual()!.checklist.activos_pendientes_depreciacion }} pendiente(s)
                    </div>
                  </div>
                  @if (preCierreActual()!.checklist.depreciacion_nic16_al_dia) {
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">✅ Al día</span>
                  } @else {
                    <a routerLink="/dashboard/activos-fijos" class="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold">Depreciar →</a>
                  }
                </div>

                <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold text-white">Orden Cronológico</div>
                    <div class="text-[11px] text-slate-400">
                      {{ preCierreActual()!.checklist.orden_secuencial_ok ? 'Meses previos con movimiento cerrados' : 'Hay meses anteriores abiertos' }}
                    </div>
                  </div>
                  <span class="px-2 py-0.5 rounded font-bold"
                    [class]="preCierreActual()!.checklist.orden_secuencial_ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/20 text-rose-300'">
                    {{ preCierreActual()!.checklist.orden_secuencial_ok ? '✅ OK' : '❌ Bloqueo' }}
                  </span>
                </div>

                <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold text-white">Conciliación Bancaria (NIC 7)</div>
                    <div class="text-[11px] text-slate-400">
                      {{ preCierreActual()!.checklist.bancos_activos }} cuenta(s) · {{ preCierreActual()!.checklist.bancos_sin_conciliar }} sin aprobar
                    </div>
                  </div>
                  @if (preCierreActual()!.checklist.conciliacion_bancaria_al_dia) {
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">✅ Al día</span>
                  } @else {
                    <a routerLink="/dashboard/tesoreria" class="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold">Conciliar →</a>
                  }
                </div>

                <div class="bg-slate-900/90 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold text-white">Diferencia en Cambio (NIC 21)</div>
                    <div class="text-[11px] text-slate-400">
                      {{ preCierreActual()!.checklist.ajuste_nic21_realizado ? 'Ajuste NIC 21 contabilizado en el mes' : (preCierreActual()!.checklist.bancos_moneda_extranjera + ' banco(s) en divisa') }}
                    </div>
                  </div>
                  @if (preCierreActual()!.checklist.ajuste_nic21_realizado || preCierreActual()!.checklist.bancos_moneda_extranjera === 0) {
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">✅ OK</span>
                  } @else {
                    <button (click)="cambiarPestana('diferencia_cambio')" class="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold cursor-pointer">Ajustar →</button>
                  }
                </div>
              </div>

              @if (preCierreActual()!.alertas.length > 0) {
                <div class="p-3 bg-rose-950/40 border border-rose-800/50 rounded-xl text-xs text-rose-300 space-y-1">
                  <div class="font-bold text-rose-200 uppercase text-[10px]">Bloqueos Críticos (impiden cerrar el mes)</div>
                  @for (a of preCierreActual()!.alertas; track a) {
                    <div>❌ {{ a }}</div>
                  }
                </div>
              }

              @if (preCierreActual()!.advertencias?.length > 0) {
                <div class="p-3 bg-amber-950/40 border border-amber-800/50 rounded-xl text-xs text-amber-200 space-y-1">
                  <div class="font-bold text-amber-300 uppercase text-[10px]">Advertencias de Control Interno / NIIF</div>
                  @for (w of preCierreActual()!.advertencias; track w) {
                    <div>⚠️ {{ w }}</div>
                  }
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- ========================================================= -->
      <!-- PESTAÑA 2: MOTOR DE CIERRE ANUAL NIIF (CIE)               -->
      <!-- ========================================================= -->
      @if (pestanaActiva() === 'cierre_anual') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 class="text-lg font-bold text-white">Asistente de Cierre Anual NIIF (Comprobante CIE)</h2>
              <p class="text-xs text-slate-400">Cancelación de cuentas nominales (4, 5, 6, 7) contra 590505 y traslado a Patrimonio (3605 / 3610)</p>
            </div>
            <div class="flex items-center gap-2">
              <input
                type="number"
                [ngModel]="anioSeleccionado()"
                (ngModelChange)="anioSeleccionado.set($event)"
                class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-mono"
              />
              <button
                (click)="previsualizarCierreAnual()"
                class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                ⚡ Previsualizar Cierre {{ anioSeleccionado() }}
              </button>
            </div>
          </div>

          @if (previewCierreAnual()) {
            <div class="space-y-4">
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700">
                  <span class="text-xs text-slate-400">Total Ingresos (Clase 4)</span>
                  <div class="text-xl font-mono font-bold text-emerald-400">
                    $ {{ previewCierreAnual()!.total_ingresos | number:'1.2-2' }}
                  </div>
                </div>
                <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700">
                  <span class="text-xs text-slate-400">Total Gastos y Costos (5, 6, 7)</span>
                  <div class="text-xl font-mono font-bold text-amber-400">
                    $ {{ previewCierreAnual()!.total_gastos_costos | number:'1.2-2' }}
                  </div>
                </div>
                <div class="bg-slate-800/60 p-4 rounded-xl border border-slate-700">
                  <span class="text-xs text-slate-400">Resultado ({{ previewCierreAnual()!.tipo_resultado }})</span>
                  <div class="text-xl font-mono font-bold text-indigo-300">
                    $ {{ previewCierreAnual()!.resultado_ejercicio | number:'1.2-2' }}
                  </div>
                </div>
              </div>

              @if (previewCierreAnual()!.cuentas_faltantes?.length > 0) {
                <div class="p-4 bg-rose-950/40 border border-rose-700/60 rounded-xl text-xs text-rose-300">
                  Faltan cuentas auxiliares en el PUC: {{ previewCierreAnual()!.cuentas_faltantes.join(', ') }}
                </div>
              }

              <div class="overflow-x-auto border border-slate-800 rounded-xl">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                    <tr>
                      <th class="py-2.5 px-4">Cuenta PUC</th>
                      <th class="py-2.5 px-4">Detalle</th>
                      <th class="py-2.5 px-4 text-right">Débito</th>
                      <th class="py-2.5 px-4 text-right">Crédito</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (l of previewCierreAnual()!.lineas_propuestas; track $index) {
                      <tr>
                        <td class="py-2 px-4 font-mono text-indigo-300">{{ l.cuenta_codigo }} - {{ l.cuenta_nombre }}</td>
                        <td class="py-2 px-4">{{ l.glosa_detalle }}</td>
                        <td class="py-2 px-4 text-right font-mono text-emerald-400">$ {{ l.debito | number:'1.2-2' }}</td>
                        <td class="py-2 px-4 text-right font-mono text-amber-400">$ {{ l.credito | number:'1.2-2' }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="4" class="py-6 text-center text-slate-500">Sin saldos nominales por cerrar en este año.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              @if (!previewCierreAnual()!.ya_cerrado && previewCierreAnual()!.lineas_propuestas?.length > 0) {
                <div class="flex justify-end">
                  <button
                    (click)="ejecutarCierreAnual()"
                    [disabled]="!previewCierreAnual()!.cuentas_requeridas_ok"
                    class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 cursor-pointer"
                  >
                    ✅ Ejecutar Cierre Anual CIE-{{ anioSeleccionado() }}
                  </button>
                </div>
              }
            </div>
          }

          <!-- Historial de Cierres -->
          <div class="pt-4 border-t border-slate-800">
            <h3 class="text-sm font-bold text-white mb-3">Historial de Ejercicios Cerrados</h3>
            <div class="overflow-x-auto border border-slate-800 rounded-xl">
              <table class="w-full text-left text-xs text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                  <tr>
                    <th class="py-2.5 px-4">Año</th>
                    <th class="py-2.5 px-4 text-right">Ingresos</th>
                    <th class="py-2.5 px-4 text-right">Gastos/Costos</th>
                    <th class="py-2.5 px-4 text-right">Resultado</th>
                    <th class="py-2.5 px-4 text-center">Tipo</th>
                    <th class="py-2.5 px-4">Observaciones</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/60">
                  @for (c of historialCierres(); track c.id) {
                    <tr>
                      <td class="py-2.5 px-4 font-mono font-bold text-white">{{ c.anio }}</td>
                      <td class="py-2.5 px-4 text-right font-mono">$ {{ Number(c.total_ingresos) | number:'1.2-2' }}</td>
                      <td class="py-2.5 px-4 text-right font-mono">$ {{ Number(c.total_gastos_costos) | number:'1.2-2' }}</td>
                      <td class="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">$ {{ Number(c.resultado_ejercicio) | number:'1.2-2' }}</td>
                      <td class="py-2.5 px-4 text-center">{{ c.tipo_resultado }}</td>
                      <td class="py-2.5 px-4 text-slate-400">{{ c.observaciones }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="py-6 text-center text-slate-500">Aún no se han ejecutado cierres anuales.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- ========================================================= -->
      <!-- PESTAÑA DIFERENCIA EN CAMBIO (NIC 21)                     -->
      <!-- ========================================================= -->
      @if (pestanaActiva() === 'diferencia_cambio') {
        <app-diferencia-cambio-panel
          [anioInicial]="anioSeleccionado()"
          [cuentasPuc]="cuentasPucDisponibles()"
          (ajusteContabilizado)="cargarPeriodos()">
        </app-diferencia-cambio-panel>
      }

      <!-- ========================================================= -->
      <!-- PESTAÑA 3: LIBROS OFICIALES & PUC JERÁRQUICO 1-5          -->
      <!-- ========================================================= -->
      @if (pestanaActiva() === 'libros') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <!-- Filtros -->
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div class="flex flex-wrap items-end gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Libro Oficial</label>
                <select
                  [ngModel]="tipoLibro()"
                  (ngModelChange)="tipoLibro.set($event); consultarLibro()"
                  class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="puc_jerarquico">Balance Jerárquico PUC (Niveles 1-5)</option>
                  <option value="mayor_balances">Libro Mayor y Balances</option>
                  <option value="diario_columnario">Libro Diario Columnario</option>
                  <option value="auxiliar_integral">Libro Auxiliar Integral</option>
                  <option value="inventarios_balances">Libro de Inventarios y Balances</option>
                  <option value="balance_terceros">Balance de Prueba por Tercero (NIT)</option>
                </select>
              </div>

              @if (tipoLibro() === 'puc_jerarquico' || tipoLibro() === 'mayor_balances') {
                <div>
                  <label class="block text-xs text-slate-400 mb-1">Nivel PUC</label>
                  <select
                    [ngModel]="nivelPuc()"
                    (ngModelChange)="nivelPuc.set(+$event); consultarLibro()"
                    class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    <option [value]="1">Nivel 1 — Clase</option>
                    <option [value]="2">Nivel 2 — Grupo</option>
                    <option [value]="3">Nivel 3 — Cuenta</option>
                    <option [value]="4">Nivel 4 — Subcuenta</option>
                    <option [value]="5">Nivel 5 — Auxiliar</option>
                  </select>
                </div>
              }

              @if (tipoLibro() === 'mayor_balances' || tipoLibro() === 'diario_columnario' || tipoLibro() === 'inventarios_balances') {
                <div>
                  <label class="block text-xs text-slate-400 mb-1">Año</label>
                  <input type="number" [(ngModel)]="anioFiltro" class="w-20 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 text-xs font-mono" />
                </div>
              }

              @if (tipoLibro() === 'mayor_balances' || tipoLibro() === 'diario_columnario') {
                <div>
                  <label class="block text-xs text-slate-400 mb-1">Mes</label>
                  <input type="number" min="1" max="12" [(ngModel)]="mesFiltro" class="w-16 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 text-xs font-mono" />
                </div>
              }

              @if (tipoLibro() === 'puc_jerarquico' || tipoLibro() === 'auxiliar_integral' || tipoLibro() === 'balance_terceros') {
                <div>
                  <label class="block text-xs text-slate-400 mb-1">Desde</label>
                  <input type="date" [(ngModel)]="fechaInicioFiltro" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 text-xs font-mono" />
                </div>
                <div>
                  <label class="block text-xs text-slate-400 mb-1">Hasta</label>
                  <input type="date" [(ngModel)]="fechaFinFiltro" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 text-xs font-mono" />
                </div>
              }

              @if (tipoLibro() === 'auxiliar_integral') {
                <div class="flex items-center gap-2">
                  <div class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono max-w-xs truncate">
                    @if (cuentaAuxiliarSeleccionada()) {
                      <span class="text-indigo-400 font-bold">[{{ cuentaAuxiliarSeleccionada()!.codigo }}]</span> {{ cuentaAuxiliarSeleccionada()!.nombre }}
                    } @else {
                      <span class="text-slate-500 italic">Seleccione cuenta PUC...</span>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="modalPucVisible.set(true)"
                    class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    🔍 Buscar Cuenta
                  </button>
                </div>
              }

              <button
                (click)="consultarLibro()"
                class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Generar Libro
              </button>
            </div>

            <div class="flex items-center gap-2">
              <button
                (click)="exportarLibroCsv()"
                class="px-4 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold cursor-pointer"
              >
                📥 Exportar CSV
              </button>
              <button
                (click)="imprimirSeccion('area-impresion-libro', 'Libro Oficial NIIF')"
                class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                🖨️ Imprimir Libro Oficial
              </button>
            </div>
          </div>

          <!-- Área Imprimible de Libros -->
          <div id="area-impresion-libro" class="bg-white text-slate-900 rounded-xl p-6 shadow-inner overflow-x-auto">
            <div class="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-start">
              <div>
                <h3 class="text-base font-black uppercase">{{ empresa()?.razon_social }}</h3>
                <p class="text-xs text-slate-600">NIT: {{ empresa()?.nit }} — Libro Oficial de Comercio</p>
              </div>
              <div class="text-right">
                <span class="text-sm font-black text-indigo-900 uppercase">{{ tituloLibroActual() }}</span>
                <p class="text-xs text-slate-500 font-mono">Generado: {{ fechaHoy }}</p>
              </div>
            </div>

            @if (tipoLibro() === 'puc_jerarquico' && datosPucJerarquico().length > 0) {
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-3 text-left">Código</th>
                    <th class="py-2 px-3 text-left">Cuenta Contable</th>
                    <th class="py-2 px-3 text-right">Saldo Inicial</th>
                    <th class="py-2 px-3 text-right">Débitos</th>
                    <th class="py-2 px-3 text-right">Créditos</th>
                    <th class="py-2 px-3 text-right">Saldo Final</th>
                    <th class="py-2 px-3 text-center no-print">Terceros</th>
                  </tr>
                </thead>
                <tbody>
                  @for (n of datosPucJerarquico(); track n.id) {
                    <tr class="border-b border-slate-200" [class.font-bold]="n.nivel_profundidad <= 2" [class.bg-slate-50]="n.nivel_profundidad === 1">
                      <td class="py-1.5 px-3 font-mono">{{ n.codigo }}</td>
                      <td class="py-1.5 px-3" [style.padding-left.px]="n.nivel_profundidad * 10">{{ n.nombre }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ n.saldo_inicial | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ n.debitos_periodo | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ n.creditos_periodo | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ n.saldo_final | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-center no-print">
                        <button
                          (click)="verDrillDownTerceros(n)"
                          class="px-2 py-0.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded text-[10px] font-semibold cursor-pointer"
                        >
                          Ver NITs
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }

            @if (tipoLibro() === 'mayor_balances' && datosLibro()) {
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-2 text-left">Código</th>
                    <th class="py-2 px-2 text-left">Cuenta</th>
                    <th class="py-2 px-2 text-right">Ini. Débito</th>
                    <th class="py-2 px-2 text-right">Ini. Crédito</th>
                    <th class="py-2 px-2 text-right">Mov. Débito</th>
                    <th class="py-2 px-2 text-right">Mov. Crédito</th>
                    <th class="py-2 px-2 text-right">Fin. Débito</th>
                    <th class="py-2 px-2 text-right">Fin. Crédito</th>
                  </tr>
                </thead>
                <tbody>
                  @for (f of datosLibro()!.filas; track f.id) {
                    <tr class="border-b border-slate-200" [class.font-bold]="f.nivel_profundidad <= 2">
                      <td class="py-1.5 px-2 font-mono">{{ f.codigo }}</td>
                      <td class="py-1.5 px-2">{{ f.nombre }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.saldo_inicial_debito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.saldo_inicial_credito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.debitos_periodo | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.creditos_periodo | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.saldo_final_debito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ f.saldo_final_credito | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="bg-slate-100 font-black border-t-2 border-slate-900">
                    <td colspan="2" class="py-2 px-2 text-right">SUMAS IGUALES:</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.saldo_inicial_debito | number:'1.2-2' }}</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.saldo_inicial_credito | number:'1.2-2' }}</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.debitos_periodo | number:'1.2-2' }}</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.creditos_periodo | number:'1.2-2' }}</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.saldo_final_debito | number:'1.2-2' }}</td>
                    <td class="py-2 px-2 text-right font-mono">{{ datosLibro()!.totales?.saldo_final_credito | number:'1.2-2' }}</td>
                  </tr>
                </tfoot>
              </table>
            }

            @if (tipoLibro() === 'diario_columnario' && datosLibro()) {
              <table class="w-full text-xs border-collapse mb-4">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-3 text-left">Tipo Comprobante</th>
                    <th class="py-2 px-3 text-center">Cantidad</th>
                    <th class="py-2 px-3 text-right">Total Débitos</th>
                    <th class="py-2 px-3 text-right">Total Créditos</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of datosLibro()!.resumen_por_tipo; track r.tipo_comprobante) {
                    <tr class="border-b border-slate-200">
                      <td class="py-1.5 px-3 font-bold">{{ r.tipo_comprobante }}</td>
                      <td class="py-1.5 px-3 text-center font-mono">{{ r.cantidad_comprobantes }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ r.total_debito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ r.total_credito | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="bg-slate-100 font-black border-t-2 border-slate-900">
                    <td class="py-2 px-3">TOTALES DEL PERÍODO</td>
                    <td class="py-2 px-3 text-center font-mono">{{ datosLibro()!.total_comprobantes }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ datosLibro()!.totales?.total_debito | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ datosLibro()!.totales?.total_credito | number:'1.2-2' }}</td>
                  </tr>
                </tfoot>
              </table>
            }

            @if (tipoLibro() === 'auxiliar_integral' && datosLibro()) {
              <div class="mb-3 text-xs font-mono bg-slate-100 p-2.5 rounded flex justify-between">
                <span>Cuenta: <strong>{{ datosLibro()!.cuenta?.codigo }} - {{ datosLibro()!.cuenta?.nombre }}</strong></span>
                <span>Saldo Inicial: <strong>$ {{ datosLibro()!.saldo_inicial | number:'1.2-2' }}</strong> | Saldo Final: <strong>$ {{ datosLibro()!.saldo_final | number:'1.2-2' }}</strong></span>
              </div>
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-2 text-left">Fecha</th>
                    <th class="py-2 px-2 text-left">Comprobante</th>
                    <th class="py-2 px-2 text-left">Tercero</th>
                    <th class="py-2 px-2 text-left">Detalle</th>
                    <th class="py-2 px-2 text-right">Débito</th>
                    <th class="py-2 px-2 text-right">Crédito</th>
                    <th class="py-2 px-2 text-right">Saldo Progresivo</th>
                  </tr>
                </thead>
                <tbody>
                  @for (m of datosLibro()!.movimientos; track m.id) {
                    <tr class="border-b border-slate-200">
                      <td class="py-1.5 px-2 font-mono">{{ m.fecha_contable }}</td>
                      <td class="py-1.5 px-2 font-mono font-bold">{{ m.numero_comprobante }}</td>
                      <td class="py-1.5 px-2">{{ m.tercero_nombre || '-' }}</td>
                      <td class="py-1.5 px-2">{{ m.glosa_detalle }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ m.debito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ m.credito | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono font-bold">{{ m.saldo_progresivo | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }

            @if (tipoLibro() === 'balance_terceros' && datosLibro()) {
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-2 text-left">NIT / ID</th>
                    <th class="py-2 px-2 text-left">Tercero</th>
                    <th class="py-2 px-2 text-right">Saldo Inicial</th>
                    <th class="py-2 px-2 text-right">Débitos</th>
                    <th class="py-2 px-2 text-right">Créditos</th>
                    <th class="py-2 px-2 text-right">Saldo Final</th>
                  </tr>
                </thead>
                <tbody>
                  @for (t of datosLibro()!.filas || []; track $index) {
                    <tr class="border-b border-slate-200">
                      <td class="py-1.5 px-2 font-mono">{{ t.nit }}</td>
                      <td class="py-1.5 px-2 font-semibold">{{ t.nombre_tercero }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">$ {{ t.saldo_inicial || 0 | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">$ {{ t.debitos || 0 | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">$ {{ t.creditos || 0 | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono font-bold">$ {{ t.saldo_final || 0 | number:'1.2-2' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6" class="py-6 text-center text-slate-500">Sin saldos por tercero en este rango.</td></tr>
                  }
                </tbody>
              </table>
            }

            @if (tipoLibro() === 'inventarios_balances' && datosLibro()) {
              <div class="mb-3 p-3 bg-slate-100 rounded text-xs flex justify-between font-mono">
                <span>Total Activo: <strong>$ {{ datosLibro()!.resumen_ecuacion_patrimonial?.total_activo | number:'1.2-2' }}</strong></span>
                <span>Pasivo + Patrimonio: <strong>$ {{ datosLibro()!.resumen_ecuacion_patrimonial?.pasivo_mas_patrimonio | number:'1.2-2' }}</strong></span>
              </div>
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-3 text-left">Código</th>
                    <th class="py-2 px-3 text-left">Cuenta de Balance</th>
                    <th class="py-2 px-3 text-right">Saldo al 31-Dic-{{ datosLibro()!.anio }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of datosLibro()!.activos; track a.id) {
                    <tr class="border-b border-slate-200" [class.font-bold]="a.nivel_profundidad <= 2">
                      <td class="py-1.5 px-3 font-mono">{{ a.codigo }}</td>
                      <td class="py-1.5 px-3">{{ a.nombre }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ a.saldo_final | number:'1.2-2' }}</td>
                    </tr>
                  }
                  @for (p of datosLibro()!.pasivos; track p.id) {
                    <tr class="border-b border-slate-200" [class.font-bold]="p.nivel_profundidad <= 2">
                      <td class="py-1.5 px-3 font-mono">{{ p.codigo }}</td>
                      <td class="py-1.5 px-3">{{ p.nombre }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ p.saldo_final | number:'1.2-2' }}</td>
                    </tr>
                  }
                  @for (pt of datosLibro()!.patrimonio; track pt.id) {
                    <tr class="border-b border-slate-200" [class.font-bold]="pt.nivel_profundidad <= 2">
                      <td class="py-1.5 px-3 font-mono">{{ pt.codigo }}</td>
                      <td class="py-1.5 px-3">{{ pt.nombre }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ pt.saldo_final | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }

            <!-- Firmas Reglamentarias -->
            <div class="grid grid-cols-3 gap-8 mt-10 pt-6 text-center text-[10px] text-slate-600">
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">REPRESENTANTE LEGAL</strong>
                Firma Autorizada
              </div>
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">CONTADOR PÚBLICO</strong>
                T.P. No. ___________________
              </div>
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">REVISOR FISCAL / AUDITOR</strong>
                T.P. No. ___________________
              </div>
            </div>
          </div>
        </div>
      }

      <!-- ========================================================= -->
      <!-- PESTAÑA 4: LOS 5 ESTADOS FINANCIEROS NIIF                 -->
      <!-- ========================================================= -->
      @if (pestanaActiva() === 'estados_financieros') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div class="flex flex-wrap items-center gap-2">
              <button (click)="tipoEF.set('esf'); consultarEF()" [class]="tipoEF() === 'esf' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">1. Situación Financiera</button>
              <button (click)="tipoEF.set('eri'); consultarEF()" [class]="tipoEF() === 'eri' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">2. Resultado Integral</button>
              <button (click)="tipoEF.set('ecp'); consultarEF()" [class]="tipoEF() === 'ecp' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">3. Cambios Patrimonio</button>
              <button (click)="tipoEF.set('efe'); consultarEF()" [class]="tipoEF() === 'efe' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">4. Flujos de Efectivo</button>
              <button (click)="tipoEF.set('notas'); consultarEF()" [class]="tipoEF() === 'notas' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">5. Notas y Revelaciones</button>
              <button (click)="tipoEF.set('comparativos'); consultarEF()" [class]="tipoEF() === 'comparativos' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-cyan-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">6. Comparativos</button>
              <button (click)="tipoEF.set('centro_costos'); consultarEF()" [class]="tipoEF() === 'centro_costos' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-cyan-300'" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer">7. Por Centro Costos</button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              @if (tipoEF() === 'comparativos') {
                <select [(ngModel)]="tipoComparativo" (ngModelChange)="consultarEF()" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-1.5 text-xs">
                  <option value="esf">Comparativo ESF</option>
                  <option value="eri">Comparativo ERI</option>
                </select>
                <span class="text-[11px] text-slate-400">Anterior:</span>
                <input type="date" [(ngModel)]="fechaIniAnt" class="bg-slate-800 border border-slate-700 text-slate-200 rounded-xl px-2 py-1.5 text-xs font-mono" />
                <input type="date" [(ngModel)]="fechaFinAnt" class="bg-slate-800 border border-slate-700 text-slate-200 rounded-xl px-2 py-1.5 text-xs font-mono" />
              }
              <input type="date" [(ngModel)]="fechaInicioFiltro" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-1.5 text-xs font-mono" />
              <input type="date" [(ngModel)]="fechaFinFiltro" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-1.5 text-xs font-mono" />
              <button (click)="consultarEF()" class="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">Actualizar</button>
              <button (click)="exportarEFCsv()" class="px-3.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold cursor-pointer">📥 CSV</button>
              <button (click)="exportarPaqueteEEFFXlsx()" class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">📊 Paquete EEFF (.xlsx)</button>
              <button (click)="imprimirSeccion('area-impresion-ef', 'Estado Financiero NIIF')" class="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold cursor-pointer">🖨️ Imprimir EEFF</button>
            </div>
          </div>

          <div id="area-impresion-ef" class="bg-white text-slate-900 rounded-xl p-6 shadow-inner">
            <div class="border-b-2 border-slate-900 pb-3 mb-5 flex justify-between items-start">
              <div>
                <h3 class="text-base font-black uppercase">{{ empresa()?.razon_social }}</h3>
                <p class="text-xs text-slate-600">NIT: {{ empresa()?.nit }} — Cifras expresadas en Pesos Colombianos (COP)</p>
              </div>
              <div class="text-right">
                <span class="text-sm font-black text-emerald-900 uppercase">{{ tituloEFActual() }}</span>
                <p class="text-xs text-slate-500 font-mono">Del {{ fechaInicioFiltro }} al {{ fechaFinFiltro }}</p>
              </div>
            </div>

            @if (tipoEF() === 'esf' && datosEF()) {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div>
                  <h4 class="font-black text-slate-900 border-b border-slate-300 pb-1 mb-2 uppercase">Activo</h4>
                  @for (a of datosEF()!.activo.corriente; track a.id) {
                    <div class="flex justify-between py-1 border-b border-slate-100" [class.font-bold]="a.nivel_profundidad === 2">
                      <span>{{ a.codigo }} {{ a.nombre }}</span>
                      <span class="font-mono">$ {{ a.saldo_final | number:'1.2-2' }}</span>
                    </div>
                  }
                  <div class="flex justify-between py-1.5 font-bold bg-slate-100 px-2 mt-1">
                    <span>Total Activo Corriente</span>
                    <span class="font-mono">$ {{ datosEF()!.activo.total_corriente | number:'1.2-2' }}</span>
                  </div>
                  @for (a of datosEF()!.activo.no_corriente; track a.id) {
                    <div class="flex justify-between py-1 border-b border-slate-100" [class.font-bold]="a.nivel_profundidad === 2">
                      <span>{{ a.codigo }} {{ a.nombre }}</span>
                      <span class="font-mono">$ {{ a.saldo_final | number:'1.2-2' }}</span>
                    </div>
                  }
                  <div class="flex justify-between py-2 font-black bg-slate-900 text-white px-2 mt-2">
                    <span>TOTAL ACTIVO</span>
                    <span class="font-mono">$ {{ datosEF()!.activo.total_activo | number:'1.2-2' }}</span>
                  </div>
                </div>

                <div>
                  <h4 class="font-black text-slate-900 border-b border-slate-300 pb-1 mb-2 uppercase">Pasivo y Patrimonio</h4>
                  @for (p of datosEF()!.pasivo.corriente; track p.id) {
                    <div class="flex justify-between py-1 border-b border-slate-100" [class.font-bold]="p.nivel_profundidad === 2">
                      <span>{{ p.codigo }} {{ p.nombre }}</span>
                      <span class="font-mono">$ {{ p.saldo_final | number:'1.2-2' }}</span>
                    </div>
                  }
                  <div class="flex justify-between py-1.5 font-bold bg-slate-100 px-2 mt-1">
                    <span>Total Pasivo</span>
                    <span class="font-mono">$ {{ datosEF()!.pasivo.total_pasivo | number:'1.2-2' }}</span>
                  </div>

                  @for (pt of datosEF()!.patrimonio.cuentas; track pt.id) {
                    <div class="flex justify-between py-1 border-b border-slate-100" [class.font-bold]="pt.nivel_profundidad === 2">
                      <span>{{ pt.codigo }} {{ pt.nombre }}</span>
                      <span class="font-mono">$ {{ pt.saldo_final | number:'1.2-2' }}</span>
                    </div>
                  }
                  <div class="flex justify-between py-1 border-b border-slate-100 italic">
                    <span>Resultado del Período Actual</span>
                    <span class="font-mono">$ {{ datosEF()!.patrimonio.resultado_periodo_actual | number:'1.2-2' }}</span>
                  </div>
                  <div class="flex justify-between py-2 font-black bg-slate-900 text-white px-2 mt-2">
                    <span>TOTAL PASIVO + PATRIMONIO</span>
                    <span class="font-mono">$ {{ datosEF()!.ecuacion_patrimonial.total_pasivo_y_patrimonio | number:'1.2-2' }}</span>
                  </div>
                </div>
              </div>
            }

            @if (tipoEF() === 'eri' && datosEF()) {
              <div class="max-w-2xl mx-auto text-xs space-y-1.5">
                <div class="flex justify-between py-1.5 border-b border-slate-200 font-bold">
                  <span>Ingresos de Actividades Ordinarias</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.ingresos_operacionales | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200 text-rose-700">
                  <span>(-) Costo de Ventas y Producción</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.costos_ventas_y_produccion | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-2 bg-slate-100 px-2 font-black">
                  <span>(=) UTILIDAD BRUTA</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.utilidad_bruta | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200">
                  <span>(-) Gastos de Administración</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.gastos_administracion | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200">
                  <span>(-) Gastos de Ventas</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.gastos_ventas | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-2 bg-slate-100 px-2 font-black">
                  <span>(=) UTILIDAD OPERACIONAL</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.utilidad_operacional | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200">
                  <span>(+) Otros Ingresos No Operacionales</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.otros_ingresos_no_operacionales | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200">
                  <span>(-) Otros Gastos / Financieros</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.otros_gastos_financieros | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-1.5 border-b border-slate-200">
                  <span>(-) Impuesto de Renta</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.impuesto_renta_corriente | number:'1.2-2' }}</span>
                </div>
                <div class="flex justify-between py-2.5 bg-slate-900 text-white px-3 font-black text-sm">
                  <span>(=) UTILIDAD NETA / RESULTADO INTEGRAL</span>
                  <span class="font-mono">$ {{ datosEF()!.secciones.resultado_integral_total | number:'1.2-2' }}</span>
                </div>
              </div>
            }

            @if (tipoEF() === 'ecp' && datosEF()) {
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-3 text-left">Código</th>
                    <th class="py-2 px-3 text-left">Rubro Patrimonial</th>
                    <th class="py-2 px-3 text-right">Saldo Inicial</th>
                    <th class="py-2 px-3 text-right">Aumentos</th>
                    <th class="py-2 px-3 text-right">Disminuciones</th>
                    <th class="py-2 px-3 text-right">Saldo Final</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of datosEF()!.rubros; track r.codigo) {
                    <tr class="border-b border-slate-200">
                      <td class="py-1.5 px-3 font-mono">{{ r.codigo }}</td>
                      <td class="py-1.5 px-3 font-semibold">{{ r.concepto }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ r.saldo_inicial | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ r.aumentos_creditos | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono">$ {{ r.disminuciones_debitos | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono font-bold">$ {{ r.saldo_final | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="bg-slate-100 font-black border-t-2 border-slate-900">
                    <td colspan="5" class="py-2 px-3 text-right">PATRIMONIO TOTAL (INCLUYENDO RESULTADO DEL PERÍODO):</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ datosEF()!.totales.patrimonio_final_con_resultado | number:'1.2-2' }}</td>
                  </tr>
                </tfoot>
              </table>
            }

            @if (tipoEF() === 'efe' && datosEF()) {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div class="border border-slate-200 rounded-lg p-4 space-y-2">
                  <h4 class="font-black uppercase text-slate-900 border-b pb-1">Método Indirecto (NIC 7 Integral)</h4>
                  <div class="flex justify-between"><span>Utilidad Neta del Período:</span><span class="font-mono font-bold">$ {{ datosEF()!.metodo_indirecto?.utilidad_neta || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>(+) Depreciaciones, Provisiones y Amortizaciones:</span><span class="font-mono">$ {{ datosEF()!.metodo_indirecto?.ajustes_no_monetarios?.depreciaciones_y_amortizaciones || 0 | number:'1.2-2' }}</span></div>
                  @if (datosEF()!.metodo_indirecto?.variaciones_capital_trabajo; as vct) {
                    <div class="pl-3 border-l-2 border-slate-300 space-y-1 text-[11px] text-slate-700">
                      <div class="font-bold text-slate-800">Variaciones Capital de Trabajo:</div>
                      <div class="flex justify-between"><span>Δ Cuentas por Cobrar (13):</span><span class="font-mono">$ {{ vct.variacion_cxc || 0 | number:'1.2-2' }}</span></div>
                      <div class="flex justify-between"><span>Δ Inventarios (14):</span><span class="font-mono">$ {{ vct.variacion_inventarios || 0 | number:'1.2-2' }}</span></div>
                      <div class="flex justify-between"><span>Δ Proveedores y CxP (22-23):</span><span class="font-mono">$ {{ vct.variacion_cxp_proveedores || 0 | number:'1.2-2' }}</span></div>
                      <div class="flex justify-between"><span>Δ Impuestos, Laborales y Anticipos (24-28):</span><span class="font-mono">$ {{ vct.variacion_obligaciones_impuestos_anticipos ?? vct.variacion_pasivos_operativos ?? 0 | number:'1.2-2' }}</span></div>
                    </div>
                  }
                  <div class="flex justify-between font-bold bg-slate-100 p-1.5"><span>Flujo Neto de Operación:</span><span class="font-mono">$ {{ datosEF()!.metodo_indirecto?.flujo_neto_operacion || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Flujo Neto de Inversión (PPYE / Intangibles):</span><span class="font-mono">$ {{ datosEF()!.metodo_indirecto?.flujo_neto_inversion || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Flujo Neto de Financiación (Obligaciones/Capital):</span><span class="font-mono">$ {{ datosEF()!.metodo_indirecto?.flujo_neto_financiacion || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between font-black bg-slate-900 text-white p-2"><span>Variación Neta Calculada:</span><span class="font-mono">$ {{ datosEF()!.metodo_indirecto?.flujo_neto_calculado || 0 | number:'1.2-2' }}</span></div>
                </div>

                <div class="border border-slate-200 rounded-lg p-4 space-y-2">
                  <h4 class="font-black uppercase text-slate-900 border-b pb-1">Método Directo (Movimientos Reales 1105/1110)</h4>
                  <div class="flex justify-between"><span>Recaudos de Clientes y Operación:</span><span class="font-mono text-emerald-700 font-semibold">$ {{ datosEF()!.metodo_directo?.recaudos_clientes_y_operacion || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Pagos Proveedores, Gastos y Nómina:</span><span class="font-mono text-rose-700 font-semibold">$ {{ datosEF()!.metodo_directo?.pagos_proveedores_y_gastos || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between font-bold bg-slate-100 p-1.5"><span>Flujo Neto Operación (Directo):</span><span class="font-mono">$ {{ datosEF()!.metodo_directo?.flujo_neto_operacion || 0 | number:'1.2-2' }}</span></div>
                  <hr class="my-2" />
                  <div class="flex justify-between"><span>Efectivo al Inicio del Período:</span><span class="font-mono">$ {{ datosEF()!.resumen_efectivo?.efectivo_inicial || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Efectivo al Final del Período:</span><span class="font-mono font-bold">$ {{ datosEF()!.resumen_efectivo?.efectivo_final || 0 | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between font-black text-emerald-800"><span>Variación Real en Libros (11):</span><span class="font-mono">$ {{ datosEF()!.resumen_efectivo?.variacion_neta_efectivo || 0 | number:'1.2-2' }}</span></div>
                </div>
              </div>
            }

            @if (tipoEF() === 'notas' && datosEF()) {
              <div class="space-y-5 text-xs">
                @for (pol of datosEF()!.politicas_contables_principales; track pol.nota) {
                  <div class="border border-slate-200 rounded-lg p-3 bg-slate-50">
                    <h4 class="font-bold text-slate-900">{{ pol.nota }}</h4>
                    <p class="text-slate-700 mt-1">{{ pol.detalle }}</p>
                  </div>
                }

                @if (revelacionesLista().length > 0) {
                  <div class="space-y-3 pt-2 border-t border-slate-300">
                    <h4 class="font-black uppercase text-slate-900">Revelaciones Analíticas por Rubro</h4>
                    @for (rev of revelacionesLista(); track rev.titulo) {
                      <div class="border border-slate-200 rounded-lg p-3">
                        <div class="flex justify-between font-bold text-slate-900 mb-2">
                          <span>{{ rev.titulo }}</span>
                          <span class="font-mono">$ {{ rev.total | number:'1.2-2' }}</span>
                        </div>
                        <table class="w-full text-[11px] border-collapse">
                          <tbody>
                            @for (det of rev.cuentas; track $index) {
                              <tr class="border-t border-slate-200">
                                <td class="py-1 font-mono w-24">{{ det.codigo }}</td>
                                <td class="py-1">{{ det.nombre }}</td>
                                <td class="py-1 text-right font-mono font-semibold">$ {{ det.saldo_final | number:'1.2-2' }}</td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    }
                  </div>
                }
              </div>
            }

            @if (tipoEF() === 'comparativos' && datosEF()) {
              <div class="space-y-3 text-xs">
                <p class="text-slate-600 font-semibold">
                  Comparativo {{ tipoComparativo.toUpperCase() }} — Actual ({{ fechaInicioFiltro }} a {{ fechaFinFiltro }}) vs Anterior ({{ fechaIniAnt }} a {{ fechaFinAnt }})
                </p>
                <table class="w-full border-collapse text-xs">
                  <thead>
                    <tr class="bg-slate-900 text-white">
                      <th class="py-2 px-3 text-left">Rubro / Cuenta</th>
                      <th class="py-2 px-3 text-right">Período Actual</th>
                      <th class="py-2 px-3 text-right">Período Anterior</th>
                      <th class="py-2 px-3 text-right">Variación ($)</th>
                      <th class="py-2 px-3 text-right">Variación (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of filasComparativo(); track $index) {
                      <tr class="border-b border-slate-200">
                        <td class="py-1.5 px-3 font-semibold">{{ r.rubro }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ r.actual | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ r.anterior | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono font-bold" [class]="r.variacion >= 0 ? 'text-emerald-700' : 'text-rose-700'">
                          $ {{ r.variacion | number:'1.2-2' }}
                        </td>
                        <td class="py-1.5 px-3 text-right font-mono">{{ r.variacion_pct | number:'1.2-2' }}%</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="5" class="py-6 text-center text-slate-500">Sin movimientos comparativos en los rangos indicados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @if (tipoEF() === 'centro_costos' && datosEF()) {
              <div class="space-y-3 text-xs">
                <table class="w-full border-collapse text-xs">
                  <thead>
                    <tr class="bg-slate-900 text-white">
                      <th class="py-2 px-3 text-left">Centro de Costos</th>
                      <th class="py-2 px-3 text-right">Ingresos (4)</th>
                      <th class="py-2 px-3 text-right">Costos (6-7)</th>
                      <th class="py-2 px-3 text-right">Gastos (5)</th>
                      <th class="py-2 px-3 text-right">Resultado Neto</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (cc of datosEF()!.centros || datosEF() || []; track $index) {
                      <tr class="border-b border-slate-200">
                        <td class="py-1.5 px-3 font-bold">{{ cc.codigo ? cc.codigo + ' - ' : '' }}{{ cc.nombre || cc.centro_costo_nombre }}</td>
                        <td class="py-1.5 px-3 text-right font-mono text-emerald-700">$ {{ cc.ingresos || 0 | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ cc.costos || 0 | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ cc.gastos || 0 | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono font-black" [class]="(cc.utilidad || cc.resultado_neto || 0) >= 0 ? 'text-emerald-800' : 'text-rose-700'">
                          $ {{ cc.utilidad ?? cc.resultado_neto ?? 0 | number:'1.2-2' }}
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="5" class="py-6 text-center text-slate-500">Sin imputaciones a Centros de Costos en este período.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            <div class="grid grid-cols-3 gap-8 mt-10 pt-6 text-center text-[10px] text-slate-600">
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">REPRESENTANTE LEGAL</strong>
                Firma Autorizada
              </div>
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">CONTADOR PÚBLICO</strong>
                T.P. No. ___________________
              </div>
              <div class="border-t border-slate-400 pt-2">
                <strong class="block text-slate-900">REVISOR FISCAL / AUDITOR</strong>
                T.P. No. ___________________
              </div>
            </div>
          </div>
        </div>
      }
    </div>

    <!-- MODAL LOOKUP PUC (Enterprise Lookup Pattern - Regla 1) -->
    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      titulo="Seleccionar Cuenta PUC para Libro Auxiliar Integral"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaSeleccionada($event)">
    </app-puc-lookup-modal>

    <!-- MODAL DRILL-DOWN POR TERCERO -->
    @if (drillDownData()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">
                Drill-Down por Tercero: {{ drillDownData()!.cuenta?.codigo }} - {{ drillDownData()!.cuenta?.nombre }}
              </h3>
              <p class="text-xs text-slate-400">Desglose analítico de saldos por NIT / identificación</p>
            </div>
            <button (click)="drillDownData.set(null)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>
          <div class="overflow-x-auto max-h-80 overflow-y-auto">
            <table class="w-full text-left text-xs text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">NIT / ID</th>
                  <th class="py-2 px-3">Tercero</th>
                  <th class="py-2 px-3 text-right">Saldo Inicial</th>
                  <th class="py-2 px-3 text-right">Débitos</th>
                  <th class="py-2 px-3 text-right">Créditos</th>
                  <th class="py-2 px-3 text-right">Saldo Final</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (t of drillDownData()!.terceros; track $index) {
                  <tr>
                    <td class="py-2 px-3 font-mono">{{ t.numero_identificacion }}</td>
                    <td class="py-2 px-3">{{ t.nombre_tercero }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ t.saldo_inicial | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ t.debitos_periodo | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ t.creditos_periodo | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono font-bold text-emerald-400">$ {{ t.saldo_final | number:'1.2-2' }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="py-6 text-center text-slate-500">Sin movimientos por tercero en este rango.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    }
  `,
})
export class CierresLibrosAdminComponent implements OnInit {
  private readonly cierresService = inject(CierresService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly Number = Number;
  readonly fechaHoy = new Date().toLocaleDateString('es-CO');
  readonly empresa = computed(() => this.authService.empresaActiva());

  pestanaActiva = signal<'periodos' | 'cierre_anual' | 'diferencia_cambio' | 'libros' | 'estados_financieros' | 'presupuestos'>('periodos');
  anioSeleccionado = signal<number>(new Date().getFullYear());
  periodos = signal<PeriodoResumenItem[]>([]);
  preCierreActual = signal<PreCierreMensualResult | null>(null);

  historialCierres = signal<CierreEjercicioItem[]>([]);
  readonly anioTieneCierreAnual = computed(() =>
    this.historialCierres().some(
      (c) => Number(c.anio) === Number(this.anioSeleccionado()) && c.estado === 'EJECUTADO',
    ),
  );
  previewCierreAnual = signal<any | null>(null);

  tipoLibro = signal<'puc_jerarquico' | 'mayor_balances' | 'diario_columnario' | 'auxiliar_integral' | 'inventarios_balances' | 'balance_terceros'>('puc_jerarquico');
  nivelPuc = signal<number>(5);
  anioFiltro = new Date().getFullYear();
  mesFiltro = new Date().getMonth() + 1;
  fechaInicioFiltro = `${new Date().getFullYear()}-01-01`;
  fechaFinFiltro = new Date().toISOString().split('T')[0];

  datosPucJerarquico = signal<any[]>([]);
  datosLibro = signal<any | null>(null);
  drillDownData = signal<any | null>(null);

  cuentasPucDisponibles = signal<CuentaPucLookupItem[]>([]);
  modalPucVisible = signal<boolean>(false);
  cuentaAuxiliarSeleccionada = signal<CuentaPucLookupItem | null>(null);

  tipoEF = signal<'esf' | 'eri' | 'ecp' | 'efe' | 'notas' | 'comparativos' | 'centro_costos'>('esf');
  tipoComparativo: 'esf' | 'eri' = 'esf';
  fechaIniAnt = `${new Date().getFullYear() - 1}-01-01`;
  fechaFinAnt = `${new Date().getFullYear() - 1}-12-31`;
  datosEF = signal<any | null>(null);

  private readonly mesesNombres = [
    '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((q) => {
      const tab = q.get('tab');
      const ef = q.get('ef');
      if (tab === 'libros' || tab === 'estados_financieros' || tab === 'periodos' || tab === 'cierre_anual' || tab === 'diferencia_cambio' || tab === 'presupuestos') {
        this.pestanaActiva.set(tab as any);
      }
      if (ef && ['esf', 'eri', 'ecp', 'efe', 'notas', 'comparativos', 'centro_costos'].includes(ef)) {
        this.pestanaActiva.set('estados_financieros');
        this.tipoEF.set(ef as any);
        this.consultarEF();
      }
    });
    this.cargarPeriodos();
    this.cargarHistorialCierres();
    this.cargarCatalogoPuc();
  }

  nombreMes(mes: number): string {
    return this.mesesNombres[mes] || `Mes ${mes}`;
  }

  cambiarPestana(p: 'periodos' | 'cierre_anual' | 'diferencia_cambio' | 'libros' | 'estados_financieros' | 'presupuestos'): void {
    this.pestanaActiva.set(p);
    if (p === 'cierre_anual') {
      this.cargarHistorialCierres();
    } else if (p === 'libros') {
      this.consultarLibro();
    } else if (p === 'estados_financieros') {
      this.consultarEF();
    }
  }

  cargarCatalogoPuc(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc${query}`).subscribe({
      next: (cuentas) => this.cuentasPucDisponibles.set(cuentas || []),
    });
  }

  cargarPeriodos(): void {
    this.cierresService.listarPeriodos(this.anioSeleccionado()).subscribe({
      next: (data) => this.periodos.set(data || []),
      error: (err) => this.notificaciones.error('Error al cargar períodos', err.error?.message || err.message),
    });
  }

  ejecutarPreCierre(mes: number): void {
    this.cierresService.preCierreMensual(this.anioSeleccionado(), mes).subscribe({
      next: (res) => this.preCierreActual.set(res),
      error: (err) => this.notificaciones.error('Error en pre-cierre', err.error?.message || err.message),
    });
  }

  async cerrarMes(mes: number): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Cerrar Período ${this.nombreMes(mes)} ${this.anioSeleccionado()}`,
      message: 'Se validará el checklist NIIF (partida doble, borradores, depreciación NIC 16 y orden cronológico) antes de activar el candado CERRADO_MENSUAL.',
      confirmText: 'Validar y Cerrar Mes',
      cancelText: 'Cancelar',
      intent: 'warning',
    });
    if (!ok) return;

    this.cierresService.cerrarMensual(this.anioSeleccionado(), mes).subscribe({
      next: (res) => {
        this.preCierreActual.set(res.preCierre);
        this.notificaciones.success(`Período ${this.nombreMes(mes)} cerrado correctamente.`);
        this.cargarPeriodos();
      },
      error: (err) => this.notificaciones.error('No se pudo cerrar el mes', err.error?.message || err.message),
    });
  }

  async sellarAuditoria(mes: number): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Sellar por Auditoría ${this.nombreMes(mes)} ${this.anioSeleccionado()}`,
      message: 'El período pasará a BLOQUEADO_AUDITORIA (máxima inmutabilidad de Revisoría Fiscal). ¿Confirmar?',
      confirmText: 'Sellar Auditoría',
      cancelText: 'Cancelar',
      intent: 'danger',
    });
    if (!ok) return;

    this.cierresService
      .cambiarEstadoPeriodo(
        this.anioSeleccionado(),
        mes,
        'BLOQUEADO_AUDITORIA',
        'Sellado definitivo de Auditoría / Revisoría Fiscal',
      )
      .subscribe({
        next: () => {
          this.notificaciones.success(`Período ${this.nombreMes(mes)} sellado como BLOQUEADO_AUDITORIA.`);
          this.cargarPeriodos();
          if (this.preCierreActual()?.mes === mes) {
            this.ejecutarPreCierre(mes);
          }
        },
        error: (err) => this.notificaciones.error('Error al sellar por auditoría', err.error?.message || err.message),
      });
  }

  async reabrirPeriodo(mes: number, estadoActual: EstadoPeriodo): Promise<void> {
    const minLen = estadoActual === 'BLOQUEADO_AUDITORIA' ? 15 : 8;
    const motivo = await this.notificaciones.prompt({
      title: `Reabrir Período ${this.nombreMes(mes)} ${this.anioSeleccionado()}`,
      message: `Esta acción quedará auditada en aud_pistas. Ingresa el motivo detallado de reapertura (mínimo ${minLen} caracteres):`,
      placeholder: 'Ej: Corrección de provisión contable autorizada por Gerencia...',
      confirmText: 'Confirmar Reapertura',
      cancelText: 'Cancelar',
      intent: 'danger',
    });
    if (motivo === null) return;

    if (motivo.trim().length < minLen) {
      this.notificaciones.warning(`El motivo de reapertura debe tener al menos ${minLen} caracteres.`);
      return;
    }

    this.cierresService.cambiarEstadoPeriodo(this.anioSeleccionado(), mes, 'ABIERTO', motivo.trim()).subscribe({
      next: () => {
        this.notificaciones.success(`Período ${this.nombreMes(mes)} reabierto con trazabilidad de auditoría.`);
        this.cargarPeriodos();
        if (this.preCierreActual()?.mes === mes) {
          this.ejecutarPreCierre(mes);
        }
      },
      error: (err) => this.notificaciones.error('No se pudo reabrir el período', err.error?.message || err.message),
    });
  }

  cargarHistorialCierres(): void {
    this.cierresService.listarCierresAnuales().subscribe({
      next: (data) => this.historialCierres.set(data || []),
    });
  }

  previsualizarCierreAnual(): void {
    this.cierresService.previsualizarCierreAnual(this.anioSeleccionado()).subscribe({
      next: (res) => this.previewCierreAnual.set(res),
      error: (err) => this.notificaciones.error('Error al previsualizar cierre', err.error?.message || err.message),
    });
  }

  async ejecutarCierreAnual(): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Ejecutar Cierre Anual CIE-${this.anioSeleccionado()}`,
      message: 'Se contabilizará el comprobante CIE al 31 de diciembre y se sellarán los 12 meses del año fiscal. ¿Continuar?',
      confirmText: 'Ejecutar Cierre Anual',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    this.cierresService.ejecutarCierreAnual(this.anioSeleccionado()).subscribe({
      next: (res) => {
        this.notificaciones.success(`Cierre Anual ejecutado. Comprobante: ${res.asiento?.numero_comprobante}`);
        this.previsualizarCierreAnual();
        this.cargarHistorialCierres();
        this.cargarPeriodos();
      },
      error: (err) => this.notificaciones.error('Error en cierre anual', err.error?.message || err.message),
    });
  }

  onCuentaSeleccionada(c: CuentaPucLookupItem): void {
    this.cuentaAuxiliarSeleccionada.set(c);
    this.modalPucVisible.set(false);
    this.consultarLibro();
  }

  consultarLibro(): void {
    const tipo = this.tipoLibro();
    if (tipo === 'puc_jerarquico') {
      this.cierresService.consultarPucJerarquico(this.fechaInicioFiltro, this.fechaFinFiltro, this.nivelPuc()).subscribe({
        next: (data) => this.datosPucJerarquico.set(data || []),
      });
    } else if (tipo === 'mayor_balances') {
      this.cierresService.libroMayorYBalances(this.anioFiltro, this.mesFiltro, this.nivelPuc()).subscribe({
        next: (data) => this.datosLibro.set(data),
      });
    } else if (tipo === 'diario_columnario') {
      this.cierresService.libroDiarioColumnario(this.anioFiltro, this.mesFiltro).subscribe({
        next: (data) => this.datosLibro.set(data),
      });
    } else if (tipo === 'auxiliar_integral') {
      const cta = this.cuentaAuxiliarSeleccionada();
      if (!cta) return;
      this.cierresService.libroAuxiliarIntegral(cta.id, this.fechaInicioFiltro, this.fechaFinFiltro).subscribe({
        next: (data) => this.datosLibro.set(data),
      });
    } else if (tipo === 'inventarios_balances') {
      this.cierresService.libroInventariosYBalances(this.anioFiltro).subscribe({
        next: (data) => this.datosLibro.set(data),
      });
    } else if (tipo === 'balance_terceros') {
      this.cierresService.balancePorTerceros(this.fechaInicioFiltro, this.fechaFinFiltro).subscribe({
        next: (data) => this.datosLibro.set(data),
      });
    }
  }

  verDrillDownTerceros(nodo: any): void {
    this.cierresService.drillDownTerceros(nodo.id, this.fechaInicioFiltro, this.fechaFinFiltro).subscribe({
      next: (res) => this.drillDownData.set(res),
      error: (err) => this.notificaciones.error('Error en drill-down', err.error?.message || err.message),
    });
  }

  consultarEF(): void {
    const tipo = this.tipoEF();
    const obs =
      tipo === 'esf'
        ? this.cierresService.estadoSituacionFinanciera(this.fechaInicioFiltro, this.fechaFinFiltro)
        : tipo === 'eri'
          ? this.cierresService.estadoResultadoIntegral(this.fechaInicioFiltro, this.fechaFinFiltro)
          : tipo === 'ecp'
            ? this.cierresService.estadoCambiosPatrimonio(this.fechaInicioFiltro, this.fechaFinFiltro)
            : tipo === 'efe'
              ? this.cierresService.estadoFlujosEfectivo(this.fechaInicioFiltro, this.fechaFinFiltro)
              : tipo === 'comparativos'
                ? this.cierresService.estadosComparativos(this.fechaInicioFiltro, this.fechaFinFiltro, this.fechaIniAnt, this.fechaFinAnt)
                : tipo === 'centro_costos'
                  ? this.cierresService.resultadosPorCentroCostos(this.fechaInicioFiltro, this.fechaFinFiltro)
                  : this.cierresService.notasRevelaciones(this.fechaInicioFiltro, this.fechaFinFiltro);

    obs.subscribe({
      next: (data) => this.datosEF.set(data),
      error: (err) => this.notificaciones.error('Error al consultar estado financiero', err.error?.message || err.message),
    });
  }

  tituloLibroActual(): string {
    switch (this.tipoLibro()) {
      case 'puc_jerarquico': return `Balance Jerárquico PUC (Nivel ${this.nivelPuc()})`;
      case 'mayor_balances': return `Libro Mayor y Balances — ${this.nombreMes(this.mesFiltro)} ${this.anioFiltro}`;
      case 'diario_columnario': return `Libro Diario Columnario — ${this.nombreMes(this.mesFiltro)} ${this.anioFiltro}`;
      case 'auxiliar_integral': return 'Libro Auxiliar Integral';
      case 'inventarios_balances': return `Libro de Inventarios y Balances — Año ${this.anioFiltro}`;
      case 'balance_terceros': return `Balance de Prueba por Tercero (NIT) — ${this.fechaInicioFiltro} a ${this.fechaFinFiltro}`;
    }
  }

  tituloEFActual(): string {
    switch (this.tipoEF()) {
      case 'esf': return 'Estado de Situación Financiera (ESF)';
      case 'eri': return 'Estado de Resultado Integral (ERI)';
      case 'ecp': return 'Estado de Cambios en el Patrimonio (ECP)';
      case 'efe': return 'Estado de Flujos de Efectivo (NIC 7)';
      case 'notas': return 'Notas y Revelaciones NIIF';
      case 'comparativos': return `Estados Financieros Comparativos (${this.tipoComparativo.toUpperCase()})`;
      case 'centro_costos': return 'Estado de Resultados por Centro de Costos';
    }
  }

  readonly revelacionesLista = computed(() => {
    const rev = this.datosEF()?.revelaciones_analiticas;
    if (!rev || typeof rev !== 'object') return [];
    const defs = [
      { key: 'nota_efectivo_disponible_11', titulo: 'Efectivo y Equivalentes (Grupo 11)' },
      { key: 'nota_deudores_cxc_13', titulo: 'Deudores y Cuentas por Cobrar (Grupo 13)' },
      { key: 'nota_inventarios_14', titulo: 'Inventarios (Grupo 14)' },
      { key: 'nota_proveedores_cxp_22_23', titulo: 'Proveedores y Cuentas por Pagar (Grupos 22-23)' },
      { key: 'nota_impuestos_gravamenes_24', titulo: 'Impuestos y Gravámenes (Grupo 24)' },
    ];
    return defs
      .map((d) => {
        const cuentas: any[] = Array.isArray(rev[d.key]) ? rev[d.key] : [];
        const total = cuentas.reduce((s, c) => s + Number(c.saldo_final || 0), 0);
        return { titulo: d.titulo, cuentas, total };
      })
      .filter((x) => x.cuentas.length > 0);
  });

  readonly filasComparativo = computed(() => {
    const d = this.datosEF();
    if (!d) return [];
    return this.tipoComparativo === 'esf' ? d.esf_comparativo || [] : d.eri_comparativo || [];
  });

  exportarLibroCsv(): void {
    const tipo = this.tipoLibro();
    if (tipo === 'puc_jerarquico') {
      exportarCsv('balance_jerarquico_puc.csv', this.datosPucJerarquico().map((r) => ({ Codigo: r.codigo, Nombre: r.nombre, SaldoInicial: r.saldo_inicial, Debitos: r.debitos_periodo, Creditos: r.creditos_periodo, SaldoFinal: r.saldo_final })));
      return;
    }
    const d = this.datosLibro();
    if (!d) return;
    if (tipo === 'balance_terceros') {
      exportarCsv('balance_por_terceros.csv', (d.filas || []).map((t: any) => ({ NIT: t.nit, Tercero: t.nombre_tercero, SaldoInicial: t.saldo_inicial, Debitos: t.debitos, Creditos: t.creditos, SaldoFinal: t.saldo_final })));
    } else if (d.movimientos) {
      exportarCsv(`libro_${tipo}.csv`, d.movimientos);
    } else if (d.cuentas || d.rubros || d.items) {
      exportarCsv(`libro_${tipo}.csv`, d.cuentas || d.rubros || d.items);
    }
  }

  exportarEFCsv(): void {
    const d = this.datosEF();
    if (!d) return;
    const tipo = this.tipoEF();
    if (tipo === 'comparativos') {
      exportarCsv(`comparativo_${this.tipoComparativo}.csv`, this.filasComparativo());
    } else if (tipo === 'centro_costos') {
      exportarCsv('resultados_centro_costos.csv', d.centros || d || []);
    } else if (tipo === 'esf') {
      const filas = [...(d.activo?.corriente || []), ...(d.activo?.no_corriente || []), ...(d.pasivo?.corriente || []), ...(d.patrimonio?.cuentas || [])];
      exportarCsv('estado_situacion_financiera.csv', filas.map((f: any) => ({ Codigo: f.codigo, Cuenta: f.nombre, Saldo: f.saldo })));
    } else if (tipo === 'efe') {
      exportarCsv('estado_flujos_efectivo_nic7.csv', [d.metodo_indirecto || {}, d.metodo_directo || {}, d.resumen_efectivo || {}]);
    } else {
      exportarCsv(`estado_${tipo}.csv`, Array.isArray(d) ? d : [d]);
    }
  }

  exportarPaqueteEEFFXlsx(): void {
    this.cierresService
      .descargarEstadosFinancierosXlsx(this.fechaInicioFiltro, this.fechaFinFiltro)
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Estados_Financieros_NIIF_${this.fechaInicioFiltro}_${this.fechaFinFiltro}.xlsx`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err) => this.notificaciones.error('Error exportando paquete .xlsx', err.error?.message || err.message),
      });
  }

  imprimirSeccion(elementId: string, titulo: string): void {
    imprimirElementoAislado(elementId, titulo);
  }
}
