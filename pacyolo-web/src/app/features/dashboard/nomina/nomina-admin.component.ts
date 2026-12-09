import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { NominaService } from '../../../core/services/nomina.service';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { TablePaginationComponent } from '../../../shared/components/table-pagination.component';
import { NominaDefinitivaModalComponent } from './nomina-definitiva-modal.component';
import { NominaLibranzasPanelComponent } from './nomina-libranzas-panel.component';
import { NominaContratosExtrasModalComponent } from './nomina-contratos-extras-modal.component';
import { NominaMegaEmpresaModalComponent } from './nomina-mega-empresa-modal.component';
import { NominaDianModalComponent } from './nomina-dian-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { exportarXlsxMultiHoja } from '../../../core/utils/export.util';

import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-nomina-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
    TablePaginationComponent,
    NominaDefinitivaModalComponent,
    NominaLibranzasPanelComponent,
    NominaContratosExtrasModalComponent,
    NominaMegaEmpresaModalComponent,
    NominaDianModalComponent,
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
            Liquidación con novedades, deducciones, aportes, provisiones, prima semestral, liquidación definitiva y XML/CUNE DIAN
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button (click)="pestana.set('liquidacion')" [class]="pestana() === 'liquidacion' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">💵 Liquidación & Pagos</button>
          <button (click)="pestana.set('contratos')" [class]="pestana() === 'contratos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">📋 Contratos Laborales</button>
          <button (click)="pestana.set('libranzas')" [class]="pestana() === 'libranzas' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">💳 Libranzas & Préstamos</button>
          <button (click)="pestana.set('parametros')" [class]="pestana() === 'parametros' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">⚙️ Parámetros Ley & PUC</button>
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

            <div class="flex flex-wrap gap-2">
              <button (click)="abrirModalPrima()" class="px-4 py-2.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold cursor-pointer">
                🎁 Prima Semestral
              </button>
              <button (click)="modalImportarNovedadesVisible.set(true)" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-xl text-xs font-bold cursor-pointer">
                📥 Importar Novedades CSV
              </button>
              <button (click)="abrirModalNovedades()" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/20 cursor-pointer">
                ⚡ Liquidar Nómina (Novedades)
              </button>
            </div>
          </div>

          @for (p of periodos(); track p.id) {
            <div class="border border-slate-800 rounded-2xl overflow-hidden bg-slate-950/50">
              <div class="p-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/70">
                <div>
                  <span class="font-bold text-white text-sm">Nómina {{ p.anio }}-{{ p.mes }} (Período {{ p.numero_periodo }})</span>
                  <span class="ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                    [class]="p.estado === 'PAGADA' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : p.estado === 'CAUSADA' ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' : p.estado === 'ANULADA' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-amber-500/10 text-amber-300 border-amber-500/20'">
                    {{ p.estado }}
                  </span>
                  <div class="text-xs text-slate-400 font-mono mt-1">
                    Devengado: $ {{ Number(p.total_devengado) | number:'1.2-2' }} | Deducido: $ {{ Number(p.total_deducido) | number:'1.2-2' }} | Neto a Pagar: <strong class="text-emerald-400">$ {{ Number(p.total_neto_pagar) | number:'1.2-2' }}</strong> | Aportes Pat.: $ {{ Number(p.total_aportes_patronales) | number:'1.2-2' }} | Provisiones: $ {{ Number(p.total_provisiones) | number:'1.2-2' }}
                  </div>
                </div>
                <div class="flex flex-wrap gap-2">
                  @if (p.estado !== 'ANULADA') {
                    <button (click)="abrirExportMega(p, 'pila')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-bold cursor-pointer">📄 PILA 2388</button>
                    <button (click)="abrirExportMega(p, 'ach')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold cursor-pointer">🏦 Dispersión ACH/PAB</button>
                    <button (click)="exportarPeriodoExcel(p)" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl text-xs font-bold cursor-pointer">📊 Excel (.xlsx)</button>
                    <button (click)="enviarDesprendiblesEmail(p)" class="px-3 py-1.5 bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/30 rounded-xl text-xs font-bold cursor-pointer">📧 Enviar Desprendibles</button>
                  }
                  @if (p.estado === 'CAUSADA' || p.estado === 'PAGADA') {
                    <button (click)="periodoDianTransmitir.set(p)" class="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold cursor-pointer">📡 Transmitir DIAN (102)</button>
                  }
                  @if (p.estado === 'BORRADOR') {
                    <button (click)="causar(p)" class="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">✅ Causar CAU & Generar XML DIAN</button>
                    <button (click)="abrirModalAnularPeriodo(p, 'nomina')" class="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold cursor-pointer">🗑️ Anular</button>
                  }
                  @if (p.estado === 'CAUSADA') {
                    <button (click)="abrirModalPago(p)" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">💸 Pagar Nómina (EGR)</button>
                    <button (click)="abrirModalAnularPeriodo(p, 'nomina')" class="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold cursor-pointer">↩️ Anular CAU (LIFO)</button>
                  }
                  @if (p.estado === 'PAGADA') {
                    <button (click)="abrirModalAnularPeriodo(p, 'pago')" class="px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold cursor-pointer">↩️ Reversar Pago EGR (LIFO)</button>
                  }
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                    <tr>
                      <th class="py-2 px-3">Empleado</th>
                      <th class="py-2 px-3 text-right">Días</th>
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
                        <td class="py-2 px-3 text-right font-mono">
                          <div>{{ d.dias_trabajados }}</div>
                          @if (d.dias_cotizados_pila && Number(d.dias_cotizados_pila) !== Number(d.dias_trabajados)) {
                            <div class="text-[10px] text-amber-300">{{ d.dias_cotizados_pila }}d PILA</div>
                          }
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
              Aún no hay nóminas liquidadas. Configura al menos un contrato laboral y haz clic en "Liquidar Nómina".
            </div>
          }
        </div>
      }

      <!-- PESTAÑA 2: CONTRATOS LABORALES -->
      @if (pestana() === 'contratos') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          @if (alertasVencimiento().length > 0) {
            <div class="bg-amber-950/40 border border-amber-500/30 rounded-xl p-4 text-xs space-y-1.5">
              <div class="font-bold text-amber-300 flex items-center gap-2">
                <span>⚠️ Alertas de Vencimiento Término Fijo (Preaviso Art. 46 CST)</span>
                <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px]">{{ alertasVencimiento().length }}</span>
              </div>
              <div class="flex flex-wrap gap-2">
                @for (a of alertasVencimiento(); track a.contrato_id) {
                  <span class="px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-500/30 text-amber-200">
                    <strong>{{ a.codigo_contrato }}</strong> ({{ a.empleado_nombre }}) — Vence {{ a.fecha_fin_contrato }}
                    ({{ a.vencido ? 'Vencido' : a.dias_restantes + ' días' }})
                  </span>
                }
              </div>
            </div>
          }

          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 class="text-lg font-bold text-white">Contratos Laborales</h2>
              <p class="text-xs text-slate-400">Tipos de contrato, salario integral, área contable, Retefuente y entidades SS parametrizadas</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <a
                routerLink="/dashboard/parametros"
                [queryParams]="{ catalogo: 'tipos-contrato-nomina' }"
                class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-xl text-xs font-semibold"
              >
                ⚙️ Tipos de Contrato
              </a>
              <button (click)="modalImportarVisible.set(true)" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl text-xs font-semibold cursor-pointer">📥 Importar CSV</button>
              <button (click)="abrirModalNuevoContrato()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">+ Nuevo Contrato</button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
            <input
              type="text"
              [ngModel]="busquedaContrato()"
              (ngModelChange)="busquedaContrato.set($event); paginaContratos.set(1)"
              placeholder="Buscar por código, empleado, NIT o cargo..."
              class="w-full max-w-sm bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <span class="text-slate-400 font-mono">{{ contratosFiltrados().length }} contrato(s)</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                <tr>
                  <th class="py-2.5 px-4">Código</th>
                  <th class="py-2.5 px-4">Empleado</th>
                  <th class="py-2.5 px-4">Cargo / Área</th>
                  <th class="py-2.5 px-4">Tipo Contrato</th>
                  <th class="py-2.5 px-4 text-right">Salario Básico</th>
                  <th class="py-2.5 px-4 text-center">Estado</th>
                  <th class="py-2.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (c of contratosPaginados(); track c.id) {
                  <tr>
                    <td class="py-2.5 px-4 font-mono font-bold text-indigo-300">{{ c.codigo_contrato }}</td>
                    <td class="py-2.5 px-4 font-semibold text-white">
                      <div>{{ c.empleado?.nombre_completo }} ({{ c.empleado?.numero_identificacion }})</div>
                      @if (c.eps_nombre || c.afp_nombre) {
                        <div class="text-[10px] text-slate-400 font-normal">EPS: {{ c.eps_nombre || '—' }} · AFP: {{ c.afp_nombre || '—' }}</div>
                      }
                    </td>
                    <td class="py-2.5 px-4">
                      <div>{{ c.cargo }}</div>
                      <div class="text-[10px] text-slate-400 font-mono">{{ c.area_contable || 'ADMIN' }} · ARL {{ c.nivel_riesgo_arl }}</div>
                    </td>
                    <td class="py-2.5 px-4">
                      <div>{{ c.tipo_contrato }}</div>
                      @if (c.es_salario_integral) {
                        <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px] font-bold">INTEGRAL</span>
                      }
                    </td>
                    <td class="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">$ {{ Number(c.salario_basico) | number:'1.2-2' }}</td>
                    <td class="py-2.5 px-4 text-center">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold" [class]="c.estado === 'ACTIVO' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">{{ c.estado }}</span>
                    </td>
                    <td class="py-2.5 px-4 text-right whitespace-nowrap space-x-1">
                      <button (click)="abrirHistorialContrato(c)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-lg text-xs font-semibold cursor-pointer">📜 Historial</button>
                      @if (c.estado === 'ACTIVO') {
                        <button (click)="abrirModalEditarContrato(c)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold cursor-pointer">✏️ Editar</button>
                        <button (click)="abrirModalDefinitiva(c)" class="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold cursor-pointer">🏁 Retiro</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="py-8 text-center text-slate-500">Sin contratos laborales registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>

          <app-table-pagination
            [totalItems]="contratosFiltrados().length"
            [currentPage]="paginaContratos()"
            [pageSize]="tamanoContratos()"
            (pageChange)="paginaContratos.set($event)"
            (pageSizeChange)="tamanoContratos.set($event); paginaContratos.set(1)">
          </app-table-pagination>
        </div>
      }

      <!-- PESTAÑA 3: LIBRANZAS & PRÉSTAMOS -->
      @if (pestana() === 'libranzas') {
        <app-nomina-libranzas-panel [contratosActivos]="contratos()"></app-nomina-libranzas-panel>
      }

      <!-- PESTAÑA 4: PARÁMETROS LEGALES & MAPEO PUC -->
      @if (pestana() === 'parametros') {
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl max-w-5xl space-y-5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 class="text-lg font-bold text-white">Parámetros Legales & Cuentas PUC de Nómina — Año {{ paramAnio }}</h2>
              <p class="text-slate-400">Todas las tasas, topes UGPP y divisores horarios configurables sin quemar valores</p>
            </div>
            <a
              routerLink="/dashboard/parametros"
              [queryParams]="{ catalogo: 'conceptos-nomina' }"
              class="px-3.5 py-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-xl font-bold"
            >
              ⚙️ Conceptos y Tipos de Contrato en Parámetros
            </a>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label class="block text-slate-400 mb-1">SMMLV ($)</label>
              <input type="number" [(ngModel)]="paramSmmlv" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Auxilio Transporte ($)</label>
              <input type="number" [(ngModel)]="paramAux" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-slate-400">UVT Global ($ COP)</label>
                <a
                  routerLink="/dashboard/parametros"
                  [queryParams]="{ catalogo: 'reglas-impuestos' }"
                  class="text-[10px] text-indigo-400 hover:underline font-semibold"
                  title="La UVT es un parámetro transversal del ERP y se administra en Parámetros"
                >
                  Editar en Parámetros →
                </a>
              </div>
              <input
                type="number"
                [ngModel]="paramUvt"
                readonly
                title="Sincronizado desde Parámetros Globales -> UVT Global & Reglas de Impuestos"
                class="w-full bg-slate-950 border border-slate-800 text-slate-300 rounded-xl px-3 py-2 font-mono cursor-not-allowed"
              />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Horas Mes Ley 2101</label>
              <input type="number" step="1" [(ngModel)]="paramHorasJornada" class="w-full bg-slate-800 border border-slate-700 text-emerald-300 rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Límite No Salarial % (Ley 1393)</label>
              <input type="number" step="0.1" [(ngModel)]="paramLimiteNoSal" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Tope IBC (SMMLV)</label>
              <input type="number" step="1" [(ngModel)]="paramTopeIbc" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">% Salud Emp / % Pensión Emp</label>
              <div class="flex gap-2">
                <input type="number" step="0.1" [(ngModel)]="paramPctSaludEmp" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
                <input type="number" step="0.1" [(ngModel)]="paramPctPensionEmp" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">% Pensión Pat / % Caja</label>
              <div class="flex gap-2">
                <input type="number" step="0.1" [(ngModel)]="paramPctPensionPat" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
                <input type="number" step="0.1" [(ngModel)]="paramPctCaja" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">% SENA / % ICBF</label>
              <div class="flex gap-2">
                <input type="number" step="0.1" [(ngModel)]="paramPctSena" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
                <input type="number" step="0.1" [(ngModel)]="paramPctIcbf" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>
            <div class="flex items-center gap-2 pt-5 md:col-span-2">
              <input type="checkbox" [(ngModel)]="paramExoneracion" class="rounded bg-slate-800 border-slate-700" />
              <span class="text-slate-200 font-semibold">Exoneración Aportes Salud / SENA / ICBF (Art. 114-1 E.T. &lt; 10 SMMLV)</span>
            </div>
          </div>

          <div class="border-t border-slate-800 pt-4 space-y-3">
            <h3 class="font-bold text-cyan-300 uppercase tracking-wider text-[11px]">Habilitación & Software Nómina Electrónica DIAN (Res. 000013)</h3>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Ambiente DIAN</label>
                <select [(ngModel)]="paramDianAmbiente" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="2">2 - Habilitación / Pruebas</option>
                  <option value="1">1 - Producción DIAN</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Prefijo Nómina (102) / Ajuste (103)</label>
                <div class="flex gap-2">
                  <input type="text" [(ngModel)]="paramDianPrefijoNe" placeholder="NE" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono uppercase" />
                  <input type="text" [(ngModel)]="paramDianPrefijoNa" placeholder="NA" class="w-1/2 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono uppercase" />
                </div>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Software PIN (CUNE)</label>
                <input type="text" [(ngModel)]="paramDianSoftwarePin" placeholder="Ej: 12345" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Software ID (UUID DIAN)</label>
                <input type="text" [(ngModel)]="paramDianSoftwareId" placeholder="UUID asignado por DIAN" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div class="md:col-span-2">
                <label class="block text-slate-400 mb-1">TestSetId (Habilitación DIAN SendTestSetAsync)</label>
                <input type="text" [(ngModel)]="paramDianTestsetId" placeholder="TestSetId para pruebas previas DIAN" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
            </div>
          </div>

          <div class="border-t border-slate-800 pt-4 space-y-3">
            <h3 class="font-bold text-indigo-300 uppercase tracking-wider text-[11px]">Mapeo Personalizado de Cuentas PUC (Enterprise Lookup)</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button type="button" (click)="abrirLookupPucParam('sueldos')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Gasto Admin (510506): <strong>{{ nombreCuentaPuc(paramCtaSueldos()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('ventas')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Gasto Ventas (520506): <strong>{{ nombreCuentaPuc(paramCtaVentas()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('operacion')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Costo Operación (720506): <strong>{{ nombreCuentaPuc(paramCtaOperacion()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('salarios')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Salarios por Pagar (250505): <strong>{{ nombreCuentaPuc(paramCtaSalarios()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('aportes')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Aportes por Pagar (237005): <strong>{{ nombreCuentaPuc(paramCtaAportes()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('retefuente')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Retefuente Laboral (236505): <strong>{{ nombreCuentaPuc(paramCtaRetefuente()) }}</strong>
              </button>
              <button type="button" (click)="abrirLookupPucParam('provisiones')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                Provisiones Pasivo (261005): <strong>{{ nombreCuentaPuc(paramCtaProvisiones()) }}</strong>
              </button>
            </div>
          </div>

          <button (click)="guardarParametros()" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">Guardar Parámetros</button>
        </div>
      }
    </div>

    <!-- MODAL REJILLA DE NOVEDADES PARAMETRIZADAS ANTES DE LIQUIDAR -->
    @if (modalNovedadesAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-[96vw] xl:max-w-[1440px] p-6 space-y-4 text-xs max-h-[92vh] flex flex-col">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Captura Dinámica de Novedades — Nómina {{ liqAnio }}-{{ liqMes }}</h3>
              <p class="text-slate-400">
                Conceptos cargados desde Parámetros · Jornada Ley 2101: <strong class="text-emerald-400">{{ paramHorasJornada }} h/mes</strong>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <input
                type="text"
                [ngModel]="busquedaNovedades()"
                (ngModelChange)="busquedaNovedades.set($event); paginaNovedades.set(1)"
                placeholder="Buscar empleado o NIT..."
                class="bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-1.5 w-52"
              />
              <a
                routerLink="/dashboard/parametros"
                [queryParams]="{ catalogo: 'conceptos-nomina' }"
                (click)="modalNovedadesAbierto.set(false)"
                class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-xl font-semibold"
              >
                ⚙️ Parametrizar Conceptos
              </a>
              <button (click)="modalNovedadesAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
            </div>
          </div>

          <div class="overflow-x-auto flex-1 overflow-y-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left border-collapse">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] sticky top-0 z-10 border-b border-slate-800">
                <tr>
                  <th class="py-2.5 px-3 sticky left-0 bg-slate-950 min-w-[210px] z-20">Empleado / Salario</th>
                  <th class="py-2.5 px-2 w-20 text-center">Días</th>
                  @for (c of conceptosNovedadActivos(); track c.id) {
                    <th class="py-2.5 px-2 min-w-[120px] whitespace-nowrap" [title]="c.nombre">
                      <div class="font-bold" [class]="c.naturaleza === 'DEVENGO' ? 'text-emerald-400' : 'text-rose-400'">
                        {{ c.codigo }}
                      </div>
                      <div class="text-[9px] text-slate-400 truncate max-w-[115px]">
                        {{ c.modo_calculo === 'HORAS_FACTOR' ? ('Hrs × ' + c.factor_porcentaje) : esConceptoPorDias(c) ? ('Días × ' + c.factor_porcentaje) : c.nombre }}
                      </div>
                    </th>
                  }
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (n of novedadesPaginadas(); track n.contrato_id) {
                  <tr class="hover:bg-slate-800/20">
                    <td class="py-2 px-3 sticky left-0 bg-slate-900 border-r border-slate-800 z-10">
                      <div class="font-semibold text-white truncate max-w-[195px]">{{ n.empleado_nombre }}</div>
                      <div class="text-[10px] text-slate-400 font-mono">$ {{ Number(n.salario_basico) | number:'1.0-0' }}</div>
                    </td>
                    <td class="py-2 px-2 text-center">
                      <input type="number" min="1" max="30" [(ngModel)]="n.dias_trabajados" class="w-16 bg-slate-800 border border-slate-700 text-white rounded px-2 py-1 font-mono text-center" />
                    </td>
                    @for (c of conceptosNovedadActivos(); track c.id) {
                      <td class="py-2 px-2">
                        @if (c.modo_calculo === 'HORAS_FACTOR') {
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            [(ngModel)]="n.cantidades[c.codigo]"
                            placeholder="Hrs"
                            class="w-24 bg-slate-800 border border-slate-700 text-emerald-300 rounded px-2 py-1 font-mono text-right"
                          />
                          @if (n.cantidades[c.codigo] > 0) {
                            <div class="text-[10px] text-slate-400 font-mono mt-0.5 text-right">
                              ≈ $ {{ calcularEstimadoHoras(n.salario_basico, c.factor_porcentaje, n.cantidades[c.codigo]) | number:'1.0-0' }}
                            </div>
                          }
                        } @else if (esConceptoPorDias(c)) {
                          <input
                            type="number"
                            min="0"
                            max="30"
                            step="1"
                            [(ngModel)]="n.cantidades[c.codigo]"
                            placeholder="Días"
                            class="w-20 bg-slate-800 border border-slate-700 text-amber-300 rounded px-2 py-1 font-mono text-right"
                          />
                          @if (n.cantidades[c.codigo] > 0) {
                            <div class="text-[10px] text-slate-400 font-mono mt-0.5 text-right">
                              ≈ $ {{ calcularEstimadoDias(n.salario_basico, c.factor_porcentaje, n.cantidades[c.codigo]) | number:'1.0-0' }}
                            </div>
                          }
                        } @else {
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            [(ngModel)]="n.valores[c.codigo]"
                            placeholder="$ 0"
                            class="w-28 bg-slate-800 border border-slate-700 text-white rounded px-2 py-1 font-mono text-right"
                          />
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <app-table-pagination
            [totalItems]="novedadesFiltradas().length"
            [currentPage]="paginaNovedades()"
            [pageSize]="tamanoNovedades()"
            (pageChange)="paginaNovedades.set($event)"
            (pageSizeChange)="tamanoNovedades.set($event); paginaNovedades.set(1)">
          </app-table-pagination>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button (click)="modalNovedadesAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
            <button (click)="confirmarLiquidacionConNovedades()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">Calcular & Guardar Liquidación</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL ANULACIÓN LIFO DE PERÍODO O PAGO (PILAR 5) -->
    @if (modalAnularAbierto() && periodoAnular()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4 text-xs">
          <h3 class="text-base font-bold text-white">
            {{ anularModo() === 'pago' ? 'Reversar Pago EGR (LIFO)' : 'Anular Nómina del Período' }}
          </h3>
          <p class="text-slate-400">
            Período {{ periodoAnular()!.anio }}-{{ periodoAnular()!.mes }}. Se aplicará reversión contable auditada en orden LIFO (Pilar 5).
          </p>
          <div>
            <label class="block text-slate-300 mb-1">Motivo de Anulación / Reversión *</label>
            <input type="text" [(ngModel)]="motivoAnulacion" placeholder="Ej: Corrección de novedades de incapacidad" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2">
            <button (click)="modalAnularAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="confirmarAnulacionPeriodo()" [disabled]="motivoAnulacion.trim().length < 5" class="px-5 py-2 bg-rose-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
              Confirmar Reversión LIFO
            </button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL PRIMA SEMESTRAL (CON PREVISUALIZACIÓN PRORRATEADA) -->
    @if (modalPrimaAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Liquidar Prima de Servicios Semestral (Prorrateada)</h3>
            <button (click)="modalPrimaAbierto.set(false)" class="text-slate-400 hover:text-white text-lg cursor-pointer">✕</button>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Año</label>
              <input type="number" [(ngModel)]="primaAnio" (ngModelChange)="previsualizarPrima()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Semestre</label>
              <select [(ngModel)]="primaSemestre" (ngModelChange)="previsualizarPrima()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                <option [value]="1">Semestre 1 (Junio)</option>
                <option [value]="2">Semestre 2 (Diciembre)</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha Causación</label>
              <input type="date" [(ngModel)]="primaFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          </div>

          @if (previewPrima(); as pp) {
            <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="flex justify-between items-center text-[11px]">
                <span class="font-bold text-amber-300">Empleados elegibles: {{ pp.empleados_elegibles }}</span>
                <span class="font-mono font-black text-emerald-400">Total Prima: $ {{ Number(pp.total_prima) | number:'1.2-2' }}</span>
              </div>
              <div class="max-h-52 overflow-y-auto divide-y divide-slate-800">
                @for (row of pp.detalle; track row.contrato_id) {
                  <div class="py-1.5 flex justify-between items-center text-[11px]">
                    <div>
                      <span class="font-mono text-indigo-300 mr-2">{{ row.codigo_contrato }}</span>
                      <span class="text-white">{{ row.empleado_nombre }}</span>
                      <span class="text-slate-400 ml-1">({{ row.dias_semestre }}d)</span>
                    </div>
                    <span class="font-mono font-bold text-emerald-300">$ {{ Number(row.valor_prima) | number:'1.2-2' }}</span>
                  </div>
                }
              </div>
            </div>
          }

          <div class="flex justify-end gap-2">
            <button (click)="modalPrimaAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="confirmarPrimaSemestral()" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer">Causar Prima Semestral</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL LIQUIDACIÓN DEFINITIVA DE CONTRATO (SRP CON PREVISUALIZACIÓN Y ACTA IMPRIMIBLE) -->
    <app-nomina-definitiva-modal
      [visible]="modalDefinitivaAbierto()"
      [contrato]="contratoRetiro()"
      (cerrado)="modalDefinitivaAbierto.set(false)"
      (liquidado)="cargarTodo()">
    </app-nomina-definitiva-modal>

    <!-- MODAL CONTRATOS EXTRAS (HISTORIAL / CSV) -->
    <app-nomina-contratos-extras-modal
      [historialVisible]="modalHistorialVisible()"
      [contratoHistorial]="contratoHistorial()"
      [historialItems]="historialItems()"
      (cerrarHistorial)="modalHistorialVisible.set(false)"
      [importarVisible]="modalImportarVisible()"
      (cerrarImportar)="modalImportarVisible.set(false)"
      (importado)="cargarTodo()">
    </app-nomina-contratos-extras-modal>

    <!-- MODAL MEGA EMPRESA (IMPORTADOR NOVEDADES CSV + PILA 2388 + DISPERSIÓN ACH/PAB) -->
    <app-nomina-mega-empresa-modal
      [importarVisible]="modalImportarNovedadesVisible()"
      [anio]="liqAnio"
      [mes]="liqMes"
      [frecuencia]="liqFrecuencia"
      [fechaInicio]="liqInicio"
      [fechaFin]="liqFin"
      (cerrarImportar)="modalImportarNovedadesVisible.set(false)"
      (importado)="modalImportarNovedadesVisible.set(false); cargarTodo()"
      [exportTipo]="exportMegaTipo()"
      [periodo]="exportMegaPeriodo()"
      (cerrarExport)="exportMegaTipo.set(null)">
    </app-nomina-mega-empresa-modal>

    <!-- MODAL NUEVO / EDITAR CONTRATO -->
    @if (modalContratoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">{{ contratoEditandoId() ? 'Editar Contrato Laboral' : 'Nuevo Contrato Laboral' }}</h3>
            <button (click)="modalContratoAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>
          <form [formGroup]="formContrato" (ngSubmit)="guardarContrato()" class="space-y-4">
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Empleado (Maestro de Terceros) *</label>
              <div class="flex gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                  {{ empleadoSeleccionado() ? empleadoSeleccionado()!.nombre_completo + ' (' + empleadoSeleccionado()!.numero_identificacion + ')' : 'Seleccione empleado...' }}
                </div>
                @if (!contratoEditandoId()) {
                  <button type="button" (click)="modalTerceroVisible.set(true)" class="px-3 py-2 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar Empleado</button>
                }
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 mb-1">Código Contrato *</label>
                <input type="text" formControlName="codigo_contrato" [readonly]="!!contratoEditandoId()" placeholder="CTR-0001" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono read-only:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Cargo *</label>
                <input type="text" formControlName="cargo" placeholder="Auxiliar Contable" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Tipo de Contrato (Parametrizado)</label>
                <select formControlName="tipo_contrato" (change)="alCambiarTipoContrato()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  @for (tc of tiposContratoActivos(); track tc.id) {
                    <option [value]="tc.codigo">{{ tc.nombre }}</option>
                  }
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
                <label class="block text-slate-300 mb-1">Área Contable (PUC)</label>
                <select formControlName="area_contable" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="ADMIN">Administración (5105)</option>
                  <option value="VENTAS">Ventas (5205)</option>
                  <option value="OPERACION">Costo Operación (7205)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Fecha Ingreso *</label>
                <input type="date" formControlName="fecha_ingreso" [readonly]="!!contratoEditandoId()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono read-only:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Fecha Fin Contrato (si aplica)</label>
                <input type="date" formControlName="fecha_fin_contrato" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">EPS</label>
                <input type="text" formControlName="eps_nombre" placeholder="Ej: Sura / Sanitas" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">AFP (Pensión)</label>
                <input type="text" formControlName="afp_nombre" placeholder="Ej: Porvenir / Protección" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">ARL</label>
                <input type="text" formControlName="arl_nombre" placeholder="Ej: Sura ARL / Positiva" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 mb-1">Caja Compensación</label>
                <input type="text" formControlName="caja_compensacion_nombre" placeholder="Ej: Compensar / Comfama" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
            </div>
            <div class="flex flex-wrap gap-6 pt-2 border-t border-slate-800">
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input type="checkbox" formControlName="es_salario_integral" /> Salario Integral (&gt;= 13 SMMLV)
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input type="checkbox" formControlName="aplica_auxilio_transporte" /> Aplica Auxilio de Transporte (&lt;= 2 SMMLV)
              </label>
              <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input type="checkbox" formControlName="dependientes_economicos" /> Dependientes Económicos (Art. 387 E.T.)
              </label>
            </div>
            <div class="border-t border-slate-800 pt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Retefuente Proc.</label>
                <select formControlName="procedimiento_retefuente" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option [value]="1">Proc. 1 (Art. 383)</option>
                  <option [value]="2">Proc. 2 (% Fijo)</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">% Fijo Proc. 2</label>
                <input type="number" step="0.01" formControlName="porcentaje_retefuente_proc2" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Medicina Prepagada ($)</label>
                <input type="number" formControlName="deduccion_medicina_prepagada" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Intereses Vivienda ($)</label>
                <input type="number" formControlName="deduccion_intereses_vivienda" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Aporte Voluntario AFC ($)</label>
                <input type="number" formControlName="aporte_voluntario_afc" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Días Vac. Disfrutados</label>
                <input type="number" step="0.5" formControlName="dias_vacaciones_disfrutados" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Últ. Corte Cesantías</label>
                <input type="date" formControlName="ultimo_corte_cesantias" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Últ. Corte Prima</label>
                <input type="date" formControlName="ultimo_corte_prima" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Banco Dispersión</label>
                <input type="text" formControlName="banco_pago_nombre" placeholder="Ej: Bancolombia / Davivienda" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Tipo Cuenta</label>
                <select formControlName="tipo_cuenta_pago" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="AHORROS">Ahorros</option>
                  <option value="CORRIENTE">Corriente</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Número Cuenta Pago</label>
                <input type="text" formControlName="numero_cuenta_pago" placeholder="Ej: 12345678901" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Código Banco ACH</label>
                <input type="text" formControlName="codigo_banco_ach" placeholder="1007=Bancolombia, 1051=Davivienda" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              @if (contratoEditandoId()) {
                <div class="col-span-2 md:col-span-4">
                  <label class="block text-slate-400 mb-1">Motivo del Otrosí / Cambio Salarial</label>
                  <input type="text" formControlName="motivo_cambio" placeholder="Ej: Incremento salarial anual / Cambio de cargo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
                </div>
              }
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="modalContratoAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
              <button type="submit" [disabled]="formContrato.invalid || !empleadoSeleccionado()" class="px-5 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
                {{ contratoEditandoId() ? 'Actualizar Contrato' : 'Guardar Contrato' }}
              </button>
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
            <button type="button" (click)="abrirLookupPucBanco()" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 cursor-pointer">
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

    <!-- MODAL DESPRENDIBLE DE NÓMINA IMPRIMIBLE -->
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
                  @if (desprendibleActual()!.detalle.conceptos?.length > 0) {
                    @for (c of desprendibleActual()!.detalle.conceptos; track c.id) {
                      @if (c.naturaleza === 'DEVENGO') {
                        <div class="flex justify-between">
                          <span>{{ c.nombre_concepto }}:</span>
                          <span class="font-mono">$ {{ Number(c.valor_total) | number:'1.2-2' }}</span>
                        </div>
                      }
                    }
                  } @else {
                    <div class="flex justify-between"><span>Sueldo Básico:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.sueldo_basico_periodo) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Auxilio Transporte:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.auxilio_transporte_periodo) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>H. Extras & Recargos:</span><span class="font-mono">$ {{ (Number(desprendibleActual()!.detalle.horas_extras_diurnas_valor) + Number(desprendibleActual()!.detalle.horas_extras_nocturnas_valor) + Number(desprendibleActual()!.detalle.recargos_nocturnos_festivos_valor)) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Comisiones / Bonif.:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.comisiones_bonificaciones) | number:'1.2-2' }}</span></div>
                  }
                  <div class="flex justify-between font-bold border-t mt-2 pt-1"><span>Total Devengado:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.total_devengado) | number:'1.2-2' }}</span></div>
                </div>
                <div class="border rounded p-3">
                  <h4 class="font-bold border-b pb-1 mb-2 uppercase">Deducciones</h4>
                  @if (desprendibleActual()!.detalle.conceptos?.length > 0) {
                    @for (c of desprendibleActual()!.detalle.conceptos; track c.id) {
                      @if (c.naturaleza === 'DEDUCCION') {
                        <div class="flex justify-between">
                          <span>{{ c.nombre_concepto }}:</span>
                          <span class="font-mono">$ {{ Number(c.valor_total) | number:'1.2-2' }}</span>
                        </div>
                      }
                    }
                  } @else {
                    <div class="flex justify-between"><span>Salud (4%):</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_salud) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Pensión (4%):</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_pension) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Fondo Solidaridad:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_fsp) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Retención Fuente:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.deduccion_retefuente) | number:'1.2-2' }}</span></div>
                    <div class="flex justify-between"><span>Otras Deducciones:</span><span class="font-mono">$ {{ Number(desprendibleActual()!.detalle.otras_deducciones) | number:'1.2-2' }}</span></div>
                  }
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

    <!-- MODAL XML / NOTA AJUSTE 103 Y TRANSMISIÓN DIAN -->
    <app-nomina-dian-modal
      [xmlVisor]="xmlVisor()"
      (cerrarXml)="xmlVisor.set(null)"
      (xmlActualizado)="xmlVisor.set($event); cargarTodo()"
      [periodoTransmitir]="periodoDianTransmitir()"
      (cerrarTransmision)="periodoDianTransmitir.set(null)"
      (transmitido)="cargarTodo()">
    </app-nomina-dian-modal>

    <!-- LOOKUPS -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      titulo="Seleccionar Empleado del Maestro de Terceros"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onEmpleadoSeleccionado($event)">
    </app-tercero-lookup-modal>

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      titulo="Seleccionar Cuenta Contable PUC"
      [cuentas]="pucLookupModo() === 'banco' ? cuentasBancos() : cuentasPuc()"
      (cuentaSeleccionada)="onCuentaPucSeleccionada($event)">
    </app-puc-lookup-modal>
  `,
})
export class NominaAdminComponent implements OnInit {
  private readonly nominaService = inject(NominaService);
  private readonly parametrosService = inject(ParametrosService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  pestana = signal<'liquidacion' | 'contratos' | 'libranzas' | 'parametros'>('liquidacion');

  alertasVencimiento = signal<any[]>([]);
  modalHistorialVisible = signal(false);
  contratoHistorial = signal<any | null>(null);
  historialItems = signal<any[]>([]);
  modalImportarVisible = signal(false);
  previewPrima = signal<any | null>(null);
  modalAnularAbierto = signal(false);
  periodoAnular = signal<any | null>(null);
  anularModo = signal<'pago' | 'nomina'>('nomina');
  motivoAnulacion = '';

  contratos = signal<any[]>([]);
  busquedaContrato = signal<string>('');
  paginaContratos = signal<number>(1);
  tamanoContratos = signal<number>(15);
  contratosFiltrados = computed(() => {
    const q = this.busquedaContrato().trim().toLowerCase();
    if (!q) return this.contratos();
    return this.contratos().filter(
      (c) =>
        (c.codigo_contrato || '').toLowerCase().includes(q) ||
        (c.cargo || '').toLowerCase().includes(q) ||
        (c.empleado?.nombre_completo || '').toLowerCase().includes(q) ||
        (c.empleado?.numero_identificacion || '').toLowerCase().includes(q),
    );
  });
  contratosPaginados = computed(() => {
    const p = this.paginaContratos();
    const s = this.tamanoContratos();
    return this.contratosFiltrados().slice((p - 1) * s, p * s);
  });

  periodos = signal<any[]>([]);
  tercerosDisponibles = signal<TerceroItem[]>([]);
  cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  cuentasBancos = computed(() => this.cuentasPuc().filter((c) => c.codigo.startsWith('1110')));

  tiposContratoParam = signal<ParametroItem[]>([]);
  tiposContratoActivos = computed(() => this.tiposContratoParam().filter((tc) => tc.activo));
  conceptosParam = signal<ParametroItem[]>([]);
  conceptosNovedadActivos = computed(() =>
    this.conceptosParam().filter(
      (c) =>
        c.activo &&
        c.modo_calculo !== 'FORMULA_SISTEMA' &&
        c.modo_calculo !== 'PORCENTAJE_IBC',
    ),
  );

  modalContratoAbierto = signal(false);
  contratoEditandoId = signal<string | null>(null);
  modalTerceroVisible = signal(false);
  empleadoSeleccionado = signal<TerceroItem | null>(null);

  modalNovedadesAbierto = signal(false);
  novedadesBuffer: any[] = [];
  novedadesBufferSignal = signal<any[]>([]);
  busquedaNovedades = signal<string>('');
  paginaNovedades = signal<number>(1);
  tamanoNovedades = signal<number>(25);
  novedadesFiltradas = computed(() => {
    const q = this.busquedaNovedades().trim().toLowerCase();
    const list = this.novedadesBufferSignal();
    if (!q) return list;
    return list.filter((n) => (n.empleado_nombre || '').toLowerCase().includes(q));
  });
  novedadesPaginadas = computed(() => {
    const p = this.paginaNovedades();
    const s = this.tamanoNovedades();
    return this.novedadesFiltradas().slice((p - 1) * s, p * s);
  });

  modalImportarNovedadesVisible = signal(false);
  exportMegaTipo = signal<'pila' | 'ach' | null>(null);
  exportMegaPeriodo = signal<any | null>(null);

  modalPrimaAbierto = signal(false);
  primaAnio = new Date().getFullYear();
  primaSemestre = 1;
  primaFecha = new Date().toISOString().split('T')[0];

  modalDefinitivaAbierto = signal(false);
  contratoRetiro = signal<any | null>(null);
  retiroFecha = new Date().toISOString().split('T')[0];
  retiroIndemnizacion = 0;
  retiroMotivo = '';

  modalPagoAbierto = signal(false);
  modalPucVisible = signal(false);
  pucLookupModo = signal<'banco' | 'sueldos' | 'ventas' | 'operacion' | 'salarios' | 'aportes' | 'retefuente' | 'provisiones'>('banco');
  periodoAPagar = signal<any | null>(null);
  bancoPagoSeleccionado = signal<CuentaPucLookupItem | null>(null);
  fechaPagoEgreso = new Date().toISOString().split('T')[0];

  paramCtaSueldos = signal<string | null>(null);
  paramCtaVentas = signal<string | null>(null);
  paramCtaOperacion = signal<string | null>(null);
  paramCtaSalarios = signal<string | null>(null);
  paramCtaAportes = signal<string | null>(null);
  paramCtaRetefuente = signal<string | null>(null);
  paramCtaProvisiones = signal<string | null>(null);

  desprendibleActual = signal<{ periodo: any; detalle: any } | null>(null);
  xmlVisor = signal<any | null>(null);
  periodoDianTransmitir = signal<any | null>(null);

  paramDianAmbiente = '2';
  paramDianPrefijoNe = 'NE';
  paramDianPrefijoNa = 'NA';
  paramDianSoftwareId = '';
  paramDianSoftwarePin = '';
  paramDianTestsetId = '';

  liqAnio = new Date().getFullYear();
  liqMes = new Date().getMonth() + 1;
  liqFrecuencia = 'MENSUAL';
  liqInicio = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;
  liqFin = new Date().toISOString().split('T')[0];

  paramAnio = new Date().getFullYear();
  paramSmmlv = 1423500;
  paramAux = 200000;
  paramUvt = 49799;
  paramHorasJornada = 220;
  paramLimiteNoSal = 40;
  paramTopeIbc = 25;
  paramPctSaludEmp = 4;
  paramPctPensionEmp = 4;
  paramPctPensionPat = 12;
  paramPctCaja = 4;
  paramPctSena = 2;
  paramPctIcbf = 3;
  paramExoneracion = true;

  formContrato: FormGroup;

  constructor() {
    this.formContrato = this.fb.group({
      codigo_contrato: ['', Validators.required],
      cargo: ['', Validators.required],
      tipo_contrato: ['TERMINO_INDEFINIDO', Validators.required],
      salario_basico: [2000000, [Validators.required, Validators.min(1)]],
      nivel_riesgo_arl: ['I', Validators.required],
      area_contable: ['ADMIN', Validators.required],
      fecha_ingreso: [new Date().toISOString().split('T')[0], Validators.required],
      fecha_fin_contrato: [''],
      eps_nombre: [''],
      afp_nombre: [''],
      arl_nombre: [''],
      caja_compensacion_nombre: [''],
      es_salario_integral: [false],
      aplica_auxilio_transporte: [true],
      procedimiento_retefuente: [1],
      porcentaje_retefuente_proc2: [0],
      dependientes_economicos: [false],
      deduccion_medicina_prepagada: [0],
      deduccion_intereses_vivienda: [0],
      aporte_voluntario_afc: [0],
      dias_vacaciones_disfrutados: [0],
      ultimo_corte_cesantias: [''],
      ultimo_corte_prima: [''],
      banco_pago_nombre: [''],
      tipo_cuenta_pago: ['AHORROS'],
      numero_cuenta_pago: [''],
      codigo_banco_ach: ['1007'],
      motivo_cambio: [''],
    });
  }

  ngOnInit(): void {
    this.cargarTodo();
    this.cargarCatalogos();
  }

  cargarTodo(): void {
    this.nominaService.listarContratos().subscribe({ next: (d) => this.contratos.set(d || []) });
    this.nominaService.obtenerAlertasVencimiento(35).subscribe({ next: (a) => this.alertasVencimiento.set(a || []) });
    this.nominaService.listarPeriodos().subscribe({ next: (d) => this.periodos.set(d || []) });
    this.nominaService.obtenerParametros(this.paramAnio).subscribe({
      next: (p) => {
        if (p) {
          this.paramSmmlv = Number(p.smmlv);
          this.paramAux = Number(p.auxilio_transporte);
          this.paramUvt = Number(p.uvt);
          this.paramHorasJornada = Number(p.horas_mensuales_jornada || 220);
          this.paramLimiteNoSal = Number(p.porcentaje_limite_no_salarial ?? 40);
          this.paramTopeIbc = Number(p.tope_ibc_smmlv || 25);
          this.paramPctSaludEmp = Number(p.porcentaje_salud_empleado ?? 4);
          this.paramPctPensionEmp = Number(p.porcentaje_pension_empleado ?? 4);
          this.paramPctPensionPat = Number(p.porcentaje_pension_empleador ?? 12);
          this.paramPctCaja = Number(p.porcentaje_caja ?? 4);
          this.paramPctSena = Number(p.porcentaje_sena ?? 2);
          this.paramPctIcbf = Number(p.porcentaje_icbf ?? 3);
          this.paramExoneracion = Boolean(p.aplica_exoneracion_art_114_1);
          this.paramDianAmbiente = p.dian_ambiente || '2';
          this.paramDianPrefijoNe = p.dian_prefijo_ne || 'NE';
          this.paramDianPrefijoNa = p.dian_prefijo_na || 'NA';
          this.paramDianSoftwareId = p.dian_software_id || '';
          this.paramDianSoftwarePin = p.dian_software_pin || '';
          this.paramDianTestsetId = p.dian_testset_id || '';
          this.paramCtaSueldos.set(p.cuenta_sueldos_gasto_id || null);
          this.paramCtaVentas.set(p.cuenta_gasto_ventas_id || null);
          this.paramCtaOperacion.set(p.cuenta_costo_operacion_id || null);
          this.paramCtaSalarios.set(p.cuenta_salarios_por_pagar_id || null);
          this.paramCtaAportes.set(p.cuenta_aportes_por_pagar_id || null);
          this.paramCtaRetefuente.set(p.cuenta_retefuente_laboral_id || null);
          this.paramCtaProvisiones.set(p.cuenta_provisiones_pasivo_id || null);
        }
      },
    });
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http.get<TerceroItem[]>(`${environment.apiUrl}/terceros${query}`).subscribe({
      next: (t) => this.tercerosDisponibles.set(t || []),
    });
    this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${query}`).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.parametrosService.obtenerTiposContratoNomina().subscribe({
      next: (tc) => this.tiposContratoParam.set(tc || []),
    });
    this.parametrosService.obtenerConceptosNomina().subscribe({
      next: (c) => this.conceptosParam.set(c || []),
    });
  }

  nombreCuentaPuc(id: string | null): string {
    if (!id) return 'Automática (Estándar PUC)';
    const c = this.cuentasPuc().find((x) => x.id === id);
    return c ? `${c.codigo} - ${c.nombre}` : 'Configurada';
  }

  onEmpleadoSeleccionado(t: TerceroItem): void {
    this.empleadoSeleccionado.set(t);
    this.modalTerceroVisible.set(false);
  }

  abrirModalNuevoContrato(): void {
    this.contratoEditandoId.set(null);
    this.empleadoSeleccionado.set(null);
    const primerTipo = this.tiposContratoActivos()[0]?.codigo || 'TERMINO_INDEFINIDO';
    this.formContrato.reset({
      codigo_contrato: '',
      cargo: '',
      tipo_contrato: primerTipo,
      salario_basico: this.paramSmmlv,
      nivel_riesgo_arl: 'I',
      area_contable: 'ADMIN',
      fecha_ingreso: new Date().toISOString().split('T')[0],
      fecha_fin_contrato: '',
      eps_nombre: '',
      afp_nombre: '',
      arl_nombre: '',
      caja_compensacion_nombre: '',
      es_salario_integral: false,
      aplica_auxilio_transporte: true,
      procedimiento_retefuente: 1,
      porcentaje_retefuente_proc2: 0,
      dependientes_economicos: false,
      deduccion_medicina_prepagada: 0,
      deduccion_intereses_vivienda: 0,
      aporte_voluntario_afc: 0,
      dias_vacaciones_disfrutados: 0,
      ultimo_corte_cesantias: '',
      ultimo_corte_prima: '',
      banco_pago_nombre: '',
      tipo_cuenta_pago: 'AHORROS',
      numero_cuenta_pago: '',
      codigo_banco_ach: '1007',
      motivo_cambio: '',
    });
    this.modalContratoAbierto.set(true);
  }

  abrirModalEditarContrato(c: any): void {
    this.contratoEditandoId.set(c.id);
    this.empleadoSeleccionado.set(c.empleado || null);
    this.formContrato.patchValue({
      codigo_contrato: c.codigo_contrato,
      cargo: c.cargo,
      tipo_contrato: c.tipo_contrato,
      salario_basico: Number(c.salario_basico),
      nivel_riesgo_arl: c.nivel_riesgo_arl || 'I',
      area_contable: c.area_contable || 'ADMIN',
      fecha_ingreso: String(c.fecha_ingreso).split('T')[0],
      fecha_fin_contrato: c.fecha_fin_contrato ? String(c.fecha_fin_contrato).split('T')[0] : '',
      eps_nombre: c.eps_nombre || '',
      afp_nombre: c.afp_nombre || '',
      arl_nombre: c.arl_nombre || '',
      caja_compensacion_nombre: c.caja_compensacion_nombre || '',
      es_salario_integral: !!c.es_salario_integral,
      aplica_auxilio_transporte: !!c.aplica_auxilio_transporte,
      procedimiento_retefuente: Number(c.procedimiento_retefuente || 1),
      porcentaje_retefuente_proc2: Number(c.porcentaje_retefuente_proc2 || 0),
      dependientes_economicos: !!c.dependientes_economicos,
      deduccion_medicina_prepagada: Number(c.deduccion_medicina_prepagada || 0),
      deduccion_intereses_vivienda: Number(c.deduccion_intereses_vivienda || 0),
      aporte_voluntario_afc: Number(c.aporte_voluntario_afc || 0),
      dias_vacaciones_disfrutados: Number(c.dias_vacaciones_disfrutados || 0),
      ultimo_corte_cesantias: c.ultimo_corte_cesantias ? String(c.ultimo_corte_cesantias).split('T')[0] : '',
      ultimo_corte_prima: c.ultimo_corte_prima ? String(c.ultimo_corte_prima).split('T')[0] : '',
      banco_pago_nombre: c.banco_pago_nombre || c.empleado?.banco_nombre || '',
      tipo_cuenta_pago: c.tipo_cuenta_pago || c.empleado?.tipo_cuenta_bancaria || 'AHORROS',
      numero_cuenta_pago: c.numero_cuenta_pago || c.empleado?.numero_cuenta_bancaria || '',
      codigo_banco_ach: c.codigo_banco_ach || '1007',
      motivo_cambio: '',
    });
    this.modalContratoAbierto.set(true);
  }

  alCambiarTipoContrato(): void {
    const cod = this.formContrato.get('tipo_contrato')?.value;
    const cfg = this.tiposContratoActivos().find((t) => t.codigo === cod);
    if (!cfg) return;
    this.formContrato.patchValue({
      es_salario_integral: !!cfg.es_salario_integral_defecto,
      aplica_auxilio_transporte: !!cfg.aplica_auxilio_transporte,
    });
  }

  guardarContrato(): void {
    if (this.formContrato.invalid || !this.empleadoSeleccionado()) return;
    const raw = this.formContrato.value;
    const cfg = this.tiposContratoActivos().find((t) => t.codigo === raw.tipo_contrato);

    const extrasTributarios = {
      procedimiento_retefuente: Number(raw.procedimiento_retefuente || 1),
      porcentaje_retefuente_proc2: Number(raw.porcentaje_retefuente_proc2 || 0),
      dependientes_economicos: !!raw.dependientes_economicos,
      deduccion_medicina_prepagada: Number(raw.deduccion_medicina_prepagada || 0),
      deduccion_intereses_vivienda: Number(raw.deduccion_intereses_vivienda || 0),
      aporte_voluntario_afc: Number(raw.aporte_voluntario_afc || 0),
      dias_vacaciones_disfrutados: Number(raw.dias_vacaciones_disfrutados || 0),
      ultimo_corte_cesantias: raw.ultimo_corte_cesantias || undefined,
      ultimo_corte_prima: raw.ultimo_corte_prima || undefined,
      banco_pago_nombre: raw.banco_pago_nombre?.trim() || undefined,
      tipo_cuenta_pago: raw.tipo_cuenta_pago || undefined,
      numero_cuenta_pago: raw.numero_cuenta_pago?.trim() || undefined,
      codigo_banco_ach: raw.codigo_banco_ach?.trim() || undefined,
    };

    if (this.contratoEditandoId()) {
      const patchPayload = {
        cargo: raw.cargo,
        tipo_contrato: raw.tipo_contrato,
        tipo_contrato_config_id: cfg?.id || undefined,
        salario_basico: Number(raw.salario_basico),
        nivel_riesgo_arl: raw.nivel_riesgo_arl,
        area_contable: raw.area_contable,
        fecha_fin_contrato: raw.fecha_fin_contrato || undefined,
        eps_nombre: raw.eps_nombre?.trim() || undefined,
        afp_nombre: raw.afp_nombre?.trim() || undefined,
        arl_nombre: raw.arl_nombre?.trim() || undefined,
        caja_compensacion_nombre: raw.caja_compensacion_nombre?.trim() || undefined,
        es_salario_integral: !!raw.es_salario_integral,
        aplica_auxilio_transporte: !!raw.aplica_auxilio_transporte,
        motivo_cambio: raw.motivo_cambio?.trim() || undefined,
        ...extrasTributarios,
      };
      this.nominaService.actualizarContrato(this.contratoEditandoId()!, patchPayload).subscribe({
        next: () => {
          this.notificaciones.success('Contrato laboral actualizado.');
          this.modalContratoAbierto.set(false);
          this.cargarTodo();
        },
        error: (err) => this.notificaciones.error('Error al actualizar contrato', err.error?.message || err.message),
      });
      return;
    }

    const { motivo_cambio: _ignorar, ...rawSinMotivo } = raw;
    this.nominaService
      .crearContrato({
        ...rawSinMotivo,
        ...extrasTributarios,
        tipo_contrato_config_id: cfg?.id || undefined,
        fecha_fin_contrato: raw.fecha_fin_contrato || undefined,
        eps_nombre: raw.eps_nombre?.trim() || undefined,
        afp_nombre: raw.afp_nombre?.trim() || undefined,
        arl_nombre: raw.arl_nombre?.trim() || undefined,
        caja_compensacion_nombre: raw.caja_compensacion_nombre?.trim() || undefined,
        salario_basico: Number(raw.salario_basico),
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

  calcularEstimadoHoras(salarioBasico: number, factor: any, horas: number): number {
    const jor = this.paramHorasJornada > 0 ? this.paramHorasJornada : 220;
    return Number((((Number(salarioBasico) || 0) / jor) * (Number(factor) || 1) * (Number(horas) || 0)).toFixed(0));
  }

  esConceptoPorDias(c: ParametroItem): boolean {
    return (
      c.modo_calculo === 'DIAS_FACTOR' ||
      ['INCAPACIDAD', 'LICENCIA', 'VACACIONES'].includes(String(c.categoria_dian || '').toUpperCase())
    );
  }

  calcularEstimadoDias(salarioBasico: number, factor: any, dias: number): number {
    return Number((((Number(salarioBasico) || 0) / 30) * (Number(factor) || 0) * (Number(dias) || 0)).toFixed(0));
  }

  abrirModalAnularPeriodo(p: any, modo: 'pago' | 'nomina'): void {
    this.periodoAnular.set(p);
    this.anularModo.set(modo);
    this.motivoAnulacion = '';
    this.modalAnularAbierto.set(true);
  }

  confirmarAnulacionPeriodo(): void {
    const p = this.periodoAnular();
    if (!p || this.motivoAnulacion.trim().length < 5) return;
    const req$ =
      this.anularModo() === 'pago'
        ? this.nominaService.anularPagoPeriodo(p.id, this.motivoAnulacion.trim())
        : this.nominaService.anularPeriodo(p.id, this.motivoAnulacion.trim());

    req$.subscribe({
      next: () => {
        this.notificaciones.success(
          this.anularModo() === 'pago'
            ? 'Pago EGR reversado (LIFO). La nómina regresó a estado CAUSADA.'
            : 'Nómina anulada correctamente en orden LIFO.',
        );
        this.modalAnularAbierto.set(false);
        this.cargarTodo();
      },
      error: (err) => this.notificaciones.error('Error al reversar/anular', err.error?.message || err.message),
    });
  }

  abrirModalNovedades(): void {
    const activos = this.contratos().filter((c) => c.estado === 'ACTIVO');
    if (activos.length === 0) {
      this.notificaciones.warning('Sin contratos activos', 'Registre al menos un contrato laboral activo antes de liquidar.');
      return;
    }
    this.novedadesBuffer = activos.map((c) => ({
      contrato_id: c.id,
      empleado_nombre: `${c.empleado?.nombre_completo || c.codigo_contrato} (${c.cargo})`,
      salario_basico: Number(c.salario_basico),
      dias_trabajados: this.liqFrecuencia === 'QUINCENAL' ? 15 : 30,
      cantidades: {} as Record<string, number>,
      valores: {} as Record<string, number>,
    }));
    this.novedadesBufferSignal.set(this.novedadesBuffer);
    this.busquedaNovedades.set('');
    this.paginaNovedades.set(1);
    this.modalNovedadesAbierto.set(true);
  }

  abrirExportMega(p: any, tipo: 'pila' | 'ach'): void {
    this.exportMegaPeriodo.set(p);
    this.exportMegaTipo.set(tipo);
  }

  confirmarLiquidacionConNovedades(): void {
    const conceptosCatalogo = this.conceptosNovedadActivos();
    this.nominaService
      .liquidarPeriodo({
        anio: this.liqAnio,
        mes: this.liqMes,
        numero_periodo: 1,
        frecuencia: this.liqFrecuencia,
        fecha_inicio: this.liqInicio,
        fecha_fin: this.liqFin,
        fecha_pago: this.liqFin,
        novedades: this.novedadesBuffer.map((n) => {
          const novedadesConceptos = conceptosCatalogo
            .map((c) => {
              const cant = Number(n.cantidades[c.codigo] || 0);
              const val = Number(n.valores[c.codigo] || 0);
              if ((c.modo_calculo === 'HORAS_FACTOR' || this.esConceptoPorDias(c)) && cant > 0) {
                return { concepto_id: c.id, codigo_concepto: c.codigo, cantidad: cant };
              }
              if (c.modo_calculo !== 'HORAS_FACTOR' && !this.esConceptoPorDias(c) && val > 0) {
                return { concepto_id: c.id, codigo_concepto: c.codigo, valor: val };
              }
              return null;
            })
            .filter((x) => x !== null);

          return {
            contrato_id: n.contrato_id,
            dias_trabajados: Number(n.dias_trabajados),
            novedades_conceptos: novedadesConceptos,
          };
        }),
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Nómina liquidada en borrador con conceptos parametrizados.');
          this.modalNovedadesAbierto.set(false);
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

  abrirLookupPucBanco(): void {
    this.pucLookupModo.set('banco');
    this.modalPucVisible.set(true);
  }

  abrirLookupPucParam(modo: 'sueldos' | 'ventas' | 'operacion' | 'salarios' | 'aportes' | 'retefuente' | 'provisiones'): void {
    this.pucLookupModo.set(modo);
    this.modalPucVisible.set(true);
  }

  onCuentaPucSeleccionada(c: CuentaPucLookupItem): void {
    const modo = this.pucLookupModo();
    if (modo === 'banco') this.bancoPagoSeleccionado.set(c);
    else if (modo === 'sueldos') this.paramCtaSueldos.set(c.id);
    else if (modo === 'ventas') this.paramCtaVentas.set(c.id);
    else if (modo === 'operacion') this.paramCtaOperacion.set(c.id);
    else if (modo === 'salarios') this.paramCtaSalarios.set(c.id);
    else if (modo === 'aportes') this.paramCtaAportes.set(c.id);
    else if (modo === 'retefuente') this.paramCtaRetefuente.set(c.id);
    else if (modo === 'provisiones') this.paramCtaProvisiones.set(c.id);
    this.modalPucVisible.set(false);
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

  abrirModalPrima(): void {
    this.modalPrimaAbierto.set(true);
    this.previsualizarPrima();
  }

  previsualizarPrima(): void {
    this.nominaService
      .previsualizarPrimaSemestral({
        anio: this.primaAnio,
        semestre: Number(this.primaSemestre),
        fecha_causacion: this.primaFecha,
      })
      .subscribe({
        next: (res) => this.previewPrima.set(res),
        error: () => this.previewPrima.set(null),
      });
  }

  confirmarPrimaSemestral(): void {
    this.nominaService
      .liquidarPrimaSemestral({
        anio: this.primaAnio,
        semestre: Number(this.primaSemestre),
        fecha_causacion: this.primaFecha,
      })
      .subscribe({
        next: (res) => {
          this.notificaciones.success(`Prima Semestral causada (${res.asiento?.numero_comprobante}) por $ ${Number(res.total_prima).toLocaleString()}`);
          this.modalPrimaAbierto.set(false);
        },
        error: (err) => this.notificaciones.error('Error al liquidar prima', err.error?.message || err.message),
      });
  }

  abrirHistorialContrato(c: any): void {
    this.contratoHistorial.set(c);
    this.historialItems.set([]);
    this.modalHistorialVisible.set(true);
    this.nominaService.obtenerHistorialContrato(c.id).subscribe({
      next: (rows) => this.historialItems.set(rows || []),
    });
  }

  abrirModalDefinitiva(c: any): void {
    this.contratoRetiro.set(c);
    this.modalDefinitivaAbierto.set(true);
  }

  guardarParametros(): void {
    this.nominaService
      .guardarParametros({
        anio: this.paramAnio,
        smmlv: Number(this.paramSmmlv),
        auxilio_transporte: Number(this.paramAux),
        uvt: Number(this.paramUvt),
        horas_mensuales_jornada: Number(this.paramHorasJornada),
        porcentaje_limite_no_salarial: Number(this.paramLimiteNoSal),
        tope_ibc_smmlv: Number(this.paramTopeIbc),
        porcentaje_salud_empleado: Number(this.paramPctSaludEmp),
        porcentaje_pension_empleado: Number(this.paramPctPensionEmp),
        porcentaje_pension_empleador: Number(this.paramPctPensionPat),
        porcentaje_caja: Number(this.paramPctCaja),
        porcentaje_sena: Number(this.paramPctSena),
        porcentaje_icbf: Number(this.paramPctIcbf),
        aplica_exoneracion_art_114_1: this.paramExoneracion,
        dian_ambiente: this.paramDianAmbiente,
        dian_prefijo_ne: this.paramDianPrefijoNe.trim() || 'NE',
        dian_prefijo_na: this.paramDianPrefijoNa.trim() || 'NA',
        dian_software_id: this.paramDianSoftwareId.trim() || undefined,
        dian_software_pin: this.paramDianSoftwarePin.trim() || undefined,
        dian_testset_id: this.paramDianTestsetId.trim() || undefined,
        cuenta_sueldos_gasto_id: this.paramCtaSueldos() || undefined,
        cuenta_gasto_ventas_id: this.paramCtaVentas() || undefined,
        cuenta_costo_operacion_id: this.paramCtaOperacion() || undefined,
        cuenta_salarios_por_pagar_id: this.paramCtaSalarios() || undefined,
        cuenta_aportes_por_pagar_id: this.paramCtaAportes() || undefined,
        cuenta_retefuente_laboral_id: this.paramCtaRetefuente() || undefined,
        cuenta_provisiones_pasivo_id: this.paramCtaProvisiones() || undefined,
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

  descargarXmlDian(): void {
    const data = this.xmlVisor();
    if (!data?.xml_dian) return;
    const blob = new Blob([data.xml_dian], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NominaIndividual_${data.cune || data.id}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  exportarPeriodoExcel(p: any): void {
    const detalles: any[] = p?.detalles || [];
    exportarXlsxMultiHoja(`Nomina_${p.anio}-${String(p.mes).padStart(2, '0')}_P${p.numero_periodo}.xlsx`, [
      {
        nombre: 'Resumen_Nomina',
        encabezados: ['Empleado', 'Documento', 'Cargo', 'Días', 'Sueldo Básico', 'Aux. Transp.', 'Total Devengado', 'Total Deducido', 'Neto a Pagar'],
        filas: detalles.map((d) => [
          d.contrato?.empleado?.nombre_completo || 'Empleado',
          d.contrato?.empleado?.numero_identificacion || '',
          d.contrato?.cargo || '',
          Number(d.dias_trabajados || 0),
          Number(d.sueldo_basico_periodo || 0),
          Number(d.auxilio_transporte_periodo || 0),
          Number(d.total_devengado || 0),
          Number(d.total_deducido || 0),
          Number(d.neto_pagar || 0),
        ]),
      },
      {
        nombre: 'Seguridad_Social_Prov',
        encabezados: ['Empleado', 'IBC SS', 'Salud Emp.', 'Pensión Emp.', 'FSP', 'Retefuente', 'Salud Pat.', 'Pensión Pat.', 'ARL', 'Caja', 'Prov. Prima/Ces/Vac'],
        filas: detalles.map((d) => [
          d.contrato?.empleado?.nombre_completo || 'Empleado',
          Number(d.ibc_seguridad_social || 0),
          Number(d.deduccion_salud || 0),
          Number(d.deduccion_pension || 0),
          Number(d.deduccion_fsp || 0),
          Number(d.deduccion_retefuente || 0),
          Number(d.aporte_salud_patronal || 0),
          Number(d.aporte_pension_patronal || 0),
          Number(d.aporte_arl || 0),
          Number(d.aporte_caja || 0),
          Number(d.prov_cesantias || 0) + Number(d.prov_prima || 0) + Number(d.prov_vacaciones || 0),
        ]),
      },
    ]);
  }

  async enviarDesprendiblesEmail(p: any): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Enviar Desprendibles de Nómina (${p.anio}-${String(p.mes).padStart(2, '0')})`,
      message: 'Se enviarán por correo electrónico los desprendibles de pago a cada empleado del período que tenga email registrado.',
      confirmText: 'Enviar desprendibles',
      intent: 'info',
    });
    if (!ok) return;
    this.nominaService.enviarDesprendiblesPeriodo(p.id).subscribe({
      next: (res) => {
        this.notificaciones.success(
          `Desprendibles procesados: ${res.total_procesados} (SMTP: ${res.enviados_smtp}, Simulados: ${res.simulados_sin_smtp}, Sin email: ${res.sin_email}).`,
        );
      },
      error: (err) => this.notificaciones.error('Error enviando desprendibles', err?.error?.message || err.message),
    });
  }
}
