import { Component, OnInit, effect, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { TributarioService } from '../../../core/services/tributario.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { PreAuditoriaTributariaComponent } from './pre-auditoria-tributaria.component';
import { RstPanelComponent } from './rst-panel.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { exportarXlsxMultiHoja } from '../../../core/utils/export.util';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-tributario-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
    PreAuditoriaTributariaComponent,
    RstPanelComponent,
  ],
  template: `
    <div class="space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>🏛️</span> Módulo Tributario, Impuestos & Información Exógena DIAN
          </h1>
          <p class="text-sm text-slate-400">
            Pre-Auditoría, F300 IVA, F350 Retefuente, ICA/ReteICA, Renta F110 & TTD, Pago EGR / LIFO, Exógena Res. 000162 y Certificados
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button (click)="pestana.set('pre_auditoria')" [class]="pestana() === 'pre_auditoria' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">🩺 Pre-Auditoría</button>
          <button (click)="pestana.set('declaraciones')" [class]="pestana() === 'declaraciones' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📑 Declaraciones</button>
          <button (click)="pestana.set('rst')" [class]="pestana() === 'rst' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">🟢 Régimen Simple (RST)</button>
          <button (click)="pestana.set('exogena')" [class]="pestana() === 'exogena' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📤 Exógena DIAN</button>
          <button (click)="pestana.set('mapeos')" [class]="pestana() === 'mapeos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">🔗 Mapeo PUC DIAN</button>
          <button (click)="pestana.set('certificados')" [class]="pestana() === 'certificados' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📜 Certificados</button>
          <a
            routerLink="/dashboard/parametros"
            [queryParams]="{ catalogo: 'reglas-impuestos' }"
            class="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 transition inline-flex items-center gap-1.5"
            title="Configuración global del valor UVT anual y tarifas tributarias en Parámetros"
          >
            <span>⚙️</span>
            <span>UVT & Reglas (Parámetros)</span>
          </a>
        </div>
      </div>

      <!-- PESTAÑA 0: PRE-AUDITORÍA TRIBUTARIA -->
      @if (pestana() === 'pre_auditoria') {
        <app-pre-auditoria-tributaria />
      }

      @if (pestana() === 'rst') {
        <app-rst-panel (liquidada)="cargarDatos(); pestana.set('declaraciones')" />
      }

      <!-- PESTAÑA 1: DECLARACIONES -->
      @if (pestana() === 'declaraciones') {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <!-- F300 IVA -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">Formulario 300 — IVA (Bimestral / Cuatrimestral)</h3>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="ivaAnio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Período</label>
                <input type="number" min="1" max="6" [(ngModel)]="ivaPeriodo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Periodicidad</label>
                <select [(ngModel)]="ivaPeriodicidad" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2">
                  <option value="BIMESTRAL">Bimestral</option>
                  <option value="CUATRIMESTRAL">Cuatrimestral</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Saldo Favor Ant.</label>
                <input type="number" min="0" [(ngModel)]="ivaSaldoFavorAnterior" placeholder="Auto" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <label class="flex items-center gap-2 text-slate-300">
              <input type="checkbox" [(ngModel)]="ivaContabilizarCruce" class="rounded bg-slate-800 border-slate-700" />
              <span>Contabilizar cruce automático de la 2408 (Pilar 1)</span>
            </label>
            <button (click)="liquidarIva()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Liquidar Formulario 300</button>
          </div>

          <!-- F350 RETEFUENTE -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">Formulario 350 — Retención en la Fuente & Autorretención</h3>
            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="reteAnio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Mes</label>
                <input type="number" min="1" max="12" [(ngModel)]="reteMes" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">% Autorret. Dto. 2201</label>
                <input type="number" step="0.1" [(ngModel)]="reteAutoTarifa" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <p class="text-[11px] text-slate-400">
              Si ya existen autorretenciones contabilizadas en la 236575, el motor evita doble cobro y reporta el cálculo teórico solo como comparativo.
            </p>
            <button (click)="liquidarRetefuente()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Liquidar Formulario 350</button>
          </div>

          <!-- ICA / RETEICA -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">ICA Territorial & ReteICA</h3>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label class="block text-slate-400 mb-1">Tipo</label>
                <select [(ngModel)]="icaTipo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2">
                  <option value="ICA">ICA</option>
                  <option value="RETEICA">ReteICA</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="icaAnio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Mes</label>
                <input type="number" min="1" max="12" [(ngModel)]="icaPeriodo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">DANE Mun.</label>
                <input type="text" [(ngModel)]="icaMunicipio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Tarifa x1000</label>
                <input type="number" step="0.01" [(ngModel)]="icaTarifa" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              </div>
            </div>
            <button (click)="liquidarIca()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Liquidar ICA / ReteICA</button>
          </div>

          <!-- RENTA F110 & TTD -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">Provisión Renta F110 & Tasa Mínima (TTD)</h3>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="rentaAnio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">% Renta</label>
                <input type="number" [(ngModel)]="rentaTarifa" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">% TTD Mín.</label>
                <input type="number" [(ngModel)]="rentaTtdMinima" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">No Deduc. ($)</label>
                <input type="number" [(ngModel)]="rentaNoDeducibles" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Anticipo Ant.</label>
                <input type="number" [(ngModel)]="rentaAnticipoAnterior" placeholder="Auto" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <label class="flex items-center gap-2 text-slate-300">
              <input type="checkbox" [(ngModel)]="rentaContabilizar" class="rounded bg-slate-800 border-slate-700" />
              <span>Contabilizar Provisión (5405 vs 2404) y descontar retenciones 1355 en saldo neto</span>
            </label>
            <button (click)="liquidarRenta()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Calcular Provisión Renta</button>
          </div>
        </div>

        <!-- Historial Declaraciones -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
          <h3 class="text-sm font-bold text-white">Borradores, Declaraciones Contabilizadas y Pagos</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Formulario / Tipo</th>
                  <th class="py-2 px-3">Año / Período</th>
                  <th class="py-2 px-3 text-right">Valor a Pagar</th>
                  <th class="py-2 px-3 text-right">Saldo a Favor</th>
                  <th class="py-2 px-3 text-center">Estado / Pago</th>
                  <th class="py-2 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (d of declaraciones(); track d.id) {
                  <tr [class.opacity-50]="d.estado === 'ANULADA'">
                    <td class="py-2 px-3 font-bold text-white">{{ d.tipo }}</td>
                    <td class="py-2 px-3 font-mono">{{ d.anio }} - P{{ d.periodo }}</td>
                    <td class="py-2 px-3 text-right font-mono text-amber-400 font-bold">$ {{ Number(d.valor_a_pagar) | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono text-emerald-400">$ {{ Number(d.saldo_a_favor) | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-center">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                        [class]="d.estado === 'PAGADA'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : d.estado === 'ANULADA'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : d.estado === 'CONTABILIZADA'
                              ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                              : 'bg-slate-800 text-slate-300 border-slate-700'"
                      >
                        {{ d.estado }}
                      </span>
                      @if (d.fecha_pago) {
                        <div class="text-[10px] text-slate-400 mt-0.5 font-mono">{{ d.fecha_pago }} {{ d.referencia_pago ? ('· ' + d.referencia_pago) : '' }}</div>
                      }
                    </td>
                    <td class="py-2 px-3 text-right whitespace-nowrap space-x-1">
                      <button (click)="declaracionVisor.set(d)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-semibold cursor-pointer">🖨️ Ver / Imprimir</button>
                      @if (d.estado !== 'PAGADA' && d.estado !== 'ANULADA' && Number(d.valor_a_pagar) > 0) {
                        <button (click)="abrirModalPago(d)" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-semibold cursor-pointer">💳 Pagar (EGR)</button>
                      }
                      @if (d.estado === 'PAGADA') {
                        <button (click)="abrirModalAnulacion(d, 'ANULAR_PAGO')" class="px-2.5 py-1 bg-amber-700 hover:bg-amber-600 text-white rounded font-semibold cursor-pointer">↩️ Anular Pago</button>
                      }
                      @if (d.estado !== 'PAGADA' && d.estado !== 'ANULADA') {
                        <button (click)="abrirModalAnulacion(d, 'ANULAR_DECL')" class="px-2.5 py-1 bg-rose-900/80 hover:bg-rose-800 text-rose-100 rounded font-semibold cursor-pointer">🚫 Anular</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="py-6 text-center text-slate-500">Sin declaraciones generadas aún.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- PESTAÑA 2: EXÓGENA DIAN -->
      @if (pestana() === 'exogena') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 text-xs">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div class="flex flex-wrap items-end gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Año Gravable</label>
                <input type="number" [(ngModel)]="exoAnio" class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Formato DIAN</label>
                <select [(ngModel)]="exoFormato" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-semibold">
                  <option value="1001">1001 — Pagos y Retenciones (v.10)</option>
                  <option value="1003">1003 — Retenciones que le practicaron (v.7)</option>
                  <option value="1005">1005 — IVA Descontable (v.7)</option>
                  <option value="1006">1006 — IVA Generado (v.8)</option>
                  <option value="1007">1007 — Ingresos Recibidos (v.9)</option>
                  <option value="1008">1008 — Saldo Cuentas por Cobrar (v.7)</option>
                  <option value="1009">1009 — Saldo Cuentas por Pagar (v.7)</option>
                  <option value="1010">1010 — Socios y Accionistas (v.9)</option>
                  <option value="1011">1011 — Información Declaraciones (v.6)</option>
                  <option value="1012">1012 — Saldos Bancos / Inversiones (v.7)</option>
                  <option value="2276">2276 — Ingresos y Retenciones Nómina (v.4)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Tope Cuantías Menores ($)</label>
                <input type="number" [(ngModel)]="exoTope" class="w-32 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <button (click)="generarExogena()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">⚡ Generar Formato</button>
              <button (click)="ejecutarCuadreExogena()" class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer">📊 Cuadre vs Contabilidad</button>
            </div>

            @if (exogenaData()) {
              <div class="flex gap-2">
                <button (click)="descargarArchivo(exogenaData()!.xml, 'Exogena_' + exoFormato + '_' + exoAnio + '.xml', 'application/xml')" class="px-3.5 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">⬇️ XML Res. 000162</button>
                <button (click)="descargarArchivo(exogenaData()!.csv, 'Exogena_' + exoFormato + '_' + exoAnio + '.csv', 'text/csv')" class="px-3.5 py-2 bg-slate-800 border border-slate-700 text-slate-200 rounded-xl font-bold cursor-pointer">⬇️ CSV</button>
                <button (click)="exportarExogenaXlsx()" class="px-3.5 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">📊 Excel (.xlsx)</button>
              </div>
            }
          </div>

          @if (cuadreData()) {
            <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 class="text-sm font-bold text-white">📊 Cuadre Automático Exógena vs Contabilidad ({{ cuadreData()!.anio }})</h4>
                  <p class="text-[11px] text-slate-400">
                    Cuadrados: <strong class="text-emerald-400">{{ cuadreData()!.cuadrados }}</strong> / {{ cuadreData()!.total_cruces }} · Con diferencia: <strong class="text-rose-400">{{ cuadreData()!.con_diferencia }}</strong>
                  </p>
                </div>
                <button (click)="cuadreData.set(null)" class="px-2.5 py-1 bg-slate-800 text-slate-300 rounded cursor-pointer">Ocultar</button>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-slate-300">
                  <thead class="bg-slate-900 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th class="py-2 px-3">Formato</th>
                      <th class="py-2 px-3">Concepto de Control</th>
                      <th class="py-2 px-3 text-right">Total Exógena</th>
                      <th class="py-2 px-3 text-right">Total Contabilidad</th>
                      <th class="py-2 px-3 text-right">Diferencia</th>
                      <th class="py-2 px-3 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800">
                    @for (c of cuadreData()!.cruces; track $index) {
                      <tr>
                        <td class="py-1.5 px-3 font-mono font-bold text-indigo-300">{{ c.formato }}</td>
                        <td class="py-1.5 px-3">{{ c.concepto }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ c.valor_exogena | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ c.valor_contabilidad | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono font-bold" [class]="c.estado === 'CUADRADO' ? 'text-emerald-400' : 'text-rose-400'">$ {{ c.diferencia | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-center">
                          <span class="px-2 py-0.5 rounded text-[10px] font-bold" [class]="c.estado === 'CUADRADO' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'">{{ c.estado }}</span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          @if (exogenaData()) {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th class="py-2 px-3">Concepto</th>
                    <th class="py-2 px-3">TDoc DIAN</th>
                    <th class="py-2 px-3">Número Doc</th>
                    <th class="py-2 px-3">Nombre / Apellidos / Razón Social</th>
                    <th class="py-2 px-3">País / DANE</th>
                    <th class="py-2 px-3 text-right">Valor Principal</th>
                    <th class="py-2 px-3 text-right">Retefuente / Base</th>
                    <th class="py-2 px-3 text-right">ReteIVA / Aux</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800">
                  @for (f of exogenaData()!.filas; track $index) {
                    <tr>
                      <td class="py-2 px-3 font-mono text-indigo-300 font-bold">{{ f.concepto }}</td>
                      <td class="py-2 px-3 font-mono">{{ f.tipo_documento }}</td>
                      <td class="py-2 px-3 font-mono font-bold">{{ f.numero_documento }}{{ f.dv ? '-' + f.dv : '' }}</td>
                      <td class="py-2 px-3">
                        @if (f.primer_apellido || f.primer_nombre) {
                          <span>{{ f.primer_apellido }} {{ f.segundo_apellido }} {{ f.primer_nombre }} {{ f.otros_nombres }}</span>
                        } @else {
                          <span>{{ f.razon_social_o_nombre }}</span>
                        }
                      </td>
                      <td class="py-2 px-3 font-mono">{{ f.pais || '169' }} · {{ f.municipio_dane }}</td>
                      <td class="py-2 px-3 text-right font-mono text-emerald-400 font-bold">$ {{ f.valor_principal | number:'1.2-2' }}</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ f.valor_retencion_o_iva | number:'1.2-2' }}</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ (f.valor_reteiva || f.auxilio_transporte || 0) | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- PESTAÑA 3: MAPEO PUC -> CONCEPTOS DIAN -->
      @if (pestana() === 'mapeos') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-base font-bold text-white">Mapeo Multi-Concepto PUC → Exógena DIAN</h3>
              <p class="text-[11px] text-slate-400">Asigna cada subcuenta PUC a su concepto oficial DIAN (5002 Honorarios, 5004 Servicios, 5005 Arrendamientos, etc.).</p>
            </div>
            <button type="button" (click)="sembrarMapeos()" class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl font-bold cursor-pointer">🌱 Sembrar Mapeos DIAN</button>
          </div>

          <div class="flex flex-wrap items-end gap-3">
            <button type="button" (click)="abrirPucModal('mapeo')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              {{ cuentaMapeo() ? cuentaMapeo()!.codigo + ' - ' + cuentaMapeo()!.nombre : '🔍 Seleccionar Cuenta PUC' }}
            </button>
            <div>
              <label class="block text-slate-400 mb-1">Formato</label>
              <input type="text" [(ngModel)]="mapFormato" placeholder="1001" class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Concepto DIAN</label>
              <input type="text" list="conceptos-dian-sugeridos" [(ngModel)]="mapConcepto" placeholder="5004" class="w-32 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              <datalist id="conceptos-dian-sugeridos">
                <option value="5002">5002 - Honorarios</option>
                <option value="5003">5003 - Comisiones</option>
                <option value="5004">5004 - Servicios</option>
                <option value="5005">5005 - Arrendamientos</option>
                <option value="5006">5006 - Intereses y Rendimientos</option>
                <option value="5007">5007 - Compra Activos Movibles</option>
                <option value="5016">5016 - Otros Costos y Gastos</option>
                <option value="4001">4001 - Ingresos Actividades Ordinarias</option>
                <option value="1301">1301 - Retefuente que le Practicaron</option>
                <option value="1315">1315 - Deudores Clientes</option>
                <option value="2201">2201 - Pasivos Proveedores</option>
              </datalist>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Naturaleza Valor</label>
              <select [(ngModel)]="mapTipoValor" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                <option value="DEBITO_NETO">DEBITO_NETO (Pagos / Activos)</option>
                <option value="CREDITO_NETO">CREDITO_NETO (Ingresos / Pasivos)</option>
                <option value="SALDO_FINAL">SALDO_FINAL (Corte Dic 31)</option>
              </select>
            </div>
            <button (click)="guardarMapeo()" [disabled]="!cuentaMapeo()" class="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Guardar Mapeo</button>
          </div>

          <table class="w-full text-left text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
              <tr>
                <th class="py-2 px-3">Formato</th>
                <th class="py-2 px-3">Concepto DIAN</th>
                <th class="py-2 px-3">Tipo Valor</th>
                <th class="py-2 px-3">Cuenta PUC</th>
                <th class="py-2 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800">
              @for (m of mapeos(); track m.id) {
                <tr>
                  <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ m.formato_dian }}</td>
                  <td class="py-2 px-3 font-mono font-bold">{{ m.concepto_dian }}</td>
                  <td class="py-2 px-3 font-mono text-slate-400">{{ m.tipo_valor }}</td>
                  <td class="py-2 px-3 font-mono">{{ m.cuenta?.codigo }} - {{ m.cuenta?.nombre }}</td>
                  <td class="py-2 px-3 text-right">
                    <button (click)="eliminarMapeo(m)" class="px-2 py-1 bg-rose-950/60 hover:bg-rose-900 text-rose-300 rounded font-semibold cursor-pointer">🗑️</button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="py-6 text-center text-slate-500">Sin mapeos configurados. Usa <strong>🌱 Sembrar Mapeos DIAN</strong> para iniciar.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- PESTAÑA 4: CERTIFICADOS TRIBUTARIOS FORMALES -->
      @if (pestana() === 'certificados') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 text-xs">
          <div class="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div class="flex flex-wrap items-end gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Tercero / Empleado</label>
                <button type="button" (click)="modalTerceroVisible.set(true)" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
                  {{ terceroCertificado() ? terceroCertificado()!.numero_identificacion + ' - ' + (terceroCertificado()!.razon_social || terceroCertificado()!.nombre_completo) : '🔍 Buscar Tercero / Empleado' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Año</label>
                <input type="number" [(ngModel)]="certAnio" class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Tipo Certificado</label>
                <select [(ngModel)]="certTipo" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-semibold">
                  <option value="RETEFUENTE">Certificado de Retefuente (Art. 381 E.T.)</option>
                  <option value="RETEIVA">Certificado de ReteIVA</option>
                  <option value="RETEICA">Certificado de ReteICA</option>
                  <option value="FORMULARIO_220">Formulario 220 (Empleados)</option>
                </select>
              </div>
              <button (click)="generarCertificado()" [disabled]="!terceroCertificado()" class="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Generar Certificado</button>
              <button (click)="enviarCertificadosMasivo()" [disabled]="enviandoMasivoCert()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer">
                {{ enviandoMasivoCert() ? 'Enviando...' : '📧 Enviar Masivo por Email' }}
              </button>
            </div>

            @if (certificadoData()) {
              <button (click)="imprimirCertificado()" class="px-4 py-2 bg-slate-800 border border-slate-700 text-white rounded-xl font-bold cursor-pointer">🖨️ Imprimir Certificado Formal</button>
            }
          </div>

          @if (resumenEnvioMasivo(); as env) {
            <div class="bg-slate-950/70 border border-indigo-500/30 rounded-xl p-4 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-bold text-indigo-300">
                  📧 Resultado Envío Masivo {{ env.tipo }} ({{ env.anio }}) — Procesados: {{ env.total_procesados }} · SMTP: {{ env.enviados_smtp }} · Simulados sin SMTP: {{ env.simulados_sin_smtp }} · Sin Email: {{ env.sin_email }}
                </div>
                <button (click)="resumenEnvioMasivo.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
              </div>
              <div class="max-h-40 overflow-y-auto divide-y divide-slate-800">
                @for (r of env.detalle; track r.tercero_id) {
                  <div class="py-1 flex justify-between text-[11px]">
                    <span>{{ r.nombre }} ({{ r.email || 'sin correo' }})</span>
                    <span [class]="r.estado === 'SMTP' ? 'text-emerald-400' : r.estado === 'SIMULADO_SIN_SMTP' ? 'text-amber-300' : 'text-rose-400'">{{ r.estado }}</span>
                  </div>
                }
              </div>
            </div>
          }

          @if (certificadoData()) {
            <div id="documento-certificado-tributario" class="bg-white text-slate-900 p-8 rounded shadow space-y-5">
              <div class="border-b-2 border-slate-900 pb-3 flex justify-between items-start">
                <div>
                  <h2 class="text-base font-black uppercase">{{ certificadoData()!.agente_retenedor?.razon_social || certificadoData()!.empleador?.razon_social || authService.empresaActiva()?.razon_social }}</h2>
                  <p class="text-slate-700">NIT: {{ certificadoData()!.agente_retenedor?.nit || certificadoData()!.empleador?.nit || authService.empresaActiva()?.nit }}</p>
                  @if (certificadoData()!.agente_retenedor?.direccion || certificadoData()!.empleador?.direccion) {
                    <p class="text-[11px] text-slate-500">{{ certificadoData()!.agente_retenedor?.direccion || certificadoData()!.empleador?.direccion }}</p>
                  }
                </div>
                <div class="text-right">
                  <div class="text-sm font-black text-indigo-900">{{ certificadoData()!.certificado }}</div>
                  <div class="font-mono font-bold">Año Gravable: {{ certificadoData()!.anio }}</div>
                  <div class="text-[11px] text-slate-500">Expedido: {{ certificadoData()!.fecha_expedicion }}</div>
                </div>
              </div>

              @if (certTipo !== 'FORMULARIO_220') {
                <div class="bg-slate-50 p-3 rounded border grid grid-cols-2 gap-2">
                  <div><strong>Sujeto Retenido:</strong> {{ certificadoData()!.sujeto_retenido?.razon_social }}</div>
                  <div><strong>Identificación:</strong> TDoc {{ certificadoData()!.sujeto_retenido?.tipo_identificacion }} · {{ certificadoData()!.sujeto_retenido?.numero_identificacion }}{{ certificadoData()!.sujeto_retenido?.digito_verificacion !== '' ? '-' + certificadoData()!.sujeto_retenido?.digito_verificacion : '' }}</div>
                  @if (certificadoData()!.sujeto_retenido?.direccion) {
                    <div><strong>Dirección:</strong> {{ certificadoData()!.sujeto_retenido?.direccion }}</div>
                  }
                  <div><strong>Municipio DANE:</strong> {{ certificadoData()!.sujeto_retenido?.municipio_dane }}</div>
                </div>
                <table class="w-full border-collapse">
                  <thead>
                    <tr class="bg-slate-900 text-white">
                      <th class="py-2 px-3 text-left">Cuenta</th>
                      <th class="py-2 px-3 text-left">Concepto de Retención</th>
                      <th class="py-2 px-3 text-right">Base Gravable</th>
                      <th class="py-2 px-3 text-right">Valor Retenido</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of certificadoData()!.conceptos; track c.codigo_puc) {
                      <tr class="border-b">
                        <td class="py-1.5 px-3 font-mono">{{ c.codigo_puc }}</td>
                        <td class="py-1.5 px-3">{{ c.concepto }}</td>
                        <td class="py-1.5 px-3 text-right font-mono">$ {{ c.base_gravable | number:'1.2-2' }}</td>
                        <td class="py-1.5 px-3 text-right font-mono font-bold">$ {{ c.valor_retenido | number:'1.2-2' }}</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="4" class="py-4 text-center text-slate-500">Sin retenciones practicadas a este tercero en el año {{ certificadoData()!.anio }}.</td></tr>
                    }
                  </tbody>
                  <tfoot>
                    <tr class="bg-slate-100 font-black border-t-2 border-slate-900">
                      <td colspan="2" class="py-2 px-3 text-right">TOTALES CERTIFICADOS:</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ certificadoData()!.total_base | number:'1.2-2' }}</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ certificadoData()!.total_retenido | number:'1.2-2' }}</td>
                    </tr>
                  </tfoot>
                </table>
              } @else {
                <div class="bg-slate-50 p-3 rounded border">
                  <strong>Trabajador:</strong> {{ certificadoData()!.trabajador?.nombre_completo }} | <strong>Documento:</strong> TDoc {{ certificadoData()!.trabajador?.tipo_identificacion }} · {{ certificadoData()!.trabajador?.numero_identificacion }}
                </div>
                <div class="space-y-1.5 max-w-xl">
                  <div class="flex justify-between py-1 border-b"><span>Pagos por Salarios y Devengos:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.pagos_salarios_y_devengos | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Auxilio de Transporte:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.auxilio_transporte | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Cesantías e Intereses Provisionados:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.cesantias_e_intereses_provisionados | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Aportes Obligatorios Salud:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.aportes_salud_trabajador | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Aportes Pensión + FSP:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.aportes_pension_y_fsp_trabajador | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-2 bg-slate-900 text-white px-3 font-black rounded"><span>Valor Retención en la Fuente Laboral:</span><span class="font-mono">$ {{ certificadoData()!.totales?.valor_retencion_en_la_fuente | number:'1.2-2' }}</span></div>
                </div>
              }

              <p class="text-[10px] text-slate-500 pt-2 border-t">
                Certificado expedido conforme al Art. 381 del Estatuto Tributario. Válido sin firma autógrafa de acuerdo con el Art. 10 del Decreto Reglamentario 836 de 1991. Las sumas aquí certificadas corresponden a los registros contables oficiales del año gravable.
              </p>

              <div class="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div class="border-t border-slate-400 pt-1">Elaboró</div>
                <div class="border-t border-slate-400 pt-1">Contador Público / T.P.</div>
                <div class="border-t border-slate-400 pt-1">Representante Legal</div>
              </div>
            </div>
          }
        </div>
      }
    </div>

    <!-- MODAL VISOR DECLARACIÓN IMPRIMIBLE -->
    @if (declaracionVisor()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
            <h3 class="text-sm font-bold text-white">Borrador Oficial — {{ declaracionVisor()!.tipo }}</h3>
            <div class="flex gap-2">
              <button (click)="imprimirDeclaracion()" class="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir Borrador</button>
              <button (click)="declaracionVisor.set(null)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer">✕ Cerrar</button>
            </div>
          </div>
          <div class="p-6 overflow-y-auto bg-slate-950/40">
            <div id="documento-declaracion-oficial" class="bg-white text-slate-900 p-6 rounded shadow text-xs space-y-4">
              <div class="border-b-2 border-slate-900 pb-3 flex justify-between">
                <div>
                  <h2 class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</h2>
                  <p>NIT: {{ authService.empresaActiva()?.nit }}</p>
                </div>
                <div class="text-right">
                  <span class="font-black text-indigo-900">{{ declaracionVisor()!.tipo }}</span>
                  <div class="font-mono">Año {{ declaracionVisor()!.anio }} — Período {{ declaracionVisor()!.periodo }}</div>
                  <div class="text-[11px] font-bold">Estado: {{ declaracionVisor()!.estado }}</div>
                </div>
              </div>

              @if (declaracionVisor()!.datos_liquidacion?.renglones; as rengs) {
                @if (isArray(rengs)) {
                  <table class="w-full border-collapse">
                    <thead>
                      <tr class="bg-slate-900 text-white">
                        <th class="py-1.5 px-2 text-left">PUC</th>
                        <th class="py-1.5 px-2 text-left">Concepto</th>
                        <th class="py-1.5 px-2 text-right">Base Gravable</th>
                        <th class="py-1.5 px-2 text-right">Valor Liquidado</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (rg of rengs; track $index) {
                        <tr class="border-b">
                          <td class="py-1 px-2 font-mono">{{ rg.codigo_puc }}</td>
                          <td class="py-1 px-2">{{ rg.concepto }}</td>
                          <td class="py-1 px-2 text-right font-mono">$ {{ Number(rg.base_gravable || 0) | number:'1.2-2' }}</td>
                          <td class="py-1 px-2 text-right font-mono font-bold">$ {{ Number(rg.valor_retenido || 0) | number:'1.2-2' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                } @else {
                  <div class="space-y-1 border rounded p-3 bg-slate-50">
                    @for (kv of objectEntries(rengs); track kv[0]) {
                      <div class="flex justify-between py-1 border-b last:border-b-0">
                        <span class="uppercase font-medium text-slate-600">{{ kv[0].replace(/_/g, ' ') }}</span>
                        <span class="font-mono font-bold">$ {{ Number(kv[1] || 0) | number:'1.2-2' }}</span>
                      </div>
                    }
                  </div>
                }
              } @else {
                <div class="space-y-1 border rounded p-3 bg-slate-50">
                  @for (kv of objectEntries(declaracionVisor()!.datos_liquidacion || {}); track kv[0]) {
                    <div class="flex justify-between py-1 border-b last:border-b-0">
                      <span class="uppercase font-medium text-slate-600">{{ kv[0].replace(/_/g, ' ') }}</span>
                      <span class="font-mono font-bold">{{ kv[1] }}</span>
                    </div>
                  }
                </div>
              }

              <div class="bg-slate-900 text-white p-3 rounded flex justify-between font-black">
                <span>VALOR A PAGAR: $ {{ Number(declaracionVisor()!.valor_a_pagar) | number:'1.2-2' }}</span>
                <span>SALDO A FAVOR: $ {{ Number(declaracionVisor()!.saldo_a_favor) | number:'1.2-2' }}</span>
              </div>

              <div class="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div class="border-t border-slate-400 pt-1">Elaboró</div>
                <div class="border-t border-slate-400 pt-1">Revisó / Contador</div>
                <div class="border-t border-slate-400 pt-1">Aprobó</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL PAGO DECLARACIÓN (EGR) -->
    @if (declaracionPago()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center">
            <h3 class="text-sm font-bold text-white">Registrar Pago (EGR) — {{ declaracionPago()!.tipo }}</h3>
            <button (click)="declaracionPago.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>
          <div class="p-5 space-y-4 text-xs">
            <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 flex justify-between">
              <span class="text-slate-400">Valor a Desembolsar:</span>
              <strong class="text-amber-400 font-mono text-sm">$ {{ Number(declaracionPago()!.valor_a_pagar) | number:'1.2-2' }}</strong>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Fecha de Pago *</label>
                <input type="date" [(ngModel)]="pagoFecha" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Referencia PSE / Planilla</label>
                <input type="text" [(ngModel)]="pagoReferencia" placeholder="Ej: PSE-DIAN-12345" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Bancaria / Caja (Salida 1110 / 1105) *</label>
              <button type="button" (click)="abrirPucModal('banco_pago')" class="w-full text-left bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2.5 text-slate-200 cursor-pointer">
                {{ cuentaBancoPago() ? (cuentaBancoPago()!.codigo + ' · ' + cuentaBancoPago()!.nombre) : '🔍 Seleccionar Cuenta Banco / Caja PUC' }}
              </button>
            </div>
          </div>
          <div class="p-4 border-t border-slate-800 bg-slate-950/60 flex justify-end gap-2 text-xs">
            <button (click)="declaracionPago.set(null)" class="px-4 py-2 border border-slate-700 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
            <button (click)="confirmarPago()" [disabled]="!cuentaBancoPago() || procesandoAccion()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl disabled:opacity-50 cursor-pointer">
              {{ procesandoAccion() ? 'Contabilizando...' : '💳 Confirmar Pago EGR' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL ANULACIÓN CONTROLADA (SIN WINDOW.PROMPT) -->
    @if (declaracionAnular()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center">
            <h3 class="text-sm font-bold text-white">
              {{ anularModo() === 'ANULAR_PAGO' ? 'Anular Comprobante de Pago (LIFO Paso 1)' : 'Anular Declaración Tributaria (LIFO)' }}
            </h3>
            <button (click)="declaracionAnular.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>
          <div class="p-5 space-y-3 text-xs">
            <p class="text-slate-300">
              {{ anularModo() === 'ANULAR_PAGO'
                ? 'Se reversará contablemente el Comprobante de Egreso (EGR) y la declaración volverá a su estado previo.'
                : 'Se anulará el documento tributario y, si estaba contabilizada, se reversará su asiento AJU en el Libro Diario.' }}
            </p>
            <div>
              <label class="block text-slate-400 mb-1">Motivo de Anulación (Obligatorio para Pista Auditoría) *</label>
              <textarea [(ngModel)]="anularMotivo" rows="3" placeholder="Describe el motivo..." class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2"></textarea>
            </div>
          </div>
          <div class="p-4 border-t border-slate-800 bg-slate-950/60 flex justify-end gap-2 text-xs">
            <button (click)="declaracionAnular.set(null)" class="px-4 py-2 border border-slate-700 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
            <button (click)="confirmarAnulacion()" [disabled]="!anularMotivo.trim() || procesandoAccion()" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl disabled:opacity-50 cursor-pointer">
              Confirmar Reversión LIFO
            </button>
          </div>
        </div>
      </div>
    }

    <!-- LOOKUPS -->
    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [titulo]="pucModalTarget() === 'banco_pago' ? 'Seleccionar Cuenta Bancaria / Caja (Pago EGR)' : 'Seleccionar Cuenta PUC para Mapeo DIAN'"
      [cuentas]="cuentasPuc()"
      (cuentaSeleccionada)="onCuentaSeleccionada($event)">
    </app-puc-lookup-modal>

    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      titulo="Seleccionar Tercero / Empleado para Certificado"
      [terceros]="terceros()"
      (seleccionado)="onTerceroSeleccionado($event)">
    </app-tercero-lookup-modal>
  `,
})
export class TributarioAdminComponent implements OnInit {
  private readonly tributarioService = inject(TributarioService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly Number = Number;
  readonly isArray = Array.isArray;
  readonly objectEntries = Object.entries;

  pestana = signal<'pre_auditoria' | 'declaraciones' | 'rst' | 'exogena' | 'mapeos' | 'certificados'>('declaraciones');
  enviandoMasivoCert = signal(false);
  resumenEnvioMasivo = signal<any | null>(null);

  declaraciones = signal<any[]>([]);
  declaracionVisor = signal<any | null>(null);
  declaracionPago = signal<any | null>(null);
  declaracionAnular = signal<any | null>(null);
  anularModo = signal<'ANULAR_PAGO' | 'ANULAR_DECL'>('ANULAR_DECL');
  anularMotivo = '';
  procesandoAccion = signal(false);

  pagoFecha = new Date().toISOString().slice(0, 10);
  pagoReferencia = '';
  cuentaBancoPago = signal<CuentaPucLookupItem | null>(null);

  mapeos = signal<any[]>([]);
  exogenaData = signal<any | null>(null);
  cuadreData = signal<any | null>(null);
  certificadoData = signal<any | null>(null);

  cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  terceros = signal<TerceroItem[]>([]);
  modalPucVisible = signal(false);
  pucModalTarget = signal<'mapeo' | 'banco_pago'>('mapeo');
  modalTerceroVisible = signal(false);
  cuentaMapeo = signal<CuentaPucLookupItem | null>(null);
  terceroCertificado = signal<TerceroItem | null>(null);

  ivaAnio = new Date().getFullYear();
  ivaPeriodo = 5;
  ivaPeriodicidad: 'BIMESTRAL' | 'CUATRIMESTRAL' = 'BIMESTRAL';
  ivaContabilizarCruce = false;
  ivaSaldoFavorAnterior: number | null = null;

  reteAnio = new Date().getFullYear();
  reteMes = new Date().getMonth() + 1;
  reteAutoTarifa = 0.4;

  icaTipo: 'ICA' | 'RETEICA' = 'ICA';
  icaAnio = new Date().getFullYear();
  icaPeriodo = new Date().getMonth() + 1;
  icaMunicipio = '11001';
  icaTarifa = 9.66;

  rentaAnio = new Date().getFullYear();
  rentaTarifa = 35;
  rentaTtdMinima = 15;
  rentaNoDeducibles = 0;
  rentaAnticipoAnterior: number | null = null;
  rentaContabilizar = false;

  exoAnio = new Date().getFullYear();
  exoFormato = '1001';
  exoTope = 100000;

  mapFormato = '1001';
  mapConcepto = '5004';
  mapTipoValor = 'DEBITO_NETO';

  certAnio = new Date().getFullYear();
  certTipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA' | 'FORMULARIO_220' = 'RETEFUENTE';

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.declaracionVisor.set(null);
        this.declaracionPago.set(null);
        this.declaracionAnular.set(null);
        this.exogenaData.set(null);
        this.cuadreData.set(null);
        this.certificadoData.set(null);
        this.cargarDatos();
        this.cargarCatalogos();
      }
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((q) => {
      const tab = q.get('tab');
      if (tab && ['pre_auditoria', 'declaraciones', 'rst', 'exogena', 'mapeos', 'certificados'].includes(tab)) {
        this.pestana.set(tab as any);
      }
    });
    this.cargarDatos();
    this.cargarCatalogos();
  }

  cargarDatos(): void {
    this.tributarioService.listarDeclaraciones().subscribe({ next: (d) => this.declaraciones.set(d || []) });
    this.tributarioService.listarMapeos().subscribe({ next: (m) => this.mapeos.set(m || []) });
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${query}`).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.http.get<TerceroItem[]>(`${environment.apiUrl}/terceros${query}`).subscribe({
      next: (t) => this.terceros.set(t || []),
    });
  }

  liquidarIva(): void {
    this.tributarioService
      .liquidarIva300({
        anio: this.ivaAnio,
        periodo: this.ivaPeriodo,
        periodicidad: this.ivaPeriodicidad,
        contabilizar_cruce: this.ivaContabilizarCruce,
        ...(this.ivaSaldoFavorAnterior !== null && this.ivaSaldoFavorAnterior !== undefined
          ? { saldo_favor_anterior: Number(this.ivaSaldoFavorAnterior) }
          : {}),
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Formulario 300 liquidado.');
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error en IVA F300', err.error?.message || err.message),
      });
  }

  liquidarRetefuente(): void {
    this.tributarioService
      .liquidarRetefuente350({
        anio: this.reteAnio,
        mes: this.reteMes,
        tarifa_autorretencion_especial: this.reteAutoTarifa,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Formulario 350 liquidado.');
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error en Retefuente F350', err.error?.message || err.message),
      });
  }

  liquidarIca(): void {
    this.tributarioService
      .liquidarIca({
        anio: this.icaAnio,
        periodo: this.icaPeriodo,
        municipio_dane: this.icaMunicipio,
        tarifa_por_mil: this.icaTarifa,
        tipo: this.icaTipo,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success(`${this.icaTipo} liquidado.`);
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error en ICA', err.error?.message || err.message),
      });
  }

  liquidarRenta(): void {
    this.tributarioService
      .liquidarRenta110({
        anio: this.rentaAnio,
        tarifa_renta: this.rentaTarifa,
        ttd_minima_porcentaje: this.rentaTtdMinima,
        gastos_no_deducibles_adicionales: this.rentaNoDeducibles,
        ...(this.rentaAnticipoAnterior !== null && this.rentaAnticipoAnterior !== undefined
          ? { anticipo_renta_anio_anterior: Number(this.rentaAnticipoAnterior) }
          : {}),
        contabilizar_provision: this.rentaContabilizar,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Provisión Renta F110 & TTD calculada.');
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error en Renta F110', err.error?.message || err.message),
      });
  }

  abrirModalPago(decl: any): void {
    this.declaracionPago.set(decl);
    this.pagoFecha = new Date().toISOString().slice(0, 10);
    this.pagoReferencia = '';
    this.cuentaBancoPago.set(null);
  }

  confirmarPago(): void {
    const decl = this.declaracionPago();
    const banco = this.cuentaBancoPago();
    if (!decl || !banco) return;
    this.procesandoAccion.set(true);
    this.tributarioService
      .pagarDeclaracion(decl.id, {
        fecha_pago: this.pagoFecha,
        cuenta_banco_id: banco.id,
        ...(this.pagoReferencia.trim() ? { referencia_pago: this.pagoReferencia.trim() } : {}),
      })
      .subscribe({
        next: () => {
          this.procesandoAccion.set(false);
          this.declaracionPago.set(null);
          this.notificaciones.success('Pago contabilizado con Comprobante de Egreso (EGR).');
          this.cargarDatos();
        },
        error: (err) => {
          this.procesandoAccion.set(false);
          this.notificaciones.error('Error registrando pago', err.error?.message || err.message);
        },
      });
  }

  abrirModalAnulacion(decl: any, modo: 'ANULAR_PAGO' | 'ANULAR_DECL'): void {
    this.declaracionAnular.set(decl);
    this.anularModo.set(modo);
    this.anularMotivo = '';
  }

  confirmarAnulacion(): void {
    const decl = this.declaracionAnular();
    if (!decl || !this.anularMotivo.trim()) return;
    this.procesandoAccion.set(true);
    const obs =
      this.anularModo() === 'ANULAR_PAGO'
        ? this.tributarioService.anularPagoDeclaracion(decl.id, this.anularMotivo.trim())
        : this.tributarioService.anularDeclaracion(decl.id, this.anularMotivo.trim());

    obs.subscribe({
      next: () => {
        this.procesandoAccion.set(false);
        this.declaracionAnular.set(null);
        this.notificaciones.success('Reversión ejecutada correctamente.');
        this.cargarDatos();
      },
      error: (err) => {
        this.procesandoAccion.set(false);
        this.notificaciones.error('Bloqueo / Error en anulación', err.error?.message || err.message);
      },
    });
  }

  generarExogena(): void {
    this.tributarioService.generarExogena(this.exoAnio, this.exoFormato, this.exoTope).subscribe({
      next: (res) => this.exogenaData.set(res),
      error: (err) => this.notificaciones.error('Error en Exógena', err.error?.message || err.message),
    });
  }

  ejecutarCuadreExogena(): void {
    this.tributarioService.cuadreExogena(this.exoAnio).subscribe({
      next: (res) => this.cuadreData.set(res),
      error: (err) => this.notificaciones.error('Error calculando cuadre', err.error?.message || err.message),
    });
  }

  abrirPucModal(target: 'mapeo' | 'banco_pago'): void {
    this.pucModalTarget.set(target);
    this.modalPucVisible.set(true);
  }

  onCuentaSeleccionada(c: CuentaPucLookupItem): void {
    if (this.pucModalTarget() === 'banco_pago') {
      this.cuentaBancoPago.set(c);
    } else {
      this.cuentaMapeo.set(c);
    }
    this.modalPucVisible.set(false);
  }

  guardarMapeo(): void {
    if (!this.cuentaMapeo()) return;
    this.tributarioService
      .guardarMapeo({
        cuenta_id: this.cuentaMapeo()!.id,
        formato_dian: this.mapFormato,
        concepto_dian: this.mapConcepto,
        tipo_valor: this.mapTipoValor,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Mapeo DIAN guardado.');
          this.cargarDatos();
        },
        error: (err) => this.notificaciones.error('Error guardando mapeo', err.error?.message || err.message),
      });
  }

  sembrarMapeos(): void {
    this.tributarioService.sembrarMapeos().subscribe({
      next: (creados) => {
        this.notificaciones.success(
          creados.length > 0
            ? `Se sembraron ${creados.length} mapeos multi-concepto DIAN.`
            : 'Los mapeos sugeridos ya estaban configurados.',
        );
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error sembrando mapeos', err.error?.message || err.message),
    });
  }

  async eliminarMapeo(m: any): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Eliminar mapeo ${m.formato_dian} · ${m.concepto_dian}`,
      message: `¿Confirmas quitar el mapeo de la cuenta ${m.cuenta?.codigo || ''}?`,
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;
    this.tributarioService.eliminarMapeo(m.id).subscribe({
      next: () => {
        this.notificaciones.success('Mapeo eliminado.');
        this.cargarDatos();
      },
      error: (err) => this.notificaciones.error('Error eliminando mapeo', err.error?.message || err.message),
    });
  }

  onTerceroSeleccionado(t: TerceroItem): void {
    this.terceroCertificado.set(t);
    this.modalTerceroVisible.set(false);
  }

  generarCertificado(): void {
    const t = this.terceroCertificado();
    if (!t) return;
    if (this.certTipo === 'FORMULARIO_220') {
      this.tributarioService.formulario220(t.id, this.certAnio).subscribe({
        next: (res) => this.certificadoData.set(res),
        error: (err) => this.notificaciones.error('Error en Formulario 220', err.error?.message || err.message),
      });
    } else {
      this.tributarioService.certificadoRetencion(t.id, this.certAnio, this.certTipo).subscribe({
        next: (res) => this.certificadoData.set(res),
        error: (err) => this.notificaciones.error('Error generando certificado', err.error?.message || err.message),
      });
    }
  }

  descargarArchivo(contenido: string, nombre: string, mime: string): void {
    const blob = new Blob([contenido], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  imprimirDeclaracion(): void {
    imprimirElementoAislado('documento-declaracion-oficial', 'Borrador Declaración Tributaria');
  }

  imprimirCertificado(): void {
    imprimirElementoAislado('documento-certificado-tributario', 'Certificado Tributario');
  }

  async enviarCertificadosMasivo(): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Envío Masivo ${this.certTipo} (${this.certAnio})`,
      message: 'Se generará y enviará el certificado tributario a todos los terceros/empleados con movimientos en el año que tengan correo electrónico registrado.',
      confirmText: 'Enviar ahora',
      intent: 'info',
    });
    if (!ok) return;
    this.enviandoMasivoCert.set(true);
    this.tributarioService
      .enviarCertificadosMasivo({ anio: Number(this.certAnio), tipo: this.certTipo })
      .subscribe({
        next: (res) => {
          this.enviandoMasivoCert.set(false);
          this.resumenEnvioMasivo.set(res);
          this.notificaciones.success(
            `Despacho completado: ${res.total_procesados} procesados (${res.enviados_smtp} SMTP, ${res.simulados_sin_smtp} simulados, ${res.sin_email} sin correo).`,
          );
        },
        error: (err) => {
          this.enviandoMasivoCert.set(false);
          this.notificaciones.error('Error en envío masivo', err?.error?.message || err.message);
        },
      });
  }

  exportarExogenaXlsx(): void {
    const d = this.exogenaData();
    if (!d?.filas) return;
    exportarXlsxMultiHoja(`Exogena_${this.exoFormato}_${this.exoAnio}.xlsx`, [
      {
        nombre: `Formato_${this.exoFormato}`,
        encabezados: ['Concepto', 'TDoc', 'Documento', 'DV', 'Nombre / Razón Social', 'País', 'Municipio', 'Valor Principal', 'Retención / Base', 'ReteIVA / Aux'],
        filas: d.filas.map((f: any) => [
          f.concepto,
          f.tipo_documento,
          f.numero_documento,
          f.dv || '',
          f.primer_apellido || f.primer_nombre
            ? `${f.primer_apellido || ''} ${f.segundo_apellido || ''} ${f.primer_nombre || ''} ${f.otros_nombres || ''}`.trim()
            : f.razon_social_o_nombre || '',
          f.pais || '169',
          f.municipio_dane || '',
          Number(f.valor_principal || 0),
          Number(f.valor_retencion_o_iva || 0),
          Number(f.valor_reteiva || f.auxilio_transporte || 0),
        ]),
      },
    ]);
  }
}
