import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-gasto-express-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent, PucLookupModalComponent],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-4 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>💸</span>
                <span>Compra / Gasto Express de Mostrador</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                Paga insumos de panadería, domicilios, hielo o mercancía de contado con Comprobante EGR y Kardex automático.
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          @if (reciboImprimir(); as rec) {
            <div class="space-y-3">
              <div class="flex justify-between items-center print:hidden">
                <span class="text-emerald-400 font-bold">✓ Registrado {{ rec.numero_documento }} (Asiento {{ rec.numero_comprobante }})</span>
                <div class="flex gap-2">
                  <button type="button" (click)="imprimirComprobante()" class="px-3 py-1.5 bg-indigo-600 text-white rounded-lg font-bold cursor-pointer">
                    🖨️ Imprimir Recibo
                  </button>
                  <button type="button" (click)="reciboImprimir.set(null); visible.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-200 rounded-lg cursor-pointer">
                    Cerrar
                  </button>
                </div>
              </div>
              <div id="recibo-gasto-express" class="bg-white text-slate-950 p-5 rounded-xl font-mono text-xs space-y-2">
                <div class="text-center border-b border-slate-300 pb-2">
                  <div class="font-bold text-sm uppercase">{{ authService.empresaActiva()?.razon_social }}</div>
                  <div>NIT: {{ authService.empresaActiva()?.nit }}</div>
                  <div class="font-bold mt-1">COMPROBANTE PAGO MOSTRADOR {{ rec.numero_documento }}</div>
                  <div>Asiento Contable: {{ rec.numero_comprobante }} | Fecha: {{ rec.fecha }}</div>
                </div>
                <div>
                  <div><b>Beneficiario:</b> {{ rec.proveedor?.nombre_completo }} ({{ rec.proveedor?.numero_identificacion }})</div>
                  <div><b>Concepto:</b> {{ rec.concepto }}</div>
                  <div><b>Cuenta Pago:</b> {{ rec.cuenta_pago }}</div>
                </div>
                <div class="border-t border-b border-slate-300 py-2 space-y-1">
                  @for (l of rec.lineas || []; track $index) {
                    <div class="flex justify-between">
                      <span>{{ l.cantidad }} x {{ l.descripcion }}</span>
                      <span>\${{ Number(l.subtotal + l.valor_iva).toLocaleString('es-CO') }}</span>
                    </div>
                  }
                </div>
                <div class="text-right font-bold text-sm">
                  TOTAL PAGADO: \${{ Number(rec.total).toLocaleString('es-CO') }}
                </div>
                <div class="grid grid-cols-2 gap-6 pt-8 text-center text-[10px]">
                  <div class="border-t border-slate-400 pt-1">Entregó / Cajero</div>
                  <div class="border-t border-slate-400 pt-1">Recibió (Firma / C.C.)</div>
                </div>
              </div>
            </div>
          } @else {
            <!-- Selector de Modo -->
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                (click)="form.modo = 'GASTO_OPERATIVO'"
                [class]="form.modo === 'GASTO_OPERATIVO' ? 'bg-amber-600 text-white border-amber-500' : 'bg-slate-950 text-slate-300 border-slate-800'"
                class="p-2.5 rounded-xl border font-bold cursor-pointer transition"
              >
                🧾 Gasto Operativo (Domicilio / Servicios / Varios)
              </button>
              <button
                type="button"
                (click)="form.modo = 'COMPRA_INVENTARIO'"
                [class]="form.modo === 'COMPRA_INVENTARIO' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-slate-950 text-slate-300 border-slate-800'"
                class="p-2.5 rounded-xl border font-bold cursor-pointer transition"
              >
                📦 Compra Mercancía / Insumo (Ingresa al Stock)
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 mb-1">Proveedor / Beneficiario</label>
                <button
                  type="button"
                  (click)="modalTercero.set(true)"
                  class="w-full text-left bg-slate-950 border border-slate-800 hover:border-indigo-500 rounded-xl px-3 py-2 text-white truncate cursor-pointer"
                >
                  🔍 {{ nombreProveedor() }}
                </button>
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Fecha *</label>
                <input type="date" [(ngModel)]="form.fecha" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-slate-300 mb-1">Concepto / Motivo del Pago *</label>
                <input type="text" [(ngModel)]="form.concepto" placeholder="Ej: Compra rápida de huevos / Pago domicilio / Jabón tocador" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white" />
              </div>

              @if (form.modo === 'COMPRA_INVENTARIO') {
                <div>
                  <label class="block text-slate-300 mb-1">Bodega de Ingreso *</label>
                  <select [(ngModel)]="form.bodega_id" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white">
                    @for (b of bodegas(); track b.id) {
                      <option [value]="b.id">{{ b.codigo }} - {{ b.nombre }}</option>
                    }
                  </select>
                </div>
              } @else {
                <div>
                  <label class="block text-slate-300 mb-1">Cuenta de Gasto (PUC 51/52)</label>
                  <button
                    type="button"
                    (click)="abrirPuc('GASTO')"
                    class="w-full text-left bg-slate-950 border border-slate-800 hover:border-indigo-500 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer"
                  >
                    🔍 {{ nombreCuentaGasto() }}
                  </button>
                </div>
              }

              <div>
                <label class="block text-slate-300 mb-1">Sale el dinero de (Caja / Banco)</label>
                <select [(ngModel)]="form.cuenta_pago_id" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white">
                  <option value="">Caja General por defecto (1105)</option>
                  @for (c of cuentasCajaBanco(); track c.id) {
                    <option [value]="c.id">{{ c.codigo }} - {{ c.nombre }}</option>
                  }
                </select>
              </div>
            </div>

            <!-- Ítems / Líneas -->
            <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="flex justify-between items-center">
                <span class="font-bold text-slate-300 uppercase text-[10px]">Detalle del Egreso</span>
                <button type="button" (click)="agregarLinea()" class="text-indigo-400 hover:underline font-semibold cursor-pointer">+ Línea</button>
              </div>

              @for (lin of form.lineas; track $index) {
                <div class="grid grid-cols-12 gap-2 items-center">
                  @if (form.modo === 'COMPRA_INVENTARIO') {
                    <select [(ngModel)]="lin.articulo_id" (ngModelChange)="alElegirArticulo($index, $event)" class="col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white">
                      <option value="">Artículo libre (solo contable)</option>
                      @for (a of articulos(); track a.id) {
                        @if (a.tipo_articulo === 'INVENTARIABLE') {
                          <option [value]="a.id">[{{ a.codigo }}] {{ a.nombre }}</option>
                        }
                      }
                    </select>
                  } @else {
                    <input type="text" [(ngModel)]="lin.descripcion" placeholder="Descripción gasto..." class="col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white" />
                  }
                  <input type="number" step="any" min="0.01" [(ngModel)]="lin.cantidad" placeholder="Cant" class="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-white" />
                  <input type="number" min="0" [(ngModel)]="lin.valor_unitario" placeholder="Valor Unit" class="col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-emerald-300" />
                  <input type="number" min="0" [(ngModel)]="lin.porcentaje_iva" placeholder="IVA%" class="col-span-1 bg-slate-900 border border-slate-700 rounded-lg px-1 py-1.5 text-center font-mono text-amber-300" />
                  <button type="button" (click)="form.lineas.splice($index, 1)" class="col-span-1 text-rose-400 cursor-pointer">✕</button>
                </div>
              }
            </div>

            <div class="flex items-center justify-between pt-2 border-t border-slate-800">
              <div class="text-sm font-black font-mono text-amber-400">
                TOTAL EGRESO: \${{ totalCalculado().toLocaleString('es-CO') }}
              </div>
              <div class="flex gap-2">
                <button type="button" (click)="visible.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
                <button type="button" (click)="guardar()" [disabled]="guardando()" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl cursor-pointer">
                  {{ guardando() ? 'Contabilizando...' : '💸 Registrar Pago Express' }}
                </button>
              </div>
            </div>
          }
        </div>
      </div>

      <app-tercero-lookup-modal
        [(visible)]="modalTercero"
        [terceros]="terceros()"
        titulo="Seleccionar Proveedor o Beneficiario"
        (seleccionado)="alSeleccionarProveedor($event)"
      />

      <app-puc-lookup-modal
        [(visible)]="modalPuc"
        [cuentas]="cuentasGasto()"
        titulo="Seleccionar Cuenta de Gasto (PUC 51/52)"
        (cuentaSeleccionada)="alSeleccionarCuentaGasto($event)"
      />
    }
  `,
})
export class GastoExpressModalComponent {
  readonly visible = model<boolean>(false);
  readonly articulos = input<any[]>([]);
  readonly bodegas = input<any[]>([]);
  readonly terceros = input<TerceroItem[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);
  readonly registrado = output<any>();

  private readonly http = inject(HttpClient);
  public readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);

  readonly Number = Number;
  readonly modalTercero = signal(false);
  readonly modalPuc = signal(false);
  readonly guardando = signal(false);
  readonly reciboImprimir = signal<any | null>(null);

  proveedorNombreSel = '';
  cuentaGastoNombreSel = '';

  form: any = {
    modo: 'GASTO_OPERATIVO',
    proveedor_id: '',
    bodega_id: '',
    cuenta_gasto_id: '',
    cuenta_pago_id: '',
    medio_pago: 'EFECTIVO',
    fecha: new Date().toISOString().slice(0, 10),
    concepto: '',
    lineas: [{ articulo_id: '', descripcion: 'Compra / Gasto menor mostrador', cantidad: 1, valor_unitario: 0, porcentaje_iva: 0 }],
  };

  readonly cuentasCajaBanco = computed(() =>
    (this.cuentasPuc() || []).filter((c) => c.codigo.startsWith('1105') || c.codigo.startsWith('1110')),
  );

  readonly cuentasGasto = computed(() =>
    (this.cuentasPuc() || []).filter((c) => c.codigo.startsWith('51') || c.codigo.startsWith('52') || c.codigo.startsWith('61')),
  );

  nombreProveedor(): string {
    return this.proveedorNombreSel || 'Proveedores Varios Mostrador (por defecto)';
  }

  nombreCuentaGasto(): string {
    return this.cuentaGastoNombreSel || 'Automática (5195 Gastos Diversos)';
  }

  alSeleccionarProveedor(t: TerceroItem): void {
    this.form.proveedor_id = t.id;
    this.proveedorNombreSel = `${t.numero_identificacion} - ${t.razon_social || t.nombre_completo}`;
  }

  abrirPuc(_tipo: string): void {
    this.modalPuc.set(true);
  }

  alSeleccionarCuentaGasto(c: CuentaPucLookupItem): void {
    this.form.cuenta_gasto_id = c.id;
    this.cuentaGastoNombreSel = `${c.codigo} - ${c.nombre}`;
  }

  alElegirArticulo(idx: number, artId: string): void {
    const art = (this.articulos() || []).find((a) => a.id === artId);
    if (art && this.form.lineas[idx]) {
      this.form.lineas[idx].descripcion = art.nombre;
      this.form.lineas[idx].valor_unitario = Number(art.ultimo_costo_compra || art.costo_promedio || 0);
      this.form.lineas[idx].porcentaje_iva = Number(art.tarifa_iva || 0);
    }
  }

  agregarLinea(): void {
    this.form.lineas.push({ articulo_id: '', descripcion: 'Ítem', cantidad: 1, valor_unitario: 0, porcentaje_iva: 0 });
  }

  totalCalculado(): number {
    return (this.form.lineas || []).reduce((s: number, l: any) => {
      const sub = Number(l.cantidad || 0) * Number(l.valor_unitario || 0);
      const iva = sub * (Number(l.porcentaje_iva || 0) / 100);
      return s + sub + iva;
    }, 0);
  }

  guardar(): void {
    if (!this.form.concepto?.trim()) {
      this.notif.warning('Ingresa el concepto del pago o compra.');
      return;
    }
    const validas = (this.form.lineas || []).filter((l: any) => Number(l.cantidad) > 0 && Number(l.valor_unitario) > 0);
    if (validas.length === 0) {
      this.notif.warning('Ingresa al menos una línea con valor mayor a cero.');
      return;
    }

    const ctaPago = this.cuentasCajaBanco().find((c) => c.id === this.form.cuenta_pago_id);
    const medio = ctaPago?.codigo.startsWith('1110') ? 'TRANSFERENCIA' : 'EFECTIVO';

    const payload: any = {
      modo: this.form.modo,
      fecha: this.form.fecha,
      concepto: this.form.concepto.trim(),
      medio_pago: medio,
      ...(this.form.proveedor_id ? { proveedor_id: this.form.proveedor_id } : {}),
      ...(this.form.modo === 'COMPRA_INVENTARIO'
        ? { bodega_id: this.form.bodega_id || this.bodegas()[0]?.id }
        : { ...(this.form.cuenta_gasto_id ? { cuenta_gasto_id: this.form.cuenta_gasto_id } : {}) }),
      ...(this.form.cuenta_pago_id ? { cuenta_pago_id: this.form.cuenta_pago_id } : {}),
      lineas: validas.map((l: any) => ({
        ...(l.articulo_id ? { articulo_id: l.articulo_id } : {}),
        descripcion: (l.descripcion || this.form.concepto).trim(),
        cantidad: Number(l.cantidad),
        valor_unitario: Number(l.valor_unitario),
        porcentaje_iva: Number(l.porcentaje_iva || 0),
      })),
    };

    this.guardando.set(true);
    this.http.post<any>(`${environment.apiUrl}/compras/gasto-express`, payload).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.notif.success(`Pago Express ${res.numero_documento} contabilizado (Asiento ${res.numero_comprobante}).`);
        this.reciboImprimir.set(res);
        this.registrado.emit(res);
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err?.error?.message || 'Error al registrar gasto/compra express');
      },
    });
  }

  imprimirComprobante(): void {
    imprimirElementoAislado('recibo-gasto-express', 'Comprobante Gasto Express');
  }
}
