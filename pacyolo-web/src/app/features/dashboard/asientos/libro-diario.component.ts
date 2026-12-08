import { Component, signal, computed, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { CierresService, EstadoPeriodo } from '../../../core/services/cierres.service';
import { environment } from '../../../../environments/environment';
import { CrearAsientoModalComponent } from './crear-asiento-modal.component';
import { AsientosRecurrentesModalComponent } from './asientos-recurrentes-modal.component';
import { TablePaginationComponent } from '../../../shared/components/table-pagination.component';
import { ComprobanteImpresionModalComponent } from '../../../shared/components/comprobante-impresion-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { exportarXlsxMultiHoja } from '../../../core/utils/export.util';

interface AsientoLinea {
  id: string;
  cuenta?: {
    codigo: string;
    nombre: string;
  };
  tercero?: {
    numero_identificacion?: string;
    numero_documento?: string;
    razon_social?: string;
    nombre_completo?: string;
  };
  glosa_detalle: string;
  documento_referencia?: string;
  debito: number;
  credito: number;
}

interface Asiento {
  id: string;
  tipo_comprobante: string;
  consecutivo: number;
  numero_comprobante: string;
  fecha_contable: string;
  glosa_general: string;
  total_debito: number;
  total_credito: number;
  estado: string;
  motivo_anulacion?: string;
  origen_sistema?: string;
  origen_documento_tipo?: string;
  origen_documento_id?: string;
  lineas?: AsientoLinea[];
}

@Component({
  selector: 'app-libro-diario',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CrearAsientoModalComponent,
    AsientosRecurrentesModalComponent,
    TablePaginationComponent,
    ComprobanteImpresionModalComponent,
  ],
  template: `
    <div class="space-y-5">
      <!-- Encabezado con Acciones -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl">
        <div>
          <h2 class="text-xl font-black text-white tracking-tight flex items-center gap-2.5">
            <span class="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-lg">📖</span>
            <span>Libro Diario de Comprobantes</span>
          </h2>
          <p class="text-xs text-slate-400 mt-1">
            Consulta cronológica con búsqueda por cuenta PUC, tercero, glosa o documento fuente y expansión rápida de imputaciones
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="cargarAsientos()"
            class="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition cursor-pointer"
          >
            🔄 Actualizar
          </button>
          <button
            type="button"
            (click)="exportarCsv()"
            [disabled]="asientosFiltrados().length === 0"
            class="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 rounded-xl transition cursor-pointer"
            title="Descargar resultados filtrados en CSV"
          >
            📥 CSV
          </button>
          <button
            type="button"
            (click)="exportarExcel()"
            [disabled]="asientosFiltrados().length === 0"
            class="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-emerald-300 border border-slate-700 rounded-xl transition cursor-pointer"
            title="Descargar resultados en Excel (.xlsx) multi-hoja"
          >
            📊 Excel (.xlsx)
          </button>
          <button
            type="button"
            (click)="mostrarModalRecurrentes.set(true)"
            class="px-3 py-2 text-xs font-bold bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 rounded-xl transition cursor-pointer"
          >
            🔁 Asientos Recurrentes
          </button>
          <button
            type="button"
            (click)="imprimirListado()"
            [disabled]="asientosFiltrados().length === 0"
            class="px-3 py-2 text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600/30 disabled:opacity-40 text-indigo-300 border border-indigo-500/30 rounded-xl transition cursor-pointer"
            title="Imprimir Libro Diario filtrado"
          >
            🖨️ Imprimir Listado
          </button>
          <button
            type="button"
            (click)="mostrarModalCrear.set(true)"
            class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-900/30 transition cursor-pointer"
          >
            <span>+ Nuevo Comprobante Manual</span>
          </button>
        </div>
      </div>

      <!-- KPIs Resumen del Filtro -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div class="text-[11px] text-slate-400">Comprobantes Filtrados</div>
          <div class="text-2xl font-black text-white mt-0.5 flex items-baseline gap-2">
            <span>{{ asientosFiltrados().length }}</span>
            <span class="text-[11px] font-normal text-slate-500">de {{ asientos().length }}</span>
          </div>
        </div>
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div class="text-[11px] text-slate-400">Vigentes / Anulados</div>
          <div class="text-lg font-bold mt-1 flex items-center gap-2">
            <span class="text-emerald-400">{{ conteoVigentes() }} activos</span>
            <span class="text-slate-600">·</span>
            <span class="text-rose-400">{{ conteoAnulados() }} anulados</span>
          </div>
        </div>
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div class="text-[11px] text-slate-400">Débitos (Comprobantes Vigentes)</div>
          <div class="text-xl font-mono font-black text-emerald-400 mt-0.5">
            {{ totalDebitosVigentes() | currency:'COP':'symbol-narrow':'1.2-2' }}
          </div>
        </div>
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div class="text-[11px] text-slate-400">Créditos &amp; Partida Doble</div>
          <div class="text-xl font-mono font-black text-indigo-300 mt-0.5">
            {{ totalCreditosVigentes() | currency:'COP':'symbol-narrow':'1.2-2' }}
          </div>
        </div>
      </div>

      <!-- Barra de Búsqueda y Filtros Intuitivos -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
          <!-- Búsqueda libre -->
          <div class="md:col-span-4">
            <label class="block text-[11px] font-semibold text-slate-400 mb-1">Buscar Comprobante, Cuenta PUC, Tercero o Glosa</label>
            <div class="relative">
              <input
                type="text"
                [ngModel]="busqueda()"
                (ngModelChange)="busqueda.set($event); paginaAsientos.set(1)"
                placeholder="Ej: AJU-000008, 5160, Caja, NIT, FE-1020..."
                class="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-7 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <span class="absolute left-2.5 top-2 text-slate-500">🔍</span>
              @if (busqueda()) {
                <button
                  type="button"
                  (click)="busqueda.set(''); paginaAsientos.set(1)"
                  class="absolute right-2.5 top-2 text-slate-500 hover:text-white cursor-pointer"
                >✕</button>
              }
            </div>
          </div>

          <!-- Tipo -->
          <div class="md:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-400 mb-1">Tipo</label>
            <select
              [ngModel]="filtroTipo()"
              (ngModelChange)="filtroTipo.set($event); paginaAsientos.set(1)"
              class="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 cursor-pointer"
            >
              <option value="">Todos los Tipos</option>
              <option value="DIA">DIA - Diario</option>
              <option value="ING">ING - Ingreso</option>
              <option value="EGR">EGR - Egreso</option>
              <option value="CAU">CAU - Causación</option>
              <option value="AJU">AJU - Ajuste NIIF</option>
              <option value="APE">APE - Apertura</option>
              <option value="CIE">CIE - Cierre</option>
            </select>
          </div>

          <!-- Estado -->
          <div class="md:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-400 mb-1">Estado</label>
            <select
              [ngModel]="filtroEstado()"
              (ngModelChange)="filtroEstado.set($event); paginaAsientos.set(1)"
              class="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 cursor-pointer"
            >
              <option value="">Todos los Estados</option>
              <option value="CONTABILIZADO">CONTABILIZADO</option>
              <option value="ANULADO">ANULADO</option>
              <option value="BORRADOR">BORRADOR</option>
              <option value="REVISION_INTEGRACION">REVISIÓN API</option>
            </select>
          </div>

          <!-- Origen -->
          <div class="md:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-400 mb-1">Módulo Origen</label>
            <select
              [ngModel]="filtroOrigen()"
              (ngModelChange)="filtroOrigen.set($event); paginaAsientos.set(1)"
              class="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 cursor-pointer"
            >
              <option value="">Todos los Módulos</option>
              <option value="MANUAL">Manual (Libro Diario)</option>
              <option value="ACTIVOS_FIJOS">Activos Fijos (PPE)</option>
              <option value="VENTAS">Ventas / Facturación</option>
              <option value="COMPRAS">Compras</option>
              <option value="CXP">Cuentas por Pagar</option>
              <option value="CXC">Cuentas por Cobrar</option>
              <option value="TESORERIA">Tesorería</option>
              <option value="INVENTARIOS">Inventarios</option>
              <option value="NOMINA">Nómina</option>
              <option value="CIERRES">Cierres</option>
            </select>
          </div>

          <!-- Cuenta rápida -->
          <div class="md:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-400 mb-1">Prefijo Cuenta PUC</label>
            <input
              type="text"
              [ngModel]="filtroCuenta()"
              (ngModelChange)="filtroCuenta.set($event); paginaAsientos.set(1)"
              placeholder="Ej: 15, 5160, 1105"
              class="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <!-- Fila 2: Rango de Fechas + Presets + Ocultar Anulados + Limpiar -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-slate-400 text-[11px] font-semibold">Fecha Contable:</span>
            <input
              type="date"
              [ngModel]="fechaDesde()"
              (ngModelChange)="fechaDesde.set($event); paginaAsientos.set(1)"
              class="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-mono"
            />
            <span class="text-slate-500">a</span>
            <input
              type="date"
              [ngModel]="fechaHasta()"
              (ngModelChange)="fechaHasta.set($event); paginaAsientos.set(1)"
              class="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-mono"
            />
            <button
              type="button"
              (click)="aplicarRangoRapido('HOY')"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
            >
              Hoy
            </button>
            <button
              type="button"
              (click)="aplicarRangoRapido('MES')"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
            >
              Este Mes
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <label class="inline-flex items-center gap-2 cursor-pointer text-slate-300 select-none">
              <input
                type="checkbox"
                [ngModel]="ocultarAnulados()"
                (ngModelChange)="ocultarAnulados.set($event); paginaAsientos.set(1)"
                class="rounded text-indigo-500"
              />
              <span>Ocultar anulados</span>
            </label>

            @if (hayFiltrosActivos()) {
              <button
                type="button"
                (click)="limpiarFiltros()"
                class="px-3 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-semibold cursor-pointer"
              >
                ✕ Limpiar filtros
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Tabla de Comprobantes -->
      <div id="libro-diario-imprimible" class="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="sticky top-0 z-10 bg-slate-950 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
              <tr>
                <th class="py-3 px-3 w-8"></th>
                <th class="py-3 px-4 text-left whitespace-nowrap">Comprobante</th>
                <th class="py-3 px-3 text-left whitespace-nowrap">Tipo / Origen</th>
                <th class="py-3 px-3 text-left whitespace-nowrap">Fecha</th>
                <th class="py-3 px-4 text-left min-w-[240px]">Concepto / Glosa</th>
                <th class="py-3 px-4 text-right whitespace-nowrap">Débitos</th>
                <th class="py-3 px-4 text-right whitespace-nowrap">Créditos</th>
                <th class="py-3 px-3 text-center whitespace-nowrap">Estado</th>
                <th class="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (asiento of asientosPaginados(); track asiento.id) {
                <tr
                  class="hover:bg-slate-800/30 transition"
                  [class.opacity-55]="asiento.estado === 'ANULADO'"
                >
                  <td class="py-3 px-3 text-center">
                    <button
                      type="button"
                      (click)="toggleExpandir(asiento.id)"
                      class="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center"
                      [title]="estaExpandido(asiento.id) ? 'Contraer imputaciones' : 'Expandir cuentas e imputaciones'"
                    >
                      {{ estaExpandido(asiento.id) ? '▾' : '▸' }}
                    </button>
                  </td>
                  <td class="py-3 px-4 font-mono font-bold text-white whitespace-nowrap">
                    {{ asiento.numero_comprobante }}
                    @if (asiento.lineas?.length) {
                      <div class="text-[10px] font-normal text-slate-500">
                        {{ asiento.lineas!.length }} líneas
                      </div>
                    }
                  </td>
                  <td class="py-3 px-3 whitespace-nowrap">
                    <div class="flex flex-col gap-1 items-start">
                      <span class="px-2 py-0.5 rounded-full text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-semibold">
                        {{ asiento.tipo_comprobante }}
                      </span>
                      <span class="text-[10px] text-slate-400 font-medium">
                        {{ formatearOrigen(asiento.origen_sistema) }}
                      </span>
                    </div>
                  </td>
                  <td class="py-3 px-3 text-slate-300 font-mono whitespace-nowrap">{{ asiento.fecha_contable }}</td>
                  <td class="py-3 px-4 font-medium text-slate-200 max-w-xs md:max-w-md">
                    <div class="truncate" [title]="asiento.glosa_general">{{ asiento.glosa_general }}</div>
                    @if (asiento.estado === 'ANULADO' && asiento.motivo_anulacion) {
                      <div class="text-[10px] text-rose-400 truncate" [title]="asiento.motivo_anulacion">
                        Motivo anulación: {{ asiento.motivo_anulacion }}
                      </div>
                    }
                  </td>
                  <td class="py-3 px-4 text-right font-mono text-emerald-400 font-semibold whitespace-nowrap">
                    {{ asiento.total_debito | currency:'COP':'symbol-narrow':'1.2-2' }}
                  </td>
                  <td class="py-3 px-4 text-right font-mono text-emerald-400 font-semibold whitespace-nowrap">
                    {{ asiento.total_credito | currency:'COP':'symbol-narrow':'1.2-2' }}
                  </td>
                  <td class="py-3 px-3 text-center whitespace-nowrap">
                    <span
                      [class]="asiento.estado === 'CONTABILIZADO' || asiento.estado === 'REGISTRADO' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'"
                      class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border"
                    >
                      {{ asiento.estado }}
                    </span>
                  </td>
                  <td class="py-3 px-4 text-right whitespace-nowrap">
                    <div class="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        (click)="imprimirComprobante(asiento)"
                        class="px-2.5 py-1 text-xs text-indigo-300 hover:text-white bg-indigo-950/40 hover:bg-indigo-900/50 rounded-lg border border-indigo-800/40 transition inline-flex items-center gap-1 cursor-pointer"
                        title="Imprimir Comprobante Oficial (Pilar 2)"
                      >
                        <span>🖨️</span>
                        <span>Imprimir</span>
                      </button>

                      <button
                        type="button"
                        (click)="verDetalle(asiento)"
                        class="px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition cursor-pointer"
                        title="Abrir detalle completo en modal"
                      >
                        Líneas
                      </button>

                      @if (asiento.estado !== 'ANULADO') {
                        @if (estadoBloqueoFecha(asiento.fecha_contable); as bloqueo) {
                          @if (bloqueo.bloqueado) {
                            <button
                              type="button"
                              (click)="explicarBloqueoPeriodo(asiento, bloqueo)"
                              class="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200 bg-slate-800/80 hover:bg-slate-800 rounded-lg border border-slate-700 transition inline-flex items-center gap-1 cursor-pointer"
                              [title]="bloqueo.detalle"
                            >
                              <span>🔒</span>
                              <span>{{ bloqueo.etiqueta }}</span>
                            </button>
                          } @else if (!asiento.origen_sistema || asiento.origen_sistema === 'MANUAL') {
                            <button
                              type="button"
                              (click)="abrirModalAnular(asiento)"
                              class="px-2.5 py-1 text-xs text-rose-400 hover:text-rose-300 bg-rose-950/40 hover:bg-rose-900/50 rounded-lg border border-rose-800/40 transition cursor-pointer"
                              title="Anular comprobante manual con reversión NIIF"
                            >
                              Anular
                            </button>
                          } @else {
                            <button
                              type="button"
                              (click)="explicarBloqueoAnulacion(asiento)"
                              class="px-2.5 py-1 text-xs text-amber-300 hover:text-amber-200 bg-amber-950/40 hover:bg-amber-900/50 rounded-lg border border-amber-800/40 transition inline-flex items-center gap-1 cursor-pointer max-w-[115px] truncate"
                              [title]="'Protegido por Pilar 5 (Integridad Causal): Originado por módulo ' + asiento.origen_sistema"
                            >
                              <span>🔒</span>
                              <span class="truncate">{{ formatearOrigen(asiento.origen_sistema) }}</span>
                            </button>
                          }
                        }
                      }
                    </div>
                  </td>
                </tr>

                <!-- Detalle Expandible Inline de Líneas Contables -->
                @if (estaExpandido(asiento.id)) {
                  <tr class="bg-slate-950/80">
                    <td colspan="9" class="px-6 py-3 border-b border-slate-800">
                      <div class="rounded-xl border border-slate-800 overflow-hidden">
                        <table class="w-full text-[11px] text-slate-300">
                          <thead class="bg-slate-900 text-slate-400 uppercase text-[10px]">
                            <tr>
                              <th class="py-1.5 px-3 text-left">Cuenta PUC</th>
                              <th class="py-1.5 px-3 text-left">Tercero</th>
                              <th class="py-1.5 px-3 text-left">Detalle / Ref</th>
                              <th class="py-1.5 px-3 text-right">Débito</th>
                              <th class="py-1.5 px-3 text-right">Crédito</th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-slate-800/50">
                            @for (l of asiento.lineas || []; track l.id || $index) {
                              <tr>
                                <td class="py-1.5 px-3 font-mono text-emerald-400">
                                  {{ l.cuenta?.codigo }} - {{ l.cuenta?.nombre }}
                                </td>
                                <td class="py-1.5 px-3 text-slate-300">
                                  {{ nombreTerceroLinea(l) || '—' }}
                                </td>
                                <td class="py-1.5 px-3 text-slate-400">
                                  {{ l.glosa_detalle }}
                                  @if (l.documento_referencia) {
                                    <span class="ml-1.5 font-mono text-indigo-300">[{{ l.documento_referencia }}]</span>
                                  }
                                </td>
                                <td class="py-1.5 px-3 text-right font-mono">{{ l.debito | currency:'COP':'symbol-narrow':'1.2-2' }}</td>
                                <td class="py-1.5 px-3 text-right font-mono">{{ l.credito | currency:'COP':'symbol-narrow':'1.2-2' }}</td>
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    </td>
                  </tr>
                }
              } @empty {
                <tr>
                  <td colspan="9" class="py-12 text-center text-slate-400 text-xs">
                    @if (hayFiltrosActivos()) {
                      No se encontraron comprobantes que coincidan con los filtros aplicados.
                      <div class="mt-2">
                        <button type="button" (click)="limpiarFiltros()" class="text-indigo-400 hover:underline cursor-pointer">
                          Limpiar filtros para ver todos los comprobantes
                        </button>
                      </div>
                    } @else {
                      No hay comprobantes contables registrados para esta empresa todavía.
                      <div class="mt-2">
                        <button type="button" (click)="mostrarModalCrear.set(true)" class="text-indigo-400 hover:underline cursor-pointer">
                          Haz clic aquí para registrar el primer comprobante contable.
                        </button>
                      </div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-table-pagination
          [totalItems]="asientosFiltrados().length"
          [currentPage]="paginaAsientos()"
          [pageSize]="tamanoAsientos()"
          (pageChange)="paginaAsientos.set($event)"
          (pageSizeChange)="tamanoAsientos.set($event); paginaAsientos.set(1)"
        />
      </div>

      <!-- Modal de Creación de Asiento -->
      @if (mostrarModalCrear()) {
        <app-crear-asiento-modal
          (cerrar)="mostrarModalCrear.set(false)"
          (guardadoExitoso)="onAsientoGuardado()"
        />
      }

      <!-- Modal de Detalle de Líneas de Asiento -->
      @if (asientoDetalle()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full p-6 space-y-4 shadow-2xl">
            <div class="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 class="text-base font-bold text-white flex items-center gap-2">
                  <span>Comprobante {{ asientoDetalle()?.numero_comprobante }}</span>
                  <span class="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400">
                    {{ asientoDetalle()?.tipo_comprobante }}
                  </span>
                  <span class="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {{ formatearOrigen(asientoDetalle()?.origen_sistema) }}
                  </span>
                </h3>
                <p class="text-xs text-slate-400 mt-0.5">{{ asientoDetalle()?.glosa_general }} — {{ asientoDetalle()?.fecha_contable }}</p>
              </div>
              <button type="button" (click)="asientoDetalle.set(null)" class="text-slate-400 hover:text-slate-200 text-2xl font-bold cursor-pointer">&times;</button>
            </div>

            <div class="overflow-x-auto max-h-80 overflow-y-auto">
              <table class="w-full text-left text-xs text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-800">
                  <tr>
                    <th class="py-2.5 px-3">Cuenta PUC</th>
                    <th class="py-2.5 px-3">Tercero</th>
                    <th class="py-2.5 px-3">Concepto / Ref</th>
                    <th class="py-2.5 px-3 text-right">Débito</th>
                    <th class="py-2.5 px-3 text-right">Crédito</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/60">
                  @for (l of asientoDetalle()?.lineas || []; track l.id || $index) {
                    <tr class="hover:bg-slate-800/30">
                      <td class="py-2.5 px-3 font-mono font-medium text-emerald-400">
                        {{ l.cuenta?.codigo }} - {{ l.cuenta?.nombre }}
                      </td>
                      <td class="py-2.5 px-3 text-slate-300">
                        {{ nombreTerceroLinea(l) || '—' }}
                      </td>
                      <td class="py-2.5 px-3 text-slate-400">
                        {{ l.glosa_detalle }}
                        @if (l.documento_referencia) {
                          <span class="ml-1.5 font-mono text-indigo-300">[{{ l.documento_referencia }}]</span>
                        }
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-white">
                        {{ l.debito | currency:'COP':'symbol-narrow':'1.2-2' }}
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-white">
                        {{ l.credito | currency:'COP':'symbol-narrow':'1.2-2' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 flex justify-between items-center text-xs font-mono">
              <span class="text-slate-400 font-sans">Sumas Iguales:</span>
              <div class="flex gap-6">
                <span class="text-emerald-400 font-bold">Débito: {{ asientoDetalle()?.total_debito | currency:'COP':'symbol-narrow':'1.2-2' }}</span>
                <span class="text-emerald-400 font-bold">Crédito: {{ asientoDetalle()?.total_credito | currency:'COP':'symbol-narrow':'1.2-2' }}</span>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="imprimirComprobante(asientoDetalle()!)"
                class="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <span>🖨️</span>
                <span>Imprimir Comprobante Formal</span>
              </button>
              <button
                type="button"
                (click)="asientoDetalle.set(null)"
                class="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Modal de Anulación con Motivo -->
      @if (asientoAAnular()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div class="flex items-center gap-3 text-rose-400">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <h3 class="text-base font-bold text-white">Anular Comprobante {{ asientoAAnular()?.numero_comprobante }}</h3>
            </div>

            <p class="text-xs text-slate-300">
              Esta acción generará automáticamente un comprobante oficial de reversión invirtiendo débitos y créditos para conservar la inmutabilidad contable NIIF.
            </p>

            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Motivo formal de la anulación *</label>
              <textarea
                [(ngModel)]="motivoAnulacion"
                rows="3"
                placeholder="Explique detalladamente la causa de la anulación para la pista de auditoría..."
                class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-rose-500"
              ></textarea>
            </div>

            <div class="flex justify-end gap-3 pt-2">
              <button
                type="button"
                (click)="asientoAAnular.set(null)"
                class="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="confirmarAnulacion()"
                [disabled]="!motivoAnulacion.trim() || anulando()"
                class="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white rounded-xl shadow transition cursor-pointer"
              >
                {{ anulando() ? 'Reversando...' : 'Confirmar Anulación NIIF' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Modal de Impresión Oficial (Pilar 2 de Gobernanza) -->
      <app-comprobante-impresion-modal
        [asiento]="asientoParaImprimir()"
        [(visible)]="mostrarModalImprimir"
      />

      <app-asientos-recurrentes-modal
        [(visible)]="mostrarModalRecurrentes"
        (ejecutado)="cargarAsientos()"
      />
    </div>
  `,
})
export class LibroDiarioComponent {
  asientos = signal<Asiento[]>([]);
  mostrarModalRecurrentes = signal<boolean>(false);

  // Filtros reactivos
  readonly busqueda = signal('');
  readonly filtroTipo = signal('');
  readonly filtroEstado = signal('');
  readonly filtroOrigen = signal('');
  readonly filtroCuenta = signal('');
  readonly fechaDesde = signal('');
  readonly fechaHasta = signal('');
  readonly ocultarAnulados = signal(false);
  readonly expandidos = signal<Set<string>>(new Set());

  readonly hayFiltrosActivos = computed(
    () =>
      !!this.busqueda().trim() ||
      !!this.filtroTipo() ||
      !!this.filtroEstado() ||
      !!this.filtroOrigen() ||
      !!this.filtroCuenta().trim() ||
      !!this.fechaDesde() ||
      !!this.fechaHasta() ||
      this.ocultarAnulados(),
  );

  readonly asientosFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const tipo = this.filtroTipo();
    const estado = this.filtroEstado();
    const origen = this.filtroOrigen();
    const ctaPref = this.filtroCuenta().trim().toLowerCase();
    const desde = this.fechaDesde();
    const hasta = this.fechaHasta();
    const sinAnulados = this.ocultarAnulados();

    return this.asientos().filter((a) => {
      if (sinAnulados && a.estado === 'ANULADO') return false;
      if (tipo && a.tipo_comprobante !== tipo) return false;
      if (estado && a.estado !== estado) return false;

      if (origen) {
        const orig = (a.origen_sistema || 'MANUAL').toUpperCase();
        if (origen === 'MANUAL' && orig !== 'MANUAL') return false;
        if (origen !== 'MANUAL' && !orig.includes(origen)) return false;
      }

      const fechaStr = String(a.fecha_contable || '').split('T')[0];
      if (desde && fechaStr < desde) return false;
      if (hasta && fechaStr > hasta) return false;

      if (ctaPref) {
        const tieneCta = (a.lineas || []).some(
          (l) =>
            l.cuenta?.codigo?.toLowerCase().startsWith(ctaPref) ||
            l.cuenta?.nombre?.toLowerCase().includes(ctaPref),
        );
        if (!tieneCta) return false;
      }

      if (q) {
        const matchCabecera =
          (a.numero_comprobante || '').toLowerCase().includes(q) ||
          (a.glosa_general || '').toLowerCase().includes(q) ||
          (a.origen_sistema || '').toLowerCase().includes(q);
        const matchLineas = (a.lineas || []).some(
          (l) =>
            (l.cuenta?.codigo || '').toLowerCase().includes(q) ||
            (l.cuenta?.nombre || '').toLowerCase().includes(q) ||
            (l.glosa_detalle || '').toLowerCase().includes(q) ||
            (l.documento_referencia || '').toLowerCase().includes(q) ||
            this.nombreTerceroLinea(l).toLowerCase().includes(q),
        );
        if (!matchCabecera && !matchLineas) return false;
      }

      return true;
    });
  });

  readonly conteoVigentes = computed(
    () => this.asientosFiltrados().filter((a) => a.estado !== 'ANULADO').length,
  );
  readonly conteoAnulados = computed(
    () => this.asientosFiltrados().filter((a) => a.estado === 'ANULADO').length,
  );
  readonly totalDebitosVigentes = computed(() =>
    this.asientosFiltrados()
      .filter((a) => a.estado !== 'ANULADO')
      .reduce((acc, a) => acc + Number(a.total_debito || 0), 0),
  );
  readonly totalCreditosVigentes = computed(() =>
    this.asientosFiltrados()
      .filter((a) => a.estado !== 'ANULADO')
      .reduce((acc, a) => acc + Number(a.total_credito || 0), 0),
  );

  // Paginación Reactiva
  readonly paginaAsientos = signal(1);
  readonly tamanoAsientos = signal(25);
  readonly asientosPaginados = computed(() => {
    const p = this.paginaAsientos();
    const s = this.tamanoAsientos();
    return this.asientosFiltrados().slice((p - 1) * s, p * s);
  });

  mostrarModalCrear = signal<boolean>(false);
  asientoDetalle = signal<Asiento | null>(null);
  asientoAAnular = signal<Asiento | null>(null);
  asientoParaImprimir = signal<Asiento | null>(null);
  mostrarModalImprimir = signal<boolean>(false);
  motivoAnulacion = '';
  anulando = signal<boolean>(false);
  periodosBloqueados = signal<Map<string, EstadoPeriodo>>(new Map());
  aniosCerrados = signal<Set<number>>(new Set());

  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private cierresService = inject(CierresService);

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.limpiarFiltros();
        this.cargarAsientos();
      }
    });
  }

  cargarAsientos(): void {
    const emp = this.authService.empresaActiva();
    if (!emp) return;

    this.http
      .get<Asiento[]>(`${environment.apiUrl}/asientos?empresa_id=${emp.empresa_id}`)
      .subscribe({
        next: (data) => {
          const lista = data || [];
          this.asientos.set(lista);
          this.cargarEstadosPeriodos(lista);
        },
        error: (err) => this.notificationService.error(err.error?.message || 'Error cargando libro diario'),
      });
  }

  private cargarEstadosPeriodos(asientos: Asiento[]): void {
    const aniosSet = new Set<number>([new Date().getFullYear()]);
    for (const a of asientos) {
      const anio = Number(String(a.fecha_contable || '').slice(0, 4));
      if (Number.isInteger(anio) && anio >= 2000 && anio <= 2100) {
        aniosSet.add(anio);
      }
    }

    const anios = Array.from(aniosSet);
    forkJoin({
      cierres: this.cierresService.listarCierresAnuales(),
      periodosPorAnio: forkJoin(anios.map((anio) => this.cierresService.listarPeriodos(anio))),
    }).subscribe({
      next: ({ cierres, periodosPorAnio }) => {
        const cerrados = new Set<number>();
        for (const c of cierres || []) {
          if (c.estado === 'EJECUTADO') cerrados.add(Number(c.anio));
        }
        this.aniosCerrados.set(cerrados);

        const mapa = new Map<string, EstadoPeriodo>();
        for (const listaMeses of periodosPorAnio) {
          for (const p of listaMeses || []) {
            if (p.estado !== 'ABIERTO') {
              mapa.set(`${p.anio}-${String(p.mes).padStart(2, '0')}`, p.estado);
            }
          }
        }
        this.periodosBloqueados.set(mapa);
      },
      error: () => {
        // Silencioso en UI; el backend mantiene el candado estricto en cada operación
      },
    });
  }

  estadoBloqueoFecha(fecha?: string): { bloqueado: boolean; etiqueta: string; detalle: string } {
    if (!fecha) return { bloqueado: false, etiqueta: '', detalle: '' };
    const fechaIso = String(fecha).split('T')[0];
    const anio = Number(fechaIso.slice(0, 4));
    const claveMes = fechaIso.slice(0, 7);

    if (this.aniosCerrados().has(anio)) {
      return {
        bloqueado: true,
        etiqueta: 'Cierre Anual',
        detalle: `El ejercicio fiscal ${anio} cuenta con Cierre Anual (CIE) ejecutado. Solo consulta e impresión.`,
      };
    }

    const estadoMes = this.periodosBloqueados().get(claveMes);
    if (estadoMes) {
      return {
        bloqueado: true,
        etiqueta: estadoMes === 'BLOQUEADO_AUDITORIA' ? 'Auditoría' : 'Mes Cerrado',
        detalle: `El período ${claveMes} se encuentra en estado [${estadoMes}]. Solo se permite consulta e impresión.`,
      };
    }

    return { bloqueado: false, etiqueta: '', detalle: '' };
  }

  explicarBloqueoPeriodo(
    asiento: Asiento,
    bloqueo: { bloqueado: boolean; etiqueta: string; detalle: string },
  ): void {
    this.notificationService.warning(
      `${bloqueo.detalle} Comprobante ${asiento.numero_comprobante} disponible en modo solo lectura.`,
      `Período Bloqueado (${bloqueo.etiqueta})`,
    );
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtroTipo.set('');
    this.filtroEstado.set('');
    this.filtroOrigen.set('');
    this.filtroCuenta.set('');
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.ocultarAnulados.set(false);
    this.paginaAsientos.set(1);
  }

  aplicarRangoRapido(modo: 'HOY' | 'MES'): void {
    const now = new Date();
    const hoy = now.toISOString().split('T')[0];
    if (modo === 'HOY') {
      this.fechaDesde.set(hoy);
      this.fechaHasta.set(hoy);
    } else {
      const inicioMes = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      this.fechaDesde.set(inicioMes);
      this.fechaHasta.set(hoy);
    }
    this.paginaAsientos.set(1);
  }

  toggleExpandir(id: string): void {
    this.expandidos.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  estaExpandido(id: string): boolean {
    return this.expandidos().has(id);
  }

  nombreTerceroLinea(l: AsientoLinea): string {
    const doc = l.tercero?.numero_identificacion || l.tercero?.numero_documento || '';
    const nom = l.tercero?.razon_social || l.tercero?.nombre_completo || '';
    if (!doc && !nom) return '';
    return doc && nom ? `${doc} - ${nom}` : doc || nom;
  }

  onAsientoGuardado(): void {
    this.mostrarModalCrear.set(false);
    this.cargarAsientos();
  }

  verDetalle(asiento: Asiento): void {
    this.http.get<Asiento>(`${environment.apiUrl}/asientos/${asiento.id}`).subscribe({
      next: (full) => this.asientoDetalle.set(full),
      error: (err) => this.notificationService.error(err.error?.message || 'Error cargando detalle de asiento'),
    });
  }

  formatearOrigen(origen?: string): string {
    if (!origen || origen.toUpperCase() === 'MANUAL') return 'Manual';
    const up = origen.toUpperCase();
    if (up.includes('ACTIVO')) return 'Activos Fijos';
    if (up.includes('VENTA')) return 'Ventas';
    if (up.includes('TESORERIA') || up.includes('CAJA') || up.includes('BANCO')) return 'Tesorería';
    if (up.includes('CXP') || up.includes('COMPRA')) return 'CxP / Compras';
    if (up.includes('CXC') || up.includes('RECAUDO')) return 'CxC';
    if (up.includes('INVENTARIO') || up.includes('KARDEX')) return 'Inventarios';
    if (up.includes('NOMINA')) return 'Nómina';
    if (up.includes('CIERRE')) return 'Cierres';
    return origen;
  }

  explicarBloqueoAnulacion(asiento: Asiento): void {
    const modulo = this.formatearOrigen(asiento.origen_sistema);
    this.notificationService.warning(
      `El comprobante ${asiento.numero_comprobante} fue generado automáticamente por el módulo de ${modulo}. Para salvaguardar la consistencia operativa (Pilar 5), cualquier anulación o reversión debe gestionarse directamente desde dicho módulo.`,
      'Anulación Protegida (Pilar 5)',
    );
  }

  imprimirComprobante(asiento: Asiento): void {
    if (asiento.lineas && asiento.lineas.length > 0) {
      this.asientoParaImprimir.set(asiento);
      this.mostrarModalImprimir.set(true);
    } else {
      this.http.get<Asiento>(`${environment.apiUrl}/asientos/${asiento.id}`).subscribe({
        next: (full) => {
          this.asientoParaImprimir.set(full);
          this.mostrarModalImprimir.set(true);
        },
        error: () => this.notificationService.error('No se pudo cargar el comprobante para impresión.'),
      });
    }
  }

  imprimirListado(): void {
    imprimirElementoAislado('libro-diario-imprimible', 'Libro Diario de Comprobantes');
  }

  exportarCsv(): void {
    const filas = this.asientosFiltrados();
    if (filas.length === 0) return;
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Comprobante', 'Tipo', 'Origen', 'Fecha', 'Estado', 'Glosa', 'Debitos', 'Creditos'];
    const lines = [
      headers.join(';'),
      ...filas.map((a) =>
        [
          esc(a.numero_comprobante),
          esc(a.tipo_comprobante),
          esc(this.formatearOrigen(a.origen_sistema)),
          esc(String(a.fecha_contable).split('T')[0]),
          esc(a.estado),
          esc(a.glosa_general),
          Number(a.total_debito || 0).toFixed(2),
          Number(a.total_credito || 0).toFixed(2),
        ].join(';'),
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `libro-diario-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  exportarExcel(): void {
    const lista = this.asientosFiltrados();
    if (lista.length === 0) return;
    const filasLineas: Array<Array<string | number>> = [];
    for (const a of lista) {
      for (const l of a.lineas || []) {
        filasLineas.push([
          a.numero_comprobante,
          String(a.fecha_contable).split('T')[0],
          l.cuenta?.codigo || '',
          l.cuenta?.nombre || '',
          this.nombreTerceroLinea(l),
          l.glosa_detalle || '',
          Number(l.debito || 0),
          Number(l.credito || 0),
        ]);
      }
    }
    exportarXlsxMultiHoja(`Libro_Diario_${new Date().toISOString().split('T')[0]}.xlsx`, [
      {
        nombre: 'Comprobantes',
        encabezados: ['Comprobante', 'Tipo', 'Origen', 'Fecha', 'Estado', 'Glosa', 'Débitos', 'Créditos'],
        filas: lista.map((a) => [
          a.numero_comprobante,
          a.tipo_comprobante,
          this.formatearOrigen(a.origen_sistema),
          String(a.fecha_contable).split('T')[0],
          a.estado,
          a.glosa_general,
          Number(a.total_debito || 0),
          Number(a.total_credito || 0),
        ]),
      },
      {
        nombre: 'Detalle_Lineas',
        encabezados: ['Comprobante', 'Fecha', 'Cuenta', 'Nombre Cuenta', 'Tercero', 'Detalle', 'Débito', 'Crédito'],
        filas: filasLineas,
      },
    ]);
  }

  abrirModalAnular(asiento: Asiento): void {
    this.asientoAAnular.set(asiento);
    this.motivoAnulacion = '';
  }

  confirmarAnulacion(): void {
    const asiento = this.asientoAAnular();
    if (!asiento || !this.motivoAnulacion.trim()) return;

    this.anulando.set(true);
    const usuarioId = this.authService.usuario()?.id;

    this.http
      .post(`${environment.apiUrl}/asientos/${asiento.id}/anular`, {
        motivo: this.motivoAnulacion.trim(),
        usuario_id: usuarioId,
      })
      .subscribe({
        next: () => {
          this.anulando.set(false);
          this.asientoAAnular.set(null);
          this.notificationService.success(
            'Comprobante contable anulado y generado el asiento de reversión NIIF.',
          );
          this.cargarAsientos();
        },
        error: (err) => {
          this.anulando.set(false);
          this.notificationService.error(err.error?.message || 'Error al anular comprobante.');
        },
      });
  }
}
