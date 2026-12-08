import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { PasivosService } from '../../../core/services/pasivos.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  ParametrosService,
  ParametroItem,
} from '../../../core/services/parametros.service';
import { NotificationService } from '../../../core/services/notification.service';
import { CuentaBancariaItem } from '../../../core/services/tesoreria.service';
import {
  PucLookupModalComponent,
  CuentaPucLookupItem,
} from '../../../shared/components/puc-lookup-modal.component';
import {
  TerceroLookupModalComponent,
  TerceroItem,
} from '../../../shared/components/tercero-lookup-modal.component';
import { exportarCsv } from '../../../core/utils/export.util';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-programador-pagos',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent],
  template: `
    <div class="space-y-6">
      <!-- Sub-navegación interna -->
      <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900/70 border border-slate-800 rounded-2xl p-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="subtab.set('agenda')"
            [class]="subtab() === 'agenda' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            📅 Agenda & Liquidez
          </button>
          <button
            type="button"
            (click)="subtab.set('lotes')"
            [class]="subtab() === 'lotes' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            🏦 Lotes de Pago & ACH ({{ lotes().length }})
          </button>
          <button
            type="button"
            (click)="subtab.set('recurrentes')"
            [class]="subtab() === 'recurrentes' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            🔁 Compromisos Recurrentes ({{ recurrentes().length }})
          </button>
          <button
            type="button"
            (click)="subtab.set('anticipos')"
            [class]="subtab() === 'anticipos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            🧾 Anticipos 133005 ({{ anticipos().length }})
          </button>
          <button
            type="button"
            (click)="abrirFlujoProyectado()"
            [class]="subtab() === 'flujo_caja' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            💧 Flujo de Caja Proyectado 360°
          </button>
        </div>
        <button
          type="button"
          (click)="cargarTodo()"
          class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
        >
          🔄 Actualizar
        </button>
      </div>

      <!-- TAB 1: AGENDA Y SIMULADOR -->
      @if (subtab() === 'agenda') {
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <p class="text-xs text-slate-400">Liquidez Caja & Bancos (1105/1110)</p>
            <p class="text-xl font-bold text-emerald-400 mt-1">
              {{ agenda()?.saldo_bancos_disponible || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <p class="text-xs text-slate-400">Obligaciones Vencidas</p>
            <p class="text-xl font-bold text-rose-400 mt-1">
              {{ agenda()?.total_vencido || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <p class="text-xs text-slate-400">Vencimientos Próximos 15 Días</p>
            <p class="text-xl font-bold text-amber-400 mt-1">
              {{ agenda()?.total_proximos_15d || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <p class="text-xs text-slate-400">Cobertura Neta (15 Días)</p>
            <p
              class="text-xl font-bold mt-1"
              [class]="(agenda()?.cobertura_liquidez_15d || 0) >= 0 ? 'text-cyan-400' : 'text-rose-400'"
            >
              {{ agenda()?.cobertura_liquidez_15d || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
        </div>

        <!-- Barra creación rápida de Lote -->
        <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-bold text-white">Programador Multi-Pasivo (CxP, Nómina, Recurrentes, Impuestos y Créditos)</h3>
              <p class="text-xs text-slate-400">
                Seleccionados: {{ seleccionadosCount() }} | Total Bruto: {{ totalSeleccionadoBruto() | currency:'COP':'symbol-narrow':'1.0-0' }} |
                Descuento Pronto Pago (421040): {{ totalDescuentoSeleccionado() | currency:'COP':'symbol-narrow':'1.0-0' }} |
                Neto a Girar: <strong class="text-emerald-400">{{ totalSeleccionadoNeto() | currency:'COP':'symbol-narrow':'1.0-0' }}</strong>
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select
                [(ngModel)]="loteForm.cuenta_banco_id"
                class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="">-- Banco Origen Giro --</option>
                @for (b of cuentasBancarias(); track b.id) {
                  @if (b.cuenta_puc?.id) {
                    <option [value]="b.cuenta_puc!.id">
                      {{ b.banco_nombre }} ({{ b.cuenta_puc!.codigo }})
                    </option>
                  }
                }
              </select>
              <input
                type="date"
                [(ngModel)]="loteForm.fecha_programada"
                class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <label class="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input type="checkbox" [(ngModel)]="loteForm.enviar_a_aprobacion" class="rounded" />
                Enviar a aprobación
              </label>
              <button
                type="button"
                (click)="crearLoteDesdeAgenda()"
                [disabled]="seleccionadosCount() === 0 || guardando()"
                class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                ➕ Programar Lote ({{ seleccionadosCount() }})
              </button>
            </div>
          </div>

          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th class="p-3 w-10">Sel</th>
                  <th class="p-3">Origen</th>
                  <th class="p-3">Tercero / Acreedor</th>
                  <th class="p-3">Descripción</th>
                  <th class="p-3">Vencimiento</th>
                  <th class="p-3">Prioridad</th>
                  <th class="p-3 text-right">Saldo Pendiente</th>
                  <th class="p-3 text-right">Desc. Pronto Pago</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (item of agenda()?.items || []; track itemKey(item)) {
                  <tr class="hover:bg-slate-800/30">
                    <td class="p-3">
                      <input
                        type="checkbox"
                        [checked]="estaSeleccionado(item)"
                        (change)="toggleSeleccion(item)"
                        class="cursor-pointer"
                      />
                    </td>
                    <td class="p-3">
                      <span
                        class="px-2 py-0.5 rounded-md font-semibold"
                        [class]="item.tipo_origen === 'NOMINA' ? 'bg-cyan-500/20 text-cyan-300' : (item.tipo_origen === 'IMPUESTO' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-300')"
                      >
                        {{ item.tipo_origen }}
                      </span>
                    </td>
                    <td class="p-3 text-slate-200 font-medium">
                      {{ item.tercero_nombre }}
                      <div class="text-[11px] text-slate-500">{{ item.tercero_documento }}</div>
                    </td>
                    <td class="p-3 text-slate-300">{{ item.descripcion }}</td>
                    <td class="p-3 text-slate-300 font-mono">{{ item.fecha_vencimiento }}</td>
                    <td class="p-3">
                      <span
                        class="px-2 py-0.5 rounded-full text-[11px] font-bold"
                        [class]="badgePrioridad(item.prioridad)"
                      >
                        {{ item.prioridad }}
                      </span>
                    </td>
                    <td class="p-3 text-right font-semibold text-white">
                      {{ item.monto_pendiente | currency:'COP':'symbol-narrow':'1.0-0' }}
                    </td>
                    <td class="p-3 text-right">
                      <input
                        type="number"
                        min="0"
                        [ngModel]="descuentos()[itemKey(item)] || 0"
                        (ngModelChange)="setDescuento(itemKey(item), $event)"
                        [disabled]="!estaSeleccionado(item) || item.tipo_origen !== 'CXP'"
                        class="w-28 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right text-xs text-emerald-300 disabled:opacity-40"
                      />
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="8" class="p-6 text-center text-slate-500">
                      No hay compromisos pendientes en agenda.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 2: LOTES DE PAGO & ACH -->
      @if (subtab() === 'lotes') {
        <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h3 class="text-sm font-bold text-white">Órdenes / Lotes de Pago Programados</h3>
          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th class="p-3">Código</th>
                  <th class="p-3">Fecha</th>
                  <th class="p-3">Estado</th>
                  <th class="p-3 text-right">Bruto</th>
                  <th class="p-3 text-right">Pronto Pago</th>
                  <th class="p-3 text-right">Neto</th>
                  <th class="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (l of lotes(); track l.id) {
                  <tr class="hover:bg-slate-800/30">
                    <td class="p-3 font-mono font-bold text-indigo-400">
                      <button type="button" (click)="loteDetalle.set(l)" class="hover:underline cursor-pointer">
                        {{ l.codigo_programacion }} ({{ l.detalles?.length || 0 }})
                      </button>
                    </td>
                    <td class="p-3 text-slate-300">{{ l.fecha_programada }}</td>
                    <td class="p-3">
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-200">
                        {{ l.estado }}
                      </span>
                    </td>
                    <td class="p-3 text-right text-slate-300">{{ l.total_bruto | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3 text-right text-emerald-400">{{ l.total_descuento | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3 text-right font-bold text-white">{{ l.total_neto | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3">
                      <div class="flex flex-wrap gap-1.5">
                        @if (l.estado === 'BORRADOR' || l.estado === 'RECHAZADO') {
                          <button type="button" (click)="enviarAprobacion(l.id)" class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer">Enviar</button>
                        }
                        @if (l.estado === 'PENDIENTE_APROBACION') {
                          <button type="button" (click)="aprobarLote(l.id)" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer">✅ Aprobar</button>
                          <button type="button" (click)="rechazarLote(l.id)" class="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white cursor-pointer">Rechazar</button>
                        }
                        @if (l.estado === 'APROBADO') {
                          <button type="button" (click)="ejecutarLote(l.id)" class="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer">💸 Ejecutar (EGR)</button>
                        }
                        @if (l.estado === 'APROBADO' || l.estado === 'EJECUTADO') {
                          <button type="button" (click)="descargarAch(l.id)" class="px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-white cursor-pointer">🏦 ACH CSV</button>
                        }
                        @if (l.estado !== 'EJECUTADO' && l.estado !== 'ANULADO') {
                          <button type="button" (click)="anularLote(l.id)" class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white cursor-pointer">Anular</button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="p-6 text-center text-slate-500">Sin programaciones registradas.</td></tr>
                }
              </tbody>
            </table>
          </div>

          @if (loteDetalle(); as det) {
            <div class="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-bold text-indigo-300">Detalle Lote {{ det.codigo_programacion }}</h4>
                <button type="button" (click)="loteDetalle.set(null)" class="text-xs text-slate-400 hover:text-white cursor-pointer">Cerrar ✕</button>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                @for (d of det.detalles || []; track d.id) {
                  <div class="p-2.5 bg-slate-900 border border-slate-800 rounded-lg text-xs flex justify-between">
                    <div>
                      <span class="font-semibold text-white">{{ d.descripcion }}</span>
                      <div class="text-[11px] text-slate-400">{{ d.tipo_origen }} | {{ d.estado }}</div>
                    </div>
                    <div class="text-right">
                      <div class="font-bold text-emerald-400">{{ d.monto_neto_girar | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
                      @if (d.descuento_pronto_pago > 0) {
                        <div class="text-[11px] text-amber-400">Desc: {{ d.descuento_pronto_pago | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }

      <!-- TAB 3: COMPROMISOS RECURRENTES CRUD -->
      @if (subtab() === 'recurrentes') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">Nuevo Compromiso Recurrente</h3>
            <div class="space-y-2.5 text-xs">
              <input
                type="text"
                [(ngModel)]="recForm.nombre"
                placeholder="Ej: Arriendo Bodega / Plan Celular / Licencia ERP"
                class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              <select
                [(ngModel)]="recForm.tipo_pasivo_id"
                class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                <option value="">-- Tipo de Pasivo (Catálogo CRUD) --</option>
                @for (tp of tiposPasivo(); track tp.id) {
                  <option [value]="tp.id">{{ tp.codigo }} - {{ tp.nombre }}</option>
                }
              </select>
              <button
                type="button"
                (click)="modalTerceroTarget.set('recurrente'); modalTerceroVisible.set(true)"
                class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
              >
                🔍 Tercero: {{ recTerceroNombre() || 'Seleccionar Proveedor / Acreedor...' }}
              </button>
              <button
                type="button"
                (click)="modalPucTarget.set('rec_gasto'); modalPucVisible.set(true)"
                class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
              >
                📑 Cuenta Gasto/Costo: {{ recCuentaGastoLabel() || 'Opcional (PUC auxiliar)...' }}
              </button>
              <button
                type="button"
                (click)="modalPucTarget.set('rec_pasivo'); modalPucVisible.set(true)"
                class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
              >
                📑 Cuenta Pasivo: {{ recCuentaPasivoLabel() || 'Opcional (PUC auxiliar)...' }}
              </button>
              <div class="grid grid-cols-2 gap-2">
                <select [(ngModel)]="recForm.periodicidad" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                  <option value="QUINCENAL">QUINCENAL</option>
                  <option value="MENSUAL">MENSUAL</option>
                  <option value="BIMESTRAL">BIMESTRAL</option>
                  <option value="TRIMESTRAL">TRIMESTRAL</option>
                  <option value="ANUAL">ANUAL</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max="31"
                  [(ngModel)]="recForm.dia_corte"
                  placeholder="Día corte"
                  class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  [(ngModel)]="recForm.fecha_proximo_vencimiento"
                  class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min="1"
                  [(ngModel)]="recForm.monto_estimado"
                  placeholder="Monto estimado"
                  class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <button
                type="button"
                (click)="guardarRecurrente()"
                class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
              >
                💾 Guardar Recurrente
              </button>
            </div>
          </div>

          <div class="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th class="p-3">Compromiso</th>
                  <th class="p-3">Periodicidad</th>
                  <th class="p-3">Próx. Venc.</th>
                  <th class="p-3 text-right">Monto</th>
                  <th class="p-3">Uso / Estado</th>
                  <th class="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (r of recurrentes(); track r.id) {
                  <tr>
                    <td class="p-3 font-semibold text-white">{{ r.nombre }}</td>
                    <td class="p-3 text-slate-300">{{ r.periodicidad }} (Día {{ r.dia_corte }})</td>
                    <td class="p-3 font-mono text-slate-300">{{ r.fecha_proximo_vencimiento }}</td>
                    <td class="p-3 text-right font-bold text-amber-300">{{ r.monto_estimado | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3">
                      <span class="px-2 py-0.5 rounded-full text-[11px]" [class]="r.activo ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'">
                        {{ r.activo ? 'Activo' : 'Inactivo' }}
                      </span>
                      @if (r.en_uso) {
                        <span class="ml-1 px-2 py-0.5 rounded-full text-[11px] bg-indigo-500/20 text-indigo-300">En uso ({{ r.conteo_usos }})</span>
                      }
                    </td>
                    <td class="p-3 flex gap-1.5">
                      <button type="button" (click)="toggleRecurrenteActivo(r)" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                        {{ r.activo ? 'Inactivar' : 'Activar' }}
                      </button>
                      <button
                        type="button"
                        (click)="eliminarRecurrente(r)"
                        [disabled]="r.en_uso"
                        [title]="r.en_uso ? 'Protegido: usado en programaciones' : 'Eliminar'"
                        class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-30 text-white cursor-pointer"
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="p-6 text-center text-slate-500">Sin compromisos recurrentes.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 4: ANTICIPOS A PROVEEDORES 133005 -->
      @if (subtab() === 'anticipos') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">Registrar Anticipo a Proveedor (133005)</h3>
            <div class="space-y-2.5 text-xs">
              <button
                type="button"
                (click)="modalTerceroTarget.set('anticipo'); modalTerceroVisible.set(true)"
                class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
              >
                🔍 Proveedor: {{ antTerceroNombre() || 'Seleccionar Proveedor...' }}
              </button>
              <select [(ngModel)]="antForm.cuenta_banco_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="">-- Banco Desembolso --</option>
                @for (b of cuentasBancarias(); track b.id) {
                  @if (b.cuenta_puc?.id) {
                    <option [value]="b.cuenta_puc!.id">{{ b.banco_nombre }} ({{ b.cuenta_puc!.codigo }})</option>
                  }
                }
              </select>
              <button
                type="button"
                (click)="modalPucTarget.set('anticipo'); modalPucVisible.set(true)"
                class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
              >
                📑 Cuenta Anticipo: {{ antCuentaLabel() || 'Automática 133005 (o elegir PUC)...' }}
              </button>
              <div class="grid grid-cols-2 gap-2">
                <input type="date" [(ngModel)]="antForm.fecha_anticipo" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                <input type="number" min="1" [(ngModel)]="antForm.monto" placeholder="Monto anticipo" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>
              <input type="text" [(ngModel)]="antForm.referencia_pago" placeholder="Referencia giro / transferencia" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              <button
                type="button"
                (click)="guardarAnticipo()"
                class="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                💸 Contabilizar Anticipo (EGR 133005)
              </button>
            </div>
          </div>

          <div class="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-950 text-slate-400 uppercase">
                <tr>
                  <th class="p-3">Número</th>
                  <th class="p-3">Fecha</th>
                  <th class="p-3 text-right">Original</th>
                  <th class="p-3 text-right">Saldo Disponible</th>
                  <th class="p-3">Estado</th>
                  <th class="p-3">Cruzar CxP</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (a of anticipos(); track a.id) {
                  <tr>
                    <td class="p-3 font-mono font-bold text-indigo-300">{{ a.numero_anticipo }}</td>
                    <td class="p-3 text-slate-300">{{ a.fecha_anticipo }}</td>
                    <td class="p-3 text-right text-slate-300">{{ a.monto_original | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3 text-right font-bold text-emerald-400">{{ a.saldo_disponible | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200">{{ a.estado }}</span></td>
                    <td class="p-3">
                      @if (a.saldo_disponible > 0 && a.estado !== 'ANULADO') {
                        <button type="button" (click)="abrirModalCruce(a)" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer">
                          🔗 Cruzar Factura
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="p-6 text-center text-slate-500">Sin anticipos registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 5: FLUJO DE CAJA PROYECTADO 360 Y FLUJO DIARIO REAL -->
      @if (subtab() === 'flujo_caja') {
        <div id="printable-flujo-360" class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 class="text-base font-bold text-white">💧 Flujo de Caja Proyectado 360° (CxC vs CxP + Nómina + Impuestos + Créditos)</h3>
              <p class="text-slate-400">Proyección de tesorería por horizonte y comportamiento diario real en cuentas de efectivo/bancos (1105/1110).</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <input type="date" [(ngModel)]="flujoFechaInicio" class="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono" />
              <input type="date" [(ngModel)]="flujoFechaFin" class="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono" />
              <button type="button" (click)="cargarFlujoProyectado()" class="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold cursor-pointer">
                🔍 Consultar
              </button>
              <button type="button" (click)="exportarFlujoCsv()" class="px-3 py-1.5 bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-xl font-bold cursor-pointer">
                📥 CSV
              </button>
              <button type="button" (click)="imprimirFlujo360()" class="px-3 py-1.5 bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 rounded-xl font-bold cursor-pointer">
                🖨️ Imprimir
              </button>
            </div>
          </div>

          @if (flujoProyectado(); as fp) {
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div class="text-slate-400">Saldo Actual 1105/1110</div>
                <div class="text-lg font-black text-emerald-400 font-mono mt-0.5">{{ fp.saldo_inicial_bancos_cajas || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              </div>
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div class="text-slate-400">Entradas Proyectadas (CxC)</div>
                <div class="text-lg font-black text-cyan-400 font-mono mt-0.5">+{{ fp.total_entradas_cxc_proyectadas || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              </div>
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div class="text-slate-400">Salidas Proyectadas (Pasivos)</div>
                <div class="text-lg font-black text-rose-400 font-mono mt-0.5">-{{ fp.total_salidas_proyectadas || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              </div>
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div class="text-slate-400">Saldo Proyectado Final</div>
                <div class="text-lg font-black font-mono mt-0.5" [class]="(fp.saldo_final_proyectado || 0) >= 0 ? 'text-indigo-300' : 'text-rose-400'">
                  {{ fp.saldo_final_proyectado || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
                </div>
              </div>
            </div>

            <div class="overflow-x-auto border border-slate-800 rounded-xl">
              <table class="w-full text-left border-collapse">
                <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
                  <tr>
                    <th class="p-2.5">Horizonte</th>
                    <th class="p-2.5 text-right">CxC (+)</th>
                    <th class="p-2.5 text-right">CxP (-)</th>
                    <th class="p-2.5 text-right">Nómina (-)</th>
                    <th class="p-2.5 text-right">Impuestos (-)</th>
                    <th class="p-2.5 text-right">Recurrentes (-)</th>
                    <th class="p-2.5 text-right">Créditos (-)</th>
                    <th class="p-2.5 text-right">Flujo Neto</th>
                    <th class="p-2.5 text-right">Saldo Acumulado</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (h of fp.horizontes || []; track h.horizonte) {
                    <tr class="hover:bg-slate-800/30">
                      <td class="p-2.5 font-bold text-white">{{ h.etiqueta }}</td>
                      <td class="p-2.5 text-right font-mono text-emerald-400">{{ h.entradas_cxc | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono text-rose-300">{{ h.salidas_cxp | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono text-rose-300">{{ h.salidas_nomina | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono text-rose-300">{{ h.salidas_impuestos | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono text-rose-300">{{ h.salidas_recurrentes | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono text-rose-300">{{ h.salidas_creditos | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-2.5 text-right font-mono font-bold" [class]="h.flujo_neto >= 0 ? 'text-cyan-300' : 'text-amber-400'">
                        {{ h.flujo_neto | currency:'COP':'symbol-narrow':'1.0-0' }}
                      </td>
                      <td class="p-2.5 text-right font-mono font-black text-white">{{ h.saldo_proyectado_acumulado | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="space-y-2">
              <h4 class="font-bold text-white">📆 Flujo Diario Real (Libro Mayor 1105/1110 en Rango)</h4>
              <div class="overflow-x-auto border border-slate-800 rounded-xl">
                <table class="w-full text-left border-collapse">
                  <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th class="p-2.5">Fecha</th>
                      <th class="p-2.5 text-right">Entradas Reales (Débito)</th>
                      <th class="p-2.5 text-right">Salidas Reales (Crédito)</th>
                      <th class="p-2.5 text-right">Variación Neta Día</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (d of fp.flujo_diario_real || []; track d.fecha) {
                      <tr>
                        <td class="p-2.5 font-mono text-slate-300">{{ d.fecha }}</td>
                        <td class="p-2.5 text-right font-mono text-emerald-400">{{ d.entradas | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5 text-right font-mono text-rose-400">{{ d.salidas | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5 text-right font-mono font-bold" [class]="d.neto_dia >= 0 ? 'text-cyan-300' : 'text-amber-400'">
                          {{ d.neto_dia | currency:'COP':'symbol-narrow':'1.0-0' }}
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="4" class="p-4 text-center text-slate-500">Sin movimientos recientes registrados en cuentas 1105/1110.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </div>
      }
    </div>

    <!-- Modal Cruce Anticipo -> CxP -->
    @if (anticipoCruce(); as ac) {
      <div class="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-white">Cruzar Anticipo {{ ac.numero_anticipo }} (Disp: {{ ac.saldo_disponible | currency:'COP':'symbol-narrow':'1.0-0' }})</h3>
            <button type="button" (click)="anticipoCruce.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>
          <div class="space-y-3 text-xs">
            <select [(ngModel)]="cruceForm.cuenta_por_pagar_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              <option value="">-- Seleccionar Factura CxP Pendiente del Proveedor --</option>
              @for (f of facturasParaCruce(); track f.id) {
                <option [value]="f.id">
                  {{ f.numero_factura_proveedor }} | Saldo: {{ f.saldo_pendiente | currency:'COP':'symbol-narrow':'1.0-0' }}
                </option>
              }
            </select>
            <div class="grid grid-cols-2 gap-2">
              <input type="date" [(ngModel)]="cruceForm.fecha_cruce" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              <input type="number" min="0.01" [(ngModel)]="cruceForm.monto_aplicar" placeholder="Monto aplicar" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" (click)="anticipoCruce.set(null)" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer">Cancelar</button>
              <button type="button" (click)="ejecutarCruceAnticipo()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ Aplicar Cruce (AJU)</button>
            </div>
          </div>
        </div>
      </div>
    }

    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      [terceros]="terceros()"
      titulo="Seleccionar Proveedor / Acreedor"
      (seleccionado)="onTerceroSeleccionado($event)"
    />

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [cuentas]="cuentasPuc()"
      [soloAuxiliares]="true"
      titulo="Seleccionar Cuenta Contable PUC"
      (cuentaSeleccionada)="onPucSeleccionada($event)"
    />
  `,
})
export class ProgramadorPagosComponent implements OnInit {
  readonly cuentasBancarias = input<CuentaBancariaItem[]>([]);
  readonly terceros = input<TerceroItem[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);

  private readonly pasivosService = inject(PasivosService);
  private readonly authService = inject(AuthService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly notif = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly subtab = signal<'agenda' | 'lotes' | 'recurrentes' | 'anticipos' | 'flujo_caja'>('agenda');
  readonly guardando = signal(false);
  readonly flujoProyectado = signal<any>(null);
  flujoFechaInicio = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  flujoFechaFin = new Date().toISOString().slice(0, 10);

  readonly agenda = signal<any>(null);
  readonly lotes = signal<any[]>([]);
  readonly loteDetalle = signal<any>(null);
  readonly recurrentes = signal<any[]>([]);
  readonly anticipos = signal<any[]>([]);
  readonly tiposPasivo = signal<ParametroItem[]>([]);

  readonly seleccionadosMap = signal<Record<string, any>>({});
  readonly descuentos = signal<Record<string, number>>({});

  readonly seleccionadosCount = computed(() => Object.keys(this.seleccionadosMap()).length);
  readonly totalSeleccionadoBruto = computed(() =>
    Object.values(this.seleccionadosMap()).reduce((s: number, it: any) => s + Number(it.monto_pendiente || 0), 0),
  );
  readonly totalDescuentoSeleccionado = computed(() => {
    const desc = this.descuentos();
    return Object.keys(this.seleccionadosMap()).reduce((s, k) => s + Number(desc[k] || 0), 0);
  });
  readonly totalSeleccionadoNeto = computed(() =>
    Math.max(0, this.totalSeleccionadoBruto() - this.totalDescuentoSeleccionado()),
  );

  loteForm = {
    cuenta_banco_id: '',
    fecha_programada: new Date().toISOString().slice(0, 10),
    enviar_a_aprobacion: true,
  };

  recForm = {
    nombre: '',
    tipo_pasivo_id: '',
    tercero_id: '',
    cuenta_gasto_id: '',
    cuenta_pasivo_id: '',
    periodicidad: 'MENSUAL' as 'QUINCENAL' | 'MENSUAL' | 'BIMESTRAL' | 'TRIMESTRAL' | 'ANUAL',
    dia_corte: 5,
    fecha_proximo_vencimiento: new Date().toISOString().slice(0, 10),
    monto_estimado: 0,
  };
  readonly recTerceroNombre = signal('');
  readonly recCuentaGastoLabel = signal('');
  readonly recCuentaPasivoLabel = signal('');

  antForm = {
    tercero_id: '',
    cuenta_banco_id: '',
    cuenta_anticipo_id: '',
    fecha_anticipo: new Date().toISOString().slice(0, 10),
    monto: 0,
    referencia_pago: '',
  };
  readonly antTerceroNombre = signal('');
  readonly antCuentaLabel = signal('');

  readonly anticipoCruce = signal<any>(null);
  readonly facturasParaCruce = signal<any[]>([]);
  cruceForm = { cuenta_por_pagar_id: '', monto_aplicar: 0, fecha_cruce: new Date().toISOString().slice(0, 10) };

  modalTerceroVisible = signal(false);
  modalTerceroTarget = signal<'recurrente' | 'anticipo'>('recurrente');
  modalPucVisible = signal(false);
  modalPucTarget = signal<'rec_gasto' | 'rec_pasivo' | 'anticipo'>('rec_gasto');

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const sub = params.get('sub');
      if (sub === 'agenda' || sub === 'lotes' || sub === 'recurrentes' || sub === 'anticipos' || sub === 'flujo_caja') {
        this.subtab.set(sub);
        if (sub === 'flujo_caja') this.cargarFlujoProyectado();
      }
    });
    this.cargarTodo();
  }

  abrirFlujoProyectado(): void {
    this.subtab.set('flujo_caja');
    this.cargarFlujoProyectado();
  }

  cargarFlujoProyectado(): void {
    this.pasivosService.obtenerFlujoCajaProyectado(this.flujoFechaInicio, this.flujoFechaFin).subscribe({
      next: (d) => this.flujoProyectado.set(d),
    });
  }

  exportarFlujoCsv(): void {
    const fp = this.flujoProyectado();
    if (!fp) return;
    exportarCsv(
      `flujo_caja_proyectado_${this.flujoFechaInicio}_${this.flujoFechaFin}.csv`,
      (fp.horizontes || []).map((h: any) => ({
        Horizonte: h.etiqueta,
        Entradas_CxC: Number(h.entradas_cxc || 0),
        Salidas_CxP: Number(h.salidas_cxp || 0),
        Salidas_Nomina: Number(h.salidas_nomina || 0),
        Salidas_Impuestos: Number(h.salidas_impuestos || 0),
        Salidas_Recurrentes: Number(h.salidas_recurrentes || 0),
        Salidas_Creditos: Number(h.salidas_creditos || 0),
        Total_Salidas: Number(h.total_salidas || 0),
        Flujo_Neto: Number(h.flujo_neto || 0),
        Saldo_Acumulado: Number(h.saldo_proyectado_acumulado || 0),
      })),
    );
  }

  imprimirFlujo360(): void {
    imprimirElementoAislado('printable-flujo-360', 'Flujo de Caja Proyectado 360°');
  }

  cargarTodo(): void {
    this.pasivosService.obtenerAgendaPagos().subscribe({ next: (d) => this.agenda.set(d) });
    this.pasivosService.listarProgramaciones().subscribe({ next: (d) => this.lotes.set(d) });
    this.pasivosService.listarRecurrentes().subscribe({ next: (d) => this.recurrentes.set(d) });
    this.pasivosService.listarAnticipos().subscribe({ next: (d) => this.anticipos.set(d) });
    this.parametrosService.obtenerTiposPasivoObligacion().subscribe({
      next: (d) => this.tiposPasivo.set(d.filter((t) => t.activo)),
    });
  }

  itemKey(item: any): string {
    return `${item.tipo_origen}:${item.referencia_id}`;
  }

  estaSeleccionado(item: any): boolean {
    return !!this.seleccionadosMap()[this.itemKey(item)];
  }

  toggleSeleccion(item: any): void {
    const k = this.itemKey(item);
    const curr = { ...this.seleccionadosMap() };
    if (curr[k]) delete curr[k];
    else curr[k] = item;
    this.seleccionadosMap.set(curr);
  }

  setDescuento(key: string, val: any): void {
    this.descuentos.update((d) => ({ ...d, [key]: Number(val || 0) }));
  }

  badgePrioridad(p: string): string {
    if (p === 'VENCIDO') return 'bg-rose-500/20 text-rose-300';
    if (p === 'HOY') return 'bg-amber-500/20 text-amber-300';
    if (p === 'PROXIMO_7D') return 'bg-orange-500/20 text-orange-300';
    if (p === 'PROXIMO_15D') return 'bg-indigo-500/20 text-indigo-300';
    return 'bg-slate-700 text-slate-300';
  }

  crearLoteDesdeAgenda(): void {
    if (!this.loteForm.cuenta_banco_id) {
      this.notif.warning('Selecciona la cuenta bancaria origen para el lote.');
      return;
    }
    const items = Object.values(this.seleccionadosMap());
    if (items.length === 0) return;
    this.guardando.set(true);
    const desc = this.descuentos();
    const payload = {
      fecha_programada: this.loteForm.fecha_programada,
      cuenta_banco_id: this.loteForm.cuenta_banco_id,
      metodo_pago: 'TRANSFERENCIA',
      enviar_a_aprobacion: this.loteForm.enviar_a_aprobacion,
      lineas: items.map((it: any) => ({
        tipo_origen: it.tipo_origen,
        referencia_id: it.referencia_id || undefined,
        tercero_id: it.tercero_id || undefined,
        descripcion: it.descripcion,
        fecha_vencimiento: it.fecha_vencimiento,
        monto_programado: Number(it.monto_pendiente),
        descuento_pronto_pago: Number(desc[this.itemKey(it)] || 0),
        cuenta_gasto_o_pasivo_id: it.cuenta_gasto_o_pasivo_id || undefined,
      })),
    };
    this.pasivosService.crearProgramacion(payload).subscribe({
      next: (res) => {
        this.notif.success(`Lote ${res.codigo_programacion} programado (${res.estado}).`);
        this.seleccionadosMap.set({});
        this.descuentos.set({});
        this.guardando.set(false);
        this.cargarTodo();
        this.subtab.set('lotes');
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err?.error?.message || 'No fue posible programar el lote.');
      },
    });
  }

  enviarAprobacion(id: string): void {
    this.pasivosService.enviarAAprobacion(id).subscribe({
      next: () => {
        this.notif.success('Lote enviado a aprobación.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al enviar a aprobación'),
    });
  }

  aprobarLote(id: string): void {
    this.pasivosService.aprobarProgramacion(id).subscribe({
      next: () => {
        this.notif.success('Lote aprobado correctamente.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al aprobar lote (verifica SoD/rol)'),
    });
  }

  async rechazarLote(id: string): Promise<void> {
    const motivo = await this.notif.prompt({
      title: 'Rechazar Lote de Pago',
      message: 'Indica el motivo del rechazo para devolver el lote:',
      placeholder: 'Ej: Validar factura con descuento antes de girar',
    });
    if (!motivo?.trim()) return;
    this.pasivosService.rechazarProgramacion(id, motivo.trim()).subscribe({
      next: () => {
        this.notif.info('Lote rechazado.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al rechazar lote'),
    });
  }

  async anularLote(id: string): Promise<void> {
    const motivo = await this.notif.prompt({
      title: 'Anular Programación',
      message: 'Indica el motivo de anulación del lote:',
      placeholder: 'Ej: Reprogramación de tesorería',
    });
    if (!motivo?.trim()) return;
    this.pasivosService.anularProgramacion(id, motivo.trim()).subscribe({
      next: () => {
        this.notif.info('Lote anulado.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al anular lote'),
    });
  }

  async ejecutarLote(id: string): Promise<void> {
    const ok = await this.notif.confirm({
      title: 'Ejecutar Dispersión Contable',
      message: 'Se contabilizarán los egresos (EGR), pagos CxP y descuentos financieros (421040). ¿Continuar?',
      confirmText: 'Sí, Ejecutar Dispersión',
      intent: 'warning',
    });
    if (!ok) return;
    this.pasivosService.ejecutarProgramacion(id).subscribe({
      next: () => {
        this.notif.success('Lote ejecutado y contabilizado exitosamente.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al ejecutar dispersión'),
    });
  }

  descargarAch(id: string): void {
    this.pasivosService.descargarAch(id).subscribe({
      next: (ach) => {
        const blob = new Blob([ach.contenido_csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = ach.nombre_archivo || 'Dispersion_ACH.csv';
        a.click();
        URL.revokeObjectURL(url);
        this.notif.success(`Archivo ACH descargado (${ach.cantidad_registros} registros).`);
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error generando archivo ACH'),
    });
  }

  onTerceroSeleccionado(t: TerceroItem): void {
    const nombre = `${t.numero_identificacion} - ${t.razon_social || t.nombre_completo}`;
    if (this.modalTerceroTarget() === 'recurrente') {
      this.recForm.tercero_id = t.id;
      this.recTerceroNombre.set(nombre);
    } else {
      this.antForm.tercero_id = t.id;
      this.antTerceroNombre.set(nombre);
    }
  }

  onPucSeleccionada(c: CuentaPucLookupItem): void {
    const label = `${c.codigo} - ${c.nombre}`;
    if (this.modalPucTarget() === 'rec_gasto') {
      this.recForm.cuenta_gasto_id = c.id;
      this.recCuentaGastoLabel.set(label);
    } else if (this.modalPucTarget() === 'rec_pasivo') {
      this.recForm.cuenta_pasivo_id = c.id;
      this.recCuentaPasivoLabel.set(label);
    } else {
      this.antForm.cuenta_anticipo_id = c.id;
      this.antCuentaLabel.set(label);
    }
  }

  guardarRecurrente(): void {
    if (!this.recForm.nombre.trim() || !this.recForm.tercero_id || Number(this.recForm.monto_estimado) <= 0) {
      this.notif.warning('Completa nombre, tercero y monto estimado mayor a 0.');
      return;
    }
    const payload: any = {
      nombre: this.recForm.nombre.trim(),
      tercero_id: this.recForm.tercero_id,
      periodicidad: this.recForm.periodicidad,
      dia_corte: Number(this.recForm.dia_corte),
      fecha_proximo_vencimiento: this.recForm.fecha_proximo_vencimiento,
      monto_estimado: Number(this.recForm.monto_estimado),
    };
    if (this.recForm.tipo_pasivo_id) payload.tipo_pasivo_id = this.recForm.tipo_pasivo_id;
    if (this.recForm.cuenta_gasto_id) payload.cuenta_gasto_id = this.recForm.cuenta_gasto_id;
    if (this.recForm.cuenta_pasivo_id) payload.cuenta_pasivo_id = this.recForm.cuenta_pasivo_id;

    this.pasivosService.crearRecurrente(payload).subscribe({
      next: () => {
        this.notif.success('Compromiso recurrente registrado.');
        this.recForm.nombre = '';
        this.recForm.monto_estimado = 0;
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error guardando recurrente'),
    });
  }

  toggleRecurrenteActivo(r: any): void {
    this.pasivosService.actualizarRecurrente(r.id, { activo: !r.activo }).subscribe({
      next: () => this.cargarTodo(),
      error: (e) => this.notif.error(e?.error?.message || 'Error actualizando recurrente'),
    });
  }

  async eliminarRecurrente(r: any): Promise<void> {
    const ok = await this.notif.confirm(`¿Eliminar compromiso recurrente "${r.nombre}"?`);
    if (!ok) return;
    this.pasivosService.eliminarRecurrente(r.id).subscribe({
      next: () => {
        this.notif.success('Compromiso eliminado.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Protegido por referencias activas'),
    });
  }

  guardarAnticipo(): void {
    if (!this.antForm.tercero_id || !this.antForm.cuenta_banco_id || Number(this.antForm.monto) <= 0) {
      this.notif.warning('Selecciona proveedor, banco desembolso y monto.');
      return;
    }
    const payload: any = {
      tercero_id: this.antForm.tercero_id,
      cuenta_banco_id: this.antForm.cuenta_banco_id,
      fecha_anticipo: this.antForm.fecha_anticipo,
      monto: Number(this.antForm.monto),
    };
    if (this.antForm.cuenta_anticipo_id) payload.cuenta_anticipo_id = this.antForm.cuenta_anticipo_id;
    if (this.antForm.referencia_pago.trim()) payload.referencia_pago = this.antForm.referencia_pago.trim();

    this.pasivosService.crearAnticipo(payload).subscribe({
      next: (a) => {
        this.notif.success(`Anticipo ${a.numero_anticipo} contabilizado.`);
        this.antForm.monto = 0;
        this.antForm.referencia_pago = '';
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error registrando anticipo'),
    });
  }

  abrirModalCruce(anticipo: any): void {
    this.anticipoCruce.set(anticipo);
    this.cruceForm = {
      cuenta_por_pagar_id: '',
      monto_aplicar: Number(anticipo.saldo_disponible),
      fecha_cruce: new Date().toISOString().slice(0, 10),
    };
    const empId = this.authService.empresaActiva()?.empresa_id || '';
    this.http.get<any[]>(`${environment.apiUrl}/cxp?empresa_id=${empId}&tercero_id=${anticipo.tercero_id}`).subscribe({
      next: (list) => {
        this.facturasParaCruce.set(
          (list || []).filter((f) => f.tercero_id === anticipo.tercero_id && Number(f.saldo_pendiente) > 0 && f.estado !== 'ANULADA'),
        );
      },
    });
  }

  ejecutarCruceAnticipo(): void {
    const ac = this.anticipoCruce();
    if (!ac || !this.cruceForm.cuenta_por_pagar_id || Number(this.cruceForm.monto_aplicar) <= 0) {
      this.notif.warning('Selecciona factura CxP y monto válido.');
      return;
    }
    this.pasivosService.cruzarAnticipo(ac.id, this.cruceForm).subscribe({
      next: () => {
        this.notif.success('Anticipo cruzado exitosamente con factura CxP.');
        this.anticipoCruce.set(null);
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error aplicando cruce'),
    });
  }
}
