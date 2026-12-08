import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { TributarioService } from '../../../core/services/tributario.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { ImpuestosReglasCatalogoComponent } from '../configuracion/impuestos-reglas-catalogo.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-tributario-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent, ImpuestosReglasCatalogoComponent],
  template: `
    <div class="space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>🏛️</span> Módulo Tributario, Impuestos & Información Exógena DIAN
          </h1>
          <p class="text-sm text-slate-400">
            Borradores F300 IVA, F350 Retefuente, ICA/ReteICA, Renta F110 & TTD 15%, Medios Magnéticos (XML/CSV) y Certificados
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button (click)="pestana.set('declaraciones')" [class]="pestana() === 'declaraciones' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📑 Declaraciones</button>
          <button (click)="pestana.set('exogena')" [class]="pestana() === 'exogena' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📤 Exógena DIAN</button>
          <button (click)="pestana.set('mapeos')" [class]="pestana() === 'mapeos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">🔗 Mapeo PUC DIAN</button>
          <button (click)="pestana.set('certificados')" [class]="pestana() === 'certificados' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📜 Certificados</button>
          <button (click)="pestana.set('reglas')" [class]="pestana() === 'reglas' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">⚖️ Reglas y UVT</button>
        </div>
      </div>

      <!-- PESTAÑA 1: DECLARACIONES -->
      @if (pestana() === 'declaraciones') {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <!-- F300 IVA -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">Formulario 300 — IVA (Bimestral / Cuatrimestral)</h3>
            <div class="grid grid-cols-3 gap-2">
              <input type="number" [(ngModel)]="ivaAnio" placeholder="Año" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <input type="number" min="1" max="6" [(ngModel)]="ivaPeriodo" placeholder="Período" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <select [(ngModel)]="ivaPeriodicidad" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2">
                <option value="BIMESTRAL">Bimestral</option>
                <option value="CUATRIMESTRAL">Cuatrimestral</option>
              </select>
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
              <input type="number" [(ngModel)]="reteAnio" placeholder="Año" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <input type="number" min="1" max="12" [(ngModel)]="reteMes" placeholder="Mes" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <input type="number" step="0.1" [(ngModel)]="reteAutoTarifa" placeholder="% Autorret." class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
            </div>
            <button (click)="liquidarRetefuente()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Liquidar Formulario 350</button>
          </div>

          <!-- ICA / RETEICA -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">ICA Territorial & ReteICA</h3>
            <div class="grid grid-cols-4 gap-2">
              <select [(ngModel)]="icaTipo" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2">
                <option value="ICA">ICA</option>
                <option value="RETEICA">ReteICA</option>
              </select>
              <input type="number" min="1" max="12" [(ngModel)]="icaPeriodo" placeholder="Mes" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              <input type="text" [(ngModel)]="icaMunicipio" placeholder="DANE 11001" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
              <input type="number" step="0.01" [(ngModel)]="icaTarifa" placeholder="x1000" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2 py-2 font-mono" />
            </div>
            <button (click)="liquidarIca()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Liquidar ICA / ReteICA</button>
          </div>

          <!-- RENTA F110 & TTD 15% -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 class="text-base font-bold text-white">Provisión Renta F110 & Tasa Mínima (TTD 15% Ley 2277)</h3>
            <div class="grid grid-cols-3 gap-2">
              <input type="number" [(ngModel)]="rentaAnio" placeholder="Año" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <input type="number" [(ngModel)]="rentaTarifa" placeholder="% Tarifa (35)" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              <input type="number" [(ngModel)]="rentaNoDeducibles" placeholder="No deduc. ($)" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
            </div>
            <label class="flex items-center gap-2 text-slate-300">
              <input type="checkbox" [(ngModel)]="rentaContabilizar" class="rounded bg-slate-800 border-slate-700" />
              <span>Contabilizar Provisión (5405 vs 2404)</span>
            </label>
            <button (click)="liquidarRenta()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Calcular Provisión Renta</button>
          </div>
        </div>

        <!-- Historial Declaraciones -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
          <h3 class="text-sm font-bold text-white">Borradores y Declaraciones Generadas</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Formulario / Tipo</th>
                  <th class="py-2 px-3">Año / Período</th>
                  <th class="py-2 px-3 text-right">Valor a Pagar</th>
                  <th class="py-2 px-3 text-right">Saldo a Favor</th>
                  <th class="py-2 px-3 text-center">Estado</th>
                  <th class="py-2 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (d of declaraciones(); track d.id) {
                  <tr>
                    <td class="py-2 px-3 font-bold text-white">{{ d.tipo }}</td>
                    <td class="py-2 px-3 font-mono">{{ d.anio }} - P{{ d.periodo }}</td>
                    <td class="py-2 px-3 text-right font-mono text-amber-400 font-bold">$ {{ Number(d.valor_a_pagar) | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono text-emerald-400">$ {{ Number(d.saldo_a_favor) | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-center">{{ d.estado }}</td>
                    <td class="py-2 px-3 text-right">
                      <button (click)="declaracionVisor.set(d)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-semibold cursor-pointer">🖨️ Ver / Imprimir</button>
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

      @if (pestana() === 'reglas') {
        <app-impuestos-reglas-catalogo />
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
                  <option value="1001">1001 — Pagos y Retenciones</option>
                  <option value="1003">1003 — Retenciones que le practicaron</option>
                  <option value="1005">1005 — IVA Descontable</option>
                  <option value="1006">1006 — IVA Generado</option>
                  <option value="1007">1007 — Ingresos Recibidos</option>
                  <option value="1008">1008 — Saldo Cuentas por Cobrar</option>
                  <option value="1009">1009 — Saldo Cuentas por Pagar</option>
                  <option value="1010">1010 — Socios y Accionistas</option>
                  <option value="1011">1011 — Información Declaraciones</option>
                  <option value="1012">1012 — Saldos Bancos / Inversiones</option>
                  <option value="2276">2276 — Ingresos y Retenciones Nómina</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Tope Cuantías Menores ($)</label>
                <input type="number" [(ngModel)]="exoTope" class="w-32 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <button (click)="generarExogena()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">⚡ Generar Formato</button>
            </div>

            @if (exogenaData()) {
              <div class="flex gap-2">
                <button (click)="descargarArchivo(exogenaData()!.xml, 'Exogena_' + exoFormato + '_' + exoAnio + '.xml', 'application/xml')" class="px-3.5 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">⬇️ Descargar XML DIAN</button>
                <button (click)="descargarArchivo(exogenaData()!.csv, 'Exogena_' + exoFormato + '_' + exoAnio + '.csv', 'text/csv')" class="px-3.5 py-2 bg-slate-800 border border-slate-700 text-slate-200 rounded-xl font-bold cursor-pointer">⬇️ Descargar CSV</button>
              </div>
            }
          </div>

          @if (exogenaData()) {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th class="py-2 px-3">Concepto</th>
                    <th class="py-2 px-3">Tipo Doc</th>
                    <th class="py-2 px-3">Número Doc</th>
                    <th class="py-2 px-3">Nombre / Razón Social</th>
                    <th class="py-2 px-3">DANE</th>
                    <th class="py-2 px-3 text-right">Valor Principal</th>
                    <th class="py-2 px-3 text-right">Base / Retención</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800">
                  @for (f of exogenaData()!.filas; track $index) {
                    <tr>
                      <td class="py-2 px-3 font-mono text-indigo-300">{{ f.concepto }}</td>
                      <td class="py-2 px-3 font-mono">{{ f.tipo_documento }}</td>
                      <td class="py-2 px-3 font-mono font-bold">{{ f.numero_documento }}{{ f.dv ? '-' + f.dv : '' }}</td>
                      <td class="py-2 px-3">{{ f.razon_social_o_nombre }}</td>
                      <td class="py-2 px-3 font-mono">{{ f.municipio_dane }}</td>
                      <td class="py-2 px-3 text-right font-mono text-emerald-400 font-bold">$ {{ f.valor_principal | number:'1.2-2' }}</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ f.valor_retencion_o_iva | number:'1.2-2' }}</td>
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
          <h3 class="text-base font-bold text-white">Mapeo de Cuentas Auxiliares PUC a Conceptos de Exógena DIAN</h3>
          <div class="flex flex-wrap items-end gap-3">
            <button type="button" (click)="modalPucVisible.set(true)" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
              {{ cuentaMapeo() ? cuentaMapeo()!.codigo + ' - ' + cuentaMapeo()!.nombre : '🔍 Seleccionar Cuenta PUC' }}
            </button>
            <input type="text" [(ngModel)]="mapFormato" placeholder="Formato (1001)" class="w-28 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            <input type="text" [(ngModel)]="mapConcepto" placeholder="Concepto (5004)" class="w-32 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            <button (click)="guardarMapeo()" [disabled]="!cuentaMapeo()" class="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Guardar Mapeo</button>
          </div>
          <table class="w-full text-left text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
              <tr><th class="py-2 px-3">Formato</th><th class="py-2 px-3">Concepto</th><th class="py-2 px-3">Cuenta PUC</th></tr>
            </thead>
            <tbody class="divide-y divide-slate-800">
              @for (m of mapeos(); track m.id) {
                <tr>
                  <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ m.formato_dian }}</td>
                  <td class="py-2 px-3 font-mono">{{ m.concepto_dian }}</td>
                  <td class="py-2 px-3 font-mono">{{ m.cuenta?.codigo }} - {{ m.cuenta?.nombre }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- PESTAÑA 4: CERTIFICADOS TRIBUTARIOS -->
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
                  <option value="RETEFUENTE">Certificado de Retefuente (Renta)</option>
                  <option value="RETEIVA">Certificado de ReteIVA</option>
                  <option value="RETEICA">Certificado de ReteICA</option>
                  <option value="FORMULARIO_220">Formulario 220 (Empleados)</option>
                </select>
              </div>
              <button (click)="generarCertificado()" [disabled]="!terceroCertificado()" class="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Generar Certificado</button>
            </div>

            @if (certificadoData()) {
              <button (click)="imprimirCertificado()" class="px-4 py-2 bg-slate-800 border border-slate-700 text-white rounded-xl font-bold cursor-pointer">🖨️ Imprimir Certificado</button>
            }
          </div>

          @if (certificadoData()) {
            <div id="documento-certificado-tributario" class="bg-white text-slate-900 p-6 rounded shadow">
              <div class="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between">
                <div>
                  <h2 class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</h2>
                  <p class="text-slate-600">NIT: {{ authService.empresaActiva()?.nit }}</p>
                </div>
                <div class="text-right">
                  <span class="text-sm font-black text-indigo-900">{{ certificadoData()!.certificado }}</span>
                  <div class="font-mono">Año Gravable: {{ certificadoData()!.anio }}</div>
                </div>
              </div>

              @if (certTipo !== 'FORMULARIO_220') {
                <div class="mb-4 bg-slate-50 p-3 rounded border">
                  <strong>Sujeto Retenido:</strong> {{ certificadoData()!.sujeto_retenido?.razon_social }} | <strong>NIT/CC:</strong> {{ certificadoData()!.sujeto_retenido?.numero_identificacion }}
                </div>
                <table class="w-full border-collapse mb-4">
                  <thead>
                    <tr class="bg-slate-900 text-white">
                      <th class="py-2 px-3 text-left">Cuenta</th>
                      <th class="py-2 px-3 text-left">Concepto Retención</th>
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
                <div class="mb-4 bg-slate-50 p-3 rounded border">
                  <strong>Trabajador:</strong> {{ certificadoData()!.trabajador?.nombre_completo }} | <strong>C.C.:</strong> {{ certificadoData()!.trabajador?.numero_identificacion }}
                </div>
                <div class="space-y-1.5 max-w-xl">
                  <div class="flex justify-between py-1 border-b"><span>Pagos por Salarios y Devengos:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.pagos_salarios_y_devengos | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Auxilio de Transporte:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.auxilio_transporte | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Cesantías e Intereses Provisionados:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.cesantias_e_intereses_provisionados | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Aportes Obligatorios Salud:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.aportes_salud_trabajador | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-1 border-b"><span>Aportes Pensión + FSP:</span><strong class="font-mono">$ {{ certificadoData()!.totales?.aportes_pension_y_fsp_trabajador | number:'1.2-2' }}</strong></div>
                  <div class="flex justify-between py-2 bg-slate-900 text-white px-2 font-black"><span>Valor Retención en la Fuente Laboral:</span><span class="font-mono">$ {{ certificadoData()!.totales?.valor_retencion_en_la_fuente | number:'1.2-2' }}</span></div>
                </div>
              }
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
                </div>
              </div>
              <pre class="bg-slate-50 p-4 rounded border font-mono text-[11px] overflow-x-auto">{{ declaracionVisor()!.datos_liquidacion | json }}</pre>
              <div class="bg-slate-900 text-white p-3 rounded flex justify-between font-black">
                <span>VALOR A PAGAR: $ {{ Number(declaracionVisor()!.valor_a_pagar) | number:'1.2-2' }}</span>
                <span>SALDO A FAVOR: $ {{ Number(declaracionVisor()!.saldo_a_favor) | number:'1.2-2' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- LOOKUPS -->
    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      titulo="Seleccionar Cuenta PUC para Mapeo DIAN"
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

  readonly Number = Number;
  pestana = signal<'declaraciones' | 'exogena' | 'mapeos' | 'certificados' | 'reglas'>('declaraciones');

  declaraciones = signal<any[]>([]);
  declaracionVisor = signal<any | null>(null);
  mapeos = signal<any[]>([]);
  exogenaData = signal<any | null>(null);
  certificadoData = signal<any | null>(null);

  cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  terceros = signal<TerceroItem[]>([]);
  modalPucVisible = signal(false);
  modalTerceroVisible = signal(false);
  cuentaMapeo = signal<CuentaPucLookupItem | null>(null);
  terceroCertificado = signal<TerceroItem | null>(null);

  ivaAnio = new Date().getFullYear();
  ivaPeriodo = 5;
  ivaPeriodicidad: 'BIMESTRAL' | 'CUATRIMESTRAL' = 'BIMESTRAL';
  ivaContabilizarCruce = false;

  reteAnio = new Date().getFullYear();
  reteMes = new Date().getMonth() + 1;
  reteAutoTarifa = 0.4;

  icaTipo: 'ICA' | 'RETEICA' = 'ICA';
  icaPeriodo = new Date().getMonth() + 1;
  icaMunicipio = '11001';
  icaTarifa = 9.66;

  rentaAnio = new Date().getFullYear();
  rentaTarifa = 35;
  rentaNoDeducibles = 0;
  rentaContabilizar = false;

  exoAnio = new Date().getFullYear();
  exoFormato = '1001';
  exoTope = 100000;

  mapFormato = '1001';
  mapConcepto = '5004';

  certAnio = new Date().getFullYear();
  certTipo: 'RETEFUENTE' | 'RETEIVA' | 'RETEICA' | 'FORMULARIO_220' = 'RETEFUENTE';

  ngOnInit(): void {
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
    this.http.get<CuentaPucLookupItem[]>(`http://localhost:3000/api/v1/puc/auxiliares${query}`).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.http.get<TerceroItem[]>(`http://localhost:3000/api/v1/terceros${query}`).subscribe({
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
        anio: this.ivaAnio,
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
        gastos_no_deducibles_adicionales: this.rentaNoDeducibles,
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

  generarExogena(): void {
    this.tributarioService.generarExogena(this.exoAnio, this.exoFormato, this.exoTope).subscribe({
      next: (res) => this.exogenaData.set(res),
      error: (err) => this.notificaciones.error('Error en Exógena', err.error?.message || err.message),
    });
  }

  onCuentaSeleccionada(c: CuentaPucLookupItem): void {
    this.cuentaMapeo.set(c);
    this.modalPucVisible.set(false);
  }

  guardarMapeo(): void {
    if (!this.cuentaMapeo()) return;
    this.tributarioService
      .guardarMapeo({
        cuenta_id: this.cuentaMapeo()!.id,
        formato_dian: this.mapFormato,
        concepto_dian: this.mapConcepto,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Mapeo DIAN guardado.');
          this.cargarDatos();
        },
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
      });
    } else {
      this.tributarioService.certificadoRetencion(t.id, this.certAnio, this.certTipo).subscribe({
        next: (res) => this.certificadoData.set(res),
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
}
