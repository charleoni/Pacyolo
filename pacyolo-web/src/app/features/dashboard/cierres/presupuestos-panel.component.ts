import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { CierresService } from '../../../core/services/cierres.service';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';
import { environment } from '../../../../environments/environment';

interface LineaPresupuestoForm {
  cuenta_id: string;
  puc_codigo: string;
  puc_nombre: string;
  valor_mensual_uniforme: number;
  meses: number[];
}

@Component({
  selector: 'app-presupuestos-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 class="text-lg font-black text-white flex items-center gap-2">
            <span>📈</span> Presupuestos Contables vs. Ejecución Real por Centro de Costos
          </h2>
          <p class="text-xs text-slate-400">
            Comparativo en vivo contra Libro Mayor por cuenta PUC y centro de costos con semáforos de control y descarga .xlsx multi-hoja
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input type="number" [(ngModel)]="anioFiltro" (ngModelChange)="cargarPresupuestos()" class="w-24 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-1.5 text-xs font-mono" />
          <button type="button" (click)="abrirNuevo()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">
            + Nuevo Presupuesto
          </button>
        </div>
      </div>

      <!-- Formulario Nuevo Presupuesto -->
      @if (mostrarForm()) {
        <div class="bg-slate-950/60 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
          <div class="flex justify-between items-center border-b border-slate-800 pb-2">
            <h3 class="text-sm font-bold text-emerald-300">Crear Presupuesto Anual (12 Meses)</h3>
            <button type="button" (click)="mostrarForm.set(false)" class="text-xs text-slate-400 hover:text-white cursor-pointer">Cancelar</button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label class="block text-slate-400 mb-1">Código *</label>
              <input type="text" [(ngModel)]="form.codigo" placeholder="PPTO-2026-ADM" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div class="md:col-span-2">
              <label class="block text-slate-400 mb-1">Nombre *</label>
              <input type="text" [(ngModel)]="form.nombre" placeholder="Presupuesto Gastos Operativos" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Centro de Costos (Opcional)</label>
              <select [(ngModel)]="form.centro_costo_id" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="">Consolidado Empresa</option>
                @for (cc of centrosCosto(); track cc.id) {
                  <option [value]="cc.id">{{ cc.codigo }} - {{ cc.nombre }}</option>
                }
              </select>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-300">Cuentas Contables Presupuestadas</span>
              <button type="button" (click)="agregarLinea()" class="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg text-xs font-bold cursor-pointer">+ Agregar Cuenta</button>
            </div>
            @for (l of form.lineas; track $index) {
              <div class="bg-slate-900 border border-slate-800 p-3 rounded-xl space-y-2 text-xs">
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" (click)="abrirLookupPuc($index)" class="flex-1 min-w-[220px] text-left px-3 py-1.5 bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-lg text-slate-200 cursor-pointer">
                    {{ l.puc_codigo ? l.puc_codigo + ' · ' + l.puc_nombre : '🔍 Seleccionar Cuenta PUC' }}
                  </button>
                  <div class="flex items-center gap-1.5">
                    <span class="text-slate-400">Cuota mensual uniforme:</span>
                    <input type="number" min="0" [(ngModel)]="l.valor_mensual_uniforme" class="w-32 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-white" />
                    <button type="button" (click)="distribuirUniforme($index)" class="px-2.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 rounded-lg font-bold cursor-pointer">Aplicar x12</button>
                  </div>
                  <button type="button" (click)="quitarLinea($index)" [disabled]="form.lineas.length <= 1" class="px-2 py-1 text-rose-400 disabled:opacity-30 cursor-pointer">🗑️</button>
                </div>
                <div class="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  @for (m of nombresMesesCortos; track $index; let mIdx = $index) {
                    <div>
                      <span class="block text-[10px] text-slate-500 text-center">{{ m }}</span>
                      <input type="number" min="0" [(ngModel)]="l.meses[mIdx]" class="w-full bg-slate-950 border border-slate-800 rounded px-1 py-1 text-right font-mono text-[11px] text-slate-200" />
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          <div class="flex justify-end">
            <button type="button" (click)="guardar()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer">
              💾 Guardar Presupuesto
            </button>
          </div>
        </div>
      }

      <!-- Listado Presupuestos -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="space-y-2">
          @for (p of presupuestos(); track p.id) {
            <div
              (click)="seleccionarPresupuesto(p)"
              [class]="presupuestoSeleccionado()?.id === p.id ? 'border-indigo-500 bg-indigo-950/30' : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'"
              class="p-4 rounded-2xl border cursor-pointer transition space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-white text-sm">{{ p.codigo }}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  [class]="p.estado === 'APROBADO' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'">
                  {{ p.estado }}
                </span>
              </div>
              <div class="text-xs text-slate-300">{{ p.nombre }}</div>
              <div class="flex justify-between text-[11px] text-slate-400 font-mono">
                <span>{{ p.centro_costo?.nombre || 'Consolidado' }}</span>
                <strong class="text-indigo-300">$ {{ Number(p.total_anual) | number:'1.2-2' }}</strong>
              </div>
              <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/70" (click)="$event.stopPropagation()">
                @if (p.estado === 'BORRADOR') {
                  <button type="button" (click)="aprobar(p)" class="px-2.5 py-1 bg-emerald-600/20 text-emerald-300 rounded-lg text-[11px] font-bold cursor-pointer">✅ Aprobar</button>
                  <button type="button" (click)="eliminar(p)" class="px-2.5 py-1 bg-rose-600/20 text-rose-300 rounded-lg text-[11px] font-bold cursor-pointer">🗑️</button>
                }
                <button type="button" (click)="clonarSiguienteAnio(p)" class="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-lg text-[11px] font-bold cursor-pointer">📋 Clonar +1 año</button>
              </div>
            </div>
          } @empty {
            <div class="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-2xl">
              No hay presupuestos registrados para {{ anioFiltro }}.
            </div>
          }
        </div>

        <!-- Comparativo Ejecución vs Real -->
        <div class="lg:col-span-2 bg-slate-950/60 border border-slate-800 rounded-2xl p-5 space-y-4">
          @if (ejecucionData(); as ej) {
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 class="text-sm font-black text-white">{{ ej.presupuesto.codigo }} — {{ ej.presupuesto.nombre }}</h3>
                <p class="text-[11px] text-slate-400">{{ ej.presupuesto.centro_costo_nombre }} · Rango: {{ ej.rango.fecha_inicio }} a {{ ej.rango.fecha_fin }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <label class="text-slate-400">Mes</label>
                <input type="number" min="1" max="12" [(ngModel)]="mesIni" (ngModelChange)="consultarEjecucion()" class="w-14 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono" />
                <span class="text-slate-400">a</span>
                <input type="number" min="1" max="12" [(ngModel)]="mesFin" (ngModelChange)="consultarEjecucion()" class="w-14 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono" />
                <button type="button" (click)="descargarXlsx()" class="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 rounded-lg font-bold cursor-pointer">📊 Excel .xlsx</button>
                <button type="button" (click)="imprimir()" class="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/35 text-indigo-300 border border-indigo-500/30 rounded-lg font-bold cursor-pointer">🖨️ Imprimir</button>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                <div class="text-slate-400">Presupuestado Período</div>
                <div class="text-base font-mono font-black text-white">$ {{ ej.resumen.total_presupuestado_periodo | number:'1.2-2' }}</div>
              </div>
              <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                <div class="text-slate-400">Ejecutado Real</div>
                <div class="text-base font-mono font-black text-indigo-400">$ {{ ej.resumen.total_ejecutado_periodo | number:'1.2-2' }}</div>
              </div>
              <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                <div class="text-slate-400">Variación Neta</div>
                <div class="text-base font-mono font-black" [class]="ej.resumen.variacion_neta >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                  $ {{ ej.resumen.variacion_neta | number:'1.2-2' }}
                </div>
              </div>
              <div class="bg-slate-900 p-3 rounded-xl border border-slate-800">
                <div class="text-slate-400">% Ejecución Global</div>
                <div class="text-base font-mono font-black text-amber-300">{{ ej.resumen.porcentaje_global }} %</div>
              </div>
            </div>

            <div id="reporte-ejecucion-presupuesto" class="bg-white text-slate-900 p-4 rounded-xl overflow-x-auto">
              <table class="w-full text-xs border-collapse">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-2 px-2 text-left">PUC</th>
                    <th class="py-2 px-2 text-left">Cuenta</th>
                    <th class="py-2 px-2 text-right">Presup. Período</th>
                    <th class="py-2 px-2 text-right">Ejecutado Real</th>
                    <th class="py-2 px-2 text-right">Variación</th>
                    <th class="py-2 px-2 text-right">%</th>
                    <th class="py-2 px-2 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of ej.lineas; track l.cuenta_id) {
                    <tr class="border-b border-slate-200">
                      <td class="py-1.5 px-2 font-mono">{{ l.puc_codigo }}</td>
                      <td class="py-1.5 px-2 font-semibold">{{ l.puc_nombre }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">$ {{ l.presupuestado_periodo | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono font-bold">$ {{ l.ejecutado_real | number:'1.2-2' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono" [class]="l.variacion >= 0 ? 'text-emerald-700' : 'text-rose-700'">
                        $ {{ l.variacion | number:'1.2-2' }}
                      </td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ l.porcentaje_ejecucion }}%</td>
                      <td class="py-1.5 px-2 text-center font-bold">
                        <span class="px-2 py-0.5 rounded text-[10px]"
                          [class]="l.semaforo === 'EXCEDIDO' ? 'bg-rose-100 text-rose-800' : l.semaforo === 'ALERTA' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'">
                          {{ l.semaforo }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="py-12 text-center text-xs text-slate-500">
              Selecciona un presupuesto a la izquierda para ver su comparativo de ejecución real por cuenta y centro de costos.
            </div>
          }
        </div>
      </div>

      <app-puc-lookup-modal
        [(visible)]="pucModalVisible"
        [cuentas]="cuentasPuc()"
        [soloAuxiliares]="false"
        titulo="Seleccionar Cuenta Contable para Presupuesto"
        (cuentaSeleccionada)="onPucSeleccionada($event)"
      />
    </div>
  `,
})
export class PresupuestosPanelComponent implements OnInit {
  private readonly cierresService = inject(CierresService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  readonly nombresMesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  anioFiltro = new Date().getFullYear();
  mesIni = 1;
  mesFin = new Date().getMonth() + 1;

  readonly presupuestos = signal<any[]>([]);
  readonly presupuestoSeleccionado = signal<any | null>(null);
  readonly ejecucionData = signal<any | null>(null);
  readonly centrosCosto = signal<ParametroItem[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  readonly mostrarForm = signal(false);
  readonly pucModalVisible = signal(false);
  private lineaPucIdx = 0;

  form = this.nuevoForm();

  ngOnInit(): void {
    this.cargarCatalogos();
    this.cargarPresupuestos();
  }

  private nuevoForm() {
    return {
      codigo: `PPTO-${this.anioFiltro}-01`,
      nombre: '',
      centro_costo_id: '',
      lineas: [
        { cuenta_id: '', puc_codigo: '', puc_nombre: '', valor_mensual_uniforme: 0, meses: new Array(12).fill(0) },
      ] as LineaPresupuestoForm[],
    };
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id || '';
    if (!empId) return;
    const params = new HttpParams().set('empresa_id', empId);
    this.http.get<any[]>(`${environment.apiUrl}/puc`, { params }).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.parametrosService.obtenerCentrosCosto().subscribe({
      next: (cc) => this.centrosCosto.set((cc || []).filter((x) => x.activo !== false)),
    });
  }

  cargarPresupuestos(): void {
    this.cierresService.listarPresupuestos(this.anioFiltro).subscribe({
      next: (lista) => {
        this.presupuestos.set(lista || []);
        if (lista && lista.length > 0 && !this.presupuestoSeleccionado()) {
          this.seleccionarPresupuesto(lista[0]);
        }
      },
    });
  }

  seleccionarPresupuesto(p: any): void {
    this.presupuestoSeleccionado.set(p);
    this.consultarEjecucion();
  }

  consultarEjecucion(): void {
    const p = this.presupuestoSeleccionado();
    if (!p) return;
    this.cierresService.ejecucionPresupuesto(p.id, this.mesIni, this.mesFin).subscribe({
      next: (res) => this.ejecucionData.set(res),
      error: (err) => this.notif.error(err?.error?.message || 'Error consultando ejecución presupuestal.'),
    });
  }

  abrirNuevo(): void {
    this.form = this.nuevoForm();
    this.mostrarForm.set(true);
  }

  agregarLinea(): void {
    this.form.lineas.push({
      cuenta_id: '',
      puc_codigo: '',
      puc_nombre: '',
      valor_mensual_uniforme: 0,
      meses: new Array(12).fill(0),
    });
  }

  quitarLinea(idx: number): void {
    if (this.form.lineas.length <= 1) return;
    this.form.lineas.splice(idx, 1);
  }

  abrirLookupPuc(idx: number): void {
    this.lineaPucIdx = idx;
    this.pucModalVisible.set(true);
  }

  onPucSeleccionada(cta: CuentaPucLookupItem): void {
    const l = this.form.lineas[this.lineaPucIdx];
    if (l) {
      l.cuenta_id = cta.id;
      l.puc_codigo = cta.codigo;
      l.puc_nombre = cta.nombre;
    }
    this.pucModalVisible.set(false);
  }

  distribuirUniforme(idx: number): void {
    const l = this.form.lineas[idx];
    if (!l) return;
    l.meses = new Array(12).fill(Number(l.valor_mensual_uniforme || 0));
  }

  guardar(): void {
    if (!this.form.codigo.trim() || !this.form.nombre.trim()) {
      this.notif.warning('Ingresa código y nombre del presupuesto.');
      return;
    }
    const lineasValidas = this.form.lineas.filter((l) => l.cuenta_id);
    if (lineasValidas.length === 0) {
      this.notif.warning('Agrega al menos una cuenta contable.');
      return;
    }

    this.cierresService
      .crearPresupuesto({
        codigo: this.form.codigo.trim(),
        nombre: this.form.nombre.trim(),
        anio: this.anioFiltro,
        centro_costo_id: this.form.centro_costo_id || undefined,
        lineas: lineasValidas.map((l) => ({
          cuenta_id: l.cuenta_id,
          mes_01: Number(l.meses[0] || 0),
          mes_02: Number(l.meses[1] || 0),
          mes_03: Number(l.meses[2] || 0),
          mes_04: Number(l.meses[3] || 0),
          mes_05: Number(l.meses[4] || 0),
          mes_06: Number(l.meses[5] || 0),
          mes_07: Number(l.meses[6] || 0),
          mes_08: Number(l.meses[7] || 0),
          mes_09: Number(l.meses[8] || 0),
          mes_10: Number(l.meses[9] || 0),
          mes_11: Number(l.meses[10] || 0),
          mes_12: Number(l.meses[11] || 0),
        })),
      })
      .subscribe({
        next: (creado) => {
          this.mostrarForm.set(false);
          this.notif.success(`Presupuesto ${creado.codigo} guardado.`);
          this.cargarPresupuestos();
          this.seleccionarPresupuesto(creado);
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error al guardar presupuesto.'),
      });
  }

  async aprobar(p: any): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Aprobar Presupuesto ${p.codigo}`,
      message: 'Una vez aprobado quedará protegido contra edición directa y disponible para auditoría.',
      confirmText: 'Aprobar',
      intent: 'info',
    });
    if (!ok) return;
    this.cierresService.aprobarPresupuesto(p.id).subscribe({
      next: (upd) => {
        this.notif.success(`Presupuesto ${upd.codigo} aprobado.`);
        this.cargarPresupuestos();
        if (this.presupuestoSeleccionado()?.id === p.id) this.seleccionarPresupuesto(upd);
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error aprobando presupuesto.'),
    });
  }

  clonarSiguienteAnio(p: any): void {
    const nuevoAnio = Number(p.anio) + 1;
    this.cierresService
      .clonarPresupuesto(p.id, {
        nuevo_anio: nuevoAnio,
        nuevo_codigo: `${p.codigo}-${nuevoAnio}`,
        porcentaje_variacion: 5,
      })
      .subscribe({
        next: (clon) => {
          this.anioFiltro = nuevoAnio;
          this.notif.success(`Clonado a ${clon.codigo} (+5%).`);
          this.cargarPresupuestos();
          this.seleccionarPresupuesto(clon);
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error clonando presupuesto.'),
      });
  }

  async eliminar(p: any): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Eliminar ${p.codigo}`,
      message: '¿Eliminar este presupuesto en borrador?',
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;
    this.cierresService.eliminarPresupuesto(p.id).subscribe({
      next: () => {
        this.notif.success('Presupuesto eliminado.');
        if (this.presupuestoSeleccionado()?.id === p.id) {
          this.presupuestoSeleccionado.set(null);
          this.ejecucionData.set(null);
        }
        this.cargarPresupuestos();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo eliminar.'),
    });
  }

  descargarXlsx(): void {
    const p = this.presupuestoSeleccionado();
    if (!p) return;
    this.cierresService.descargarEjecucionPresupuestoXlsx(p.id, this.mesIni, this.mesFin).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Ejecucion_${p.codigo}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error generando Excel.'),
    });
  }

  imprimir(): void {
    imprimirElementoAislado('reporte-ejecucion-presupuesto', 'Ejecución Presupuestal vs Real');
  }
}
