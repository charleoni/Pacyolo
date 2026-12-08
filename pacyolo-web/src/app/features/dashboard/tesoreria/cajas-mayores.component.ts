import { Component, OnInit, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TesoreriaService, CuentaBancariaItem } from '../../../core/services/tesoreria.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';

@Component({
  selector: 'app-cajas-mayores',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent],
  template: `
    <div class="space-y-6 text-xs">
      <!-- Sub-navegación -->
      <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-3">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" (click)="subtab.set('turnos')" [class]="subtab() === 'turnos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl font-semibold cursor-pointer">
            🧾 Turnos POS & Cuadre Z ({{ turnos().length }})
          </button>
          <button type="button" (click)="subtab.set('cajas')" [class]="subtab() === 'cajas' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl font-semibold cursor-pointer">
            🏪 Cajas Mayores CRUD ({{ cajas().length }})
          </button>
          <button type="button" (click)="subtab.set('traslados')" [class]="subtab() === 'traslados' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl font-semibold cursor-pointer">
            🔁 Consignaciones & Traslados ({{ traslados().length }})
          </button>
        </div>
        <button type="button" (click)="cargarTodo()" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl cursor-pointer">
          🔄 Actualizar
        </button>
      </div>

      <!-- SUBTAB 1: TURNOS Y ARQUEO Z -->
      @if (subtab() === 'turnos') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">Abrir Turno de Caja Mayor / POS</h3>
            <select [(ngModel)]="turnoForm.caja_mayor_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              <option value="">-- Seleccionar Caja Mayor --</option>
              @for (c of cajas(); track c.id) {
                @if (c.activa) {
                  <option [value]="c.id">{{ c.codigo }} - {{ c.nombre }}</option>
                }
              }
            </select>
            <input type="date" [(ngModel)]="turnoForm.fecha_apertura" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <input type="number" min="0" [(ngModel)]="turnoForm.base_inicial" placeholder="Base inicial en efectivo ($)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-emerald-300 font-mono text-right" />
            <button type="button" (click)="abrirTurno()" class="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">
              🔓 Abrir Turno de Caja
            </button>
          </div>

          <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="p-3">Turno</th>
                  <th class="p-3">Caja</th>
                  <th class="p-3">Apertura / Cierre</th>
                  <th class="p-3 text-right">Base Ini.</th>
                  <th class="p-3 text-right">Dif. / Resultado</th>
                  <th class="p-3">Estado</th>
                  <th class="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (t of turnos(); track t.id) {
                  <tr>
                    <td class="p-3 font-mono font-bold text-indigo-300">{{ t.codigo_turno }}</td>
                    <td class="p-3 text-white font-semibold">{{ t.caja_mayor?.nombre || '-' }}</td>
                    <td class="p-3 font-mono text-slate-300">{{ t.fecha_apertura }} {{ t.fecha_cierre ? ('→ ' + t.fecha_cierre) : '' }}</td>
                    <td class="p-3 text-right font-mono">{{ t.base_inicial | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3 text-right font-mono">
                      @if (t.estado === 'CERRADO') {
                        <span [class]="t.resultado === 'CUADRADO' ? 'text-emerald-400' : 'text-amber-300'" class="font-bold">
                          {{ t.resultado }} ({{ t.diferencia_total | currency:'COP':'symbol-narrow':'1.0-0' }})
                        </span>
                      } @else {
                        <span class="text-slate-500">En curso</span>
                      }
                    </td>
                    <td class="p-3">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold" [class]="t.estado === 'ABIERTO' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'">
                        {{ t.estado }}
                      </span>
                    </td>
                    <td class="p-3 text-right space-x-1">
                      @if (t.estado === 'ABIERTO') {
                        <button type="button" (click)="prepararCierreZ(t)" class="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer">
                          🔒 Cerrar & Cuadre Z
                        </button>
                      } @else {
                        <button type="button" (click)="turnoImprimir.set(t)" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                          🖨️ Acta Z
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="p-6 text-center text-slate-500">Sin turnos registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- SUBTAB 2: CRUD CAJAS MAYORES -->
      @if (subtab() === 'cajas') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h3 class="text-sm font-bold text-white">Registrar Caja Mayor / General (110505)</h3>
            <input type="text" [(ngModel)]="cajaForm.codigo" placeholder="Código (ej: CMY-01)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono uppercase" />
            <input type="text" [(ngModel)]="cajaForm.nombre" placeholder="Nombre caja (ej: Caja Principal Mostrador)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <button type="button" (click)="pucTarget.set('caja'); modalPucVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              📑 Cuenta PUC Caja (110505): {{ cajaPucLabel() || 'Seleccionar auxiliar...' }}
            </button>
            <button type="button" (click)="modalTerceroVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              👤 Cajero Responsable: {{ cajaCajeroLabel() || 'Opcional...' }}
            </button>
            <input type="number" min="0" [(ngModel)]="cajaForm.base_sugerida" placeholder="Base sugerida ($)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-right font-mono" />
            <button type="button" (click)="guardarCajaMayor()" class="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer">
              💾 Crear Caja Mayor
            </button>
          </div>

          <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="p-3">Código</th>
                  <th class="p-3">Nombre</th>
                  <th class="p-3">Cuenta PUC</th>
                  <th class="p-3">Estado / Uso</th>
                  <th class="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (c of cajas(); track c.id) {
                  <tr>
                    <td class="p-3 font-mono font-bold text-indigo-300">{{ c.codigo }}</td>
                    <td class="p-3 font-semibold text-white">{{ c.nombre }}</td>
                    <td class="p-3 font-mono text-slate-300">{{ c.cuenta_puc?.codigo }} - {{ c.cuenta_puc?.nombre }}</td>
                    <td class="p-3">
                      <span class="px-2 py-0.5 rounded-full text-[10px]" [class]="c.activa ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'">
                        {{ c.activa ? 'Activa' : 'Inactiva' }}
                      </span>
                      @if (c.en_uso) {
                        <span class="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-indigo-500/20 text-indigo-300">En uso ({{ c.conteo_usos }})</span>
                      }
                    </td>
                    <td class="p-3 text-right space-x-1">
                      <button type="button" (click)="toggleCajaActiva(c)" class="px-2 py-1 rounded bg-slate-800 text-slate-200 cursor-pointer">
                        {{ c.activa ? 'Inactivar' : 'Activar' }}
                      </button>
                      <button type="button" (click)="eliminarCajaMayor(c)" [disabled]="c.en_uso" class="px-2 py-1 rounded bg-rose-700 disabled:opacity-30 text-white cursor-pointer">
                        🗑️
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="p-6 text-center text-slate-500">Sin cajas mayores configuradas.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- SUBTAB 3: TRASLADOS ENTRE CUENTAS PROPIAS -->
      @if (subtab() === 'traslados') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h3 class="text-sm font-bold text-white">Consignación / Traslado de Fondos</h3>
            <input type="date" [(ngModel)]="trasladoForm.fecha_traslado" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <button type="button" (click)="pucTarget.set('trs_origen'); modalPucVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              📤 Cuenta Origen (1105 / 1110): {{ trsOrigenLabel() || 'Seleccionar...' }}
            </button>
            <button type="button" (click)="pucTarget.set('trs_destino'); modalPucVisible.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              📥 Cuenta Destino (1110 / 1105): {{ trsDestinoLabel() || 'Seleccionar...' }}
            </button>
            <input type="number" min="1" [(ngModel)]="trasladoForm.monto" placeholder="Monto a trasladar ($)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-emerald-300 font-mono text-right" />
            <input type="text" [(ngModel)]="trasladoForm.referencia" placeholder="N° consignación / referencia" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            <input type="text" [(ngModel)]="trasladoForm.concepto" placeholder="Concepto (ej: Consignación cierre efectivo)" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <button type="button" (click)="guardarTraslado()" class="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">
              💸 Contabilizar Traslado (AJU)
            </button>
          </div>

          <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="p-3">Código</th>
                  <th class="p-3">Fecha</th>
                  <th class="p-3">Origen → Destino</th>
                  <th class="p-3 text-right">Monto</th>
                  <th class="p-3">Estado</th>
                  <th class="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (tr of traslados(); track tr.id) {
                  <tr>
                    <td class="p-3 font-mono font-bold text-indigo-300">{{ tr.codigo_traslado }}</td>
                    <td class="p-3 font-mono">{{ tr.fecha_traslado }}</td>
                    <td class="p-3">{{ tr.cuenta_origen?.codigo }} → {{ tr.cuenta_destino?.codigo }}<div class="text-[10px] text-slate-400">{{ tr.concepto }}</div></td>
                    <td class="p-3 text-right font-mono font-bold text-emerald-400">{{ tr.monto | currency:'COP':'symbol-narrow':'1.0-0' }}</td>
                    <td class="p-3"><span class="px-2 py-0.5 rounded-full text-[10px]" [class]="tr.estado === 'ANULADO' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'">{{ tr.estado }}</span></td>
                    <td class="p-3 text-right">
                      @if (tr.estado !== 'ANULADO') {
                        <button type="button" (click)="anularTraslado(tr)" class="px-2 py-1 rounded bg-rose-700 text-white cursor-pointer">🚫 Anular</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="p-6 text-center text-slate-500">Sin traslados registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>

    <!-- MODAL CIERRE & CUADRE Z -->
    @if (resumenCierre(); as rc) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 class="text-sm font-bold text-white">🔒 Cierre & Cuadre Z — {{ rc.turno.codigo_turno }}</h3>
            <button type="button" (click)="resumenCierre.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-950 p-3 rounded-xl text-[11px]">
            <div><span class="text-slate-400 block">Base Inicial:</span><strong class="text-white">{{ rc.resumen_calculado.base_inicial | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            <div><span class="text-slate-400 block">Ventas Efectivo:</span><strong class="text-emerald-400">{{ rc.resumen_calculado.total_ventas_efectivo | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            <div><span class="text-slate-400 block">Recaudos RC Efec.:</span><strong class="text-emerald-400">{{ rc.resumen_calculado.total_recaudos_rc | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            <div><span class="text-slate-400 block">Traslados Salida (-):</span><strong class="text-amber-300">{{ rc.resumen_calculado.total_traslados_salidas | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            <div><span class="text-slate-400 block">Ventas Tarjeta:</span><strong class="text-indigo-300">{{ rc.resumen_calculado.total_ventas_tarjeta | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            <div><span class="text-slate-400 block">Efectivo Esperado:</span><strong class="text-cyan-400">{{ rc.resumen_calculado.efectivo_esperado | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block text-slate-300 mb-1">Fecha Cierre</label><input type="date" [(ngModel)]="cierreForm.fecha_cierre" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
            <div><label class="block text-slate-300 mb-1">Efectivo Físico Contado *</label><input type="number" min="0" [(ngModel)]="cierreForm.efectivo_contado" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-emerald-300 font-mono text-right" /></div>
            <div><label class="block text-slate-300 mb-1">Vouchers Tarjeta Contados</label><input type="number" min="0" [(ngModel)]="cierreForm.tarjeta_contada" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-right" /></div>
            <div><label class="block text-slate-300 mb-1">Transferencias / QR Verificados</label><input type="number" min="0" [(ngModel)]="cierreForm.transferencia_contada" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-right" /></div>
            <div class="col-span-2"><input type="text" [(ngModel)]="cierreForm.observaciones_cierre" placeholder="Observaciones del arqueo Z" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" /></div>
          </div>
          <div class="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button type="button" (click)="resumenCierre.set(null)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarCierreZ()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl cursor-pointer">✅ Confirmar Cierre Z</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL ACTA Z IMPRIMIBLE -->
    @if (turnoImprimir(); as tz) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" (click)="turnoImprimir.set(null)">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 space-y-3" (click)="$event.stopPropagation()">
          <div class="flex justify-between print:hidden">
            <span class="font-bold text-white">Acta de Cuadre Diario Z — {{ tz.codigo_turno }}</span>
            <div class="flex gap-2">
              <button type="button" (click)="imprimirActaZ(tz)" class="px-3 py-1 bg-indigo-600 text-white rounded-lg font-bold cursor-pointer">🖨️ Imprimir Acta Z</button>
              <button type="button" (click)="turnoImprimir.set(null)" class="text-slate-400 cursor-pointer">✕</button>
            </div>
          </div>
          <div id="acta-cuadre-z" class="bg-white text-slate-950 p-6 rounded-xl space-y-4">
            <div class="flex justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <h4 class="font-black uppercase text-sm">{{ authService.empresaActiva()?.razon_social }}</h4>
                <div class="text-[11px]">NIT: {{ authService.empresaActiva()?.nit }}</div>
              </div>
              <div class="text-right">
                <div class="font-black text-sm">ACTA CUADRE Z {{ tz.codigo_turno }}</div>
                <div class="text-[11px]">Caja: {{ tz.caja_mayor?.nombre }}</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div>Apertura: <strong>{{ tz.fecha_apertura }}</strong></div>
              <div>Cierre: <strong>{{ tz.fecha_cierre }}</strong></div>
              <div>Base Inicial: <strong>{{ tz.base_inicial | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Ventas Efectivo: <strong>{{ tz.total_ventas_efectivo | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Recaudos RC: <strong>{{ tz.total_recaudos_rc | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Traslados (-): <strong>{{ tz.total_traslados_salidas | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Efectivo Esperado: <strong>{{ tz.efectivo_esperado | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Efectivo Contado: <strong>{{ tz.efectivo_contado | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
              <div>Resultado: <strong>{{ tz.resultado }}</strong></div>
              <div>Diferencia: <strong>{{ tz.diferencia_total | currency:'COP':'symbol-narrow':'1.0-0' }}</strong></div>
            </div>
            <div class="grid grid-cols-2 gap-8 pt-8 text-center text-[11px]">
              <div class="border-t border-slate-400 pt-1"><strong>Cajero Responsable</strong></div>
              <div class="border-t border-slate-400 pt-1"><strong>Supervisor / Tesorería</strong></div>
            </div>
          </div>
        </div>
      </div>
    }

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [cuentas]="cuentasPuc()"
      [soloAuxiliares]="true"
      titulo="Seleccionar Cuenta PUC Caja/Banco"
      (cuentaSeleccionada)="onPuc($event)"
    />

    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      [terceros]="terceros()"
      titulo="Seleccionar Cajero Responsable"
      (seleccionado)="onTercero($event)"
    />
  `,
})
export class CajasMayoresComponent implements OnInit {
  readonly terceros = input<TerceroItem[]>([]);
  readonly cuentasPuc = input<CuentaPucLookupItem[]>([]);
  readonly cuentasBancarias = input<CuentaBancariaItem[]>([]);
  readonly bodegas = input<any[]>([]);

  private readonly tesoreriaService = inject(TesoreriaService);
  private readonly notif = inject(NotificationService);
  public readonly authService = inject(AuthService);

  readonly subtab = signal<'turnos' | 'cajas' | 'traslados'>('turnos');
  readonly cajas = signal<any[]>([]);
  readonly turnos = signal<any[]>([]);
  readonly traslados = signal<any[]>([]);
  readonly resumenCierre = signal<any>(null);
  readonly turnoImprimir = signal<any>(null);

  cajaForm = { codigo: '', nombre: '', cuenta_puc_id: '', cajero_responsable_id: '', base_sugerida: 200000 };
  readonly cajaPucLabel = signal('');
  readonly cajaCajeroLabel = signal('');

  turnoForm = { caja_mayor_id: '', fecha_apertura: new Date().toISOString().slice(0, 10), base_inicial: 200000 };
  cierreForm = {
    fecha_cierre: new Date().toISOString().slice(0, 10),
    efectivo_contado: 0,
    tarjeta_contada: 0,
    transferencia_contada: 0,
    observaciones_cierre: '',
  };

  trasladoForm = {
    fecha_traslado: new Date().toISOString().slice(0, 10),
    cuenta_origen_id: '',
    cuenta_destino_id: '',
    monto: 0,
    referencia: '',
    concepto: '',
  };
  readonly trsOrigenLabel = signal('');
  readonly trsDestinoLabel = signal('');

  modalPucVisible = signal(false);
  pucTarget = signal<'caja' | 'trs_origen' | 'trs_destino'>('caja');
  modalTerceroVisible = signal(false);

  ngOnInit(): void {
    this.cargarTodo();
  }

  cargarTodo(): void {
    this.tesoreriaService.listarCajasMayores().subscribe({ next: (d) => this.cajas.set(d || []) });
    this.tesoreriaService.listarTurnosCaja().subscribe({ next: (d) => this.turnos.set(d || []) });
    this.tesoreriaService.listarTrasladosFondos().subscribe({ next: (d) => this.traslados.set(d || []) });
  }

  onPuc(c: CuentaPucLookupItem): void {
    const label = `${c.codigo} - ${c.nombre}`;
    if (this.pucTarget() === 'caja') {
      this.cajaForm.cuenta_puc_id = c.id;
      this.cajaPucLabel.set(label);
    } else if (this.pucTarget() === 'trs_origen') {
      this.trasladoForm.cuenta_origen_id = c.id;
      this.trsOrigenLabel.set(label);
    } else {
      this.trasladoForm.cuenta_destino_id = c.id;
      this.trsDestinoLabel.set(label);
    }
  }

  onTercero(t: TerceroItem): void {
    this.cajaForm.cajero_responsable_id = t.id;
    this.cajaCajeroLabel.set(`${t.numero_identificacion} - ${t.razon_social || t.nombre_completo}`);
  }

  guardarCajaMayor(): void {
    if (!this.cajaForm.codigo.trim() || !this.cajaForm.nombre.trim() || !this.cajaForm.cuenta_puc_id) {
      this.notif.warning('Completa código, nombre y cuenta PUC de caja mayor.');
      return;
    }
    const payload: any = {
      codigo: this.cajaForm.codigo.trim().toUpperCase(),
      nombre: this.cajaForm.nombre.trim(),
      cuenta_puc_id: this.cajaForm.cuenta_puc_id,
      base_sugerida: Number(this.cajaForm.base_sugerida || 0),
    };
    if (this.cajaForm.cajero_responsable_id) payload.cajero_responsable_id = this.cajaForm.cajero_responsable_id;

    this.tesoreriaService.crearCajaMayor(payload).subscribe({
      next: () => {
        this.notif.success('Caja Mayor creada.');
        this.cajaForm.codigo = '';
        this.cajaForm.nombre = '';
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error creando Caja Mayor'),
    });
  }

  toggleCajaActiva(c: any): void {
    this.tesoreriaService.actualizarCajaMayor(c.id, { activa: !c.activa }).subscribe({
      next: () => this.cargarTodo(),
      error: (e) => this.notif.error(e?.error?.message || 'Error actualizando Caja Mayor'),
    });
  }

  async eliminarCajaMayor(c: any): Promise<void> {
    const ok = await this.notif.confirm(`¿Eliminar Caja Mayor "${c.nombre}"?`);
    if (!ok) return;
    this.tesoreriaService.eliminarCajaMayor(c.id).subscribe({
      next: () => {
        this.notif.success('Caja Mayor eliminada.');
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Protegida por turnos históricos'),
    });
  }

  abrirTurno(): void {
    if (!this.turnoForm.caja_mayor_id) {
      this.notif.warning('Selecciona la Caja Mayor para abrir turno.');
      return;
    }
    this.tesoreriaService.abrirTurnoCaja(this.turnoForm).subscribe({
      next: (t) => {
        this.notif.success(`Turno ${t.codigo_turno} abierto.`);
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error abriendo turno'),
    });
  }

  prepararCierreZ(turno: any): void {
    this.tesoreriaService.resumenTurnoCaja(turno.id).subscribe({
      next: (res) => {
        this.resumenCierre.set(res);
        this.cierreForm = {
          fecha_cierre: new Date().toISOString().slice(0, 10),
          efectivo_contado: Number(res.resumen_calculado.efectivo_esperado || 0),
          tarjeta_contada: Number(res.resumen_calculado.total_ventas_tarjeta || 0),
          transferencia_contada: Number(res.resumen_calculado.total_ventas_transferencia || 0),
          observaciones_cierre: '',
        };
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error calculando cuadre del turno'),
    });
  }

  confirmarCierreZ(): void {
    const rc = this.resumenCierre();
    if (!rc) return;
    this.tesoreriaService.cerrarTurnoCaja(rc.turno.id, this.cierreForm).subscribe({
      next: (cerrado) => {
        this.notif.success(`Turno ${cerrado.codigo_turno} cerrado (${cerrado.resultado}).`);
        this.resumenCierre.set(null);
        this.turnoImprimir.set(cerrado);
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error cerrando turno'),
    });
  }

  guardarTraslado(): void {
    if (!this.trasladoForm.cuenta_origen_id || !this.trasladoForm.cuenta_destino_id || Number(this.trasladoForm.monto) <= 0 || !this.trasladoForm.concepto.trim()) {
      this.notif.warning('Completa cuentas origen/destino, monto y concepto.');
      return;
    }
    this.tesoreriaService.crearTrasladoFondo(this.trasladoForm).subscribe({
      next: (tr) => {
        this.notif.success(`Traslado ${tr.codigo_traslado} contabilizado.`);
        this.trasladoForm.monto = 0;
        this.trasladoForm.referencia = '';
        this.trasladoForm.concepto = '';
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error contabilizando traslado'),
    });
  }

  async anularTraslado(tr: any): Promise<void> {
    const motivo = await this.notif.prompt({
      title: `Anular Traslado ${tr.codigo_traslado}`,
      message: 'Motivo oficial de anulación:',
      placeholder: 'Ej: Consignación duplicada / error en cuenta destino',
    });
    if (!motivo?.trim()) return;
    this.tesoreriaService.anularTrasladoFondo(tr.id, motivo.trim()).subscribe({
      next: () => {
        this.notif.info(`Traslado ${tr.codigo_traslado} anulado.`);
        this.cargarTodo();
      },
      error: (e) => this.notif.error(e?.error?.message || 'Error anulando traslado'),
    });
  }

  imprimirActaZ(tz: any): void {
    imprimirElementoAislado('acta-cuadre-z', `Cuadre Z ${tz.codigo_turno}`);
  }
}
