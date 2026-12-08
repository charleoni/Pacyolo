import { Component, OnInit, inject, model, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { AsientosRecurrentesService } from '../../../core/services/asientos-recurrentes.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { environment } from '../../../../environments/environment';

interface LineaRecurrenteUI {
  cuenta_id: string;
  puc_codigo: string;
  puc_nombre: string;
  tercero_id?: string;
  tercero_nombre?: string;
  centro_costo_id?: string;
  debito: number;
  credito: number;
  glosa_detalle: string;
}

@Component({
  selector: 'app-asientos-recurrentes-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
  ],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
          <!-- Header -->
          <div class="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/70">
            <div>
              <h3 class="text-base font-black text-white flex items-center gap-2">
                <span>🔁</span> Plantillas de Asientos Contables Recurrentes
              </h3>
              <p class="text-xs text-slate-400">
                Automatiza causaciones periódicas (arriendos, seguros, honorarios fijos, suscripciones) con protección de período e historial
              </p>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="ejecutarVencidos()"
                [disabled]="procesando()"
                class="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                ⚡ Ejecutar Vencidos Hoy
              </button>
              <button
                type="button"
                (click)="abrirNuevaPlantilla()"
                class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                + Nueva Plantilla
              </button>
              <button
                type="button"
                (click)="cerrar()"
                class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="p-6 overflow-y-auto space-y-6 flex-1">
            <!-- Formulario Creación -->
            @if (mostrarForm()) {
              <div class="bg-slate-950/70 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
                <div class="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h4 class="text-sm font-bold text-indigo-300">Nueva Plantilla Recurrente</h4>
                  <button type="button" (click)="mostrarForm.set(false)" class="text-xs text-slate-400 hover:text-white cursor-pointer">Cancelar</button>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                  <div>
                    <label class="block text-slate-400 mb-1">Código *</label>
                    <input type="text" [(ngModel)]="form.codigo" placeholder="REC-ARR-01" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                  </div>
                  <div class="md:col-span-2">
                    <label class="block text-slate-400 mb-1">Nombre Plantilla *</label>
                    <input type="text" [(ngModel)]="form.nombre" placeholder="Arrendamiento mensual sede" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Tipo Comprobante</label>
                    <select [(ngModel)]="form.tipo_comprobante" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white">
                      <option value="DIA">DIA (Diario)</option>
                      <option value="CAU">CAU (Causación)</option>
                      <option value="AJU">AJU (Ajuste)</option>
                      <option value="EGR">EGR (Egreso)</option>
                      <option value="ING">ING (Ingreso)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Frecuencia</label>
                    <select [(ngModel)]="form.frecuencia" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white">
                      <option value="QUINCENAL">Quincenal</option>
                      <option value="MENSUAL">Mensual</option>
                      <option value="BIMESTRAL">Bimestral</option>
                      <option value="TRIMESTRAL">Trimestral</option>
                      <option value="SEMESTRAL">Semestral</option>
                      <option value="ANUAL">Anual</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Próxima Fecha *</label>
                    <input type="date" [(ngModel)]="form.proxima_fecha" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                  </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div class="md:col-span-2">
                    <label class="block text-slate-400 mb-1">Glosa General *</label>
                    <input type="text" [(ngModel)]="form.glosa_plantilla" placeholder="Causación periódica automática..." class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label class="block text-slate-400 mb-1">Fecha Límite (Opcional)</label>
                    <input type="date" [(ngModel)]="form.fecha_fin" class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
                  </div>
                </div>

                <!-- Líneas -->
                <div class="space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-slate-300">Imputaciones Contables (Partida Doble)</span>
                    <button type="button" (click)="agregarLinea()" class="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg text-xs font-bold cursor-pointer">+ Línea</button>
                  </div>
                  @for (l of form.lineas; track $index) {
                    <div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-900/90 border border-slate-800 p-2.5 rounded-xl text-xs">
                      <div class="md:col-span-3">
                        <button type="button" (click)="abrirLookupPuc($index)" class="w-full text-left px-2.5 py-1.5 bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-lg truncate text-slate-200 cursor-pointer">
                          {{ l.puc_codigo ? l.puc_codigo + ' · ' + l.puc_nombre : '🔍 Seleccionar Cuenta PUC' }}
                        </button>
                      </div>
                      <div class="md:col-span-2">
                        <button type="button" (click)="abrirLookupTercero($index)" class="w-full text-left px-2.5 py-1.5 bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-lg truncate text-slate-300 cursor-pointer">
                          {{ l.tercero_nombre || '🔍 Tercero (opc.)' }}
                        </button>
                      </div>
                      <div class="md:col-span-2">
                        <select [(ngModel)]="l.centro_costo_id" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200">
                          <option value="">Sin C. Costos</option>
                          @for (cc of centrosCosto(); track cc.id) {
                            <option [value]="cc.id">{{ cc.codigo }} - {{ cc.nombre }}</option>
                          }
                        </select>
                      </div>
                      <div class="md:col-span-2">
                        <input type="text" [(ngModel)]="l.glosa_detalle" placeholder="Detalle línea" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white" />
                      </div>
                      <div class="md:col-span-1">
                        <input type="number" min="0" [(ngModel)]="l.debito" placeholder="Débito" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-emerald-300" />
                      </div>
                      <div class="md:col-span-1">
                        <input type="number" min="0" [(ngModel)]="l.credito" placeholder="Crédito" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-indigo-300" />
                      </div>
                      <div class="md:col-span-1 text-right">
                        <button type="button" (click)="quitarLinea($index)" [disabled]="form.lineas.length <= 2" class="px-2 py-1 text-rose-400 hover:text-rose-300 disabled:opacity-30 cursor-pointer">🗑️</button>
                      </div>
                    </div>
                  }
                  <div class="flex flex-wrap items-center justify-between pt-2 text-xs font-mono">
                    <div class="flex gap-4">
                      <span class="text-emerald-400">Débitos: $ {{ totalDebitoForm() | number:'1.2-2' }}</span>
                      <span class="text-indigo-400">Créditos: $ {{ totalCreditoForm() | number:'1.2-2' }}</span>
                      <span [class]="Math.abs(totalDebitoForm() - totalCreditoForm()) <= 0.01 ? 'text-emerald-400' : 'text-rose-400'">
                        Diferencia: $ {{ (totalDebitoForm() - totalCreditoForm()) | number:'1.2-2' }}
                      </span>
                    </div>
                    <button type="button" (click)="guardarPlantilla()" [disabled]="procesando()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold font-sans cursor-pointer">
                      💾 Guardar Plantilla
                    </button>
                  </div>
                </div>
              </div>
            }

            <!-- Tabla Plantillas -->
            <div class="border border-slate-800 rounded-2xl overflow-hidden bg-slate-950/40">
              <table class="w-full text-left text-xs text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th class="py-3 px-4">Código / Nombre</th>
                    <th class="py-3 px-3">Tipo / Frec.</th>
                    <th class="py-3 px-3">Próxima Fecha</th>
                    <th class="py-3 px-3 text-right">Valor</th>
                    <th class="py-3 px-3 text-center">Ejecuciones</th>
                    <th class="py-3 px-3 text-center">Estado</th>
                    <th class="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (p of plantillas(); track p.id) {
                    <tr class="hover:bg-slate-900/60">
                      <td class="py-3 px-4">
                        <div class="font-bold text-white">{{ p.codigo }} · {{ p.nombre }}</div>
                        <div class="text-[11px] text-slate-400 truncate max-w-xs">{{ p.glosa_plantilla }}</div>
                      </td>
                      <td class="py-3 px-3 font-mono">
                        <span class="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">{{ p.tipo_comprobante }}</span>
                        <span class="ml-1 text-slate-400">{{ p.frecuencia }}</span>
                      </td>
                      <td class="py-3 px-3 font-mono">
                        <div class="text-white">{{ p.proxima_fecha }}</div>
                        @if (p.ultima_fecha_ejecucion) {
                          <div class="text-[10px] text-slate-500">Última: {{ p.ultima_fecha_ejecucion }}</div>
                        }
                      </td>
                      <td class="py-3 px-3 text-right font-mono font-bold text-emerald-400">
                        $ {{ sumarValorPlantilla(p) | number:'1.2-2' }}
                      </td>
                      <td class="py-3 px-3 text-center font-mono">{{ p.total_ejecuciones }}</td>
                      <td class="py-3 px-3 text-center">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                          [class]="p.activo ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700/50 text-slate-400'">
                          {{ p.activo ? 'ACTIVA' : 'PAUSADA' }}
                        </span>
                      </td>
                      <td class="py-3 px-4 text-right space-x-1.5">
                        @if (p.activo) {
                          <button type="button" (click)="ejecutarUna(p)" [disabled]="procesando()" class="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 rounded-lg font-bold cursor-pointer">▶ Ejecutar</button>
                        }
                        <button type="button" (click)="toggleActivo(p)" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-bold cursor-pointer">
                          {{ p.activo ? '⏸ Pausar' : '▶ Activar' }}
                        </button>
                        @if (!p.en_uso && p.total_ejecuciones === 0) {
                          <button type="button" (click)="eliminar(p)" class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 rounded-lg font-bold cursor-pointer">🗑️</button>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="7" class="py-8 text-center text-slate-500">No hay plantillas de asientos recurrentes configuradas.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <app-puc-lookup-modal
        [(visible)]="pucModalVisible"
        [cuentas]="cuentasPuc()"
        [soloAuxiliares]="true"
        titulo="Seleccionar Cuenta Contable PUC (Plantilla Recurrente)"
        (cuentaSeleccionada)="onPucSeleccionada($event)"
      />

      <app-tercero-lookup-modal
        [(visible)]="terceroModalVisible"
        [terceros]="terceros()"
        titulo="Seleccionar Tercero"
        (seleccionado)="onTerceroSeleccionado($event)"
      />
    }
  `,
})
export class AsientosRecurrentesModalComponent implements OnInit {
  readonly visible = model<boolean>(false);
  readonly ejecutado = output<void>();

  private readonly recService = inject(AsientosRecurrentesService);
  private readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly http = inject(HttpClient);

  readonly Math = Math;
  readonly plantillas = signal<any[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  readonly terceros = signal<TerceroItem[]>([]);
  readonly centrosCosto = signal<ParametroItem[]>([]);
  readonly mostrarForm = signal(false);
  readonly procesando = signal(false);

  readonly pucModalVisible = signal(false);
  readonly terceroModalVisible = signal(false);
  private lineaPucIdx = 0;
  private lineaTerceroIdx = 0;

  form = this.nuevoForm();

  ngOnInit(): void {
    this.cargarCatalogos();
    this.cargarPlantillas();
  }

  private nuevoForm() {
    const hoy = new Date().toISOString().slice(0, 10);
    return {
      codigo: '',
      nombre: '',
      tipo_comprobante: 'DIA',
      frecuencia: 'MENSUAL',
      proxima_fecha: hoy,
      fecha_fin: '',
      glosa_plantilla: '',
      lineas: [
        { cuenta_id: '', puc_codigo: '', puc_nombre: '', tercero_id: '', tercero_nombre: '', centro_costo_id: '', debito: 0, credito: 0, glosa_detalle: '' },
        { cuenta_id: '', puc_codigo: '', puc_nombre: '', tercero_id: '', tercero_nombre: '', centro_costo_id: '', debito: 0, credito: 0, glosa_detalle: '' },
      ] as LineaRecurrenteUI[],
    };
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id || '';
    if (!empId) return;
    const params = new HttpParams().set('empresa_id', empId);
    this.http.get<any[]>(`${environment.apiUrl}/puc`, { params }).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.http.get<any[]>(`${environment.apiUrl}/terceros`, { params }).subscribe({
      next: (t) => this.terceros.set(t || []),
    });
    this.parametrosService.obtenerCentrosCosto().subscribe({
      next: (cc) => this.centrosCosto.set((cc || []).filter((x) => x.activo !== false)),
    });
  }

  cargarPlantillas(): void {
    this.recService.listar().subscribe({
      next: (lista) => this.plantillas.set(lista || []),
    });
  }

  abrirNuevaPlantilla(): void {
    this.form = this.nuevoForm();
    this.mostrarForm.set(true);
  }

  agregarLinea(): void {
    this.form.lineas.push({
      cuenta_id: '',
      puc_codigo: '',
      puc_nombre: '',
      tercero_id: '',
      tercero_nombre: '',
      centro_costo_id: '',
      debito: 0,
      credito: 0,
      glosa_detalle: '',
    });
  }

  quitarLinea(idx: number): void {
    if (this.form.lineas.length <= 2) return;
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

  abrirLookupTercero(idx: number): void {
    this.lineaTerceroIdx = idx;
    this.terceroModalVisible.set(true);
  }

  onTerceroSeleccionado(t: TerceroItem): void {
    const l = this.form.lineas[this.lineaTerceroIdx];
    if (l) {
      l.tercero_id = t.id;
      l.tercero_nombre = t.razon_social || t.nombre_completo || t.numero_identificacion;
    }
    this.terceroModalVisible.set(false);
  }

  totalDebitoForm(): number {
    return this.form.lineas.reduce((s, l) => s + Number(l.debito || 0), 0);
  }

  totalCreditoForm(): number {
    return this.form.lineas.reduce((s, l) => s + Number(l.credito || 0), 0);
  }

  sumarValorPlantilla(p: any): number {
    return (p.lineas || []).reduce((s: number, l: any) => s + Number(l.debito || 0), 0);
  }

  guardarPlantilla(): void {
    if (!this.form.codigo.trim() || !this.form.nombre.trim() || !this.form.glosa_plantilla.trim()) {
      this.notif.warning('Completa código, nombre y glosa general.');
      return;
    }
    const lineasValidas = this.form.lineas.filter((l) => l.cuenta_id && (l.debito > 0 || l.credito > 0));
    if (lineasValidas.length < 2) {
      this.notif.warning('Debe incluir al menos 2 líneas válidas con cuenta PUC y monto.');
      return;
    }
    this.procesando.set(true);
    this.recService
      .crear({
        codigo: this.form.codigo.trim(),
        nombre: this.form.nombre.trim(),
        tipo_comprobante: this.form.tipo_comprobante,
        frecuencia: this.form.frecuencia,
        proxima_fecha: this.form.proxima_fecha,
        fecha_fin: this.form.fecha_fin || undefined,
        glosa_plantilla: this.form.glosa_plantilla.trim(),
        lineas: lineasValidas.map((l) => ({
          cuenta_id: l.cuenta_id,
          tercero_id: l.tercero_id || undefined,
          centro_costo_id: l.centro_costo_id || undefined,
          debito: Number(l.debito || 0),
          credito: Number(l.credito || 0),
          glosa_detalle: l.glosa_detalle.trim() || this.form.glosa_plantilla.trim(),
        })),
      })
      .subscribe({
        next: () => {
          this.procesando.set(false);
          this.mostrarForm.set(false);
          this.notif.success('Plantilla de asiento recurrente creada.');
          this.cargarPlantillas();
        },
        error: (err) => {
          this.procesando.set(false);
          this.notif.error(err?.error?.message || 'Error al guardar plantilla.');
        },
      });
  }

  async ejecutarUna(p: any): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Ejecutar ${p.codigo}`,
      message: `¿Generar el comprobante ${p.tipo_comprobante} para la fecha ${p.proxima_fecha} y avanzar al siguiente período?`,
      confirmText: 'Sí, ejecutar ahora',
      intent: 'info',
    });
    if (!ok) return;
    this.procesando.set(true);
    this.recService.ejecutar(p.id).subscribe({
      next: (res) => {
        this.procesando.set(false);
        this.notif.success(`Generado comprobante ${res.asiento?.tipo_comprobante}-${res.asiento?.consecutivo}`);
        this.cargarPlantillas();
        this.ejecutado.emit();
      },
      error: (err) => {
        this.procesando.set(false);
        this.notif.error(err?.error?.message || 'Error ejecutando plantilla.');
      },
    });
  }

  async ejecutarVencidos(): Promise<void> {
    const ok = await this.notif.confirm({
      title: 'Ejecutar Asientos Recurrentes Vencidos',
      message: 'Se contabilizarán todas las plantillas activas con próxima fecha hasta hoy.',
      confirmText: 'Ejecutar lote',
      intent: 'info',
    });
    if (!ok) return;
    this.procesando.set(true);
    this.recService.ejecutarVencidos().subscribe({
      next: (res) => {
        this.procesando.set(false);
        this.notif.success(`Ejecutados: ${res.total_ejecutadas} comprobante(s). Omitidos: ${res.omitidas?.length || 0}.`);
        this.cargarPlantillas();
        this.ejecutado.emit();
      },
      error: (err) => {
        this.procesando.set(false);
        this.notif.error(err?.error?.message || 'Error en ejecución masiva.');
      },
    });
  }

  toggleActivo(p: any): void {
    this.recService.actualizar(p.id, { activo: !p.activo }).subscribe({
      next: () => {
        this.notif.success(p.activo ? 'Plantilla pausada.' : 'Plantilla activada.');
        this.cargarPlantillas();
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error actualizando plantilla.'),
    });
  }

  async eliminar(p: any): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Eliminar ${p.codigo}`,
      message: '¿Eliminar esta plantilla que aún no tiene ejecuciones?',
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;
    this.recService.eliminar(p.id).subscribe({
      next: () => {
        this.notif.success('Plantilla eliminada.');
        this.cargarPlantillas();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo eliminar.'),
    });
  }

  cerrar(): void {
    this.visible.set(false);
  }
}
