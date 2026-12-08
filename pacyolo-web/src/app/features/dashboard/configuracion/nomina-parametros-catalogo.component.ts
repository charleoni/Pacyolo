import { Component, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  PucLookupModalComponent,
  CuentaPucLookupItem,
} from '../../../shared/components/puc-lookup-modal.component';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-nomina-parametros-catalogo',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
      <!-- Encabezado -->
      <div class="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-900/90">
        <div>
          <h3 class="text-lg font-bold text-white flex items-center gap-2">
            <span>{{ esConceptos() ? '💵' : '📋' }}</span>
            <span>{{ esConceptos() ? 'Conceptos de Nómina (Devengos y Deducciones)' : 'Tipos de Contrato Laboral Parametrizables' }}</span>
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">
            {{ esConceptos()
              ? 'Configura devengos (sueldo, horas extras, recargos, comisiones, bonos) y deducciones sin valores quemados.'
              : 'Reglas de auxilio de transporte, prestaciones, vacaciones, aportes SS, factor IBC y piso SMMLV por tipo de contrato.' }}
          </p>
        </div>

        <button
          type="button"
          (click)="abrirModalCrear()"
          class="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-900/30 transition cursor-pointer"
        >
          + {{ esConceptos() ? 'Nuevo Concepto' : 'Nuevo Tipo Contrato' }}
        </button>
      </div>

      <!-- Barra de Búsqueda y Filtro rápido -->
      <div class="p-4 bg-slate-950/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <input
            type="text"
            [(ngModel)]="busqueda"
            placeholder="Filtrar por código, nombre, DIAN o cuenta PUC..."
            class="w-full max-w-md bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />

          @if (esConceptos()) {
            <div class="flex items-center gap-1">
              <button
                type="button"
                (click)="filtroNaturaleza.set('')"
                [class]="filtroNaturaleza() === '' ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'"
                class="px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
              >
                Todos ({{ registros().length }})
              </button>
              <button
                type="button"
                (click)="filtroNaturaleza.set('DEVENGO')"
                [class]="filtroNaturaleza() === 'DEVENGO' ? 'bg-emerald-600 text-white font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'"
                class="px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
              >
                Devengos
              </button>
              <button
                type="button"
                (click)="filtroNaturaleza.set('DEDUCCION')"
                [class]="filtroNaturaleza() === 'DEDUCCION' ? 'bg-rose-600 text-white font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'"
                class="px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
              >
                Deducciones
              </button>
            </div>
          }
        </div>

        <div class="text-slate-400 font-mono">
          Mostrando <strong class="text-white">{{ registrosFiltrados().length }}</strong> registros
        </div>
      </div>

      <!-- Tabla Conceptos de Nómina -->
      @if (esConceptos()) {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código / Nombre</th>
                <th class="py-2.5 px-3">Naturaleza / DIAN</th>
                <th class="py-2.5 px-3">Cálculo & Factor</th>
                <th class="py-2.5 px-3">Reglas CST / UGPP</th>
                <th class="py-2.5 px-3">PUC</th>
                <th class="py-2.5 px-3 text-center">Estado / Uso</th>
                <th class="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (item of registrosFiltrados(); track item.id) {
                <tr class="hover:bg-slate-800/30" [class.opacity-50]="!item.activo">
                  <td class="py-2.5 px-3">
                    <div class="font-mono font-bold text-indigo-300">{{ item.codigo }}</div>
                    <div class="text-white font-medium">{{ item.nombre }}</div>
                  </td>
                  <td class="py-2.5 px-3">
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                      [class]="item.naturaleza === 'DEVENGO' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'"
                    >
                      {{ item.naturaleza }}
                    </span>
                    <div class="text-[10px] text-slate-400 mt-1 font-mono">
                      {{ item.categoria_dian }} {{ item.codigo_dian ? ('· ' + item.codigo_dian) : '' }}
                    </div>
                  </td>
                  <td class="py-2.5 px-3 font-mono">
                    <div class="text-slate-200">{{ item.modo_calculo }}</div>
                    <div class="text-[11px] text-emerald-400">Factor/Pct: {{ item.factor_porcentaje }}</div>
                  </td>
                  <td class="py-2.5 px-3">
                    <div class="flex flex-wrap gap-1 text-[10px]">
                      @if (item.es_constitutivo_salario) {
                        <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300">Salarial</span>
                      } @else {
                        <span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">No Salarial</span>
                      }
                      @if (item.afecta_ibc) {
                        <span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">IBC</span>
                      }
                      @if (item.afecta_prestaciones) {
                        <span class="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">Prest.</span>
                      }
                      @if (item.afecta_retefuente) {
                        <span class="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">ReteFte</span>
                      }
                    </div>
                  </td>
                  <td class="py-2.5 px-3 font-mono text-emerald-300">
                    {{ item.cuenta_puc_codigo || '—' }}
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      [class]="item.activo ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'"
                    >
                      {{ item.activo ? 'ACTIVO' : 'INACTIVO' }}
                    </span>
                    @if (item.en_uso) {
                      <div class="text-[10px] text-amber-300 mt-0.5">{{ item.conteo_usos }} uso(s)</div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button (click)="abrirModalEditar(item)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer">✏️ Editar</button>
                    @if (item.activo) {
                      <button
                        (click)="cambiarEstado(item, false)"
                        [disabled]="item.en_uso"
                        [title]="item.en_uso ? 'Asociado a liquidaciones registradas' : 'Inactivar concepto'"
                        class="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-35 text-amber-300 rounded-lg cursor-pointer"
                      >
                        {{ item.en_uso ? '🔒' : 'Inactivar' }}
                      </button>
                    } @else {
                      <button (click)="cambiarEstado(item, true)" class="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-lg cursor-pointer">Activar</button>
                    }
                    @if (!item.es_sistema && !item.en_uso) {
                      <button (click)="eliminar(item)" class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 rounded-lg cursor-pointer">🗑️</button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="py-10 text-center text-slate-500">Sin conceptos encontrados.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Tabla Tipos de Contrato -->
      @if (!esConceptos()) {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código / Tipo Contrato</th>
                <th class="py-2.5 px-3">Cód. DIAN</th>
                <th class="py-2.5 px-3">IBC / Piso SMMLV</th>
                <th class="py-2.5 px-3">Prestaciones & SS</th>
                <th class="py-2.5 px-3 text-center">Estado / Uso</th>
                <th class="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (item of registrosFiltrados(); track item.id) {
                <tr class="hover:bg-slate-800/30" [class.opacity-50]="!item.activo">
                  <td class="py-2.5 px-3">
                    <div class="font-mono font-bold text-indigo-300">{{ item.codigo }}</div>
                    <div class="text-white font-medium">{{ item.nombre }}</div>
                  </td>
                  <td class="py-2.5 px-3 font-mono text-emerald-300">{{ item.codigo_dian || '—' }}</td>
                  <td class="py-2.5 px-3 font-mono text-[11px]">
                    <div>Factor IBC: <strong class="text-white">{{ item.factor_ibc_porcentaje }}%</strong></div>
                    <div>Mínimo: <strong class="text-amber-300">{{ item.salario_minimo_smmlv }} SMMLV</strong></div>
                    <div>Salud Pat.: {{ item.porcentaje_salud_empleador }}%</div>
                  </td>
                  <td class="py-2.5 px-3">
                    <div class="flex flex-wrap gap-1 text-[10px]">
                      @if (item.aplica_auxilio_transporte) { <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">Aux.Transp</span> }
                      @if (item.aplica_prestaciones_sociales) { <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300">Prestaciones</span> }
                      @if (item.aplica_vacaciones) { <span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">Vacaciones</span> }
                      @if (item.cotiza_pension_empleador) { <span class="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">Pensión</span> }
                      @if (item.cotiza_parafiscales) { <span class="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">Parafisc.</span> }
                      @if (item.requiere_fecha_fin) { <span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">Fecha Fin</span> }
                    </div>
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      [class]="item.activo ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'"
                    >
                      {{ item.activo ? 'ACTIVO' : 'INACTIVO' }}
                    </span>
                    @if (item.en_uso) {
                      <div class="text-[10px] text-amber-300 mt-0.5">{{ item.conteo_usos }} contrato(s)</div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button (click)="abrirModalEditar(item)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer">✏️ Editar</button>
                    @if (item.activo) {
                      <button
                        (click)="cambiarEstado(item, false)"
                        [disabled]="item.en_uso"
                        class="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-35 text-amber-300 rounded-lg cursor-pointer"
                      >
                        {{ item.en_uso ? '🔒' : 'Inactivar' }}
                      </button>
                    } @else {
                      <button (click)="cambiarEstado(item, true)" class="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-lg cursor-pointer">Activar</button>
                    }
                    @if (!item.es_sistema && !item.en_uso) {
                      <button (click)="eliminar(item)" class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 rounded-lg cursor-pointer">🗑️</button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="py-10 text-center text-slate-500">Sin tipos de contrato encontrados.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    <!-- MODAL CREAR / EDITAR -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">
              {{ editandoId() ? 'Editar' : 'Nuevo' }} {{ esConceptos() ? 'Concepto de Nómina' : 'Tipo de Contrato Laboral' }}
            </h3>
            <button (click)="modalAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Código *</label>
              <input type="text" [(ngModel)]="form.codigo" [disabled]="!!editandoEnUso()" placeholder="EJ: BONO_PROD" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono uppercase disabled:opacity-50" />
            </div>
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Nombre *</label>
              <input type="text" [(ngModel)]="form.nombre" placeholder="Nombre descriptivo" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white" />
            </div>

            @if (esConceptos()) {
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Naturaleza *</label>
                <select [(ngModel)]="form.naturaleza" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white">
                  <option value="DEVENGO">DEVENGO (Suma al trabajador)</option>
                  <option value="DEDUCCION">DEDUCCION (Descuenta al trabajador)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Categoría DIAN</label>
                <select [(ngModel)]="form.categoria_dian" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white">
                  <option value="SALARIO">SALARIO</option>
                  <option value="AUXILIO_TRANSPORTE">AUXILIO_TRANSPORTE</option>
                  <option value="HORA_EXTRA">HORA_EXTRA</option>
                  <option value="RECARGO">RECARGO</option>
                  <option value="COMISION">COMISION</option>
                  <option value="BONIFICACION">BONIFICACION</option>
                  <option value="INCAPACIDAD">INCAPACIDAD</option>
                  <option value="LICENCIA">LICENCIA</option>
                  <option value="VACACIONES">VACACIONES</option>
                  <option value="SEGURIDAD_SOCIAL">SEGURIDAD_SOCIAL</option>
                  <option value="RETENCION">RETENCION</option>
                  <option value="OTRA_DEDUCCION">OTRA_DEDUCCION</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Modo de Cálculo</label>
                <select [(ngModel)]="form.modo_calculo" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white">
                  <option value="VALOR_FIJO">VALOR_FIJO (Valor en $)</option>
                  <option value="HORAS_FACTOR">HORAS_FACTOR (Horas × Factor × Valor Hora)</option>
                  <option value="PORCENTAJE_SALARIO">PORCENTAJE_SALARIO (% del Salario)</option>
                  <option value="PORCENTAJE_IBC">PORCENTAJE_IBC (% del IBC)</option>
                  <option value="FORMULA_SISTEMA">FORMULA_SISTEMA (Regla Legal Automática)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Factor o Porcentaje</label>
                <input type="number" step="0.01" min="0" [(ngModel)]="form.factor_porcentaje" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-emerald-400 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Nodo / Código DIAN XML</label>
                <input type="text" [(ngModel)]="form.codigo_dian" placeholder="Ej: HEDs, Comisiones, Libranzas" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Cuenta PUC Sugerida</label>
                <div class="flex gap-2">
                  <input type="text" [(ngModel)]="form.cuenta_puc_codigo" readonly placeholder="Sin asignar" class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-emerald-300 font-mono" />
                  <button type="button" (click)="modalPucVisible.set(true)" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">🔍 PUC</button>
                </div>
              </div>
              <div class="md:col-span-2 grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.es_constitutivo_salario" /> Es constitutivo de salario (Art. 127 CST)
                </label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.afecta_ibc" /> Afecta IBC Seguridad Social
                </label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.afecta_prestaciones" /> Base de Prestaciones Sociales
                </label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.afecta_retefuente" /> Afecta Retefuente Laboral
                </label>
              </div>
            } @else {
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Código DIAN Tipo Contrato</label>
                <input type="text" [(ngModel)]="form.codigo_dian" placeholder="1=Fijo, 2=Indefinido, 3=Obra, 4=Aprendizaje, 5=Prácticas" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Factor IBC (%)</label>
                <input type="number" step="0.01" min="0" [(ngModel)]="form.factor_ibc_porcentaje" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Salario Mínimo (SMMLV)</label>
                <input type="number" step="0.01" min="0" [(ngModel)]="form.salario_minimo_smmlv" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-amber-300 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">% Salud Empleador (sin exoneración)</label>
                <input type="number" step="0.01" min="0" [(ngModel)]="form.porcentaje_salud_empleador" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div class="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800">
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.aplica_auxilio_transporte" /> Auxilio Transporte</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.aplica_prestaciones_sociales" /> Prestaciones Sociales</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.aplica_vacaciones" /> Vacaciones</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.cotiza_salud_empleado" /> Salud Trabajador</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.cotiza_pension_empleado" /> Pensión Trabajador</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.cotiza_pension_empleador" /> Pensión Empleador</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.cotiza_parafiscales" /> Parafiscales</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.cotiza_arl" /> Cotiza ARL</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.es_salario_integral_defecto" /> Salario Integral</label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer"><input type="checkbox" [(ngModel)]="form.requiere_fecha_fin" /> Requiere Fecha Fin</label>
              </div>
            }
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" (click)="modalAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
            <button type="button" (click)="guardar()" [disabled]="guardando()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
              {{ guardando() ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </div>
      </div>
    }

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      titulo="Seleccionar Cuenta PUC para Concepto de Nómina"
      [cuentas]="cuentasPuc()"
      (cuentaSeleccionada)="onPucSeleccionada($event)">
    </app-puc-lookup-modal>
  `,
})
export class NominaParametrosCatalogoComponent implements OnInit {
  private readonly parametrosService = inject(ParametrosService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly catalogo = input.required<'conceptos-nomina' | 'tipos-contrato-nomina'>();
  readonly esConceptos = computed(() => this.catalogo() === 'conceptos-nomina');

  registros = signal<ParametroItem[]>([]);
  cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  busqueda = '';
  filtroNaturaleza = signal<string>('');

  modalAbierto = signal(false);
  modalPucVisible = signal(false);
  guardando = signal(false);
  editandoId = signal<string | null>(null);
  editandoEnUso = signal(false);
  form: any = {};

  readonly registrosFiltrados = computed(() => {
    const q = this.busqueda.trim().toLowerCase();
    const nat = this.filtroNaturaleza();
    return this.registros().filter((r) => {
      if (this.esConceptos() && nat && r.naturaleza !== nat) return false;
      if (!q) return true;
      return (
        r.codigo?.toLowerCase().includes(q) ||
        r.nombre?.toLowerCase().includes(q) ||
        (r.codigo_dian || '').toLowerCase().includes(q) ||
        (r.cuenta_puc_codigo || '').toLowerCase().includes(q)
      );
    });
  });

  constructor() {
    effect(() => {
      const cat = this.catalogo();
      const emp = this.authService.empresaActiva();
      if (cat && emp?.empresa_id) {
        this.cargarRegistros();
      }
    });
  }

  ngOnInit(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http
      .get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${query}`)
      .subscribe({ next: (c) => this.cuentasPuc.set(c || []) });
  }

  cargarRegistros(): void {
    const obs = this.esConceptos()
      ? this.parametrosService.obtenerConceptosNomina()
      : this.parametrosService.obtenerTiposContratoNomina();
    obs.subscribe({
      next: (data) => this.registros.set(data || []),
      error: (err) => this.notificaciones.error('Error cargando catálogo', err.error?.message || err.message),
    });
  }

  abrirModalCrear(): void {
    this.editandoId.set(null);
    this.editandoEnUso.set(false);
    this.form = this.esConceptos()
      ? {
          codigo: '',
          nombre: '',
          naturaleza: 'DEVENGO',
          categoria_dian: 'BONIFICACION',
          codigo_dian: '',
          modo_calculo: 'VALOR_FIJO',
          factor_porcentaje: 1,
          es_constitutivo_salario: true,
          afecta_ibc: true,
          afecta_retefuente: true,
          afecta_prestaciones: true,
          cuenta_puc_codigo: '',
        }
      : {
          codigo: '',
          nombre: '',
          codigo_dian: '1',
          aplica_auxilio_transporte: true,
          aplica_prestaciones_sociales: true,
          aplica_vacaciones: true,
          cotiza_salud_empleado: true,
          cotiza_pension_empleado: true,
          cotiza_pension_empleador: true,
          cotiza_parafiscales: true,
          cotiza_arl: true,
          porcentaje_salud_empleador: 8.5,
          factor_ibc_porcentaje: 100,
          salario_minimo_smmlv: 1,
          es_salario_integral_defecto: false,
          requiere_fecha_fin: false,
        };
    this.modalAbierto.set(true);
  }

  abrirModalEditar(item: ParametroItem): void {
    this.editandoId.set(item.id);
    this.editandoEnUso.set(Boolean(item.en_uso));
    this.form = { ...item };
    this.modalAbierto.set(true);
  }

  onPucSeleccionada(c: CuentaPucLookupItem): void {
    this.form.cuenta_puc_codigo = c.codigo;
    this.modalPucVisible.set(false);
  }

  guardar(): void {
    if (!this.form.codigo?.trim() || !this.form.nombre?.trim()) {
      this.notificaciones.warning('El código y el nombre son obligatorios.');
      return;
    }

    const empId = this.authService.empresaActiva()?.empresa_id || undefined;
    this.guardando.set(true);

    if (this.editandoId()) {
      const payload: Partial<ParametroItem> = this.esConceptos()
        ? {
            ...(!this.editandoEnUso() ? { codigo: this.form.codigo.trim().toUpperCase() } : {}),
            nombre: this.form.nombre.trim(),
            naturaleza: this.form.naturaleza,
            categoria_dian: this.form.categoria_dian,
            codigo_dian: this.form.codigo_dian?.trim() || null,
            modo_calculo: this.form.modo_calculo,
            factor_porcentaje: Number(this.form.factor_porcentaje ?? 1),
            es_constitutivo_salario: !!this.form.es_constitutivo_salario,
            afecta_ibc: !!this.form.afecta_ibc,
            afecta_retefuente: !!this.form.afecta_retefuente,
            afecta_prestaciones: !!this.form.afecta_prestaciones,
            cuenta_puc_codigo: this.form.cuenta_puc_codigo?.trim() || null,
          }
        : {
            ...(!this.editandoEnUso() ? { codigo: this.form.codigo.trim().toUpperCase() } : {}),
            nombre: this.form.nombre.trim(),
            codigo_dian: this.form.codigo_dian?.trim() || null,
            aplica_auxilio_transporte: !!this.form.aplica_auxilio_transporte,
            aplica_prestaciones_sociales: !!this.form.aplica_prestaciones_sociales,
            aplica_vacaciones: !!this.form.aplica_vacaciones,
            cotiza_salud_empleado: !!this.form.cotiza_salud_empleado,
            cotiza_pension_empleado: !!this.form.cotiza_pension_empleado,
            cotiza_pension_empleador: !!this.form.cotiza_pension_empleador,
            cotiza_parafiscales: !!this.form.cotiza_parafiscales,
            cotiza_arl: !!this.form.cotiza_arl,
            porcentaje_salud_empleador: Number(this.form.porcentaje_salud_empleador ?? 8.5),
            factor_ibc_porcentaje: Number(this.form.factor_ibc_porcentaje ?? 100),
            salario_minimo_smmlv: Number(this.form.salario_minimo_smmlv ?? 1),
            es_salario_integral_defecto: !!this.form.es_salario_integral_defecto,
            requiere_fecha_fin: !!this.form.requiere_fecha_fin,
          };

      this.parametrosService
        .actualizarParametro(this.catalogo(), this.editandoId()!, payload)
        .subscribe({
          next: () => {
            this.guardando.set(false);
            this.modalAbierto.set(false);
            this.notificaciones.success('Parámetro actualizado correctamente.');
            this.cargarRegistros();
          },
          error: (err) => {
            this.guardando.set(false);
            this.notificaciones.error('Error al actualizar', err.error?.message || err.message);
          },
        });
      return;
    }

    const createPayload: any = this.esConceptos()
      ? {
          empresa_id: empId,
          codigo: this.form.codigo.trim().toUpperCase(),
          nombre: this.form.nombre.trim(),
          naturaleza: this.form.naturaleza,
          categoria_dian: this.form.categoria_dian,
          ...(this.form.codigo_dian?.trim() ? { codigo_dian: this.form.codigo_dian.trim() } : {}),
          modo_calculo: this.form.modo_calculo,
          factor_porcentaje: Number(this.form.factor_porcentaje ?? 1),
          es_constitutivo_salario: !!this.form.es_constitutivo_salario,
          afecta_ibc: !!this.form.afecta_ibc,
          afecta_retefuente: !!this.form.afecta_retefuente,
          afecta_prestaciones: !!this.form.afecta_prestaciones,
          ...(this.form.cuenta_puc_codigo?.trim()
            ? { cuenta_puc_codigo: this.form.cuenta_puc_codigo.trim() }
            : {}),
        }
      : {
          empresa_id: empId,
          codigo: this.form.codigo.trim().toUpperCase(),
          nombre: this.form.nombre.trim(),
          ...(this.form.codigo_dian?.trim() ? { codigo_dian: this.form.codigo_dian.trim() } : {}),
          aplica_auxilio_transporte: !!this.form.aplica_auxilio_transporte,
          aplica_prestaciones_sociales: !!this.form.aplica_prestaciones_sociales,
          aplica_vacaciones: !!this.form.aplica_vacaciones,
          cotiza_salud_empleado: !!this.form.cotiza_salud_empleado,
          cotiza_pension_empleado: !!this.form.cotiza_pension_empleado,
          cotiza_pension_empleador: !!this.form.cotiza_pension_empleador,
          cotiza_parafiscales: !!this.form.cotiza_parafiscales,
          cotiza_arl: !!this.form.cotiza_arl,
          porcentaje_salud_empleador: Number(this.form.porcentaje_salud_empleador ?? 8.5),
          factor_ibc_porcentaje: Number(this.form.factor_ibc_porcentaje ?? 100),
          salario_minimo_smmlv: Number(this.form.salario_minimo_smmlv ?? 1),
          es_salario_integral_defecto: !!this.form.es_salario_integral_defecto,
          requiere_fecha_fin: !!this.form.requiere_fecha_fin,
        };

    const obs = this.esConceptos()
      ? this.parametrosService.crearConceptoNomina(createPayload)
      : this.parametrosService.crearTipoContratoNomina(createPayload);

    obs.subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.notificaciones.success('Parámetro creado correctamente.');
        this.cargarRegistros();
      },
      error: (err) => {
        this.guardando.set(false);
        this.notificaciones.error('Error al crear', err.error?.message || err.message);
      },
    });
  }

  async cambiarEstado(item: ParametroItem, activo: boolean): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `${activo ? 'Activar' : 'Inactivar'} ${item.codigo}`,
      message: `¿Confirmas ${activo ? 'activar' : 'inactivar'} '${item.nombre}'?`,
      confirmText: activo ? 'Activar' : 'Inactivar',
      intent: activo ? 'info' : 'warning',
    });
    if (!ok) return;

    this.parametrosService.cambiarEstado(this.catalogo(), item.id, activo).subscribe({
      next: () => {
        this.notificaciones.success('Estado actualizado.');
        this.cargarRegistros();
      },
      error: (err) => this.notificaciones.error('Acción bloqueada', err.error?.message || err.message),
    });
  }

  async eliminar(item: ParametroItem): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Eliminar ${item.codigo}`,
      message: `¿Confirmas eliminar permanentemente '${item.nombre}'?`,
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;

    this.parametrosService.eliminarParametro(this.catalogo(), item.id).subscribe({
      next: () => {
        this.notificaciones.success('Parámetro eliminado.');
        this.cargarRegistros();
      },
      error: (err) => this.notificaciones.error('No se pudo eliminar', err.error?.message || err.message),
    });
  }
}
