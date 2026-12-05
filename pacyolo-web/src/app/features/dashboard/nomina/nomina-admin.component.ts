import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { NominaService } from '../../../core/services/nomina.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-nomina-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>🧾</span> Nómina Electrónica & Seguridad Social (UGPP / DIAN)
          </h1>
          <p class="text-sm text-slate-400">
            Liquidación de devengos, deducciones de ley, aportes patronales, provisiones NIIF y XML/CUNE DIAN
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button (click)="pestana.set('liquidacion')" [class]="pestana() === 'liquidacion' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">💵 Liquidación & Pagos</button>
          <button (click)="pestana.set('contratos')" [class]="pestana() === 'contratos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📋 Contratos Laborales</button>
          <button (click)="pestana.set('parametros')" [class]="pestana() === 'parametros' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">⚙️ Parámetros Ley</button>
        </div>
      </div>

      <!-- PESTAÑA 1: LIQUIDACIÓN Y NÓMINA ELECTRÓNICA -->
      @if (pestana() === 'liquidacion') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div class="flex flex-wrap items-end gap-3 text-xs">
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="liqAnio" class="w-20 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Mes</label>
                <input type="number" min="1" max="12" [(ngModel)]="liqMes" class="w-16 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Frecuencia</label>
                <select [(ngModel)]="liqFrecuencia" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="MENSUAL">Mensual</option>
                  <option value="QUINCENAL">Quincenal</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Inicio</label>
                <input type="date" [(ngModel)]="liqInicio" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Fin</label>
                <input type="date" [(ngModel)]="liqFin" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>

            <button (click)="liquidar()" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/20 cursor-pointer">
              ⚡ Liquidar Nómina del Período
            </button>
          </div>

          @for (p of periodos(); track p.id) {
            <div class="border border-slate-800 rounded-2xl overflow-hidden bg-slate-950/50">
              <div class="p-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/70">
                <div>
                  <span class="font-bold text-white text-sm">Nómina {{ p.anio }}-{{ p.mes }} (Período {{ p.numero_periodo }})</span>
                  <span class="ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                    [class]="p.estado === 'PAGADA' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : p.estado === 'CAUSADA' ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' : 'bg-amber-500/10 text-amber-300 border-amber-500/20'">
                    {{ p.estado }}
                  </span>
                  <div class="text-xs text-slate-400 font-mono mt-1">
                    Devengado: $ {{ Number(p.total_devengado) | number:'1.2-2' }} | Deducido: $ {{ Number(p.total_deducido) | number:'1.2-2' }} | Neto a Pagar: <strong class="text-emerald-400">$ {{ Number(p.total_neto_pagar) | number:'1.2-2' }}</strong> | Aportes Pat.: $ {{ Number(p.total_aportes_patronales) | number:'1.2-2' }} | Provisiones: $ {{ Number(p.total_provisiones) | number:'1.2-2' }}
                  </div>
                </div>
                <div class="flex gap-2">
                  @if (p.estado === 'BORRADOR') {
                    <button (click)="causar(p)" class="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">✅ Causar CAU & Generar XML DIAN</button>
                  }
                  @if (p.estado === 'CAUSADA') {
                    <button (click)="abrirModalPago(p)" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">💸 Pagar Nómina (EGR)</button>
                  }
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                    <tr>
                      <th class="py-2 px-3">Empleado</th>
                      <th class="py-2 px-3 text-right">Devengado</th>
                      <th class="py-2 px-3 text-right">Salud + Pensión + FSP</th>
                      <th class="py-2 px-3 text-right">Retefuente</th>
                      <th class="py-2 px-3 text-right">Neto Pagar</th>
                      <th class="py-2 px-3 text-center">DIAN</th>
                      <th class="py-2 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (d of p.detalles || []; track d.id) {
                      <tr>
                        <td class="py-2 px-3">
                          <div class="font-bold text-white">{{ d.contrato?.empleado?.nombre_completo || d.contrato?.codigo_contrato }}</div>
                          <div class="text-[10px] text-slate-400">{{ d.contrato?.cargo }}</div>
                        </td>
                        <td class="py-2 px-3 text-right font-mono">$ {{ Number(d.total_devengado) | number:'1.2-2' }}</td>
                        <td class="py-2 px-3 text-right font-mono text-rose-300">$ {{ (Number(d.deduccion_salud) + Number(d.deduccion_pension) + Number(d.deduccion_fsp)) | number:'1.2-2' }}</td>
                        <td class="py-2 px-3 text-right font-mono">$ {{ Number(d.deduccion_retefuente) | number:'1.2-2' }}</td>
                        <td class="py-2 px-3 text-right font-mono font-bold text-emerald-400">$ {{ Number(d.neto_pagar) | number:'1.2-2' }}</td>
                        <td class="py-2 px-3 text-center">
                          <span class="px-2 py-0.5 rounded text-[10px] font-bold" [class]="d.estado_dian === 'GENERADO' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'">
                            {{ d.estado_dian }}
                          </span>
                        </td>
                        <td class="py-2 px-3 text-right whitespace-nowrap space-x-1">
                          <button (click)="verDesprendible(p, d)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-semibold cursor-pointer">🖨️ Desprendible</button>
                          @if (d.cune) {
                            <button (click)="verXmlDian(d)" class="px-2 py-1 bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 rounded text-[11px] font-semibold cursor-pointer">XML / CUNE</button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          } @empty {
            <div class="py-10 text-center text-slate-500 text-xs">
              Aún no hay nóminas liquidadas. Configura al menos un contrato laboral y haz clic en "Liquidar Nómina del Período".
            </div>
          }
        </div>
      }

      <!-- PESTAÑA 2: CONTRATOS LABORALES -->
      @if (pestana() === 'contratos') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div class="flex justify-between items-center border-b border-slate-800 pb-4">
            <h2 class="text-lg font-bold text-white">Contratos Laborales Activos</h2>
            <button (click)="modalContratoAbierto.set(true)" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">+ Nuevo Contrato</button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                <tr>
                  <th class="py-2.5 px-4">Código</th>
                  <th class="py-2.5 px-4">Empleado</th>
                  <th class="py-2.5 px-4">Cargo</th>
                  <th class="py-2.5 px-4">Tipo Contrato</th>
                  <th class="py-2.5 px-4 text-right">Salario Básico</th>
                  <th class="py-2.5 px-4 text-center">ARL</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (c of contratos(); track c.id) {
                  <tr>
                    <td class="py-2.5 px-4 font-mono font-bold text-indigo-300">{{ c.codigo_contrato }}</td>
                    <td class="py-2.5 px-4 font-semibold text-white">{{ c.empleado?.nombre_completo }} ({{ c.empleado?.numero_identificacion }})</td>
                    <td class="py-2.5 px-4">{{ c.cargo }}</td>
                    <td class="py-2.5 px-4">{{ c.tipo_contrato }}</td>
                    <td class="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">$ {{ Number(c.salario_basico) | number:'1.2-2' }}</td>
                    <td class="py-2.5 px-4 text-center">{{ c.nivel_riesgo_arl }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="py-8 text-center text-slate-500">Sin contratos laborales registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- PESTAÑA 3: PARÁMETROS LEGALES -->
      @if (pestana() === 'parametros') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl max-w-2xl space-y-4 text-xs">
          <h2 class="text-lg font-bold text-white">Parámetros Legales de Nómina — Año {{ paramAnio }}</h2>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-slate-400 mb-1">SMMLV ($)</label>
              <input type="number" [(ngModel)]="paramSmmlv" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Auxilio de Transporte ($)</label>
              <input type="number" [(ngModel)]="paramAux" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor UVT ($)</label>
              <input type="number" [(ngModel)]="paramUvt" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div class="flex items-center gap-2 pt-5">
              <input type="checkbox" [(ngModel)]="paramExoneracion" class="rounded bg-slate-800 border-slate-700" />
              <span class="text-slate-200 font-semibold">Exoneración Art. 114-1 E.T. (&lt; 10 SMMLV)</span>
            </div>
          </div>
          <button (click)="guardarParametros()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Guardar Parámetros</button>
        </div>
      }
    </div>

    <!-- MODAL NUEVO CONTRATO -->
    @if (modalContratoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-4 text-xs">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Nuevo Contrato Laboral</h3>
            <button (click)="modalContratoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>
          <form [formGroup]="formContrato" (ngSubmit)="guardarContrato()" class="space-y-4">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Empleado (Maestro de Terceros) *</label>
              <div class="flex gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                  {{ empleadoSeleccionado() ? empleadoSeleccionado()!.nombre_completo + ' (' + empleadoSeleccionado()!.numero_identificacion + ')' : 'Seleccione empleado...' }}
                </div>
                <button type="button" (click)="modalTerceroVisible.set(true)" class="px-3 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar Empleado</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-300 mb-1">Código Contrato *</label>
                <input type="text" formControlName="codigo_contrato" placeholder="CTR-0001" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Cargo *</label>
                <input type="text" formControlName="cargo" placeholder="Auxiliar Contable" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Tipo de Contrato</label>
                <select formControlName="tipo_contrato" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="TERMINO_INDEFINIDO">Término Indefinido</option>
                  <option value="TERMINO_FIJO">Término Fijo</option>
                  <option value="OBRA_LABOR">Obra o Labor</option>
                  <option value="APRENDIZAJE_SENA">Aprendizaje SENA</option>
                  <option value="PRACTICAS">Prácticas</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Salario Básico ($) *</label>
                <input type="number" formControlName="salario_basico" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Riesgo ARL</label>
                <select formControlName="nivel_riesgo_arl" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="I">Nivel I (0.522%)</option>
                  <option value="II">Nivel II (1.044%)</option>
                  <option value="III">Nivel III (2.436%)</option>
                  <option value="IV">Nivel IV (4.350%)</option>
                  <option value="V">Nivel V (6.960%)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Fecha Ingreso *</label>
                <input type="date" formControlName="fecha_ingreso" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="modalContratoAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
              <button type="submit" [disabled]="formContrato.invalid || !empleadoSeleccionado()" class="px-5 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Guardar Contrato</button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL PAGO NÓMINA -->
    @if (modalPagoAbierto() && periodoAPagar()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 text-xs">
          <h3 class="text-base font-bold text-white">Pagar Nómina (EGR) — $ {{ Number(periodoAPagar()!.total_neto_pagar) | number:'1.2-2' }}</h3>
          <div>
            <label class="block text-slate-400 mb-1">Cuenta Bancaria de Giro (1110) *</label>
            <button type="button" (click)="modalPucBancoVisible.set(true)" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 cursor-pointer">
              {{ bancoPagoSeleccionado() ? bancoPagoSeleccionado()!.codigo + ' - ' + bancoPagoSeleccionado()!.nombre : '🔍 Buscar Banco 1110' }}
            </button>
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Fecha de Egreso</label>
            <input type="date" [(ngModel)]="fechaPagoEgreso" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
          <div class="flex justify-end gap-2">
            <button (click)="modalPagoAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="confirmarPago()" [disabled]="!bancoPagoSeleccionado()" class="px-5 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Emitir Egreso EGR</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL DESPRENDIBLE DE NÓMINA IMPRIMIBLE (PILAR 2) -->
    @if (desprendibleActual()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
            <h3 class="text-sm font-bold text-white">Comprobante de Pago de Nómina</h3>
            <div class="flex gap-2">
              <button (click)="imprimirDesprendible()" class="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir Desprendible</button>
              <button (click)="desprendibleActual.set(null)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer">✕ Cerrar</button>
            </div>
          </div>
          <div class="p-6 overflow-y-auto bg-slate-950/40">
            <div id="documento-desprendible-nomina" class="bg-white text-slate-900 p-6 rounded shadow text-xs">
              <div class="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between">
                <div>
                  <h2 class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</h2>
                  <p class="text-slate-600">NIT: {{ authService.empresaActiva()?.nit }}</p>
                </div>
                <div class="text-right">
                  <span class="text-sm font-black text-indigo-900">DESPRENDIBLE DE NÓMINA</span>
                  <div class="font-mono">Período: {{ desprendibleActual()!.periodo.anio }}-{{ desprendibleActual()!.periodo.mes }}</div>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded border mb-4">
                <div><strong>Empleado:</strong> {{ desprendibleActual()!.detalle.contrato?.empleado?.nombre_completo }}</div>
                <div><strong>Identificación:</strong> {{ desprendibleActual()!.detalle.contrato?.empleado?.numero_identificacion }}</div>
                <div><strong>Cargo:</strong> {{ desprendibleActual()!.detalle.contrato?.cargo }}</div>
                <div><strong>Días Trabajados:</strong> {{ desprendibleActual()!.detalle.dias_trabajados }}</div>
              </div>
              <div class="grid grid-cols-2 gap-4 mb-4">
                <div class="border rounded p-3">
                  <h4 class="font-bold border-b pb-1 mb-2 uppercase">Devengados</h4>
                  <div class="flex justify-between"><span>Sueldo Básico:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.sueldo_basico_periodo) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Auxilio Transporte:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.auxilio_transporte_periodo) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between font-bold border-t mt-2 pt-1"><span>Total Devengado:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.total_devengado) | number:'1.2-2' }}</span></div>
                </div>
                <div class="border rounded p-3">
                  <h4 class="font-bold border-b pb-1 mb-2 uppercase">Deducciones</h4>
                  <div class="flex justify-between"><span>Salud (4%):</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_salud) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Pensión (4%):</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_pension) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Fondo Solidaridad:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_fsp) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between"><span>Retención Fuente:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_retefuente) | number:'1.2-2' }}</span></div>
                  <div class="flex justify-between font-bold border-t mt-2 pt-1"><span>Total Deducido:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.total_deducido) | number:'1.2-2' }}</span></div>
                </div>
              </div>
              <div class="bg-slate-900 text-white p-3 rounded flex justify-between font-black text-sm">
                <span>NETO A PAGAR AL TRABAJADOR:</span>
                <span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.neto_pagar) | number:'1.2-2' }}</span>
              </div>
              @if (desprendibleActual()!.detalle.cune) {
                <p class="mt-3 text-[10px] font-mono text-slate-500 break-all">CUNE DIAN: {{ desprendibleActual()!.detalle.cune }}</p>
              }
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL XML DIAN -->
    @if (xmlVisor()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-3 text-xs">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-white">XML Soporte Nómina Electrónica DIAN (Res. 000013)</h3>
            <button (click)="xmlVisor.set(null)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>
          <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[11px] text-emerald-300 break-all">
            CUNE: {{ xmlVisor()!.cune }}
          </div>
          <pre class="bg-slate-950 p-4 rounded-xl border border-slate-800 text-slate-200 overflow-x-auto max-h-80 text-[11px]">{{ xmlVisor()!.xml_dian }}</pre>
        </div>
      </div>
    }

    <!-- LOOKUPS -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      titulo="Seleccionar Empleado del Maestro de Terceros"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onEmpleadoSeleccionado($event)">
    </app-tercero-lookup-modal>

    <app-puc-lookup-modal
      [(visible)]="modalPucBancoVisible"
      titulo="Seleccionar Banco de Pago (1110)"
      [cuentas]="cuentasBancos()"
      (cuentaSeleccionada)="onBancoPagoSeleccionado($event)">
    </app-puc-lookup-modal>
  `,
})
export class NominaAdminComponent implements OnInit {
  private readonly nominaService = inject(NominaService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  pestana = signal<'liquidacion' | 'contratos' | 'parametros'>('liquidacion');

  contratos = signal<any[]>([]);
  periodos = signal<any[]>([]);
  tercerosDisponibles = signal<TerceroItem[]>([]);
  cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  cuentasBancos = computed(() => this.cuentasPuc().filter((c) => c.codigo.startsWith('1110')));

  modalContratoAbierto = signal(false);
  modalTerceroVisible = signal(false);
  empleadoSeleccionado = signal<TerceroItem | null>(null);

  modalPagoAbierto = signal(false);
  modalPucBancoVisible = signal(false);
  periodoAPagar = signal<any | null>(null);
  bancoPagoSeleccionado = signal<CuentaPucLookupItem | null>(null);
  fechaPagoEgreso = new Date().toISOString().split('T')[0];

  desprendibleActual = signal<{ periodo: any; detalle: any } | null>(null);
  xmlVisor = signal<any | null>(null);

  liqAnio = new Date().getFullYear();
  liqMes = new Date().getMonth() + 1;
  liqFrecuencia = 'MENSUAL';
  liqInicio = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;
  liqFin = new Date().toISOString().split('T')[0];

  paramAnio = new Date().getFullYear();
  paramSmmlv = 1423500;
  paramAux = 200000;
  paramUvt = 49799;
  paramExoneracion = true;

  formContrato: FormGroup;

  constructor() {
    this.formContrato = this.fb.group({
      codigo_contrato: ['', Validators.required],
      cargo: ['', Validators.required],
      tipo_contrato: ['TERMINO_INDEFINIDO', Validators.required],
      salario_basico: [2000000, [Validators.required, Validators.min(1)]],
      nivel_riesgo_arl: ['I', Validators.required],
      fecha_ingreso: [new Date().toISOString().split('T')[0], Validators.required],
    });
  }

  ngOnInit(): void {
    this.cargarTodo();
    this.cargarCatalogos();
  }

  cargarTodo(): void {
    this.nominaService.listarContratos().subscribe({ next: (d) => this.contratos.set(d || []) });
    this.nominaService.listarPeriodos().subscribe({ next: (d) => this.periodos.set(d || []) });
    this.nominaService.obtenerParametros(this.paramAnio).subscribe({
      next: (p) => {
        if (p) {
          this.paramSmmlv = Number(p.smmlv);
          this.paramAux = Number(p.auxilio_transporte);
          this.paramUvt = Number(p.uvt);
          this.paramExoneracion = Boolean(p.aplica_exoneracion_art_114_1);
        }
      },
    });
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http.get<TerceroItem[]>(`http://localhost:3000/api/v1/terceros${query}`).subscribe({
      next: (t) => this.tercerosDisponibles.set(t || []),
    });
    this.http.get<CuentaPucLookupItem[]>(`http://localhost:3000/api/v1/puc/auxiliares${query}`).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
  }

  onEmpleadoSeleccionado(t: TerceroItem): void {
    this.empleadoSeleccionado.set(t);
    this.modalTerceroVisible.set(false);
  }

  guardarContrato(): void {
    if (this.formContrato.invalid || !this.empleadoSeleccionado()) return;
    this.nominaService
      .crearContrato({
        ...this.formContrato.value,
        tercero_id: this.empleadoSeleccionado()!.id,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Contrato laboral registrado.');
          this.modalContratoAbierto.set(false);
          this.cargarTodo();
        },
        error: (err) => this.notificaciones.error('Error al crear contrato', err.error?.message || err.message),
      });
  }

  liquidar(): void {
    this.nominaService
      .liquidarPeriodo({
        anio: this.liqAnio,
        mes: this.liqMes,
        numero_periodo: 1,
        frecuencia: this.liqFrecuencia,
        fecha_inicio: this.liqInicio,
        fecha_fin: this.liqFin,
        fecha_pago: this.liqFin,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Nómina liquidada en borrador.');
          this.cargarTodo();
        },
        error: (err) => this.notificaciones.error('Error al liquidar nómina', err.error?.message || err.message),
      });
  }

  async causar(p: any): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Causar Nómina ${p.anio}-${p.mes}`,
      message: 'Se contabilizará el comprobante CAU y se generarán los XML/CUNE de Nómina Electrónica DIAN.',
      confirmText: 'Causar y Generar XML',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    this.nominaService.causarPeriodo(p.id).subscribe({
      next: (res) => {
        this.notificaciones.success(`Nómina causada (${res.asiento?.numero_comprobante}) con XML/CUNE generado.`);
        this.cargarTodo();
      },
      error: (err) => this.notificaciones.error('Error al causar nómina', err.error?.message || err.message),
    });
  }

  abrirModalPago(p: any): void {
    this.periodoAPagar.set(p);
    this.modalPagoAbierto.set(true);
  }

  onBancoPagoSeleccionado(c: CuentaPucLookupItem): void {
    this.bancoPagoSeleccionado.set(c);
    this.modalPucBancoVisible.set(false);
  }

  confirmarPago(): void {
    const p = this.periodoAPagar();
    const b = this.bancoPagoSeleccionado();
    if (!p || !b) return;
    this.nominaService.pagarPeriodo(p.id, b.id, this.fechaPagoEgreso).subscribe({
      next: (res) => {
        this.notificaciones.success(`Nómina pagada con Egreso ${res.asiento?.numero_comprobante}.`);
        this.modalPagoAbierto.set(false);
        this.cargarTodo();
      },
      error: (err) => this.notificaciones.error('Error al pagar nómina', err.error?.message || err.message),
    });
  }

  guardarParametros(): void {
    this.nominaService
      .guardarParametros({
        anio: this.paramAnio,
        smmlv: this.paramSmmlv,
        auxilio_transporte: this.paramAux,
        uvt: this.paramUvt,
        aplica_exoneracion_art_114_1: this.paramExoneracion,
      })
      .subscribe({
        next: () => this.notificaciones.success('Parámetros de nómina guardados.'),
        error: (err) => this.notificaciones.error('Error al guardar parámetros', err.error?.message || err.message),
      });
  }

  verDesprendible(periodo: any, detalle: any): void {
    this.desprendibleActual.set({ periodo, detalle });
  }

  imprimirDesprendible(): void {
    imprimirElementoAislado('documento-desprendible-nomina', 'Desprendible de Nómina');
  }

  verXmlDian(detalle: any): void {
    this.nominaService.obtenerXmlDetalle(detalle.id).subscribe({
      next: (res) => this.xmlVisor.set(res),
    });
  }
}
