import { Component, OnInit, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PasivosService } from '../../../core/services/pasivos.service';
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

@Component({
  selector: 'app-centro-pasivos',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900/70 border border-slate-800 rounded-2xl p-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="subtab.set('tablero')"
            [class]="subtab() === 'tablero' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            📊 Tablero Unificado de Pasivos
          </button>
          <button
            type="button"
            (click)="subtab.set('cuadre')"
            [class]="subtab() === 'cuadre' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            ⚖️ Cuadre Auxiliar vs Balance
          </button>
          <button
            type="button"
            (click)="subtab.set('obligaciones')"
            [class]="subtab() === 'obligaciones' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            🏦 Obligaciones Financieras & Leasing ({{ obligaciones().length }})
          </button>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="imprimirVista()"
            class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer print:hidden"
          >
            🖨️ Imprimir Reporte
          </button>
          <button
            type="button"
            (click)="cargarTodo()"
            class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer print:hidden"
          >
            🔄 Actualizar
          </button>
        </div>
      </div>

      <!-- TAB 1: TABLERO UNIFICADO -->
      @if (subtab() === 'tablero') {
        <div class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Liquidez Disponible</p>
            <p class="text-base font-bold text-emerald-400 mt-1">{{ tablero()?.liquidez_bancos_caja || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Pasivos Consolidados</p>
            <p class="text-base font-bold text-white mt-1">{{ tablero()?.total_pasivos_consolidados || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Exigible 15 Días</p>
            <p class="text-base font-bold text-amber-400 mt-1">{{ tablero()?.exigible_15_dias || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Cobertura Caja 15d</p>
            <p class="text-base font-bold mt-1" [class]="(tablero()?.cobertura_caja_15d || 0) >= 0 ? 'text-cyan-400' : 'text-rose-400'">
              {{ tablero()?.cobertura_caja_15d || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Exigible 30 Días</p>
            <p class="text-base font-bold text-orange-400 mt-1">{{ tablero()?.exigible_30_dias || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</p>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5">
            <p class="text-[11px] text-slate-400">Cobertura Caja 30d</p>
            <p class="text-base font-bold mt-1" [class]="(tablero()?.cobertura_caja_30d || 0) >= 0 ? 'text-cyan-400' : 'text-rose-400'">
              {{ tablero()?.cobertura_caja_30d || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
            </p>
          </div>
        </div>

        <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
          <h3 class="text-sm font-bold text-white mb-3">Proyección de Vencimientos por Categoría de Pasivo</h3>
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-950 text-slate-400 uppercase">
              <tr>
                <th class="p-3">Categoría</th>
                <th class="p-3 text-right">Vencido</th>
                <th class="p-3 text-right">1 - 7 Días</th>
                <th class="p-3 text-right">8 - 15 Días</th>
                <th class="p-3 text-right">16 - 30 Días</th>
                <th class="p-3 text-right">&gt; 30 Días</th>
                <th class="p-3 text-right">Total Exigible</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              @for (b of tablero()?.bloques || []; track b.categoria) {
                <tr class="hover:bg-slate-800/30">
                  <td class="p-3 font-semibold text-white">{{ b.categoria }}</td>
                  <td class="p-3 text-right text-rose-400">{{ b.vencido | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right text-amber-300">{{ b.dias_1_7 | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right text-yellow-300">{{ b.dias_8_15 | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right text-slate-300">{{ b.dias_16_30 | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right text-slate-400">{{ b.mayor_30 | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right font-bold text-white">{{ b.total | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- TAB 2: CUADRE AUXILIAR VS BALANCE -->
      @if (subtab() === 'cuadre') {
        <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 overflow-x-auto">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-sm font-bold text-white">Cuadre Contable de Pasivos y Anticipos vs Libro Mayor (Balance)</h3>
              <p class="text-xs text-slate-400">
                Grupos cuadrados: {{ cuadre()?.cuadrados || 0 }} / {{ cuadre()?.total_grupos || 0 }} |
                Con diferencia: {{ cuadre()?.con_diferencia || 0 }}
              </p>
            </div>
          </div>
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-950 text-slate-400 uppercase">
              <tr>
                <th class="p-3">Grupo Contable</th>
                <th class="p-3">Cuentas PUC</th>
                <th class="p-3 text-right">Saldo Libro Mayor</th>
                <th class="p-3 text-right">Saldo Módulo Auxiliar</th>
                <th class="p-3 text-right">Diferencia</th>
                <th class="p-3">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              @for (f of cuadre()?.filas || []; track f.grupo) {
                <tr>
                  <td class="p-3 font-semibold text-white">{{ f.grupo }}</td>
                  <td class="p-3 font-mono text-indigo-300">{{ f.cuentas }}</td>
                  <td class="p-3 text-right text-slate-200">{{ f.saldo_mayor_balance | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right text-slate-200">{{ f.saldo_modulo_auxiliar | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                  <td class="p-3 text-right font-bold" [class]="f.estado === 'CUADRADO' ? 'text-emerald-400' : 'text-rose-400'">
                    {{ f.diferencia | currency:'COP':'symbol-narrow':'1.0-0' }}
                  </td>
                  <td class="p-3">
                    <span
                      class="px-2 py-0.5 rounded-full text-[11px] font-bold"
                      [class]="f.estado === 'CUADRADO' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'"
                    >
                      {{ f.estado }}
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- TAB 3: OBLIGACIONES FINANCIERAS -->
      @if (subtab() === 'obligaciones') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs">
            <h3 class="text-sm font-bold text-white">Nueva Obligación Financiera / Leasing</h3>
            <input type="text" [(ngModel)]="obForm.nombre_credito" placeholder="Nombre crédito o pagaré" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <select [(ngModel)]="obForm.tipo_pasivo_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              <option value="">-- Tipo Obligación Financiera (Catálogo CRUD) --</option>
              @for (tp of tiposFinancieros(); track tp.id) {
                <option [value]="tp.id">{{ tp.codigo }} - {{ tp.nombre }}</option>
              }
            </select>
            <button type="button" (click)="modalTerceroVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              🔍 Entidad / Banco Acreedor: {{ obTerceroNombre() || 'Seleccionar...' }}
            </button>
            <button type="button" (click)="pucTarget.set('pasivo'); modalPucVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              📑 PUC Pasivo (2105/2120): {{ obPasivoLabel() || 'Automática catálogo (o elegir)...' }}
            </button>
            <button type="button" (click)="pucTarget.set('interes'); modalPucVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              📑 PUC Interés (530520): {{ obInteresLabel() || 'Automática catálogo (o elegir)...' }}
            </button>
            <div class="grid grid-cols-3 gap-2">
              <input type="number" min="1" [(ngModel)]="obForm.monto_capital_inicial" placeholder="Capital" class="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white" />
              <input type="number" min="0" step="0.01" [(ngModel)]="obForm.tasa_interes_mensual" placeholder="% M.V." class="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white" />
              <input type="number" min="1" [(ngModel)]="obForm.plazo_meses" placeholder="Meses" class="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white" />
            </div>
            <input type="date" [(ngModel)]="obForm.fecha_desembolso" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" [(ngModel)]="obForm.contabilizar_desembolso" />
              Contabilizar ingreso de desembolso (ING)
            </label>
            @if (obForm.contabilizar_desembolso) {
              <select [(ngModel)]="obForm.cuenta_banco_desembolso_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="">-- Banco Desembolso --</option>
                @for (b of cuentasBancarias(); track b.id) {
                  @if (b.cuenta_puc?.id) {
                    <option [value]="b.cuenta_puc!.id">{{ b.banco_nombre }} ({{ b.cuenta_puc!.codigo }})</option>
                  }
                }
              </select>
            }
            <button type="button" (click)="guardarObligacion()" class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer">
              💾 Crear Crédito y Tabla Amortización
            </button>
          </div>

          <div class="lg:col-span-2 space-y-4">
            <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th class="p-3">Número</th>
                    <th class="p-3">Crédito</th>
                    <th class="p-3 text-right">Inicial</th>
                    <th class="p-3 text-right">Saldo Capital</th>
                    <th class="p-3">Tasa / Plazo</th>
                    <th class="p-3">Estado</th>
                    <th class="p-3">Acciones</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (o of obligaciones(); track o.id) {
                    <tr>
                      <td class="p-3 font-mono font-bold text-indigo-300">{{ o.numero_obligacion }}</td>
                      <td class="p-3 font-semibold text-white">{{ o.nombre_credito }}</td>
                      <td class="p-3 text-right text-slate-300">{{ o.monto_capital_inicial | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-3 text-right font-bold text-amber-300">{{ o.saldo_capital | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                      <td class="p-3 text-slate-300">{{ o.tasa_interes_mensual }}% M.V. / {{ o.plazo_meses }}m</td>
                      <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200">{{ o.estado }}</span></td>
                      <td class="p-3 flex gap-1.5">
                        <button type="button" (click)="obligacionActiva.set(o)" class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer">Amortización</button>
                        @if (o.estado === 'ACTIVA') {
                          <button type="button" (click)="anularObligacion(o)" class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white cursor-pointer">Anular</button>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="7" class="p-6 text-center text-slate-500">Sin obligaciones financieras registradas.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            @if (obligacionActiva(); as ob) {
              <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3 overflow-x-auto">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold text-indigo-300">Tabla de Amortización — {{ ob.numero_obligacion }} {{ ob.nombre_credito }}</h4>
                  <button type="button" (click)="obligacionActiva.set(null)" class="text-xs text-slate-400 hover:text-white cursor-pointer">Cerrar ✕</button>
                </div>
                <table class="w-full text-left text-xs">
                  <thead class="bg-slate-950 text-slate-400 uppercase">
                    <tr>
                      <th class="p-2.5">#</th>
                      <th class="p-2.5">Vencimiento</th>
                      <th class="p-2.5 text-right">Capital</th>
                      <th class="p-2.5 text-right">Interés</th>
                      <th class="p-2.5 text-right">Total Cuota</th>
                      <th class="p-2.5 text-right">Saldo Cap.</th>
                      <th class="p-2.5">Estado</th>
                      <th class="p-2.5">Pagar</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    @for (c of ob.cuotas || []; track c.id) {
                      <tr>
                        <td class="p-2.5 font-mono">{{ c.numero_cuota }}</td>
                        <td class="p-2.5 font-mono">{{ c.fecha_vencimiento }}</td>
                        <td class="p-2.5 text-right text-slate-200">{{ c.valor_capital | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5 text-right text-amber-300">{{ c.valor_interes | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5 text-right font-bold text-white">{{ c.valor_cuota | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5 text-right text-slate-400">{{ c.saldo_capital_resultante | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                        <td class="p-2.5">{{ c.estado }}</td>
                        <td class="p-2.5">
                          @if (c.estado === 'PENDIENTE' && ob.estado === 'ACTIVA') {
                            <button type="button" (click)="cuotaAPagar.set(c)" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer">
                              💸 Pagar (EGR)
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }
    </div>

    <!-- Modal Pagar Cuota -->
    @if (cuotaAPagar(); as cp) {
      <div class="fixed inset-0 bg-slate-950/80 z-50 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs">
          <h3 class="text-sm font-bold text-white">Pagar Cuota #{{ cp.numero_cuota }} ({{ cp.valor_cuota | currency:'COP':'symbol-narrow':'1.0-0' }})</h3>
          <select [(ngModel)]="pagoCuotaForm.cuenta_banco_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
            <option value="">-- Banco Pago --</option>
            @for (b of cuentasBancarias(); track b.id) {
              @if (b.cuenta_puc?.id) {
                <option [value]="b.cuenta_puc!.id">{{ b.banco_nombre }} ({{ b.cuenta_puc!.codigo }})</option>
              }
            }
          </select>
          <input type="date" [(ngModel)]="pagoCuotaForm.fecha_pago" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <input type="text" [(ngModel)]="pagoCuotaForm.referencia_pago" placeholder="Referencia pago / débito automático" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="cuotaAPagar.set(null)" class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarPagoCuota()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">✅ Contabilizar Pago Cuota</button>
          </div>
        </div>
      </div>
    }

    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      [terceros]="terceros()"
      titulo="Seleccionar Entidad Financiera / Acreedor"
      (seleccionado)="onTercero($event)"
    />

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [cuentas]="cuentasPuc()"
      [soloAuxiliares]="true"
      titulo="Seleccionar Cuenta PUC Obligación"
      (cuentaSeleccionada)="onPuc($event)"
    />
  `,
})
export class CentroPasivosComponent implements OnInit {
  readonly cuentasBancarias = input<CuentaBancariaItem[]>([]);
  readonly terceros = input<TerceroItem[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);

  private readonly pasivosService = inject(PasivosService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly notif = inject(NotificationService);

  readonly subtab = signal<'tablero' | 'cuadre' | 'obligaciones'>('tablero');
  readonly tablero = signal<any>(null);
  readonly cuadre = signal<any>(null);
  readonly obligaciones = signal<any[]>([]);
  readonly obligacionActiva = signal<any>(null);
  readonly cuotaAPagar = signal<any>(null);
  readonly tiposFinancieros = signal<ParametroItem[]>([]);

  obForm = {
    nombre_credito: '',
    tipo_pasivo_id: '',
    tercero_id: '',
    cuenta_pasivo_id: '',
    cuenta_interes_id: '',
    monto_capital_inicial: 0,
    tasa_interes_mensual: 1.2,
    plazo_meses: 12,
    fecha_desembolso: new Date().toISOString().slice(0, 10),
    contabilizar_desembolso: false,
    cuenta_banco_desembolso_id: '',
  };
  readonly obTerceroNombre = signal('');
  readonly obPasivoLabel = signal('');
  readonly obInteresLabel = signal('');

  pagoCuotaForm = {
    fecha_pago: new Date().toISOString().slice(0, 10),
    cuenta_banco_id: '',
    referencia_pago: '',
  };

  modalTerceroVisible = signal(false);
  modalPucVisible = signal(false);
  pucTarget = signal<'pasivo' | 'interes'>('pasivo');

  ngOnInit(): void {
    this.cargarTodo();
  }

  cargarTodo(): void {
    this.pasivosService.tableroPasivosUnificado().subscribe({ next: (d) => this.tablero.set(d) });
    this.pasivosService.cuadrePasivosBalance().subscribe({ next: (d) => this.cuadre.set(d) });
    this.pasivosService.listarObligaciones().subscribe({
      next: (d) => {
        this.obligaciones.set(d);
        const act = this.obligacionActiva();
        if (act) {
          this.obligacionActiva.set(d.find((o) => o.id === act.id) || null);
        }
      },
    });
    this.parametrosService.obtenerTiposPasivoObligacion().subscribe({
      next: (d) => this.tiposFinancieros.set(d.filter((t) => t.activo)),
    });
  }

  onTercero(t: TerceroItem): void {
    this.obForm.tercero_id = t.id;
    this.obTerceroNombre.set(`${t.numero_identificacion} - ${t.razon_social || t.nombre_completo}`);
  }

  onPuc(c: CuentaPucLookupItem): void {
    const label = `${c.codigo} - ${c.nombre}`;
    if (this.pucTarget() === 'pasivo') {
      this.obForm.cuenta_pasivo_id = c.id;
      this.obPasivoLabel.set(label);
    } else {
      this.obForm.cuenta_interes_id = c.id;
      this.obInteresLabel.set(label);
    }
  }

  guardarObligacion(): void {
    if (!this.obForm.nombre_credito.trim() || !this.obForm.tercero_id || Number(this.obForm.monto_capital_inicial) <= 0) {
      this.notif.warning('Completa nombre del crédito, entidad financiera y capital inicial.');
      return;
    }
    const payload: any = {
      nombre_credito: this.obForm.nombre_credito.trim(),
      tercero_id: this.obForm.tercero_id,
      monto_capital_inicial: Number(this.obForm.monto_capital_inicial),
      tasa_interes_mensual: Number(this.obForm.tasa_interes_mensual),
      plazo_meses: Number(this.obForm.plazo_meses),
      fecha_desembolso: this.obForm.fecha_desembolso,
      contabilizar_desembolso: this.obForm.contabilizar_desembolso,
    };
    if (this.obForm.tipo_pasivo_id) payload.tipo_pasivo_id = this.obForm.tipo_pasivo_id;
    if (this.obForm.cuenta_pasivo_id) payload.cuenta_pasivo_id = this.obForm.cuenta_pasivo_id;
    if (this.obForm.cuenta_interes_id) payload.cuenta_interes_id = this.obForm.cuenta_interes_id;
    if (this.obForm.contabilizar_desembolso && this.obForm.cuenta_banco_desembolso_id) {
      payload.cuenta_banco_desembolso_id = this.obForm.cuenta_banco_desembolso_id;
    }
    this.pasivosService.crearObligacion(payload).subscribe({
      next: (o) => {
        this.notif.success(`Obligación ${o.numero_obligacion} creada con tabla de amortización.`);
        this.obForm.nombre_credito = '';
        this.obForm.monto_capital_inicial = 0;
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error creando obligación financiera'),
    });
  }

  confirmarPagoCuota(): void {
    const ob = this.obligacionActiva();
    const cu = this.cuotaAPagar();
    if (!ob || !cu || !this.pagoCuotaForm.cuenta_banco_id) {
      this.notif.warning('Selecciona cuenta bancaria de pago.');
      return;
    }
    this.pasivosService.pagarCuotaObligacion(ob.id, cu.id, this.pagoCuotaForm).subscribe({
      next: () => {
        this.notif.success(`Cuota #${cu.numero_cuota} pagada y contabilizada (EGR).`);
        this.cuotaAPagar.set(null);
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error pagando cuota'),
    });
  }

  async anularObligacion(ob: any): Promise<void> {
    const motivo = await this.notif.prompt({
      title: `Anular ${ob.numero_obligacion}`,
      message: 'Indica el motivo de anulación:',
      placeholder: 'Ej: Crédito digitado por error antes de desembolso',
    });
    if (!motivo?.trim()) return;
    this.pasivosService.anularObligacion(ob.id, motivo.trim()).subscribe({
      next: () => {
        this.notif.info('Obligación anulada.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error al anular obligación'),
    });
  }

  imprimirVista(): void {
    window.print();
  }
}
