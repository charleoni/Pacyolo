import { Component, input, output, signal, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NominaService } from '../../../core/services/nomina.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-nomina-definitiva-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (visible() && contrato()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
            <div>
              <h3 class="text-base font-bold text-white">
                {{ resultadoFinal() ? 'Acta Oficial de Liquidación Definitiva' : 'Liquidación Definitiva de Contrato' }} — {{ contrato()!.codigo_contrato }}
              </h3>
              <p class="text-[11px] text-slate-400">
                {{ contrato()!.empleado?.nombre_completo }} · {{ contrato()!.tipo_contrato }} · Salario $ {{ Number(contrato()!.salario_basico) | number:'1.0-0' }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              @if (resultadoFinal()) {
                <button (click)="imprimirActa()" class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer">
                  🖨️ Imprimir Acta / Paz y Salvo
                </button>
              }
              <button (click)="cerrar()" class="px-3 py-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg font-bold cursor-pointer">✕</button>
            </div>
          </div>

          <div class="p-6 overflow-y-auto space-y-5">
            @if (!resultadoFinal()) {
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                <div>
                  <label class="block text-slate-400 mb-1">Fecha de Retiro *</label>
                  <input type="date" [(ngModel)]="fechaRetiro" (ngModelChange)="previsualizar()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Causal de Retiro (Art. 64 CST)</label>
                  <select [(ngModel)]="causalRetiro" (ngModelChange)="previsualizar()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                    <option value="RENUNCIA_VOLUNTARIA">Renuncia Voluntaria</option>
                    <option value="MUTUO_ACUERDO">Mutuo Acuerdo</option>
                    <option value="TERMINACION_OBRA_PLAZO">Vencimiento Plazo / Obra</option>
                    <option value="JUSTA_CAUSA">Despido con Justa Causa</option>
                    <option value="SIN_JUSTA_CAUSA">Sin Justa Causa (Indemniza)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Promedio Variable Reciente ($)</label>
                  <input type="number" min="0" [(ngModel)]="promedioVariable" (ngModelChange)="previsualizar()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Días Salario Pendiente (0-30)</label>
                  <input type="number" min="0" max="30" [(ngModel)]="diasSalarioPendiente" (ngModelChange)="previsualizar()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Otras Deducciones / Préstamos ($)</label>
                  <input type="number" min="0" [(ngModel)]="otrasDeducciones" (ngModelChange)="previsualizar()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Indemnización Manual (Opcional $)</label>
                  <input type="number" min="0" [(ngModel)]="indemnizacionManual" (ngModelChange)="previsualizar()" placeholder="Auto Art. 64 si vacío" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div class="md:col-span-3">
                  <label class="block text-slate-400 mb-1">Observaciones / Motivo Detallado</label>
                  <input type="text" [(ngModel)]="motivoRetiro" placeholder="Ej: Carta de renuncia aceptada / Liquidación final" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
                </div>
              </div>

              @if (preview(); as p) {
                <div class="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div class="flex justify-between items-center border-b border-slate-800 pb-2">
                    <span class="font-bold text-indigo-300 uppercase">Simulación Exacta 360 Días Comerciales CST</span>
                    <span class="font-mono text-slate-400">
                      Antigüedad: {{ p.resumen.dias_totales_contrato }} días · Base Prest.: $ {{ p.resumen.base_prestaciones | number:'1.0-0' }}
                    </span>
                  </div>
                  <div class="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Cesantías ({{ p.resumen.dias_cesantias }}d)</div>
                      <div class="text-sm font-bold text-white">$ {{ p.resumen.cesantias | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Int. Cesantías (12%)</div>
                      <div class="text-sm font-bold text-white">$ {{ p.resumen.intereses_cesantias | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Prima Servicios ({{ p.resumen.dias_prima }}d)</div>
                      <div class="text-sm font-bold text-white">$ {{ p.resumen.prima | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Vacaciones ({{ p.resumen.dias_vacaciones_pendientes }}d pend.)</div>
                      <div class="text-sm font-bold text-white">$ {{ p.resumen.vacaciones | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Salario Pend. ({{ p.resumen.dias_salario_pendiente }}d)</div>
                      <div class="text-sm font-bold text-slate-200">$ {{ p.resumen.salario_pendiente | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Indemnización ({{ p.resumen.dias_indemnizacion_sugeridos }}d)</div>
                      <div class="text-sm font-bold text-amber-300">$ {{ p.resumen.indemnizacion | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-slate-900 p-3 rounded-lg border border-slate-800">
                      <div class="text-[10px] text-slate-400 font-sans">Deducciones / Préstamos</div>
                      <div class="text-sm font-bold text-rose-400">-$ {{ p.resumen.deducciones | number:'1.2-2' }}</div>
                    </div>
                    <div class="bg-emerald-950/50 p-3 rounded-lg border border-emerald-500/30">
                      <div class="text-[10px] text-emerald-300 font-sans font-bold">NETO A LIQUIDAR</div>
                      <div class="text-sm font-black text-emerald-400">$ {{ p.resumen.total_liquidacion | number:'1.2-2' }}</div>
                    </div>
                  </div>
                </div>
              }

              <div class="flex justify-end gap-2 pt-2">
                <button (click)="cerrar()" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
                <button (click)="confirmarLiquidacion()" [disabled]="procesando()" class="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
                  {{ procesando() ? 'Procesando...' : '🏁 Causar Liquidación y Retirar Contrato' }}
                </button>
              </div>
            } @else {
              <!-- ACTA FORMAL MEMBRETADA IMPRIMIBLE (PILAR 2) -->
              <div id="acta-liquidacion-definitiva" class="bg-white text-slate-900 p-6 rounded shadow space-y-4">
                <div class="border-b-2 border-slate-900 pb-3 flex justify-between items-start">
                  <div>
                    <h2 class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</h2>
                    <p class="text-slate-600">NIT: {{ authService.empresaActiva()?.nit }}</p>
                  </div>
                  <div class="text-right">
                    <div class="text-sm font-black text-slate-900 uppercase">Liquidación Definitiva de Contrato</div>
                    <div class="font-mono">Contrato: {{ contrato()!.codigo_contrato }} · Comprobante: {{ resultadoFinal()!.asiento?.numero_comprobante }}</div>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded border">
                  <div><strong>Trabajador:</strong> {{ contrato()!.empleado?.nombre_completo }}</div>
                  <div><strong>Identificación:</strong> {{ contrato()!.empleado?.numero_identificacion }}</div>
                  <div><strong>Cargo:</strong> {{ contrato()!.cargo }}</div>
                  <div><strong>Tipo Contrato:</strong> {{ contrato()!.tipo_contrato }}</div>
                  <div><strong>Fecha Ingreso:</strong> {{ String(contrato()!.fecha_ingreso).split('T')[0] }}</div>
                  <div><strong>Fecha Retiro:</strong> {{ fechaRetiro }} ({{ causalRetiro }})</div>
                  <div><strong>Base Prestaciones:</strong> $ {{ resultadoFinal()!.resumen.base_prestaciones | number:'1.2-2' }}</div>
                  <div><strong>Días Totales (360):</strong> {{ resultadoFinal()!.resumen.dias_totales_contrato }} días</div>
                </div>

                <table class="w-full border-collapse border text-xs">
                  <thead>
                    <tr class="bg-slate-100">
                      <th class="border p-2 text-left">Concepto</th>
                      <th class="border p-2 text-right">Días / Ref.</th>
                      <th class="border p-2 text-right">Valor ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td class="border p-2">Cesantías</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_cesantias }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.cesantias | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2">Intereses sobre Cesantías (12%)</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_cesantias }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.intereses_cesantias | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2">Prima de Servicios Proporcional</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_prima }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.prima | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2">Vacaciones Compensadas en Dinero</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_vacaciones_pendientes }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.vacaciones | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2">Salario Pendiente de Pago</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_salario_pendiente }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.salario_pendiente | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2">Indemnización Legal / Bonificación Retiro</td><td class="border p-2 text-right font-mono">{{ resultadoFinal()!.resumen.dias_indemnizacion_sugeridos }} d</td><td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.indemnizacion | number:'1.2-2' }}</td></tr>
                    <tr><td class="border p-2 text-rose-700">(-) Deducciones / Libranzas / Anticipos</td><td class="border p-2 text-right font-mono">—</td><td class="border p-2 text-right font-mono text-rose-700">-$ {{ resultadoFinal()!.resumen.deducciones | number:'1.2-2' }}</td></tr>
                    <tr class="bg-slate-900 text-white font-black">
                      <td class="border p-2" colspan="2">TOTAL NETO LIQUIDACIÓN DEFINITIVA A PAGAR</td>
                      <td class="border p-2 text-right font-mono">$ {{ resultadoFinal()!.resumen.total_liquidacion | number:'1.2-2' }}</td>
                    </tr>
                  </tbody>
                </table>

                @if (resultadoFinal()!.cune) {
                  <p class="text-[10px] font-mono text-slate-600 break-all">CUNE Soporte DIAN: {{ resultadoFinal()!.cune }}</p>
                }

                <div class="grid grid-cols-3 gap-6 pt-10 text-center text-[11px]">
                  <div class="border-t border-slate-400 pt-1"><strong>ELABORÓ</strong></div>
                  <div class="border-t border-slate-400 pt-1"><strong>APROBÓ (EMPLEADOR)</strong></div>
                  <div class="border-t border-slate-400 pt-1"><strong>RECIBÍ A SATISFACCIÓN (TRABAJADOR)</strong><br />CC {{ contrato()!.empleado?.numero_identificacion }}</div>
                </div>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class NominaDefinitivaModalComponent {
  private readonly nominaService = inject(NominaService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);

  readonly Number = Number;
  readonly String = String;

  visible = input<boolean>(false);
  contrato = input<any | null>(null);
  cerrado = output<void>();
  liquidado = output<void>();

  fechaRetiro = new Date().toISOString().split('T')[0];
  causalRetiro = 'RENUNCIA_VOLUNTARIA';
  promedioVariable = 0;
  diasSalarioPendiente = 0;
  otrasDeducciones = 0;
  indemnizacionManual: number | null = null;
  motivoRetiro = '';

  preview = signal<any | null>(null);
  resultadoFinal = signal<any | null>(null);
  procesando = signal(false);

  constructor() {
    effect(() => {
      const c = this.contrato();
      if (this.visible() && c) {
        this.resultadoFinal.set(null);
        this.indemnizacionManual = null;
        this.previsualizar();
      }
    });
  }

  previsualizar(): void {
    const c = this.contrato();
    if (!c || !this.fechaRetiro) return;
    this.nominaService
      .previsualizarDefinitivaContrato(c.id, {
        fecha_retiro: this.fechaRetiro,
        causal_retiro: this.causalRetiro,
        promedio_variable: Number(this.promedioVariable || 0),
        dias_salario_pendiente: Number(this.diasSalarioPendiente || 0),
        otras_deducciones: Number(this.otrasDeducciones || 0),
        ...(this.indemnizacionManual !== null && this.indemnizacionManual !== undefined
          ? { indemnizacion: Number(this.indemnizacionManual) }
          : {}),
      })
      .subscribe({
        next: (res) => this.preview.set(res),
        error: () => this.preview.set(null),
      });
  }

  async confirmarLiquidacion(): Promise<void> {
    const c = this.contrato();
    if (!c) return;
    const totalEst = this.preview()?.resumen?.total_liquidacion ?? 0;
    const ok = await this.notificaciones.confirm({
      title: `Confirmar Retiro ${c.codigo_contrato}`,
      message: `Se causará la liquidación definitiva por $ ${Number(totalEst).toLocaleString()} y el contrato pasará a estado RETIRADO.`,
      confirmText: 'Liquidar y Retirar',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    this.procesando.set(true);
    this.nominaService
      .liquidarDefinitivaContrato(c.id, {
        fecha_retiro: this.fechaRetiro,
        causal_retiro: this.causalRetiro,
        promedio_variable: Number(this.promedioVariable || 0),
        dias_salario_pendiente: Number(this.diasSalarioPendiente || 0),
        otras_deducciones: Number(this.otrasDeducciones || 0),
        ...(this.indemnizacionManual !== null && this.indemnizacionManual !== undefined
          ? { indemnizacion: Number(this.indemnizacionManual) }
          : {}),
        motivo_retiro: this.motivoRetiro.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.procesando.set(false);
          this.resultadoFinal.set(res);
          this.notificaciones.success(
            `Liquidación definitiva causada (${res.asiento?.numero_comprobante}) por $ ${Number(res.resumen?.total_liquidacion).toLocaleString()}`,
          );
          this.liquidado.emit();
        },
        error: (err) => {
          this.procesando.set(false);
          this.notificaciones.error('Error en liquidación definitiva', err.error?.message || err.message);
        },
      });
  }

  imprimirActa(): void {
    imprimirElementoAislado('acta-liquidacion-definitiva', 'Acta Liquidación Definitiva');
  }

  cerrar(): void {
    this.cerrado.emit();
  }
}
