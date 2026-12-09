import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { VentasService } from '../../../core/services/ventas.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-notas-debito-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent, PucLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span>➕</span> Notas Débito de Ventas (ND-XXXX — Mayor Valor / Intereses Mora / CxC)
          </h3>
          <p class="text-xs text-slate-400">
            Incrementa formalmente la cartera (1305) y genera asiento CAU con CUDE SHA-384 y control LIFO ante anulación
          </p>
        </div>
        <button
          type="button"
          (click)="abrirNueva()"
          class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer"
        >
          + Nueva Nota Débito (ND)
        </button>
      </div>

      @if (mostrarForm()) {
        <div class="bg-slate-950/70 border border-amber-500/30 rounded-2xl p-5 space-y-4 text-xs">
          <div class="flex justify-between items-center border-b border-slate-800 pb-2">
            <h4 class="text-sm font-bold text-amber-300">Emitir Nota Débito de Ventas</h4>
            <button type="button" (click)="mostrarForm.set(false)" class="text-slate-400 hover:text-white cursor-pointer">Cancelar</button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Cliente *</label>
              <button type="button" (click)="terceroModalVisible.set(true)" class="w-full text-left px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-200 truncate cursor-pointer">
                {{ clienteLabel() || '🔍 Seleccionar Cliente' }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Factura Asociada (Opcional)</label>
              <select [(ngModel)]="form.factura_id" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="">Nota Débito Independiente</option>
                @for (f of facturasCliente(); track f.id) {
                  <option [value]="f.id">{{ f.consecutivo }} ({{ f.fecha_emision }} · $ {{ Number(f.total_factura) | number:'1.0-0' }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha Emisión *</label>
              <input type="date" [(ngModel)]="form.fecha_emision" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Concepto DIAN</label>
              <select [(ngModel)]="form.concepto" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="INTERES_MORA">Intereses de Mora</option>
                <option value="GASTOS_COBRANZA_ADICIONALES">Gastos Adicionales / Fletes</option>
                <option value="MAYOR_VALOR_FACTURADO">Mayor Valor Facturado</option>
                <option value="OTRO">Otro Concepto</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Subtotal Gravado/Base *</label>
              <input type="number" min="1" [(ngModel)]="form.subtotal" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-right font-mono text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">% IVA (0, 5 o 19)</label>
              <input type="number" min="0" max="19" [(ngModel)]="form.porcentaje_iva" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-right font-mono text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Ingreso (41/42) *</label>
              <button type="button" (click)="pucModalVisible.set(true)" class="w-full text-left px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-200 truncate cursor-pointer">
                {{ cuentaLabel() || '🔍 Seleccionar Cuenta Ingreso' }}
              </button>
            </div>
            <div class="md:col-span-2">
              <label class="block text-slate-400 mb-1">Observaciones *</label>
              <input type="text" [(ngModel)]="form.observaciones" placeholder="Detalle del cargo adicional al cliente..." class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
          </div>
          <div class="flex justify-end">
            <button type="button" (click)="emitir()" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer">
              💾 Emitir Nota Débito
            </button>
          </div>
        </div>
      }

      <div class="overflow-x-auto border border-slate-800 rounded-xl">
        <table class="w-full text-left text-xs text-slate-300">
          <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
            <tr>
              <th class="py-2.5 px-3">Consecutivo</th>
              <th class="py-2.5 px-3">Cliente</th>
              <th class="py-2.5 px-3">Concepto</th>
              <th class="py-2.5 px-3">Factura Orig.</th>
              <th class="py-2.5 px-3 text-right">Total ND</th>
              <th class="py-2.5 px-3 text-center">Estado</th>
              <th class="py-2.5 px-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            @for (nd of notasDebito(); track nd.id) {
              <tr class="hover:bg-slate-800/40">
                <td class="py-2.5 px-3 font-mono font-bold text-amber-300">{{ nd.consecutivo }}</td>
                <td class="py-2.5 px-3">{{ nd.cliente?.razon_social || nd.cliente?.nombre_completo }}</td>
                <td class="py-2.5 px-3">{{ nd.concepto }}</td>
                <td class="py-2.5 px-3 font-mono">{{ nd.factura?.consecutivo || 'Independiente' }}</td>
                <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">$ {{ Number(nd.total_nd) | number:'1.2-2' }}</td>
                <td class="py-2.5 px-3 text-center">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    [class]="nd.estado === 'EMITIDA' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'">
                    {{ nd.estado }}
                  </span>
                </td>
                <td class="py-2.5 px-3 text-right">
                  @if (nd.estado === 'EMITIDA') {
                    <button type="button" (click)="anular(nd)" class="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 rounded-lg font-bold cursor-pointer">
                      ↩️ Anular (LIFO)
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="py-6 text-center text-slate-500">Sin Notas Débito registradas.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <app-tercero-lookup-modal
        [(visible)]="terceroModalVisible"
        [terceros]="terceros()"
        titulo="Seleccionar Cliente"
        (seleccionado)="onCliente($event)"
      />
      <app-puc-lookup-modal
        [(visible)]="pucModalVisible"
        [cuentas]="cuentasPuc()"
        [soloAuxiliares]="true"
        titulo="Seleccionar Cuenta Ingreso (41 / 42)"
        (cuentaSeleccionada)="onCuenta($event)"
      />
    </div>
  `,
})
export class NotasDebitoPanelComponent implements OnInit {
  readonly facturas = input<any[]>([]);
  readonly emitida = output<void>();

  private readonly ventasService = inject(VentasService);
  private readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  readonly notasDebito = signal<any[]>([]);
  readonly terceros = signal<TerceroItem[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  readonly mostrarForm = signal(false);
  readonly terceroModalVisible = signal(false);
  readonly pucModalVisible = signal(false);

  readonly clienteLabel = signal('');
  readonly cuentaLabel = signal('');

  form = this.nuevoForm();

  ngOnInit(): void {
    this.cargar();
    this.cargarCatalogos();
  }

  private nuevoForm() {
    return {
      cliente_id: '',
      factura_id: '',
      fecha_emision: new Date().toISOString().slice(0, 10),
      concepto: 'INTERES_MORA',
      observaciones: '',
      subtotal: 0,
      porcentaje_iva: 0,
      cuenta_ingreso_id: '',
    };
  }

  cargar(): void {
    this.ventasService.listarNotasDebito().subscribe({
      next: (lista) => this.notasDebito.set(lista || []),
    });
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id || '';
    if (!empId) return;
    const params = new HttpParams().set('empresa_id', empId);
    this.http.get<any[]>(`${environment.apiUrl}/terceros`, { params }).subscribe({
      next: (t) => this.terceros.set(t || []),
    });
    this.http.get<any[]>(`${environment.apiUrl}/puc`, { params }).subscribe({
      next: (c) => this.cuentasPuc.set((c || []).filter((x: any) => String(x.codigo || '').startsWith('4'))),
    });
  }

  facturasCliente(): any[] {
    const cid = this.form.cliente_id;
    return (this.facturas() || []).filter((f) => (!cid || f.cliente_id === cid) && f.estado !== 'ANULADA');
  }

  abrirNueva(): void {
    this.form = this.nuevoForm();
    this.clienteLabel.set('');
    this.cuentaLabel.set('');
    this.mostrarForm.set(true);
  }

  onCliente(t: TerceroItem): void {
    this.form.cliente_id = t.id;
    this.clienteLabel.set(t.razon_social || t.nombre_completo || t.numero_identificacion);
    this.terceroModalVisible.set(false);
  }

  onCuenta(c: CuentaPucLookupItem): void {
    this.form.cuenta_ingreso_id = c.id;
    this.cuentaLabel.set(`${c.codigo} · ${c.nombre}`);
    this.pucModalVisible.set(false);
  }

  emitir(): void {
    if (!this.form.cliente_id || !this.form.cuenta_ingreso_id || !this.form.observaciones.trim() || Number(this.form.subtotal) <= 0) {
      this.notif.warning('Completa cliente, cuenta ingreso, valor y observaciones.');
      return;
    }
    this.ventasService
      .emitirNotaDebito({
        cliente_id: this.form.cliente_id,
        factura_id: this.form.factura_id || undefined,
        fecha_emision: this.form.fecha_emision,
        concepto: this.form.concepto,
        observaciones: this.form.observaciones.trim(),
        subtotal: Number(this.form.subtotal),
        porcentaje_iva: Number(this.form.porcentaje_iva || 0),
        cuenta_ingreso_id: this.form.cuenta_ingreso_id,
      })
      .subscribe({
        next: (nd) => {
          this.mostrarForm.set(false);
          this.notif.success(`Nota Débito ${nd.consecutivo} emitida y contabilizada.`);
          this.cargar();
          this.emitida.emit();
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error emitiendo Nota Débito.'),
      });
  }

  async anular(nd: any): Promise<void> {
    const motivo = await this.notif.prompt({
      title: `Anular Nota Débito ${nd.consecutivo}`,
      message: 'Motivo de anulación:',
      placeholder: 'Corrección contable',
      confirmText: 'Anular',
    });
    if (!motivo) return;
    this.ventasService.anularNotaDebito(nd.id, motivo).subscribe({
      next: () => {
        this.notif.success(`${nd.consecutivo} anulada.`);
        this.cargar();
        this.emitida.emit();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo anular la ND.'),
    });
  }
}
