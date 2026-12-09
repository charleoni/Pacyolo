import { Component, OnInit, effect, inject, input, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { CierresService } from '../../../core/services/cierres.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  PucLookupModalComponent,
  CuentaPucLookupItem,
} from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent } from '../../../shared/components/tercero-lookup-modal.component';

import { environment } from '../../../../environments/environment';

interface PartidaFormRow {
  cuenta_id: string;
  tercero_id: string;
  saldo_moneda_extranjera: number;
  descripcion: string;
}

export interface CuentaPucConTercero extends CuentaPucLookupItem {
  exige_tercero?: boolean;
}

@Component({
  selector: 'app-diferencia-cambio-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <span>💱</span> Ajuste de Cierre por Diferencia en Cambio (NIC 21)
          </h2>
          <p class="text-xs text-slate-400">
            Reexpresión de partidas monetarias en moneda extranjera al tipo de cambio de cierre (TRM) contra 421020 / 530525
          </p>
        </div>
      </div>

      <!-- Parámetros de Cierre Cambiario -->
      <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Año</label>
          <input
            type="number"
            [(ngModel)]="anioForm"
            (ngModelChange)="recalcularFechaFinMes()"
            class="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Mes</label>
          <input
            type="number"
            min="1"
            max="12"
            [(ngModel)]="mesForm"
            (ngModelChange)="recalcularFechaFinMes()"
            class="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Fecha Ajuste (Corte)</label>
          <input
            type="date"
            [(ngModel)]="fechaAjuste"
            class="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">Moneda</label>
          <select
            [(ngModel)]="moneda"
            class="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-indigo-500"
          >
            <option value="USD">USD — Dólar Estadounidense</option>
            <option value="EUR">EUR — Euro</option>
            <option value="GBP">GBP — Libra Esterlina</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-300 mb-1">TRM Cierre (COP) *</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            [(ngModel)]="trmCierre"
            class="w-full bg-slate-950 border border-slate-800 text-emerald-400 rounded-xl px-3 py-2 text-xs font-mono font-bold focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <!-- Partidas Monetarias en Moneda Extranjera -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">
            Partidas Monetarias en {{ moneda }} al Corte
          </h3>
          <button
            type="button"
            (click)="agregarPartida()"
            class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            + Agregar Partida
          </button>
        </div>

        <div class="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950/60">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3 min-w-[260px]">Cuenta PUC (Auxiliar) *</th>
                <th class="py-2.5 px-3 min-w-[220px]">Tercero (si aplica)</th>
                <th class="py-2.5 px-3 w-44 text-right">Saldo {{ moneda }} *</th>
                <th class="py-2.5 px-3 min-w-[200px]">Referencia / Nota</th>
                <th class="py-2.5 px-2 w-10 text-center"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (p of partidas; track $index; let i = $index) {
                <tr>
                  <td class="p-2">
                    @if (obtenerCuenta(p.cuenta_id); as cta) {
                      <div class="flex items-center justify-between p-1.5 bg-slate-900 border border-emerald-500/40 rounded-lg">
                        <div class="truncate">
                          <span class="font-mono font-bold text-emerald-400 mr-1">{{ cta.codigo }}</span>
                          <span class="text-white text-[11px]">{{ cta.nombre }}</span>
                        </div>
                        <button
                          type="button"
                          (click)="abrirLookupPuc(i)"
                          class="p-1 text-slate-400 hover:text-emerald-300 cursor-pointer"
                        >
                          🔍
                        </button>
                      </div>
                    } @else {
                      <button
                        type="button"
                        (click)="abrirLookupPuc(i)"
                        class="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-900 border border-dashed border-slate-700 hover:border-emerald-500 text-slate-400 rounded-lg transition cursor-pointer"
                      >
                        <span>🔍 Seleccionar Cuenta...</span>
                        <span class="text-[10px] text-emerald-400 font-mono">PUC</span>
                      </button>
                    }
                  </td>

                  <td class="p-2">
                    @if (obtenerTercero(p.tercero_id); as ter) {
                      <div class="flex items-center justify-between p-1.5 bg-slate-900 border border-indigo-500/40 rounded-lg">
                        <div class="truncate">
                          <span class="font-mono font-bold text-indigo-400 mr-1">{{ ter.numero_documento }}</span>
                          <span class="text-white text-[11px]">{{ ter.razon_social || ter.primer_nombre }}</span>
                        </div>
                        <div class="flex items-center gap-1">
                          <button type="button" (click)="abrirLookupTercero(i)" class="text-slate-400 hover:text-indigo-300 cursor-pointer">🔍</button>
                          <button type="button" (click)="p.tercero_id = ''" class="text-slate-500 hover:text-rose-400 cursor-pointer">✕</button>
                        </div>
                      </div>
                    } @else {
                      <button
                        type="button"
                        (click)="abrirLookupTercero(i)"
                        [class]="obtenerCuenta(p.cuenta_id)?.exige_tercero
                          ? 'border-amber-500/70 text-amber-300'
                          : 'border-slate-700 text-slate-400 hover:border-indigo-500'"
                        class="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-900 border border-dashed rounded-lg transition cursor-pointer"
                      >
                        <span>{{ obtenerCuenta(p.cuenta_id)?.exige_tercero ? '🔍 Tercero (Obligatorio)...' : '🔍 Tercero (Opcional)...' }}</span>
                        <span class="text-[10px] font-mono">NIT</span>
                      </button>
                    }
                  </td>

                  <td class="p-2">
                    <input
                      type="number"
                      step="0.01"
                      [(ngModel)]="p.saldo_moneda_extranjera"
                      class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono text-white focus:outline-none focus:border-emerald-500"
                    />
                  </td>

                  <td class="p-2">
                    <input
                      type="text"
                      [(ngModel)]="p.descripcion"
                      placeholder="Ej: Cuenta Bancolombia USD / Factura exterior"
                      class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    />
                  </td>

                  <td class="p-2 text-center">
                    <button
                      type="button"
                      (click)="eliminarPartida(i)"
                      [disabled]="partidas.length <= 1"
                      class="text-slate-500 hover:text-rose-400 disabled:opacity-20 cursor-pointer"
                      title="Quitar fila"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            (click)="previsualizar()"
            [disabled]="procesando()"
            class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition cursor-pointer"
          >
            ⚡ Previsualizar Reexpresión NIC 21
          </button>
          @if (previewData()?.lineas_propuestas?.length > 0 && previewData()?.cuentas_requeridas_ok) {
            <button
              type="button"
              (click)="ejecutarAjuste()"
              [disabled]="procesando()"
              class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 transition cursor-pointer"
            >
              ✅ Contabilizar Ajuste NIC 21 (AJU)
            </button>
          }
        </div>
      </div>

      <!-- Resultado de Previsualización NIC 21 -->
      @if (previewData()) {
        <div class="space-y-4 pt-4 border-t border-slate-800">
          @if (previewData()!.cuentas_faltantes?.length > 0) {
            <div class="p-3 bg-rose-950/40 border border-rose-700/60 rounded-xl text-xs text-rose-300">
              Faltan cuentas auxiliares en el PUC: {{ previewData()!.cuentas_faltantes.join(', ') }}
            </div>
          }

          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-xs text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                <tr>
                  <th class="py-2.5 px-4">Cuenta PUC</th>
                  <th class="py-2.5 px-4 text-right">Saldo {{ previewData()!.moneda }}</th>
                  <th class="py-2.5 px-4 text-right">Saldo Libros COP</th>
                  <th class="py-2.5 px-4 text-right">Reexpresado COP</th>
                  <th class="py-2.5 px-4 text-right">Diferencia COP</th>
                  <th class="py-2.5 px-4 text-center">Efecto NIIF</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (d of previewData()!.detalle_partidas; track $index) {
                  <tr>
                    <td class="py-2 px-4 font-mono text-indigo-300">{{ d.cuenta_codigo }} - {{ d.cuenta_nombre }}</td>
                    <td class="py-2 px-4 text-right font-mono">{{ d.saldo_moneda_extranjera | number:'1.2-2' }}</td>
                    <td class="py-2 px-4 text-right font-mono">$ {{ d.saldo_libros_cop | number:'1.2-2' }}</td>
                    <td class="py-2 px-4 text-right font-mono text-white">$ {{ d.saldo_reexpresado_cop | number:'1.2-2' }}</td>
                    <td class="py-2 px-4 text-right font-mono font-bold"
                      [class]="d.tipo_ajuste === 'INGRESO_DXC' ? 'text-emerald-400' : d.tipo_ajuste === 'GASTO_DXC' ? 'text-amber-400' : 'text-slate-400'">
                      $ {{ d.diferencia_cop | number:'1.2-2' }}
                    </td>
                    <td class="py-2 px-4 text-center">
                      <span class="px-2 py-0.5 rounded text-[10px] font-bold"
                        [class]="d.tipo_ajuste === 'INGRESO_DXC' ? 'bg-emerald-500/15 text-emerald-300' : d.tipo_ajuste === 'GASTO_DXC' ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-800 text-slate-400'">
                        {{ d.tipo_ajuste }}
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>

    <app-puc-lookup-modal
      [(visible)]="mostrarLookupPuc"
      titulo="Seleccionar Cuenta Auxiliar PUC en Moneda Extranjera"
      [cuentas]="cuentasPuc()"
      (cuentaSeleccionada)="onPucSeleccionada($event)">
    </app-puc-lookup-modal>

    <app-tercero-lookup-modal
      [(visible)]="mostrarLookupTercero"
      titulo="Seleccionar Tercero de la Partida Cambiaria"
      [terceros]="tercerosAdaptados()"
      (seleccionado)="onTerceroSeleccionado($event)">
    </app-tercero-lookup-modal>
  `,
})
export class DiferenciaCambioPanelComponent implements OnInit {
  private readonly cierresService = inject(CierresService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly anioInicial = input<number>(new Date().getFullYear());
  readonly cuentasPuc = input<CuentaPucConTercero[]>([]);
  readonly ajusteContabilizado = output<void>();

  anioForm = new Date().getFullYear();
  mesForm = new Date().getMonth() + 1;
  fechaAjuste = new Date().toISOString().split('T')[0];
  moneda = 'USD';
  trmCierre = 4200;

  partidas: PartidaFormRow[] = [
    { cuenta_id: '', tercero_id: '', saldo_moneda_extranjera: 0, descripcion: '' },
  ];

  terceros = signal<any[]>([]);
  previewData = signal<any | null>(null);
  procesando = signal<boolean>(false);

  mostrarLookupPuc = signal<boolean>(false);
  filaPucActiva = signal<number | null>(null);
  mostrarLookupTercero = signal<boolean>(false);
  filaTerceroActiva = signal<number | null>(null);

  readonly tercerosAdaptados = computed(() =>
    this.terceros().map((t: any) => ({
      id: t.id,
      numero_identificacion: t.numero_documento || t.numero_identificacion || '',
      razon_social:
        t.razon_social ||
        (t.primer_nombre ? `${t.primer_nombre} ${t.primer_apellido || ''}`.trim() : ''),
      nombre_completo:
        t.nombre_completo ||
        t.razon_social ||
        (t.primer_nombre ? `${t.primer_nombre} ${t.primer_apellido || ''}`.trim() : ''),
    })),
  );

  constructor() {
    effect(() => {
      this.anioForm = this.anioInicial();
      this.recalcularFechaFinMes();
    });
  }

  ngOnInit(): void {
    const emp = this.authService.empresaActiva();
    if (!emp) return;
    this.http
      .get<any[]>(`${environment.apiUrl}/terceros?empresa_id=${emp.empresa_id}`)
      .subscribe({ next: (res) => this.terceros.set(res || []) });
  }

  recalcularFechaFinMes(): void {
    if (!this.anioForm || !this.mesForm) return;
    const ultimoDia = new Date(this.anioForm, this.mesForm, 0).getDate();
    this.fechaAjuste = `${this.anioForm}-${String(this.mesForm).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
  }

  agregarPartida(): void {
    this.partidas.push({ cuenta_id: '', tercero_id: '', saldo_moneda_extranjera: 0, descripcion: '' });
  }

  eliminarPartida(i: number): void {
    if (this.partidas.length > 1) {
      this.partidas.splice(i, 1);
    }
  }

  obtenerCuenta(id: string): CuentaPucConTercero | undefined {
    return this.cuentasPuc().find((c) => c.id === id);
  }

  obtenerTercero(id: string): any | undefined {
    return this.terceros().find((t) => t.id === id);
  }

  abrirLookupPuc(i: number): void {
    this.filaPucActiva.set(i);
    this.mostrarLookupPuc.set(true);
  }

  onPucSeleccionada(c: CuentaPucLookupItem): void {
    const idx = this.filaPucActiva();
    if (idx !== null && this.partidas[idx]) {
      this.partidas[idx].cuenta_id = c.id;
    }
    this.mostrarLookupPuc.set(false);
  }

  abrirLookupTercero(i: number): void {
    this.filaTerceroActiva.set(i);
    this.mostrarLookupTercero.set(true);
  }

  onTerceroSeleccionado(t: any): void {
    const idx = this.filaTerceroActiva();
    if (idx !== null && this.partidas[idx]) {
      this.partidas[idx].tercero_id = t.id;
    }
    this.mostrarLookupTercero.set(false);
  }

  private validarFormulario(): boolean {
    if (!this.trmCierre || Number(this.trmCierre) <= 0) {
      this.notificaciones.warning('La TRM de cierre debe ser mayor a cero.');
      return false;
    }
    const validas = this.partidas.filter((p) => p.cuenta_id.trim() !== '');
    if (validas.length === 0) {
      this.notificaciones.warning('Debes seleccionar al menos una cuenta PUC para calcular la diferencia en cambio.');
      return false;
    }
    return true;
  }

  previsualizar(): void {
    if (!this.validarFormulario()) return;
    this.procesando.set(true);
    this.cierresService
      .previsualizarDiferenciaCambio({
        anio: this.anioForm,
        mes: this.mesForm,
        fecha_ajuste: this.fechaAjuste,
        moneda: this.moneda,
        trm_cierre: this.trmCierre,
        partidas: this.partidas.filter((p) => p.cuenta_id.trim() !== ''),
      })
      .subscribe({
        next: (res) => {
          this.procesando.set(false);
          this.previewData.set(res);
        },
        error: (err) => {
          this.procesando.set(false);
          this.notificaciones.error('Error al previsualizar NIC 21', err.error?.message || err.message);
        },
      });
  }

  async ejecutarAjuste(): Promise<void> {
    if (!this.validarFormulario()) return;
    const ok = await this.notificaciones.confirm({
      title: `Contabilizar Diferencia en Cambio NIC 21 (${this.moneda})`,
      message: `Se generará el comprobante AJU al ${this.fechaAjuste} con TRM $${this.trmCierre}. ¿Deseas contabilizarlo?`,
      confirmText: 'Contabilizar Ajuste NIC 21',
      cancelText: 'Cancelar',
      intent: 'info',
    });
    if (!ok) return;

    this.procesando.set(true);
    this.cierresService
      .ejecutarDiferenciaCambio({
        anio: this.anioForm,
        mes: this.mesForm,
        fecha_ajuste: this.fechaAjuste,
        moneda: this.moneda,
        trm_cierre: this.trmCierre,
        partidas: this.partidas.filter((p) => p.cuenta_id.trim() !== ''),
      })
      .subscribe({
        next: (res) => {
          this.procesando.set(false);
          this.notificaciones.success(
            `Ajuste NIC 21 contabilizado. Comprobante: ${res.asiento?.numero_comprobante}`,
          );
          this.ajusteContabilizado.emit();
        },
        error: (err) => {
          this.procesando.set(false);
          this.notificaciones.error('Error al contabilizar NIC 21', err.error?.message || err.message);
        },
      });
  }
}
