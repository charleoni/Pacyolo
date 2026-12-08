import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import {
  ImpuestosService,
  ImpuestoReglaItem,
  ImpuestoReglaPayload,
  TipoImpuestoCodigo,
} from '../../../core/services/impuestos.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  PucLookupModalComponent,
  CuentaPucLookupItem,
} from '../../../shared/components/puc-lookup-modal.component';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-impuestos-reglas-catalogo',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent],
  template: `
    <div class="space-y-4">
      <!-- PANEL UVT VIGENTE POR AÑO FISCAL -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div class="space-y-1">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span>📏</span>
              <span>UVT Vigente por Año Fiscal (Topes Legales Dinámicos)</span>
            </h3>
            <p class="text-xs text-slate-400">
              Al actualizar la UVT ante una reforma o cambio de año, todos los topes definidos en UVT se recalculan automáticamente en COP.
            </p>
            @if (uvtOrigen() === 'DEFAULT') {
              <p class="text-[11px] text-amber-400 font-medium">
                ⚠ Año {{ uvtAnio() }} sin parámetro propio guardado: usando respaldo ($49.799). Guarda la UVT oficial para tu empresa.
              </p>
            } @else if (uvtOrigen() === 'ULTIMO_CONFIGURADO') {
              <p class="text-[11px] text-amber-300 font-medium">
                ℹ Año {{ uvtAnio() }} heredando la última UVT guardada. Confirma o ajusta el valor para {{ uvtAnio() }}.
              </p>
            }
          </div>

          <div class="flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label class="block text-slate-400 mb-1">Año Fiscal</label>
              <input
                type="number"
                min="2020"
                max="2100"
                [ngModel]="uvtAnio()"
                (ngModelChange)="cambiarAnioUvt($event)"
                class="w-24 bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor UVT ($ COP)</label>
              <input
                type="number"
                min="1"
                step="1"
                [(ngModel)]="uvtValorInput"
                class="w-36 bg-slate-950 border border-slate-700 text-emerald-300 font-bold rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="button"
              (click)="guardarUvtAnio()"
              [disabled]="guardandoUvt()"
              class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer"
            >
              {{ guardandoUvt() ? 'Guardando...' : '💾 Guardar UVT ' + uvtAnio() }}
            </button>
          </div>
        </div>
      </div>

      <!-- CATÁLOGO CRUD DE REGLAS TRIBUTARIAS -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <!-- Encabezado -->
        <div class="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-900/90">
          <div>
            <h3 class="text-lg font-bold text-white flex items-center gap-2">
              <span>⚖️</span>
              <span>Reglas de Impuestos, Retenciones y Tarifas (DIAN / Municipales)</span>
            </h3>
            <p class="text-xs text-slate-400 mt-0.5">
              Parametriza tarifas (%), bases mínimas en UVT o COP y cuentas PUC auxiliares para Compras, Ventas, CxP y Tesorería.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="sembrarEstandar()"
              [disabled]="sembrando()"
              class="px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              {{ sembrando() ? 'Sembrando...' : '🌱 Sembrar Estándar' }}
            </button>
            <button
              type="button"
              (click)="abrirModalCrear()"
              class="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-900/30 transition cursor-pointer"
            >
              + Nueva Regla Tributaria
            </button>
          </div>
        </div>

        <!-- Búsqueda y filtros -->
        <div class="p-4 bg-slate-950/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <input
              type="text"
              [(ngModel)]="busqueda"
              placeholder="Buscar por código, nombre o cuenta PUC (ej. 2365, RETEIVA, IVA)..."
              class="w-full max-w-sm bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <div class="flex flex-wrap items-center gap-1">
              @for (t of tiposFiltro; track t.id) {
                <button
                  type="button"
                  (click)="filtroTipo.set(t.id)"
                  [class]="filtroTipo() === t.id ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-800 text-slate-400 hover:text-white'"
                  class="px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition"
                >
                  {{ t.label }}
                </button>
              }
            </div>
          </div>

          <div class="text-slate-400 font-mono">
            Mostrando <strong class="text-white">{{ reglasFiltradas().length }}</strong> de {{ reglas().length }} reglas
          </div>
        </div>

        <!-- Tabla -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código / Nombre</th>
                <th class="py-2.5 px-3">Tipo</th>
                <th class="py-2.5 px-3 text-right">Tarifa</th>
                <th class="py-2.5 px-3 text-right">Base Mínima (UVT → COP {{ uvtAnio() }})</th>
                <th class="py-2.5 px-3">Cuentas PUC Vinculadas</th>
                <th class="py-2.5 px-3 text-center">Estado</th>
                <th class="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (r of reglasFiltradas(); track r.id) {
                <tr class="hover:bg-slate-800/30 transition" [class.opacity-50]="!r.activo">
                  <td class="py-2.5 px-3">
                    <div class="font-mono font-bold text-indigo-300">{{ r.codigo }}</div>
                    <div class="text-white font-medium">{{ r.nombre }}</div>
                    @if (r.descripcion) {
                      <div class="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{{ r.descripcion }}</div>
                    }
                  </td>
                  <td class="py-2.5 px-3">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-800 text-slate-200 border-slate-700">
                      {{ r.tipo_impuesto }}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">
                    {{ Number(r.porcentaje) | number:'1.2-4' }}%
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    @if (Number(r.uvt_base_minima || 0) > 0) {
                      <div class="text-amber-300 font-bold">{{ Number(r.uvt_base_minima) | number:'1.0-2' }} UVT</div>
                      <div class="text-[10px] text-slate-400">
                        ≈ $ {{ Math.round(Number(r.uvt_base_minima) * Number(uvtValorVigente())) | number:'1.0-0' }}
                      </div>
                    } @else if (Number(r.base_minima || 0) > 0) {
                      <div class="text-slate-200">$ {{ Number(r.base_minima) | number:'1.0-0' }}</div>
                      <div class="text-[10px] text-slate-500">Fija en COP</div>
                    } @else {
                      <span class="text-slate-500">Sin mínimo (0)</span>
                    }
                  </td>
                  <td class="py-2.5 px-3 font-mono text-[11px]">
                    @if (r.cuenta_credito) {
                      <div class="text-slate-200">
                        <span class="text-slate-500">Cr:</span> {{ r.cuenta_credito.codigo }} · {{ r.cuenta_credito.nombre }}
                      </div>
                    }
                    @if (r.cuenta_debito) {
                      <div class="text-slate-400">
                        <span class="text-slate-500">Db:</span> {{ r.cuenta_debito.codigo }} · {{ r.cuenta_debito.nombre }}
                      </div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      (click)="toggleActivo(r)"
                      [class]="r.activo ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'"
                      class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer"
                    >
                      {{ r.activo ? 'ACTIVA' : 'INACTIVA' }}
                    </button>
                  </td>
                  <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      (click)="abrirModalEditar(r)"
                      class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg font-semibold cursor-pointer"
                    >
                      ✏️ Editar
                    </button>
                    <button
                      type="button"
                      (click)="eliminarRegla(r)"
                      class="px-2.5 py-1 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 rounded-lg font-semibold cursor-pointer"
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="py-10 text-center text-slate-500">
                    No hay reglas tributarias registradas que coincidan con el filtro. Usa <strong>🌱 Sembrar Estándar</strong> o <strong>+ Nueva Regla Tributaria</strong>.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- MODAL CREAR / EDITAR REGLA -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-40 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-base font-bold text-white">
              {{ editandoId() ? 'Editar Regla Tributaria' : 'Nueva Regla Tributaria' }}
            </h3>
            <button
              type="button"
              (click)="modalAbierto.set(false)"
              class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div class="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-slate-400 mb-1">Tipo de Impuesto *</label>
                <select
                  [(ngModel)]="form.tipo_impuesto"
                  class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2"
                >
                  <option value="RETEFUENTE">RETEFUENTE — Retención en la Fuente</option>
                  <option value="RETEICA">RETEICA — Retención de ICA</option>
                  <option value="RETEIVA">RETEIVA — Retención de IVA</option>
                  <option value="IVA">IVA — Impuesto sobre las Ventas</option>
                  <option value="AUTORRETENCION">AUTORRETENCION — Autorretención</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Código Interno *</label>
                <input
                  type="text"
                  [(ngModel)]="form.codigo"
                  [readonly]="!!editandoId()"
                  [class.opacity-60]="!!editandoId()"
                  placeholder="Ej: RETE_COMPRAS_3.5"
                  class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label class="block text-slate-400 mb-1">Nombre Descriptivo *</label>
              <input
                type="text"
                [(ngModel)]="form.nombre"
                placeholder="Ej: Retención en la Fuente por Compras Generales"
                class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2"
              />
            </div>

            <div>
              <label class="block text-slate-400 mb-1">Descripción / Base Legal</label>
              <input
                type="text"
                [(ngModel)]="form.descripcion"
                placeholder="Ej: Art. 401 ET · Tarifa reforma vigente"
                class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2"
              />
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-400 mb-1">Tarifa / Porcentaje (%) *</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.0001"
                  [(ngModel)]="form.porcentaje"
                  class="w-full bg-slate-950 border border-slate-700 text-emerald-300 font-bold rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Base Mínima en UVT</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  [(ngModel)]="form.uvt_base_minima"
                  class="w-full bg-slate-950 border border-slate-700 text-amber-300 font-bold rounded-xl px-3 py-2 font-mono"
                />
                @if (Number(form.uvt_base_minima || 0) > 0) {
                  <p class="text-[10px] text-amber-400 mt-1 font-mono">
                    ≈ $ {{ Math.round(Number(form.uvt_base_minima) * Number(uvtValorVigente())) | number:'1.0-0' }} COP ({{ uvtAnio() }})
                  </p>
                }
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Base Mínima Fija COP (si UVT = 0)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  [(ngModel)]="form.base_minima"
                  [disabled]="Number(form.uvt_base_minima || 0) > 0"
                  [class.opacity-50]="Number(form.uvt_base_minima || 0) > 0"
                  class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono"
                />
              </div>
            </div>

            <!-- Cuentas PUC con Enterprise Lookup Modal -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div>
                <label class="block text-slate-400 mb-1">Cuenta PUC Crédito (Pasivo / Generado) *</label>
                <button
                  type="button"
                  (click)="abrirPucLookup('credito')"
                  class="w-full text-left bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2.5 text-slate-200 flex items-center justify-between cursor-pointer transition"
                >
                  <span class="font-mono truncate">
                    {{ cuentaCreditoSel() ? (cuentaCreditoSel()!.codigo + ' · ' + cuentaCreditoSel()!.nombre) : '🔍 Seleccionar Cuenta Crédito' }}
                  </span>
                  <span class="text-indigo-400 text-[11px] shrink-0 ml-2">Cambiar</span>
                </button>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Cuenta PUC Débito (Opcional / Descontable)</label>
                <div class="flex gap-1.5">
                  <button
                    type="button"
                    (click)="abrirPucLookup('debito')"
                    class="flex-1 min-w-0 text-left bg-slate-950 border border-slate-700 hover:border-indigo-500 rounded-xl px-3 py-2.5 text-slate-200 flex items-center justify-between cursor-pointer transition"
                  >
                    <span class="font-mono truncate">
                      {{ cuentaDebitoSel() ? (cuentaDebitoSel()!.codigo + ' · ' + cuentaDebitoSel()!.nombre) : '🔍 Opcional: Cuenta Débito' }}
                    </span>
                    <span class="text-indigo-400 text-[11px] shrink-0 ml-2">Cambiar</span>
                  </button>
                  @if (cuentaDebitoSel()) {
                    <button
                      type="button"
                      (click)="limpiarCuentaDebito()"
                      class="px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl cursor-pointer"
                      title="Quitar cuenta débito"
                    >
                      ✕
                    </button>
                  }
                </div>
              </div>
            </div>

            <label class="flex items-center gap-2 text-slate-300 pt-1">
              <input type="checkbox" [(ngModel)]="form.activo" class="rounded bg-slate-950 border-slate-700" />
              <span>Regla activa para liquidaciones automáticas</span>
            </label>
          </div>

          <div class="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex justify-end gap-2 text-xs">
            <button
              type="button"
              (click)="modalAbierto.set(false)"
              class="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              (click)="guardarRegla()"
              [disabled]="guardando()"
              class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50 cursor-pointer"
            >
              {{ guardando() ? 'Guardando...' : (editandoId() ? 'Actualizar Regla' : 'Crear Regla') }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL LOOKUP PUC -->
    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [cuentas]="cuentasPuc()"
      [titulo]="pucLookupTarget() === 'credito' ? 'Seleccionar Cuenta PUC Crédito (Impuesto / Retención)' : 'Seleccionar Cuenta PUC Débito (Descontable / Anticipo)'"
      [soloAuxiliares]="true"
      (cuentaSeleccionada)="onPucSeleccionada($event)"
    />
  `,
})
export class ImpuestosReglasCatalogoComponent implements OnInit {
  private readonly impuestosService = inject(ImpuestosService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  readonly Math = Math;

  readonly reglas = signal<ImpuestoReglaItem[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  readonly filtroTipo = signal<TipoImpuestoCodigo | ''>('');
  busqueda = '';

  readonly uvtAnio = signal<number>(new Date().getFullYear());
  readonly uvtValorVigente = signal<number>(49799);
  readonly uvtOrigen = signal<'PARAMETRO_ANUAL' | 'ULTIMO_CONFIGURADO' | 'DEFAULT'>('DEFAULT');
  uvtValorInput = 49799;

  readonly guardandoUvt = signal(false);
  readonly sembrando = signal(false);
  readonly guardando = signal(false);

  readonly modalAbierto = signal(false);
  readonly editandoId = signal<string | null>(null);
  readonly modalPucVisible = signal(false);
  readonly pucLookupTarget = signal<'credito' | 'debito'>('credito');
  readonly cuentaCreditoSel = signal<{ id: string; codigo: string; nombre: string } | null>(null);
  readonly cuentaDebitoSel = signal<{ id: string; codigo: string; nombre: string } | null>(null);

  form: any = {};

  readonly tiposFiltro: { id: TipoImpuestoCodigo | ''; label: string }[] = [
    { id: '', label: 'Todas' },
    { id: 'RETEFUENTE', label: 'Retefuente' },
    { id: 'RETEICA', label: 'ReteICA' },
    { id: 'RETEIVA', label: 'ReteIVA' },
    { id: 'IVA', label: 'IVA' },
    { id: 'AUTORRETENCION', label: 'Autorretención' },
  ];

  readonly reglasFiltradas = computed(() => {
    const tipo = this.filtroTipo();
    const q = this.busqueda.trim().toLowerCase();
    return this.reglas().filter((r) => {
      if (tipo && r.tipo_impuesto !== tipo) return false;
      if (!q) return true;
      return (
        r.codigo?.toLowerCase().includes(q) ||
        r.nombre?.toLowerCase().includes(q) ||
        (r.cuenta_credito?.codigo || '').toLowerCase().includes(q) ||
        (r.cuenta_debito?.codigo || '').toLowerCase().includes(q)
      );
    });
  });

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.cargarCuentasPuc(emp.empresa_id);
        this.cargarTodo();
      }
    });
  }

  ngOnInit(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    if (empId) {
      this.cargarCuentasPuc(empId);
      this.cargarTodo();
    }
  }

  cargarTodo(): void {
    this.cargarUvt();
    this.cargarReglas();
  }

  private cargarCuentasPuc(empresaId: string): void {
    this.http
      .get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares?empresa_id=${empresaId}`)
      .subscribe({ next: (c) => this.cuentasPuc.set(c || []) });
  }

  cargarUvt(): void {
    this.impuestosService.obtenerUvtVigente(this.uvtAnio()).subscribe({
      next: (res) => {
        this.uvtValorVigente.set(Number(res.uvt));
        this.uvtValorInput = Number(res.uvt);
        this.uvtOrigen.set(res.origen);
      },
      error: (err) => {
        this.notificaciones.error('Error consultando UVT', err.error?.message || err.message);
      },
    });
  }

  cambiarAnioUvt(anio: number): void {
    const num = Number(anio);
    if (!Number.isFinite(num) || num < 2020 || num > 2100) return;
    this.uvtAnio.set(num);
    this.cargarUvt();
  }

  guardarUvtAnio(): void {
    const uvtNum = Number(this.uvtValorInput);
    if (!Number.isFinite(uvtNum) || uvtNum <= 0) {
      this.notificaciones.warning('Ingresa un valor de UVT válido mayor a cero.');
      return;
    }
    this.guardandoUvt.set(true);
    this.impuestosService.actualizarUvtVigente(this.uvtAnio(), uvtNum).subscribe({
      next: (res) => {
        this.guardandoUvt.set(false);
        this.uvtValorVigente.set(res.uvt);
        this.uvtOrigen.set('PARAMETRO_ANUAL');
        this.notificaciones.success(
          `UVT ${res.anio} actualizada a $${res.uvt.toLocaleString('es-CO')}.`,
          `Se recalcularon ${res.reglas_recalculadas} reglas configuradas en UVT.`,
        );
        this.cargarReglas();
      },
      error: (err) => {
        this.guardandoUvt.set(false);
        this.notificaciones.error('Error guardando UVT', err.error?.message || err.message);
      },
    });
  }

  cargarReglas(): void {
    this.impuestosService.listarReglas().subscribe({
      next: (data) => this.reglas.set(data || []),
      error: (err) =>
        this.notificaciones.error('Error cargando reglas tributarias', err.error?.message || err.message),
    });
  }

  sembrarEstandar(): void {
    this.sembrando.set(true);
    this.impuestosService.sembrarEstandar().subscribe({
      next: (creadas) => {
        this.sembrando.set(false);
        this.notificaciones.success(
          creadas.length > 0
            ? `Se sembraron ${creadas.length} reglas tributarias estándar.`
            : 'Las reglas estándar ya estaban configuradas para esta empresa.',
        );
        this.cargarReglas();
      },
      error: (err) => {
        this.sembrando.set(false);
        this.notificaciones.error('Error sembrando reglas', err.error?.message || err.message);
      },
    });
  }

  abrirModalCrear(): void {
    this.editandoId.set(null);
    this.form = {
      tipo_impuesto: 'RETEFUENTE',
      codigo: '',
      nombre: '',
      descripcion: '',
      porcentaje: 2.5,
      uvt_base_minima: 0,
      base_minima: 0,
      activo: true,
    };
    this.cuentaCreditoSel.set(null);
    this.cuentaDebitoSel.set(null);
    this.modalAbierto.set(true);
  }

  abrirModalEditar(regla: ImpuestoReglaItem): void {
    this.editandoId.set(regla.id);
    this.form = {
      tipo_impuesto: regla.tipo_impuesto,
      codigo: regla.codigo,
      nombre: regla.nombre,
      descripcion: regla.descripcion || '',
      porcentaje: Number(regla.porcentaje),
      uvt_base_minima: Number(regla.uvt_base_minima || 0),
      base_minima: Number(regla.base_minima || 0),
      activo: Boolean(regla.activo),
    };
    this.cuentaCreditoSel.set(
      regla.cuenta_credito
        ? { id: regla.cuenta_credito.id, codigo: regla.cuenta_credito.codigo, nombre: regla.cuenta_credito.nombre }
        : { id: regla.cuenta_credito_id, codigo: regla.cuenta_credito_id, nombre: '' },
    );
    this.cuentaDebitoSel.set(
      regla.cuenta_debito
        ? { id: regla.cuenta_debito.id, codigo: regla.cuenta_debito.codigo, nombre: regla.cuenta_debito.nombre }
        : regla.cuenta_debito_id
          ? { id: regla.cuenta_debito_id, codigo: regla.cuenta_debito_id, nombre: '' }
          : null,
    );
    this.modalAbierto.set(true);
  }

  abrirPucLookup(target: 'credito' | 'debito'): void {
    this.pucLookupTarget.set(target);
    this.modalPucVisible.set(true);
  }

  onPucSeleccionada(c: CuentaPucLookupItem): void {
    if (this.pucLookupTarget() === 'credito') {
      this.cuentaCreditoSel.set({ id: c.id, codigo: c.codigo, nombre: c.nombre });
    } else {
      this.cuentaDebitoSel.set({ id: c.id, codigo: c.codigo, nombre: c.nombre });
    }
    this.modalPucVisible.set(false);
  }

  limpiarCuentaDebito(): void {
    this.cuentaDebitoSel.set(null);
  }

  guardarRegla(): void {
    if (!this.form.codigo?.trim() || !this.form.nombre?.trim()) {
      this.notificaciones.warning('El código y el nombre son obligatorios.');
      return;
    }
    if (!this.cuentaCreditoSel()?.id) {
      this.notificaciones.warning('Debes seleccionar la Cuenta PUC Crédito.');
      return;
    }

    const uvtBase = Number(this.form.uvt_base_minima || 0);
    const payloadBase: ImpuestoReglaPayload = {
      tipo_impuesto: this.form.tipo_impuesto,
      nombre: this.form.nombre.trim(),
      descripcion: this.form.descripcion?.trim() ? this.form.descripcion.trim() : undefined,
      porcentaje: Number(this.form.porcentaje ?? 0),
      uvt_base_minima: uvtBase,
      base_minima: uvtBase > 0 ? Math.round(uvtBase * this.uvtValorVigente()) : Number(this.form.base_minima ?? 0),
      cuenta_credito_id: this.cuentaCreditoSel()!.id,
      ...(this.cuentaDebitoSel()?.id ? { cuenta_debito_id: this.cuentaDebitoSel()!.id } : {}),
      activo: Boolean(this.form.activo),
    };

    this.guardando.set(true);
    const id = this.editandoId();
    const obs = id
      ? this.impuestosService.actualizarRegla(id, payloadBase)
      : this.impuestosService.crearRegla({
          ...payloadBase,
          codigo: this.form.codigo.trim().toUpperCase(),
        });

    obs.subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.notificaciones.success(id ? 'Regla actualizada correctamente.' : 'Regla creada correctamente.');
        this.cargarReglas();
      },
      error: (err) => {
        this.guardando.set(false);
        this.notificaciones.error('Error guardando regla', err.error?.message || err.message);
      },
    });
  }

  toggleActivo(regla: ImpuestoReglaItem): void {
    this.impuestosService.actualizarRegla(regla.id, { activo: !regla.activo }).subscribe({
      next: () => {
        this.notificaciones.success(`Regla ${regla.codigo} ${!regla.activo ? 'activada' : 'inactivada'}.`);
        this.cargarReglas();
      },
      error: (err) =>
        this.notificaciones.error('Error cambiando estado', err.error?.message || err.message),
    });
  }

  async eliminarRegla(regla: ImpuestoReglaItem): Promise<void> {
    const ok = await this.notificaciones.confirm({
      title: `Eliminar regla ${regla.codigo}`,
      message: `¿Confirmas eliminar la regla tributaria '${regla.nombre}'? Si ya ha sido usada como referencia histórica en plantillas, considera inactivarla en lugar de eliminarla.`,
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;

    this.impuestosService.eliminarRegla(regla.id).subscribe({
      next: () => {
        this.notificaciones.success('Regla eliminada.');
        this.cargarReglas();
      },
      error: (err) =>
        this.notificaciones.error('No se pudo eliminar', err.error?.message || err.message),
    });
  }
}
