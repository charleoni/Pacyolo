import { Component, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { VentasService, FacturaVentaItem } from '../../../core/services/ventas.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';

interface LineaPos {
  articulo_id: string;
  codigo: string;
  codigo_barras?: string;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  porcentaje_descuento: number;
  tarifa_iva: number;
  tarifa_inc: number;
  stock_disponible: number;
}

@Component({
  selector: 'app-pos-caja-rapida',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent],
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
      <!-- IZQUIERDA: ESCÁNER + CATÁLOGO RÁPIDO (5 cols) -->
      <div class="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
        <div>
          <label class="block font-bold text-indigo-300 uppercase tracking-wider text-[11px] mb-1.5">
            ⚡ Escáner Código de Barras / SKU (Presiona Enter)
          </label>
          <input
            type="text"
            [(ngModel)]="codigoScan"
            (keydown.enter)="escanearAgregar()"
            placeholder="Escanea código de barras, SKU o escribe nombre..."
            autofocus
            class="w-full bg-slate-950 border border-indigo-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400 font-mono"
          />
        </div>

        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>Catálogo Rápido ({{ articulosFiltrados().length }} coincidencias)</span>
          @if (codigoScan) {
            <button type="button" (click)="codigoScan = ''" class="text-indigo-400 hover:underline cursor-pointer">Limpiar</button>
          }
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[470px] overflow-y-auto pr-1">
          @for (art of articulosFiltrados(); track art.id) {
            <button
              type="button"
              (click)="agregarArticuloAlCarrito(art)"
              class="text-left p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-emerald-500/60 hover:bg-slate-800/70 transition cursor-pointer flex flex-col justify-between gap-1.5"
            >
              <div>
                <div class="font-mono text-[10px] text-indigo-400 truncate">{{ art.codigo }}</div>
                <div class="font-semibold text-white line-clamp-2 leading-tight mt-0.5">{{ art.nombre }}</div>
              </div>
              <div class="flex items-center justify-between pt-1 border-t border-slate-800/80">
                <span class="font-mono font-bold text-emerald-400">
                  {{ Number(art.precio_venta_sugerido || 0) | currency:'COP':'symbol-narrow':'1.0-0' }}
                </span>
                <span class="text-[10px] font-mono text-slate-400">
                  {{ art.tipo_articulo === 'SERVICIO' ? 'SRV' : ('Stk:' + (art.stock_actual || 0)) }}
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

      <!-- DERECHA: CARRITO, CAJA/TURNO, PAGOS MIXTOS Y VUELTAS (7 cols) -->
      <div class="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4 flex flex-col justify-between">
        <div class="space-y-4">
          <!-- Cabecera Cliente + Caja + Bodega -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <div>
              <label class="block text-[11px] text-slate-400 mb-1">Cliente POS *</label>
              <button
                type="button"
                (click)="modalClienteVisible.set(true)"
                class="w-full text-left bg-slate-900 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2 text-white truncate cursor-pointer"
              >
                🔍 {{ clienteNombre() }}
              </button>
            </div>
            <div>
              <label class="block text-[11px] text-slate-400 mb-1">Caja Mayor / Turno POS</label>
              <select [(ngModel)]="cajaMayorId" (ngModelChange)="alCambiarCaja()" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                <option value="">-- Caja General por defecto --</option>
                @for (cm of cajasMayores(); track cm.id) {
                  <option [value]="cm.id">{{ cm.codigo }} - {{ cm.nombre }}</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-[11px] text-slate-400 mb-1">Bodega Despacho</label>
              <select [(ngModel)]="bodegaId" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                @for (b of bodegas(); track b.id) {
                  <option [value]="b.id">{{ b.codigo }} - {{ b.nombre }}</option>
                }
              </select>
            </div>
          </div>

          <!-- Carrito POS -->
          <div class="border border-slate-800 rounded-xl overflow-x-auto max-h-[250px] overflow-y-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] sticky top-0">
                <tr>
                  <th class="p-2.5">Producto</th>
                  <th class="p-2.5 text-center w-24">Cant.</th>
                  <th class="p-2.5 text-right w-28">Precio</th>
                  <th class="p-2.5 text-center w-16">% Desc</th>
                  <th class="p-2.5 text-right">Subtotal c/IVA</th>
                  <th class="p-2.5 w-8"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (l of carrito(); track l.articulo_id; let i = $index) {
                  <tr>
                    <td class="p-2.5">
                      <div class="font-semibold text-white">{{ l.nombre }}</div>
                      <div class="text-[10px] text-slate-400 font-mono">{{ l.codigo }} | IVA {{ l.tarifa_iva }}%</div>
                    </td>
                    <td class="p-2.5 text-center">
                      <div class="inline-flex items-center gap-1">
                        <button type="button" (click)="cambiarCantidad(i, -1)" class="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">-</button>
                        <input type="number" min="0.01" [(ngModel)]="l.cantidad" (ngModelChange)="carrito.set([...carrito()])" class="w-12 bg-slate-950 border border-slate-700 rounded text-center text-white font-mono py-0.5" />
                        <button type="button" (click)="cambiarCantidad(i, 1)" class="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">+</button>
                      </div>
                    </td>
                    <td class="p-2.5">
                      <input type="number" min="0" [(ngModel)]="l.precio_unitario" (ngModelChange)="carrito.set([...carrito()])" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-right font-mono text-white" />
                    </td>
                    <td class="p-2.5">
                      <input type="number" min="0" max="100" [(ngModel)]="l.porcentaje_descuento" (ngModelChange)="carrito.set([...carrito()])" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-center font-mono text-amber-300" />
                    </td>
                    <td class="p-2.5 text-right font-mono font-bold text-emerald-400">
                      {{ totalLinea(l) | currency:'COP':'symbol-narrow':'1.0-0' }}
                    </td>
                    <td class="p-2.5 text-center">
                      <button type="button" (click)="quitarLinea(i)" class="text-rose-400 hover:text-rose-300 cursor-pointer">✕</button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="p-6 text-center text-slate-500">
                      Carrito vacío. Escanea un producto o haz clic en el catálogo de la izquierda.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Medios de Pago & Calculadora de Vueltas -->
          <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="modoPagoMixto.set(false)"
                  [class]="!modoPagoMixto() ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'"
                  class="px-3 py-1 rounded-lg font-bold cursor-pointer"
                >
                  Pago Simple
                </button>
                <button
                  type="button"
                  (click)="activarPagoMixto()"
                  [class]="modoPagoMixto() ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'"
                  class="px-3 py-1 rounded-lg font-bold cursor-pointer"
                >
                  💳 Pago Mixto (Dividir)
                </button>
              </div>
              <button
                type="button"
                (click)="sugerirRetenciones()"
                [disabled]="subtotalNeto() <= 0"
                class="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 disabled:opacity-40 text-cyan-300 font-bold cursor-pointer"
              >
                🧮 Sugerir Retenciones DIAN
              </button>
            </div>

            @if (!modoPagoMixto()) {
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">Medio de Pago</label>
                  <select [(ngModel)]="medioPagoSimple" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                    <option value="EFECTIVO">💵 Efectivo</option>
                    <option value="TRANSFERENCIA">📲 Transferencia / QR</option>
                    <option value="TARJETA">💳 Tarjeta Datáfono</option>
                    <option value="CREDITO">📅 Crédito CxC</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">Efectivo Recibido (Vueltas)</label>
                  <input
                    type="number"
                    min="0"
                    [(ngModel)]="efectivoRecibido"
                    [disabled]="medioPagoSimple !== 'EFECTIVO'"
                    placeholder="Monto entregado..."
                    class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-right font-mono text-emerald-300 disabled:opacity-40"
                  />
                </div>
                <div class="flex flex-col justify-end bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-right">
                  <span class="text-[10px] text-slate-400 uppercase">Cambio / Vueltas</span>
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
                      <option value="CREDITO">Crédito CxC</option>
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
                  + Agregar otro medio (Restante: {{ restantePagoMixto() | currency:'COP':'symbol-narrow':'1.0-0' }})
                </button>
              </div>
            }
          </div>
        </div>

        <!-- Resumen & Emitir -->
        <div class="border-t border-slate-800 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-0.5">
            <div class="text-slate-400">
              Subtotal Neto: <span class="font-mono text-white">{{ subtotalNeto() | currency:'COP':'symbol-narrow':'1.0-0' }}</span> |
              IVA/INC: <span class="font-mono text-amber-300">{{ (totalIva() + totalInc()) | currency:'COP':'symbol-narrow':'1.0-0' }}</span> |
              Retefuente: <span class="font-mono text-rose-300">{{ retefuente | currency:'COP':'symbol-narrow':'1.0-0' }}</span>
            </div>
            <div class="text-xl font-black text-emerald-400 font-mono">
              TOTAL POS: {{ totalCobrar() | currency:'COP':'symbol-narrow':'1.0-0' }}
            </div>
          </div>

          <button
            type="button"
            (click)="cobrarYEmitirPos()"
            [disabled]="guardando() || carrito().length === 0"
            class="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm shadow-lg shadow-emerald-600/30 cursor-pointer"
          >
            {{ guardando() ? 'Contabilizando...' : '⚡ Cobrar & Emitir Tiquete POS' }}
          </button>
        </div>
      </div>
    </div>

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
                  <div class="font-semibold truncate">{{ lin.articulo?.nombre }}</div>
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
  `,
})
export class PosCajaRapidaComponent {
  readonly articulos = input<any[]>([]);
  readonly bodegas = input<any[]>([]);
  readonly terceros = input<TerceroItem[]>([]);
  readonly cajasMayores = input<any[]>([]);
  readonly turnosAbiertos = input<any[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);
  readonly ventaEmitida = output<FacturaVentaItem>();

  private readonly ventasService = inject(VentasService);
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
  medioPagoSimple = 'EFECTIVO';
  efectivoRecibido = 0;
  retefuente = 0;
  reteica = 0;
  reteiva = 0;

  readonly carrito = signal<LineaPos[]>([]);
  readonly guardando = signal(false);
  readonly modoPagoMixto = signal(false);
  readonly modalClienteVisible = signal(false);
  readonly ticketImprimir = signal<FacturaVentaItem | null>(null);

  pagosMixtos: Array<{ medio: string; monto: number; cuenta_id: string }> = [];

  readonly articulosFiltrados = computed(() => {
    const q = this.codigoScan.toLowerCase().trim();
    return (this.articulos() || [])
      .filter((a) => a.activo !== false)
      .filter(
        (a) =>
          !q ||
          (a.codigo && a.codigo.toLowerCase().includes(q)) ||
          (a.codigo_barras && a.codigo_barras.toLowerCase().includes(q)) ||
          (a.nombre && a.nombre.toLowerCase().includes(q)),
      )
      .slice(0, 30);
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
    Math.max(0, Number((this.subtotalNeto() + this.totalIva() + this.totalInc() - this.retefuente - this.reteica - this.reteiva).toFixed(2))),
  );
  readonly cambioVueltas = computed(() =>
    this.efectivoRecibido > 0 ? Number((this.efectivoRecibido - this.totalCobrar()).toFixed(2)) : 0,
  );
  readonly restantePagoMixto = computed(() => {
    const sum = this.pagosMixtos.reduce((s, p) => s + Number(p.monto || 0), 0);
    return Number((this.totalCobrar() - sum).toFixed(2));
  });

  alCambiarCaja(): void {
    const abierto = (this.turnosAbiertos() || []).find((t) => t.caja_mayor_id === this.cajaMayorId && t.estado === 'ABIERTO');
    this.turnoCajaId = abierto?.id || '';
  }

  alSeleccionarCliente(t: TerceroItem): void {
    this.clienteId.set(t.id);
  }

  escanearAgregar(): void {
    const q = this.codigoScan.trim().toLowerCase();
    if (!q) return;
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

  agregarArticuloAlCarrito(art: any): void {
    const list = [...this.carrito()];
    const idx = list.findIndex((l) => l.articulo_id === art.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], cantidad: Number(list[idx].cantidad) + 1 };
    } else {
      list.push({
        articulo_id: art.id,
        codigo: art.codigo,
        codigo_barras: art.codigo_barras,
        nombre: art.nombre,
        cantidad: 1,
        precio_unitario: Number(art.precio_venta_sugerido || 0),
        porcentaje_descuento: 0,
        tarifa_iva: Number(art.tarifa_iva ?? 19),
        tarifa_inc: Number(art.tarifa_inc ?? 0),
        stock_disponible: Number(art.stock_actual || 0),
      });
    }
    this.carrito.set(list);
  }

  cambiarCantidad(idx: number, delta: number): void {
    const list = [...this.carrito()];
    const nueva = Number(list[idx].cantidad) + delta;
    if (nueva <= 0) list.splice(idx, 1);
    else list[idx] = { ...list[idx], cantidad: nueva };
    this.carrito.set(list);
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
      })),
    };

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
        this.retefuente = 0;
        this.pagosMixtos = [];
        this.modoPagoMixto.set(false);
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

  imprimirTicket80mm(tk: FacturaVentaItem): void {
    imprimirElementoAislado('tiquete-pos-80mm', `Tiquete ${tk.consecutivo}`);
  }
}
