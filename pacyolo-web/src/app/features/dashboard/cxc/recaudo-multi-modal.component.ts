import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CxcService, CuentaPorCobrarItem } from '../../../core/services/cxc.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

interface LineaAplicacionMulti {
  cxc: CuentaPorCobrarItem;
  seleccionada: boolean;
  monto_recaudo: number;
  descuento_pronto_pago: number;
}

@Component({
  selector: 'app-recaudo-multi-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-4 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>🧾</span>
                <span>Recaudo Multi-Factura en 1 Recibo de Caja (RC-XXXX)</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                Paga o abona múltiples facturas de un mismo cliente generando un único Comprobante de Ingreso (ING) y 1 recibo consolidado.
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          @if (reciboGenerado(); as rec) {
            <div class="space-y-3">
              <div class="flex justify-between items-center print:hidden">
                <span class="text-emerald-400 font-bold">✓ Recibo Consolidado {{ rec.numero_recibo }} (Asiento ING-{{ rec.numero_comprobante }}) contabilizado</span>
                <div class="flex gap-2">
                  <button type="button" (click)="imprimirRecibo()" class="px-3 py-1.5 bg-indigo-600 text-white rounded-lg font-bold cursor-pointer">🖨️ Imprimir Recibo Multi-Factura</button>
                  <button type="button" (click)="reciboGenerado.set(null); visible.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-200 rounded-lg cursor-pointer">Cerrar</button>
                </div>
              </div>

              <div id="printable-multi-rc" class="bg-white text-slate-950 p-6 rounded-xl space-y-4">
                <div class="flex justify-between border-b-2 border-slate-800 pb-3">
                  <div>
                    <div class="font-black text-base uppercase">{{ authService.empresaActiva()?.razon_social }}</div>
                    <div>NIT: {{ authService.empresaActiva()?.nit }}</div>
                  </div>
                  <div class="text-right">
                    <div class="font-black text-base">RECIBO DE CAJA CONSOLIDADO {{ rec.numero_recibo }}</div>
                    <div>Comprobante Contable: ING-{{ rec.numero_comprobante }} | Fecha: {{ rec.fecha_recaudo }}</div>
                  </div>
                </div>
                <div>
                  <div><b>Recibido de:</b> {{ rec.cliente?.nombre_completo }} ({{ rec.cliente?.numero_identificacion }})</div>
                  <div><b>Cuenta Destino:</b> {{ rec.cuenta_banco }} | <b>Medio:</b> {{ rec.metodo_recaudo }}</div>
                </div>
                <table class="w-full border border-slate-300 text-left">
                  <thead class="bg-slate-100">
                    <tr>
                      <th class="p-2 border-b">Glosa / Factura Aplicada</th>
                      <th class="p-2 border-b text-right">Dcto Pronto Pago</th>
                      <th class="p-2 border-b text-right">Valor Recibido</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of rec.recaudos || []; track r.id) {
                      <tr class="border-b border-slate-200">
                        <td class="p-2">{{ r.glosa }}</td>
                        <td class="p-2 text-right font-mono">\${{ Number(r.descuento_pronto_pago || 0).toLocaleString('es-CO') }}</td>
                        <td class="p-2 text-right font-mono font-bold">\${{ Number(r.monto_recaudo || 0).toLocaleString('es-CO') }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
                <div class="text-right font-black text-sm">
                  TOTAL RECIBIDO EN {{ rec.numero_recibo }}: \${{ Number(rec.total_recibido || 0).toLocaleString('es-CO') }}
                </div>
                <div class="grid grid-cols-2 gap-8 pt-10 text-center text-[10px]">
                  <div class="border-t border-slate-400 pt-1">Elaboró / Cajero</div>
                  <div class="border-t border-slate-400 pt-1">Firma Cliente / Sello</div>
                </div>
              </div>
            </div>
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-950/60 border border-slate-800 rounded-xl p-3">
              <div class="sm:col-span-2">
                <label class="block text-slate-400 mb-1">Cliente *</label>
                <button type="button" (click)="modalCliente.set(true)" class="w-full text-left bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white truncate cursor-pointer">
                  🔍 {{ clienteSel() ? (clienteSel()?.numero_identificacion + ' - ' + (clienteSel()?.razon_social || clienteSel()?.nombre_completo)) : 'Seleccionar cliente con cartera...' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Cuenta Caja / Banco *</label>
                <select [(ngModel)]="cuentaBancoId" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                  @for (c of cuentasCajaBanco(); track c.id) {
                    <option [value]="c.id">{{ c.codigo }} - {{ c.nombre }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Fecha / Medio</label>
                <div class="flex gap-1.5">
                  <input type="date" [(ngModel)]="fechaRecaudo" class="w-1/2 bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white font-mono" />
                  <select [(ngModel)]="metodo" class="w-1/2 bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-white">
                    <option value="TRANSFERENCIA">Transf.</option>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="CONSIGNACION">Consig.</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="border border-slate-800 rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
              <table class="w-full text-left">
                <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase sticky top-0">
                  <tr>
                    <th class="p-2.5 w-8">✓</th>
                    <th class="p-2.5">Factura</th>
                    <th class="p-2.5">Vencimiento</th>
                    <th class="p-2.5 text-right">Saldo Pendiente</th>
                    <th class="p-2.5 text-right w-32">Valor a Abonar</th>
                    <th class="p-2.5 text-right w-28">Dcto Pronto Pago</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (lin of lineas(); track lin.cxc.id) {
                    <tr [class]="lin.seleccionada ? 'bg-emerald-950/20' : ''">
                      <td class="p-2.5">
                        <input type="checkbox" [(ngModel)]="lin.seleccionada" (ngModelChange)="alToggle(lin)" class="rounded" />
                      </td>
                      <td class="p-2.5 font-mono font-bold text-white">{{ lin.cxc.numero_factura }}</td>
                      <td class="p-2.5 font-mono text-slate-400">{{ lin.cxc.fecha_vencimiento }}</td>
                      <td class="p-2.5 text-right font-mono text-amber-300">\${{ Number(lin.cxc.saldo_pendiente).toLocaleString('es-CO') }}</td>
                      <td class="p-2.5">
                        <input type="number" min="0" [(ngModel)]="lin.monto_recaudo" [disabled]="!lin.seleccionada" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono text-emerald-300 disabled:opacity-40" />
                      </td>
                      <td class="p-2.5">
                        <input type="number" min="0" [(ngModel)]="lin.descuento_pronto_pago" [disabled]="!lin.seleccionada" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono text-cyan-300 disabled:opacity-40" />
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="p-8 text-center text-slate-500">
                        {{ clienteSel() ? 'Este cliente no tiene facturas pendientes de cobro.' : 'Selecciona un cliente para listar sus facturas pendientes.' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
              <div class="space-y-0.5">
                <div class="text-slate-400">Facturas seleccionadas: <b class="text-white">{{ seleccionadasCount() }}</b> | Dcto Total: <b class="text-cyan-300 font-mono">\${{ totalDescuento().toLocaleString('es-CO') }}</b></div>
                <div class="text-base font-black font-mono text-emerald-400">
                  TOTAL A RECAUDAR EN 1 RC: \${{ totalRecibir().toLocaleString('es-CO') }}
                </div>
              </div>
              <div class="flex gap-2">
                <button type="button" (click)="visible.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
                <button type="button" (click)="guardar()" [disabled]="guardando() || seleccionadasCount() === 0" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer">
                  {{ guardando() ? 'Contabilizando...' : '🧾 Emitir Recibo Consolidado RC' }}
                </button>
              </div>
            </div>
          }
        </div>
      </div>

      <app-tercero-lookup-modal
        [(visible)]="modalCliente"
        [terceros]="clientes()"
        titulo="Seleccionar Cliente para Recaudo Multi-Factura"
        (seleccionado)="alSeleccionarCliente($event)"
      />
    }
  `,
})
export class RecaudoMultiModalComponent {
  readonly visible = model<boolean>(false);
  readonly cartera = input<CuentaPorCobrarItem[]>([]);
  readonly clientes = input<TerceroItem[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);
  readonly registrado = output<void>();

  private readonly cxcService = inject(CxcService);
  public readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);

  readonly Number = Number;
  readonly modalCliente = signal(false);
  readonly clienteSel = signal<TerceroItem | null>(null);
  readonly lineas = signal<LineaAplicacionMulti[]>([]);
  readonly reciboGenerado = signal<any | null>(null);
  readonly guardando = signal(false);

  cuentaBancoId = '';
  fechaRecaudo = new Date().toISOString().slice(0, 10);
  metodo = 'TRANSFERENCIA';

  readonly cuentasCajaBanco = computed(() => {
    const lista = (this.cuentasPuc() || []).filter((c) => c.codigo.startsWith('1105') || c.codigo.startsWith('1110'));
    if (!this.cuentaBancoId && lista.length > 0) this.cuentaBancoId = lista[0].id;
    return lista;
  });

  alSeleccionarCliente(cli: TerceroItem): void {
    this.clienteSel.set(cli);
    const pendientes = (this.cartera() || []).filter(
      (c) =>
        (c.tercero_id === cli.id || c.tercero?.id === cli.id) &&
        c.estado !== 'COBRADA_TOTAL' &&
        c.estado !== 'ANULADA' &&
        Number(c.saldo_pendiente || 0) > 0.01,
    );
    this.lineas.set(
      pendientes.map((cxc) => ({
        cxc,
        seleccionada: true,
        monto_recaudo: Number(cxc.saldo_pendiente || 0),
        descuento_pronto_pago: 0,
      })),
    );
  }

  alToggle(lin: LineaAplicacionMulti): void {
    if (lin.seleccionada && lin.monto_recaudo <= 0) {
      lin.monto_recaudo = Number(lin.cxc.saldo_pendiente || 0);
    }
    this.lineas.set([...this.lineas()]);
  }

  seleccionadasCount(): number {
    return this.lineas().filter((l) => l.seleccionada && Number(l.monto_recaudo) > 0).length;
  }

  totalRecibir(): number {
    return this.lineas()
      .filter((l) => l.seleccionada)
      .reduce((s, l) => s + Number(l.monto_recaudo || 0), 0);
  }

  totalDescuento(): number {
    return this.lineas()
      .filter((l) => l.seleccionada)
      .reduce((s, l) => s + Number(l.descuento_pronto_pago || 0), 0);
  }

  guardar(): void {
    const cli = this.clienteSel();
    const cuentaId = this.cuentaBancoId || this.cuentasCajaBanco()[0]?.id;
    const apps = this.lineas().filter((l) => l.seleccionada && Number(l.monto_recaudo) > 0);
    if (!cli || !cuentaId || apps.length === 0) {
      this.notif.warning('Selecciona cliente, cuenta caja/banco y al menos una factura.');
      return;
    }

    this.guardando.set(true);
    this.cxcService
      .registrarRecaudoMultiple({
        tercero_id: cli.id,
        cuenta_banco_id: cuentaId,
        fecha_recaudo: this.fechaRecaudo,
        metodo_recaudo: this.metodo,
        aplicaciones: apps.map((a) => ({
          cuenta_por_cobrar_id: a.cxc.id,
          monto_recaudo: Number(a.monto_recaudo),
          descuento_pronto_pago: Number(a.descuento_pronto_pago || 0),
        })),
      })
      .subscribe({
        next: (res) => {
          this.guardando.set(false);
          this.notif.success(`Recibo consolidado ${res.numero_recibo} contabilizado.`);
          this.reciboGenerado.set(res);
          this.registrado.emit();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notif.error(err?.error?.message || 'Error al registrar recaudo multi-factura');
        },
      });
  }

  imprimirRecibo(): void {
    imprimirElementoAislado('printable-multi-rc', 'Recibo Consolidado Multi-Factura');
  }
}
