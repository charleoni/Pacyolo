import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { VentasService, FacturaVentaItem } from '../../../core/services/ventas.service';
import { InventariosService } from '../../../core/services/inventarios.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { GastoExpressModalComponent } from './gasto-express-modal.component';

interface LineaPos {
  articulo_id: string;
  codigo: string;
  codigo_barras?: string;
  nombre: string;
  tipo_articulo?: string;
  permite_fraccion?: boolean;
  es_combo?: boolean;
  presentaciones?: any[];
  presentacion_id?: string;
  presentacion_nombre?: string;
  factor_conversion?: number;
  cantidad: number;
  precio_unitario: number;
  precio_base: number;
  porcentaje_descuento: number;
  tarifa_iva: number;
  tarifa_inc: number;
  stock_disponible: number;
  nota_linea: string;
}

@Component({
  selector: 'app-pos-caja-rapida',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent, GastoExpressModalComponent],
  template: `
    <div class="space-y-3 text-xs">
      <!-- BARRA SUPERIOR DE PRODUCTIVIDAD POS 2.0 (Mesas/Espera + Atajos + Gasto Express) -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="abrirModalEspera()"
            [disabled]="carrito().length === 0"
            class="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 disabled:opacity-40 text-amber-300 border border-amber-500/30 font-bold cursor-pointer transition"
          >
            ⏸️ Espera / Mesa (F8)
          </button>

          @if (cuentasEspera().length > 0) {
            <div class="flex flex-wrap items-center gap-1.5 pl-2 border-l border-slate-800">
              <span class="text-[11px] text-slate-400 font-semibold">En espera ({{ cuentasEspera().length }}):</span>
              @for (ce of cuentasEspera(); track ce.id) {
                <div class="inline-flex items-center bg-slate-950 border border-amber-500/40 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    (click)="retomarCuentaEspera(ce)"
                    class="px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                    title="Cargar esta cuenta / mesa al carrito"
                  >
                    🍽️ {{ ce.etiqueta }} (\${{ Number(ce.total_estimado || 0).toLocaleString('es-CO', { maximumFractionDigits: 0 }) }})
                  </button>
                  <button
                    type="button"
                    (click)="descartarCuentaEspera(ce)"
                    class="px-1.5 py-1 text-[10px] text-slate-500 hover:text-rose-400 cursor-pointer border-l border-slate-800"
                    title="Descartar cuenta en espera"
                  >
                    ✕
                  </button>
                </div>
              }
            </div>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="hidden xl:flex items-center gap-1.5 text-[10px] font-mono text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
            <span class="text-indigo-300 font-bold">F2</span> Escáner
            <span class="text-slate-700">|</span>
            <span class="text-indigo-300 font-bold">F4</span> Cliente
            <span class="text-slate-700">|</span>
            <span class="text-indigo-300 font-bold">F8</span> Mesa/Espera
            <span class="text-slate-700">|</span>
            <span class="text-indigo-300 font-bold">F9</span> Exacto
            <span class="text-slate-700">|</span>
            <span class="text-emerald-300 font-bold">F10</span> Cobrar
          </div>

          <button
            type="button"
            (click)="modalGastoExpress.set(true)"
            class="px-3 py-1.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 font-bold cursor-pointer transition"
          >
            💸 Compra / Gasto Express
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- IZQUIERDA: ESCÁNER + FILTROS MULTINEGOCIO + CATÁLOGO RÁPIDO (5 cols) -->
        <div class="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div>
            <label class="block font-bold text-indigo-300 uppercase tracking-wider text-[11px] mb-1.5">
              ⚡ Escáner Barras / SKU / Presentación (F2 + Enter)
            </label>
            <input
              #scanInput
              type="text"
              [(ngModel)]="codigoScan"
              (keydown.enter)="escanearAgregar()"
              placeholder="Escanea código de barras, presentación, SKU o nombre..."
              autofocus
              class="w-full bg-slate-950 border border-indigo-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400 font-mono"
            />
          </div>

          <!-- Filtros rápidos Tipo & Categoría -->
          <div class="flex flex-wrap items-center gap-1.5">
            @for (tp of ['TODOS', 'INVENTARIABLE', 'SERVICIO', 'COMBO']; track tp) {
              <button
                type="button"
                (click)="filtroTipoPos.set(tp)"
                [class]="filtroTipoPos() === tp ? 'bg-indigo-600 text-white' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition"
              >
                {{
                  tp === 'TODOS' ? 'Todo' :
                  tp === 'INVENTARIABLE' ? '📦 Productos' :
                  tp === 'SERVICIO' ? '✂️ Servicios' : '🍱 Combos'
                }}
              </button>
            }
          </div>

          @if (categoriasDisponibles().length > 0) {
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                (click)="filtroCategoriaPos.set('')"
                [class]="filtroCategoriaPos() === '' ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500/40' : 'bg-slate-950 text-slate-400 border-slate-800'"
                class="px-2 py-0.5 rounded-full border text-[10px] whitespace-nowrap cursor-pointer"
              >
                Todas cat.
              </button>
              @for (cat of categoriasDisponibles(); track cat) {
                <button
                  type="button"
                  (click)="filtroCategoriaPos.set(cat)"
                  [class]="filtroCategoriaPos() === cat ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500/40' : 'bg-slate-950 text-slate-400 border-slate-800'"
                  class="px-2 py-0.5 rounded-full border text-[10px] whitespace-nowrap cursor-pointer"
                >
                  {{ cat }}
                </button>
              }
            </div>
          }

          <div class="flex items-center justify-between text-[11px] text-slate-400">
            <span>Catálogo ({{ articulosFiltrados().length }} coincidencias)</span>
            @if (codigoScan) {
              <button type="button" (click)="codigoScan = ''" class="text-indigo-400 hover:underline cursor-pointer">Limpiar</button>
            }
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[450px] overflow-y-auto pr-1">
            @for (art of articulosFiltrados(); track art.id) {
              <button
                type="button"
                (click)="agregarArticuloAlCarrito(art)"
                class="text-left p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-emerald-500/60 hover:bg-slate-800/70 transition cursor-pointer flex flex-col justify-between gap-1.5"
              >
                <div>
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-mono text-[10px] text-indigo-400 truncate">{{ art.codigo }}</span>
                    @if (art.presentaciones?.length > 0) {
                      <span class="px-1 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                        📏 {{ art.presentaciones.length }}
                      </span>
                    }
                    @if (art.es_combo) {
                      <span class="px-1 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold">🍱</span>
                    }
                  </div>
                  <div class="font-semibold text-white line-clamp-2 leading-tight mt-0.5">{{ art.nombre }}</div>
                </div>
                <div class="flex items-center justify-between pt-1 border-t border-slate-800/80">
                  <span class="font-mono font-bold text-emerald-400">
                    {{ Number(art.precio_venta_sugerido || 0) | currency:'COP':'symbol-narrow':'1.0-0' }}
                  </span>
                  <span class="text-[10px] font-mono text-slate-400">
                    {{ art.tipo_articulo === 'SERVICIO' ? 'SRV' : (art.es_combo ? 'CMB' : ('Stk:' + (art.stock_actual || 0))) }}
                  </span>
                </div>
              </button>
            } @empty {
              <div class="col-span-3 p-6 text-center text-slate-500">
                No hay artículos activos coincidentes.
              </div>
            }
          </div>
        </div>

        <!-- DERECHA: CLIENTE + FIADO, CARRITO, PRESENTACIONES/NOTAS, PROPINA & PAGOS (7 cols) -->
        <div class="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
          <div class="space-y-3">
            <!-- Cabecera Cliente + Fiado + Caja + Bodega -->
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div class="sm:col-span-5">
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] text-slate-400">Cliente POS (F4) *</label>
                  <button
                    type="button"
                    (click)="modalClienteRapido.set(true)"
                    class="text-[10px] font-bold text-emerald-400 hover:underline cursor-pointer"
                  >
                    + Cliente Rápido
                  </button>
                </div>
                <button
                  type="button"
                  (click)="modalClienteVisible.set(true)"
                  class="w-full text-left bg-slate-900 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2 text-white truncate cursor-pointer"
                >
                  🔍 {{ clienteNombre() }}
                </button>
              </div>
              <div class="sm:col-span-4">
                <label class="block text-[11px] text-slate-400 mb-1">Caja Mayor / Turno POS</label>
                <select [(ngModel)]="cajaMayorId" (ngModelChange)="alCambiarCaja()" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                  <option value="">-- Caja General por defecto --</option>
                  @for (cm of cajasMayores(); track cm.id) {
                    <option [value]="cm.id">{{ cm.codigo }} - {{ cm.nombre }}</option>
                  }
                </select>
              </div>
              <div class="sm:col-span-3">
                <label class="block text-[11px] text-slate-400 mb-1">Bodega / Lista Precios</label>
                <div class="space-y-1">
                  <select [(ngModel)]="bodegaId" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-1.5 text-white">
                    @for (b of bodegas(); track b.id) {
                      <option [value]="b.id">{{ b.codigo }} - {{ b.nombre }}</option>
                    }
                  </select>
                  @if (listasPrecios().length > 0) {
                    <select [(ngModel)]="listaPrecioId" (ngModelChange)="recotizarCarrito()" class="w-full bg-slate-900 border border-emerald-500/40 rounded-xl px-2 py-1 text-[10px] text-emerald-200">
                      <option value="">Tarifa Base</option>
                      @for (lp of listasPrecios(); track lp.id) {
                        @if (lp.activa) {
                          <option [value]="lp.id">💲 {{ lp.nombre }}</option>
                        }
                      }
                    </select>
                  }
                </div>
              </div>

              <!-- Resumen Fiado / Cupo Cliente & Botón Abonar Fiado -->
              @if (resumenFiado(); as rf) {
                @if (rf.aplica_cupo_credito || rf.saldo_fiado_actual > 0) {
                  <div class="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                    <div class="flex flex-wrap items-center gap-3 font-mono">
                      <span class="text-slate-400">
                        Fiado Actual:
                        <b [class]="rf.saldo_fiado_actual > 0 ? 'text-amber-300' : 'text-emerald-400'">
                          \${{ Number(rf.saldo_fiado_actual || 0).toLocaleString('es-CO') }}
                        </b>
                      </span>
                      @if (rf.aplica_cupo_credito) {
                        <span class="text-slate-400">
                          Cupo Total: <b class="text-white">\${{ Number(rf.cupo_credito || 0).toLocaleString('es-CO') }}</b>
                        </span>
                        <span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                          Disponible Fiado: \${{ Number(rf.cupo_disponible || 0).toLocaleString('es-CO') }}
                        </span>
                      }
                    </div>
                    @if (rf.saldo_fiado_actual > 0 && rf.facturas_pendientes?.length > 0) {
                      <button
                        type="button"
                        (click)="abrirModalAbonoFiado()"
                        class="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 font-bold cursor-pointer"
                      >
                        💵 Recibir Abono Fiado (RC)
                      </button>
                    }
                  </div>
                }
              }
            </div>

            <!-- Carrito POS -->
            <div class="border border-slate-800 rounded-xl overflow-x-auto max-h-[260px] overflow-y-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] sticky top-0 z-10">
                  <tr>
                    <th class="p-2.5">Producto / Presentación / Nota</th>
                    <th class="p-2.5 text-center w-28">Cant. / Fracción</th>
                    <th class="p-2.5 text-right w-24">Precio</th>
                    <th class="p-2.5 text-center w-14">% Desc</th>
                    <th class="p-2.5 text-right">Subtotal</th>
                    <th class="p-2.5 w-7"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (l of carrito(); track $index; let i = $index) {
                    <tr>
                      <td class="p-2 space-y-1">
                        <div class="font-semibold text-white">{{ l.nombre }}</div>
                        <div class="text-[10px] text-slate-400 font-mono">
                          {{ l.codigo }} | IVA {{ l.tarifa_iva }}% {{ l.tarifa_inc > 0 ? '| INC ' + l.tarifa_inc + '%' : '' }}
                        </div>
                        @if (l.presentaciones && l.presentaciones.length > 0) {
                          <select
                            [ngModel]="l.presentacion_id || ''"
                            (ngModelChange)="cambiarPresentacionLinea(i, $event)"
                            class="w-full bg-slate-950 border border-amber-500/40 rounded px-1.5 py-0.5 text-[10px] text-amber-200"
                          >
                            <option value="">Unidad base (x1)</option>
                            @for (pres of l.presentaciones; track pres.id) {
                              <option [value]="pres.id">📏 {{ pres.nombre }} (x{{ pres.factor_conversion }}) — \${{ Number(pres.precio_venta).toLocaleString('es-CO') }}</option>
                            }
                          </select>
                        }
                        <input
                          type="text"
                          [(ngModel)]="l.nota_linea"
                          placeholder="Nota (ej: sin salsa / estilista / corte 1.5m)..."
                          class="w-full bg-slate-950/70 border border-slate-800 rounded px-1.5 py-0.5 text-[10px] text-slate-300 placeholder-slate-600"
                        />
                      </td>
                      <td class="p-2 text-center space-y-1">
                        <div class="inline-flex items-center gap-1">
                          <button type="button" (click)="cambiarCantidad(i, -1)" class="w-5 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">-</button>
                          <input type="number" step="any" min="0.01" [(ngModel)]="l.cantidad" (ngModelChange)="carrito.set([...carrito()])" class="w-12 bg-slate-950 border border-slate-700 rounded text-center text-white font-mono py-0.5" />
                          <button type="button" (click)="cambiarCantidad(i, 1)" class="w-5 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">+</button>
                        </div>
                        @if (l.permite_fraccion !== false) {
                          <div class="flex justify-center gap-1 text-[9px] font-mono">
                            <button type="button" (click)="sumarFraccion(i, 0.25)" class="px-1 rounded bg-slate-800 text-cyan-300 hover:bg-slate-700 cursor-pointer">+0.25</button>
                            <button type="button" (click)="sumarFraccion(i, 0.5)" class="px-1 rounded bg-slate-800 text-cyan-300 hover:bg-slate-700 cursor-pointer">+0.5</button>
                          </div>
                        }
                      </td>
                      <td class="p-2">
                        <input type="number" min="0" [(ngModel)]="l.precio_unitario" (ngModelChange)="carrito.set([...carrito()])" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-right font-mono text-white" />
                      </td>
                      <td class="p-2">
                        <input type="number" min="0" max="100" [(ngModel)]="l.porcentaje_descuento" (ngModelChange)="carrito.set([...carrito()])" class="w-full bg-slate-950 border border-slate-700 rounded px-1 py-1 text-center font-mono text-amber-300" />
                      </td>
                      <td class="p-2 text-right font-mono font-bold text-emerald-400">
                        {{ totalLinea(l) | currency:'COP':'symbol-narrow':'1.0-0' }}
                      </td>
                      <td class="p-2 text-center">
                        <button type="button" (click)="quitarLinea(i)" class="text-rose-400 hover:text-rose-300 cursor-pointer">✕</button>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="p-6 text-center text-slate-500">
                        Carrito vacío. Escanea un producto, selecciona una presentación o elige del catálogo izquierdo.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Propina Opcional + Medios de Pago & Vueltas -->
            <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    (click)="modoPagoMixto.set(false)"
                    [class]="!modoPagoMixto() ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'"
                    class="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                  >
                    Pago Simple
                  </button>
                  <button
                    type="button"
                    (click)="activarPagoMixto()"
                    [class]="modoPagoMixto() ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'"
                    class="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                  >
                    💳 Mixto
                  </button>
                  <button
                    type="button"
                    (click)="aplicarPropina10()"
                    class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold cursor-pointer"
                    title="Propina sugerida 10% (Restaurantes / Peluquería)"
                  >
                    🛎️ Propina 10%
                  </button>
                  @if (propina > 0) {
                    <button type="button" (click)="propina = 0" class="text-[10px] text-rose-400 hover:underline cursor-pointer">Quitar propina</button>
                  }
                </div>
                <button
                  type="button"
                  (click)="sugerirRetenciones()"
                  [disabled]="subtotalNeto() <= 0"
                  class="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 disabled:opacity-40 text-cyan-300 font-bold cursor-pointer"
                >
                  🧮 Retenciones DIAN
                </button>
              </div>

              @if (!modoPagoMixto()) {
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label class="block text-[10px] text-slate-400 mb-1">Medio de Pago</label>
                    <select [(ngModel)]="medioPagoSimple" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white">
                      <option value="EFECTIVO">💵 Efectivo</option>
                      <option value="TRANSFERENCIA">📲 Transferencia / QR</option>
                      <option value="TARJETA">💳 Tarjeta</option>
                      <option value="CREDITO">📅 Crédito / Fiado</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 mb-1">Propina Voluntaria</label>
                    <input type="number" min="0" [(ngModel)]="propina" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-right font-mono text-emerald-300" />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 mb-1">Efectivo Recibido (F9)</label>
                    <input
                      type="number"
                      min="0"
                      [(ngModel)]="efectivoRecibido"
                      [disabled]="medioPagoSimple !== 'EFECTIVO'"
                      placeholder="0"
                      class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-right font-mono text-emerald-300 disabled:opacity-40"
                    />
                  </div>
                  <div class="flex flex-col justify-end bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-right">
                    <span class="text-[10px] text-slate-400 uppercase">Vueltas</span>
                    <span class="text-sm font-black font-mono" [class]="cambioVueltas() >= 0 ? 'text-cyan-400' : 'text-rose-400'">
                      {{ cambioVueltas() | currency:'COP':'symbol-narrow':'1.0-0' }}
                    </span>
                  </div>
                </div>
              } @else {
                <div class="space-y-2">
                  @for (pm of pagosMixtos; track $index) {
                    <div class="grid grid-cols-12 gap-2 items-center">
                      <select [(ngModel)]="pm.medio" class="col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white">
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="TARJETA">Tarjeta</option>
                        <option value="CREDITO">Crédito / Fiado</option>
                      </select>
                      <select [(ngModel)]="pm.cuenta_id" [disabled]="pm.medio === 'CREDITO'" class="col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200 disabled:opacity-40">
                        <option value="">Cuenta PUC automática</option>
                        @for (c of cuentasCajaBanco(); track c.id) {
                          <option [value]="c.id">{{ c.codigo }} - {{ c.nombre }}</option>
                        }
                      </select>
                      <input type="number" min="0" [(ngModel)]="pm.monto" class="col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-emerald-300" />
                      <button type="button" (click)="pagosMixtos.splice($index, 1)" class="col-span-1 text-rose-400 cursor-pointer">✕</button>
                    </div>
                  }
                  <button type="button" (click)="agregarPagoMixto()" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg cursor-pointer">
                    + Agregar medio (Restante: {{ restantePagoMixto() | currency:'COP':'symbol-narrow':'1.0-0' }})
                  </button>
                </div>
              }
            </div>
          </div>

          <!-- Resumen, Pre-cuenta/Comanda & Cobrar -->
          <div class="border-t border-slate-800 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-0.5">
              <div class="text-slate-400">
                Neto: <span class="font-mono text-white">{{ subtotalNeto() | currency:'COP':'symbol-narrow':'1.0-0' }}</span> |
                IVA/INC: <span class="font-mono text-amber-300">{{ (totalIva() + totalInc()) | currency:'COP':'symbol-narrow':'1.0-0' }}</span>
                @if (propina > 0) {
                  | Propina: <span class="font-mono text-emerald-300">{{ propina | currency:'COP':'symbol-narrow':'1.0-0' }}</span>
                }
              </div>
              <div class="text-xl font-black text-emerald-400 font-mono">
                TOTAL POS: {{ totalCobrar() | currency:'COP':'symbol-narrow':'1.0-0' }}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                (click)="mostrarPreCuentaModal.set(true)"
                [disabled]="carrito().length === 0"
                class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold cursor-pointer"
                title="Imprimir pre-cuenta o comanda antes de cobrar"
              >
                🧾 Pre-Cuenta
              </button>
              <button
                type="button"
                (click)="cobrarYEmitirPos()"
                [disabled]="guardando() || carrito().length === 0"
                class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm shadow-lg shadow-emerald-600/30 cursor-pointer"
              >
                {{ guardando() ? 'Contabilizando...' : '⚡ Cobrar POS (F10)' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL GUARDAR CUENTA EN ESPERA / MESA -->
    @if (modalEsperaVisible()) {
      <div class="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4" (click)="modalEsperaVisible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs" (click)="$event.stopPropagation()">
          <h3 class="text-base font-bold text-white">⏸️ Guardar Cuenta en Espera / Mesa</h3>
          <div>
            <label class="block text-slate-400 mb-1">Etiqueta (Mesa, Turno o Cliente) *</label>
            <input type="text" [(ngModel)]="esperaForm.etiqueta" placeholder="Ej: Mesa 4, Silla 2 - Ana, Pedido Pan" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Canal</label>
            <select [(ngModel)]="esperaForm.canal" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              <option value="MOSTRADOR">Mostrador Tienda / Ferretería / Panadería</option>
              <option value="MESA">Mesa Restaurante / Cafetería</option>
              <option value="DOMICILIO">Domicilio / Para Llevar</option>
              <option value="RESERVA_SERVICIO">Silla / Atención Peluquería</option>
            </select>
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Observaciones</label>
            <input type="text" [(ngModel)]="esperaForm.observaciones" placeholder="Opcional..." class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="modalEsperaVisible.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarGuardarEspera()" class="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg cursor-pointer">Guardar</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL CLIENTE RÁPIDO DESDE POS -->
    @if (modalClienteRapido()) {
      <div class="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4" (click)="modalClienteRapido.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs" (click)="$event.stopPropagation()">
          <h3 class="text-base font-bold text-white">⚡ Crear Cliente Rápido</h3>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-slate-400 mb-1">Tipo ID</label>
              <select [(ngModel)]="clienteRapidoForm.tipo_identificacion" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                <option value="CC">CC</option>
                <option value="NIT">NIT</option>
                <option value="CE">CE</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Documento / NIT *</label>
              <input type="text" [(ngModel)]="clienteRapidoForm.numero_identificacion" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono" />
            </div>
            <div class="col-span-2">
              <label class="block text-slate-400 mb-1">Nombre Completo o Razón Social *</label>
              <input type="text" [(ngModel)]="clienteRapidoForm.nombre_completo" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Teléfono</label>
              <input type="text" [(ngModel)]="clienteRapidoForm.telefono" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Cupo Fiado (0 = libre)</label>
              <input type="number" min="0" [(ngModel)]="clienteRapidoForm.cupo_credito" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-right font-mono text-amber-300" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="modalClienteRapido.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg cursor-pointer">Cancelar</button>
            <button type="button" (click)="guardarClienteRapido()" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer">Crear y Seleccionar</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL ABONO FIADO RÁPIDO (RECIBO DE CAJA RC) -->
    @if (modalAbonoVisible() && resumenFiado(); as rf) {
      <div class="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4" (click)="modalAbonoVisible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs" (click)="$event.stopPropagation()">
          <h3 class="text-base font-bold text-white">💵 Recibir Abono de Fiado — {{ rf.nombre_cliente }}</h3>
          <div>
            <label class="block text-slate-400 mb-1">Factura / Deuda a Abonar</label>
            <select [(ngModel)]="abonoForm.cxc_id" (ngModelChange)="alCambiarFacturaAbono($event)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
              @for (f of rf.facturas_pendientes; track f.id) {
                <option [value]="f.id">{{ f.numero_factura }} (Saldo: \${{ Number(f.saldo_pendiente).toLocaleString('es-CO') }})</option>
              }
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-slate-400 mb-1">Monto Recibido *</label>
              <input type="number" min="1" [(ngModel)]="abonoForm.monto" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-right font-mono text-emerald-300" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Medio</label>
              <select [(ngModel)]="abonoForm.metodo" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Cuenta Destino (Caja/Banco) *</label>
            <select [(ngModel)]="abonoForm.cuenta_banco_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
              @for (c of cuentasCajaBanco(); track c.id) {
                <option [value]="c.id">{{ c.codigo }} - {{ c.nombre }}</option>
              }
            </select>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="modalAbonoVisible.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarAbonoFiado()" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer">Registrar Abono RC</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL PRE-CUENTA / COMANDA 80MM -->
    @if (mostrarPreCuentaModal()) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" (click)="mostrarPreCuentaModal.set(false)">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-4 space-y-3" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between print:hidden">
            <span class="text-xs font-bold text-white">🧾 Pre-Cuenta / Comanda (Sin cobro)</span>
            <div class="flex gap-2">
              <button type="button" (click)="imprimirPreCuenta()" class="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir</button>
              <button type="button" (click)="mostrarPreCuentaModal.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
          </div>
          <div id="precuenta-pos-80mm" class="bg-white text-slate-950 p-4 rounded-xl font-mono text-[11px] max-w-[300px] mx-auto">
            <div class="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
              <div class="font-bold uppercase">{{ authService.empresaActiva()?.razon_social }}</div>
              <div class="font-bold mt-1">PRE-CUENTA / COMANDA</div>
              <div>{{ esperaForm.etiqueta || clienteNombre() }}</div>
            </div>
            <div class="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2">
              @for (l of carrito(); track $index) {
                <div>
                  <div class="font-semibold">{{ l.nombre }} {{ l.presentacion_nombre ? '(' + l.presentacion_nombre + ')' : '' }}</div>
                  @if (l.nota_linea) {
                    <div class="text-[10px] italic">* {{ l.nota_linea }}</div>
                  }
                  <div class="flex justify-between">
                    <span>{{ l.cantidad }} x {{ Number(l.precio_unitario).toLocaleString('es-CO') }}</span>
                    <span>{{ totalLinea(l) | currency:'COP':'symbol-narrow':'1.0-0' }}</span>
                  </div>
                </div>
              }
            </div>
            <div class="text-right font-bold text-xs">
              TOTAL ESTIMADO: {{ totalCobrar() | currency:'COP':'symbol-narrow':'1.0-0' }}
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL IMPRESIÓN TIRA TÉRMICA POS 80MM -->
    @if (ticketImprimir(); as tk) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" (click)="ticketImprimir.set(null)">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-4 space-y-3" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between print:hidden">
            <span class="text-xs font-bold text-white">🧾 Tiquete POS 80mm — {{ tk.consecutivo }}</span>
            <div class="flex gap-2">
              <button type="button" (click)="imprimirTicket80mm(tk)" class="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir Tira</button>
              <button type="button" (click)="ticketImprimir.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
          </div>
          <div id="tiquete-pos-80mm" class="bg-white text-slate-950 p-4 rounded-xl font-mono text-[11px] leading-snug max-w-[300px] mx-auto">
            <div class="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
              <div class="font-bold text-xs uppercase">{{ authService.empresaActiva()?.razon_social }}</div>
              <div>NIT: {{ authService.empresaActiva()?.nit }}</div>
              <div class="font-bold mt-1">TIQUETE DE VENTA {{ tk.consecutivo }}</div>
              <div>Fecha: {{ tk.fecha_emision }} | {{ tk.medio_pago }}</div>
            </div>
            <div class="border-b border-dashed border-slate-400 pb-1.5 mb-2">
              <div>Cliente: {{ tk.cliente?.razon_social || tk.cliente?.nombre_completo }}</div>
              <div>Doc: {{ tk.cliente?.numero_identificacion }}</div>
            </div>
            <div class="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2">
              @for (lin of tk.lineas || []; track lin.id) {
                <div>
                  <div class="font-semibold truncate">
                    {{ lin.articulo?.nombre }} {{ lin.presentacion_nombre ? '[' + lin.presentacion_nombre + ']' : '' }}
                  </div>
                  @if (lin.nota_linea || lin.numero_lote) {
                    <div class="text-[9px] text-slate-600">
                      {{ lin.nota_linea ? '* ' + lin.nota_linea : '' }} {{ lin.numero_lote ? 'Lote: ' + lin.numero_lote : '' }}
                    </div>
                  }
                  <div class="flex justify-between">
                    <span>{{ lin.cantidad }} x {{ Number(lin.precio_unitario) | number:'1.0-0' }}</span>
                    <span>{{ Number(lin.total) | number:'1.0-0' }}</span>
                  </div>
                </div>
              }
            </div>
            <div class="space-y-0.5 text-right">
              <div>Subtotal: {{ Number(tk.subtotal) | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              <div>IVA/INC: {{ (Number(tk.total_iva) + Number(tk.total_inc)) | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              @if (Number(tk.propina || 0) > 0) {
                <div>Propina Vol.: {{ Number(tk.propina) | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              }
              <div class="font-bold text-xs pt-1 border-t border-slate-400">
                TOTAL: {{ Number(tk.total_factura) | currency:'COP':'symbol-narrow':'1.0-0' }}
              </div>
              @if (tk.monto_recibido) {
                <div>Recibido: {{ Number(tk.monto_recibido) | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
                <div>Cambio: {{ Math.max(0, Number(tk.monto_recibido) - Number(tk.total_factura)) | currency:'COP':'symbol-narrow':'1.0-0' }}</div>
              }
            </div>
            <div class="text-center text-[10px] mt-3 pt-2 border-t border-dashed border-slate-400">
              ¡Gracias por su compra! • ERP PACYOLO
            </div>
          </div>
        </div>
      </div>
    }

    <app-tercero-lookup-modal
      [(visible)]="modalClienteVisible"
      [terceros]="terceros()"
      titulo="Seleccionar Cliente POS"
      (seleccionado)="alSeleccionarCliente($event)"
    />

    <app-gasto-express-modal
      [(visible)]="modalGastoExpress"
      [articulos]="articulos()"
      [bodegas]="bodegas()"
      [terceros]="terceros()"
      [cuentasPuc]="cuentasPuc()"
      (registrado)="onGastoExpressRegistrado()"
    />
  `,
})
export class PosCajaRapidaComponent implements OnInit {
  @ViewChild('scanInput') scanInput?: ElementRef<HTMLInputElement>;

  readonly articulos = input<any[]>([]);
  readonly bodegas = input<any[]>([]);
  readonly terceros = input<TerceroItem[]>([]);
  readonly cajasMayores = input<any[]>([]);
  readonly turnosAbiertos = input<any[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);
  readonly listasPrecios = input<any[]>([]);
  readonly ventaEmitida = output<FacturaVentaItem>();
  readonly catalogoActualizado = output<void>();

  private readonly ventasService = inject(VentasService);
  private readonly invService = inject(InventariosService);
  public readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  readonly Math = Math;

  codigoScan = '';
  clienteId = signal('');
  cajaMayorId = '';
  turnoCajaId = '';
  bodegaId = '';
  listaPrecioId = '';
  medioPagoSimple = 'EFECTIVO';
  efectivoRecibido = 0;
  propina = 0;
  retefuente = 0;
  reteica = 0;
  reteiva = 0;

  readonly filtroTipoPos = signal<string>('TODOS');
  readonly filtroCategoriaPos = signal<string>('');
  readonly carrito = signal<LineaPos[]>([]);
  readonly cuentasEspera = signal<any[]>([]);
  readonly cuentaEsperaActivaId = signal<string | null>(null);
  readonly resumenFiado = signal<any | null>(null);
  readonly guardando = signal(false);
  readonly modoPagoMixto = signal(false);
  readonly modalClienteVisible = signal(false);
  readonly modalEsperaVisible = signal(false);
  readonly modalClienteRapido = signal(false);
  readonly modalAbonoVisible = signal(false);
  readonly modalGastoExpress = signal(false);
  readonly mostrarPreCuentaModal = signal(false);
  readonly ticketImprimir = signal<FacturaVentaItem | null>(null);

  pagosMixtos: Array<{ medio: string; monto: number; cuenta_id: string }> = [];
  esperaForm = { etiqueta: '', canal: 'MOSTRADOR', observaciones: '' };
  clienteRapidoForm = {
    tipo_identificacion: 'CC',
    numero_identificacion: '',
    nombre_completo: '',
    telefono: '',
    cupo_credito: 0,
  };
  abonoForm = { cxc_id: '', monto: 0, metodo: 'EFECTIVO', cuenta_banco_id: '' };

  ngOnInit(): void {
    this.cargarCuentasEspera();
  }

  @HostListener('window:keydown', ['$event'])
  manejarAtajosTeclado(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();
      this.scanInput?.nativeElement?.focus();
      this.scanInput?.nativeElement?.select();
    } else if (event.key === 'F4') {
      event.preventDefault();
      this.modalClienteVisible.set(true);
    } else if (event.key === 'F8' && this.carrito().length > 0) {
      event.preventDefault();
      this.abrirModalEspera();
    } else if (event.key === 'F9' && this.carrito().length > 0) {
      event.preventDefault();
      this.modoPagoMixto.set(false);
      this.medioPagoSimple = 'EFECTIVO';
      this.efectivoRecibido = this.totalCobrar();
    } else if (event.key === 'F10' && this.carrito().length > 0 && !this.guardando()) {
      event.preventDefault();
      this.cobrarYEmitirPos();
    } else if (event.key === 'Escape') {
      this.modalClienteVisible.set(false);
      this.modalEsperaVisible.set(false);
      this.modalClienteRapido.set(false);
      this.modalAbonoVisible.set(false);
      this.mostrarPreCuentaModal.set(false);
      this.ticketImprimir.set(null);
    }
  }

  readonly categoriasDisponibles = computed(() => {
    const set = new Set<string>();
    for (const a of this.articulos() || []) {
      if (a.categoria?.nombre) set.add(a.categoria.nombre);
    }
    return Array.from(set).sort();
  });

  readonly articulosFiltrados = computed(() => {
    const q = this.codigoScan.toLowerCase().trim();
    const tipo = this.filtroTipoPos();
    const cat = this.filtroCategoriaPos();
    return (this.articulos() || [])
      .filter((a) => a.activo !== false)
      .filter((a) => {
        if (tipo === 'INVENTARIABLE') return a.tipo_articulo === 'INVENTARIABLE' && !a.es_combo;
        if (tipo === 'SERVICIO') return a.tipo_articulo === 'SERVICIO';
        if (tipo === 'COMBO') return Boolean(a.es_combo);
        return true;
      })
      .filter((a) => !cat || a.categoria?.nombre === cat)
      .filter(
        (a) =>
          !q ||
          (a.codigo && a.codigo.toLowerCase().includes(q)) ||
          (a.codigo_barras && a.codigo_barras.toLowerCase().includes(q)) ||
          (a.nombre && a.nombre.toLowerCase().includes(q)) ||
          (a.presentaciones || []).some((p: any) => p.codigo_barras && p.codigo_barras.toLowerCase().includes(q)),
      )
      .slice(0, 36);
  });

  readonly cuentasCajaBanco = computed(() =>
    (this.cuentasPuc() || []).filter((c) => c.codigo.startsWith('1105') || c.codigo.startsWith('1110')),
  );

  readonly clienteEfectivo = computed(() => {
    const id = this.clienteId();
    const lista = this.terceros() || [];
    if (id) return lista.find((t) => t.id === id) || null;
    return (
      lista.find((t) => t.numero_identificacion === '222222222222') ||
      lista.find((t) => (t.tipo_tercero || '').includes('CLIENTE')) ||
      lista[0] ||
      null
    );
  });

  readonly clienteNombre = computed(() => {
    const c = this.clienteEfectivo();
    return c ? `${c.numero_identificacion} - ${c.razon_social || c.nombre_completo}` : 'Consumidor Final';
  });

  readonly subtotalNeto = computed(() =>
    this.carrito().reduce((s, l) => {
      const sub = Number(l.cantidad) * Number(l.precio_unitario);
      const desc = (sub * Number(l.porcentaje_descuento || 0)) / 100;
      return s + (sub - desc);
    }, 0),
  );
  readonly totalIva = computed(() =>
    this.carrito().reduce((s, l) => {
      const sub = Number(l.cantidad) * Number(l.precio_unitario) * (1 - Number(l.porcentaje_descuento || 0) / 100);
      return s + (sub * Number(l.tarifa_iva || 0)) / 100;
    }, 0),
  );
  readonly totalInc = computed(() =>
    this.carrito().reduce((s, l) => {
      const sub = Number(l.cantidad) * Number(l.precio_unitario) * (1 - Number(l.porcentaje_descuento || 0) / 100);
      return s + (sub * Number(l.tarifa_inc || 0)) / 100;
    }, 0),
  );
  readonly totalCobrar = computed(() =>
    Math.max(
      0,
      Number(
        (
          this.subtotalNeto() +
          this.totalIva() +
          this.totalInc() +
          Number(this.propina || 0) -
          this.retefuente -
          this.reteica -
          this.reteiva
        ).toFixed(2),
      ),
    ),
  );
  readonly cambioVueltas = computed(() =>
    this.efectivoRecibido > 0 ? Number((this.efectivoRecibido - this.totalCobrar()).toFixed(2)) : 0,
  );
  readonly restantePagoMixto = computed(() => {
    const sum = this.pagosMixtos.reduce((s, p) => s + Number(p.monto || 0), 0);
    return Number((this.totalCobrar() - sum).toFixed(2));
  });

  cargarCuentasEspera(): void {
    this.ventasService.listarCuentasEspera().subscribe({
      next: (lista) => this.cuentasEspera.set(lista || []),
      error: () => this.cuentasEspera.set([]),
    });
  }

  cargarResumenFiadoCliente(clienteId: string): void {
    if (!clienteId) {
      this.resumenFiado.set(null);
      return;
    }
    this.ventasService.obtenerResumenFiadoCliente(clienteId).subscribe({
      next: (res) => this.resumenFiado.set(res),
      error: () => this.resumenFiado.set(null),
    });
  }

  alCambiarCaja(): void {
    const abierto = (this.turnosAbiertos() || []).find((t) => t.caja_mayor_id === this.cajaMayorId && t.estado === 'ABIERTO');
    this.turnoCajaId = abierto?.id || '';
  }

  alSeleccionarCliente(t: any): void {
    this.clienteId.set(t.id);
    if (t.lista_precio_id) {
      this.listaPrecioId = t.lista_precio_id;
      this.recotizarCarrito();
    }
    this.cargarResumenFiadoCliente(t.id);
  }

  recotizarCarrito(): void {
    if (!this.listaPrecioId) return;
    const actual = [...this.carrito()];
    actual.forEach((l, idx) => {
      if (l.presentacion_id) return;
      this.invService.cotizarPrecioLista(this.listaPrecioId, l.articulo_id, Number(l.cantidad || 1)).subscribe({
        next: (r) => {
          if (r?.precio_unitario !== undefined) {
            const copia = [...this.carrito()];
            if (copia[idx]) {
              copia[idx] = { ...copia[idx], precio_unitario: Number(r.precio_unitario) };
              this.carrito.set(copia);
            }
          }
        },
        error: () => null,
      });
    });
  }

  escanearAgregar(): void {
    const q = this.codigoScan.trim().toLowerCase();
    if (!q) return;

    // 1. Buscar coincidencia exacta en código de barras de alguna presentación (ej. Paca x12)
    for (const a of this.articulos() || []) {
      const presMatch = (a.presentaciones || []).find(
        (p: any) => p.codigo_barras && p.codigo_barras.toLowerCase() === q,
      );
      if (presMatch) {
        this.agregarArticuloAlCarrito(a, presMatch);
        this.codigoScan = '';
        return;
      }
    }

    const exacto = (this.articulos() || []).find(
      (a) =>
        (a.codigo_barras && a.codigo_barras.toLowerCase() === q) ||
        (a.codigo && a.codigo.toLowerCase() === q),
    );
    const art = exacto || this.articulosFiltrados()[0];
    if (!art) {
      this.notif.warning(`No se encontró ningún artículo para '${this.codigoScan}'.`);
      return;
    }
    this.agregarArticuloAlCarrito(art);
    this.codigoScan = '';
  }

  agregarArticuloAlCarrito(art: any, presentacion?: any): void {
    const list = [...this.carrito()];
    const presId = presentacion?.id || '';
    const idx = list.findIndex((l) => l.articulo_id === art.id && (l.presentacion_id || '') === presId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], cantidad: Number(list[idx].cantidad) + 1 };
    } else {
      list.push({
        articulo_id: art.id,
        codigo: art.codigo,
        codigo_barras: art.codigo_barras,
        nombre: art.nombre,
        tipo_articulo: art.tipo_articulo,
        permite_fraccion: art.permite_fraccion !== false,
        es_combo: Boolean(art.es_combo),
        presentaciones: art.presentaciones || [],
        presentacion_id: presId || undefined,
        presentacion_nombre: presentacion?.nombre || undefined,
        factor_conversion: Number(presentacion?.factor_conversion || 1),
        cantidad: 1,
        precio_base: Number(art.precio_venta_sugerido || 0),
        precio_unitario: presentacion ? Number(presentacion.precio_venta || 0) : Number(art.precio_venta_sugerido || 0),
        porcentaje_descuento: 0,
        tarifa_iva: Number(art.tarifa_iva ?? 19),
        tarifa_inc: Number(art.tarifa_inc ?? 0),
        stock_disponible: Number(art.stock_actual || 0),
        nota_linea: '',
      });
      this.carrito.set(list);
      if (this.listaPrecioId && !presentacion) this.recotizarCarrito();
      return;
    }
    this.carrito.set(list);
  }

  cambiarPresentacionLinea(idx: number, presId: string): void {
    const list = [...this.carrito()];
    const lin = list[idx];
    if (!lin) return;
    if (!presId) {
      list[idx] = {
        ...lin,
        presentacion_id: undefined,
        presentacion_nombre: undefined,
        factor_conversion: 1,
        precio_unitario: lin.precio_base,
      };
    } else {
      const pres = (lin.presentaciones || []).find((p: any) => p.id === presId);
      if (pres) {
        list[idx] = {
          ...lin,
          presentacion_id: pres.id,
          presentacion_nombre: pres.nombre,
          factor_conversion: Number(pres.factor_conversion || 1),
          precio_unitario: Number(pres.precio_venta || lin.precio_base),
        };
      }
    }
    this.carrito.set(list);
  }

  cambiarCantidad(idx: number, delta: number): void {
    const list = [...this.carrito()];
    const nueva = Number((Number(list[idx].cantidad) + delta).toFixed(4));
    if (nueva <= 0) list.splice(idx, 1);
    else list[idx] = { ...list[idx], cantidad: nueva };
    this.carrito.set(list);
  }

  sumarFraccion(idx: number, fraccion: number): void {
    this.cambiarCantidad(idx, fraccion);
  }

  quitarLinea(idx: number): void {
    const list = [...this.carrito()];
    list.splice(idx, 1);
    this.carrito.set(list);
  }

  totalLinea(l: LineaPos): number {
    const net = Number(l.cantidad) * Number(l.precio_unitario) * (1 - Number(l.porcentaje_descuento || 0) / 100);
    return net * (1 + (Number(l.tarifa_iva || 0) + Number(l.tarifa_inc || 0)) / 100);
  }

  aplicarPropina10(): void {
    this.propina = Math.round(this.subtotalNeto() * 0.1);
  }

  activarPagoMixto(): void {
    this.modoPagoMixto.set(true);
    if (this.pagosMixtos.length === 0) {
      this.pagosMixtos = [{ medio: 'EFECTIVO', monto: this.totalCobrar(), cuenta_id: '' }];
    }
  }

  agregarPagoMixto(): void {
    const rest = Math.max(0, this.restantePagoMixto());
    this.pagosMixtos.push({ medio: 'TRANSFERENCIA', monto: rest, cuenta_id: '' });
  }

  abrirModalEspera(): void {
    this.esperaForm = {
      etiqueta: `Pedido #${this.cuentasEspera().length + 1}`,
      canal: 'MOSTRADOR',
      observaciones: '',
    };
    this.modalEsperaVisible.set(true);
  }

  confirmarGuardarEspera(): void {
    if (!this.esperaForm.etiqueta.trim()) {
      this.notif.warning('Indica un nombre de mesa, silla o cliente en espera.');
      return;
    }
    this.ventasService
      .guardarCuentaEspera({
        ...(this.cuentaEsperaActivaId() ? { id: this.cuentaEsperaActivaId() } : {}),
        etiqueta: this.esperaForm.etiqueta.trim(),
        canal: this.esperaForm.canal,
        cliente_id: this.clienteId() || undefined,
        bodega_id: this.bodegaId || undefined,
        caja_mayor_id: this.cajaMayorId || undefined,
        propina: Number(this.propina || 0),
        lineas: this.carrito(),
        observaciones: this.esperaForm.observaciones?.trim() || undefined,
        total_estimado: this.totalCobrar(),
      })
      .subscribe({
        next: (saved) => {
          this.modalEsperaVisible.set(false);
          this.carrito.set([]);
          this.propina = 0;
          this.cuentaEsperaActivaId.set(null);
          this.cargarCuentasEspera();
          this.notif.success(`Cuenta '${saved.etiqueta}' guardada en espera.`);
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error al guardar cuenta en espera'),
      });
  }

  retomarCuentaEspera(ce: any): void {
    this.carrito.set(Array.isArray(ce.lineas) ? ce.lineas : []);
    this.cuentaEsperaActivaId.set(ce.id);
    if (ce.cliente_id) {
      this.clienteId.set(ce.cliente_id);
      this.cargarResumenFiadoCliente(ce.cliente_id);
    }
    if (ce.bodega_id) this.bodegaId = ce.bodega_id;
    if (ce.caja_mayor_id) this.cajaMayorId = ce.caja_mayor_id;
    this.propina = Number(ce.propina || 0);
    this.esperaForm.etiqueta = ce.etiqueta;
    this.notif.info(`Retomada cuenta '${ce.etiqueta}'.`);
  }

  descartarCuentaEspera(ce: any): void {
    this.ventasService.cancelarCuentaEspera(ce.id).subscribe({
      next: () => {
        if (this.cuentaEsperaActivaId() === ce.id) this.cuentaEsperaActivaId.set(null);
        this.cargarCuentasEspera();
      },
      error: () => null,
    });
  }

  guardarClienteRapido(): void {
    const emp = this.authService.empresaActiva();
    if (!emp || !this.clienteRapidoForm.numero_identificacion.trim() || !this.clienteRapidoForm.nombre_completo.trim()) {
      this.notif.warning('Documento y nombre son obligatorios.');
      return;
    }
    const cupo = Number(this.clienteRapidoForm.cupo_credito || 0);
    this.http
      .post<any>(`${environment.apiUrl}/terceros`, {
        empresa_id: emp.empresa_id,
        tipo_persona: this.clienteRapidoForm.tipo_identificacion === 'NIT' ? 'JURIDICA' : 'NATURAL',
        tipo_identificacion: this.clienteRapidoForm.tipo_identificacion,
        numero_identificacion: this.clienteRapidoForm.numero_identificacion.trim(),
        nombre_completo: this.clienteRapidoForm.nombre_completo.trim(),
        telefono: this.clienteRapidoForm.telefono?.trim() || undefined,
        regimen_iva: 'NO_RESPONSABLE_IVA',
        es_cliente: true,
        aplica_cupo_credito: cupo > 0,
        cupo_credito: cupo,
      })
      .subscribe({
        next: (creado) => {
          this.modalClienteRapido.set(false);
          this.clienteId.set(creado.id);
          this.cargarResumenFiadoCliente(creado.id);
          this.clienteRapidoForm = {
            tipo_identificacion: 'CC',
            numero_identificacion: '',
            nombre_completo: '',
            telefono: '',
            cupo_credito: 0,
          };
          this.notif.success(`Cliente '${creado.nombre_completo}' creado y seleccionado.`);
          this.catalogoActualizado.emit();
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error al crear cliente'),
      });
  }

  abrirModalAbonoFiado(): void {
    const rf = this.resumenFiado();
    const primera = rf?.facturas_pendientes?.[0];
    this.abonoForm = {
      cxc_id: primera?.id || '',
      monto: Number(primera?.saldo_pendiente || 0),
      metodo: 'EFECTIVO',
      cuenta_banco_id: this.cuentasCajaBanco()[0]?.id || '',
    };
    this.modalAbonoVisible.set(true);
  }

  alCambiarFacturaAbono(cxcId: string): void {
    const fac = (this.resumenFiado()?.facturas_pendientes || []).find((f: any) => f.id === cxcId);
    if (fac) this.abonoForm.monto = Number(fac.saldo_pendiente || 0);
  }

  confirmarAbonoFiado(): void {
    if (!this.abonoForm.cxc_id || !this.abonoForm.cuenta_banco_id || Number(this.abonoForm.monto) <= 0) {
      this.notif.warning('Selecciona factura, cuenta de caja/banco y monto positivo.');
      return;
    }
    this.http
      .post<any>(`${environment.apiUrl}/cxc/recaudos`, {
        cuenta_por_cobrar_id: this.abonoForm.cxc_id,
        cuenta_banco_id: this.abonoForm.cuenta_banco_id,
        monto_recaudo: Number(this.abonoForm.monto),
        fecha_recaudo: new Date().toISOString().slice(0, 10),
        metodo_recaudo: this.abonoForm.metodo,
        glosa: `Abono fiado en POS caja rápida`,
      })
      .subscribe({
        next: (rc) => {
          this.modalAbonoVisible.set(false);
          this.notif.success(`Abono registrado con Recibo ${rc?.numero_recibo || 'RC'}.`);
          if (this.clienteId()) this.cargarResumenFiadoCliente(this.clienteId());
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error al registrar abono'),
      });
  }

  sugerirRetenciones(): void {
    const emp = this.authService.empresaActiva();
    const cli = this.clienteEfectivo();
    if (!emp || this.subtotalNeto() <= 0) return;
    this.http
      .post<any>(`${environment.apiUrl}/impuestos/calcular`, {
        empresa_id: emp.empresa_id,
        tipo_operacion: 'VENTA_INGRESO',
        subtotal: Number(this.subtotalNeto().toFixed(2)),
        tercero_id: cli?.id,
        anio_fiscal: new Date().getFullYear(),
        iva_operacion: Number(this.totalIva().toFixed(2)),
        reglas: [
          { regla_id_o_codigo: 'RETE_VENTAS_2.5' },
          { regla_id_o_codigo: 'RETE_SERVICIOS_4' },
        ],
      })
      .subscribe({
        next: (r) => {
          this.retefuente = Number(r?.total_retenciones || 0);
          this.notif.info(`Retención sugerida por Motor DIAN: $${this.retefuente.toLocaleString('es-CO')}`);
        },
        error: () => this.notif.info('Sin retenciones aplicables al monto/tercero actual.'),
      });
  }

  cobrarYEmitirPos(): void {
    const cli = this.clienteEfectivo();
    if (!cli) {
      this.notif.warning('Selecciona un cliente para emitir el tiquete.');
      return;
    }
    const cajaObj = (this.cajasMayores() || []).find((c) => c.id === this.cajaMayorId);
    const bodId = this.bodegaId || cajaObj?.bodega_id || this.bodegas()[0]?.id;
    const hoy = new Date().toISOString().slice(0, 10);

    const payload: any = {
      cliente_id: cli.id,
      tipo_documento: 'TIQUETE_POS',
      fecha_emision: hoy,
      fecha_vencimiento: hoy,
      condicion_pago: this.medioPagoSimple === 'CREDITO' && !this.modoPagoMixto() ? 'CREDITO' : 'CONTADO',
      medio_pago: this.modoPagoMixto() ? 'MIXTO' : this.medioPagoSimple,
      ...(this.listaPrecioId ? { lista_precio_id: this.listaPrecioId } : {}),
      propina: Number(this.propina || 0),
      retefuente: Number(this.retefuente || 0),
      reteica: Number(this.reteica || 0),
      reteiva: Number(this.reteiva || 0),
      lineas: this.carrito().map((l) => ({
        articulo_id: l.articulo_id,
        bodega_id: bodId || undefined,
        cantidad: Number(l.cantidad),
        precio_unitario: Number(l.precio_unitario),
        porcentaje_descuento: Number(l.porcentaje_descuento || 0),
        tarifa_iva: Number(l.tarifa_iva || 0),
        tarifa_inc: Number(l.tarifa_inc || 0),
        ...(l.presentacion_id ? { presentacion_id: l.presentacion_id } : {}),
        ...(l.nota_linea?.trim() ? { nota_linea: l.nota_linea.trim() } : {}),
      })),
    };

    if (this.cuentaEsperaActivaId()) payload.cuenta_espera_id = this.cuentaEsperaActivaId();
    if (this.cajaMayorId) payload.caja_mayor_id = this.cajaMayorId;
    if (this.turnoCajaId) payload.turno_caja_id = this.turnoCajaId;
    if (cajaObj?.cuenta_puc_id && !this.modoPagoMixto() && this.medioPagoSimple === 'EFECTIVO') {
      payload.cuenta_recaudo_id = cajaObj.cuenta_puc_id;
    }
    if (this.efectivoRecibido > 0 && !this.modoPagoMixto()) {
      payload.monto_recibido = Number(this.efectivoRecibido);
    }
    if (this.modoPagoMixto()) {
      payload.pagos_mixtos = this.pagosMixtos.map((p) => ({
        medio: p.medio,
        monto: Number(p.monto),
        cuenta_id: p.cuenta_id || undefined,
      }));
    }

    this.guardando.set(true);
    this.ventasService.emitirFactura(payload).subscribe({
      next: (fac) => {
        this.guardando.set(false);
        this.carrito.set([]);
        this.efectivoRecibido = 0;
        this.propina = 0;
        this.retefuente = 0;
        this.pagosMixtos = [];
        this.modoPagoMixto.set(false);
        this.cuentaEsperaActivaId.set(null);
        this.cargarCuentasEspera();
        if (this.clienteId()) this.cargarResumenFiadoCliente(this.clienteId());
        this.notif.success(`Tiquete ${fac.consecutivo} emitido y contabilizado.`);
        this.ticketImprimir.set(fac);
        this.ventaEmitida.emit(fac);
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err?.error?.message || 'No fue posible emitir el tiquete POS.');
      },
    });
  }

  onGastoExpressRegistrado(): void {
    this.catalogoActualizado.emit();
  }

  imprimirPreCuenta(): void {
    imprimirElementoAislado('precuenta-pos-80mm', 'Pre-Cuenta POS');
  }

  imprimirTicket80mm(tk: FacturaVentaItem): void {
    imprimirElementoAislado('tiquete-pos-80mm', `Tiquete ${tk.consecutivo}`);
  }
}
