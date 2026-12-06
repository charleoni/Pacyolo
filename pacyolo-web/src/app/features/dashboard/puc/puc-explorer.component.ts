import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { environment } from '../../../../environments/environment';
import { TablePaginationComponent } from '../../../shared/components/table-pagination.component';
import {
  CuentaPucLookupItem,
  PucLookupModalComponent,
} from '../../../shared/components/puc-lookup-modal.component';

type ClaseCuenta = 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESO' | 'GASTO' | 'COSTO';
type NaturalezaCuenta = 'DEBITO' | 'CREDITO';

interface PucCuenta {
  id: string;
  empresa_id: string;
  codigo: string;
  nombre: string;
  nivel: number;
  clase: ClaseCuenta;
  naturaleza: NaturalezaCuenta;
  permite_movimiento: boolean;
  exige_tercero: boolean;
  exige_centro_costo: boolean;
  es_cuenta_banco: boolean;
  parent_id?: string | null;
  parent?: { id: string; codigo: string; nombre: string } | null;
  activo: boolean;
}

@Component({
  selector: 'app-puc-explorer',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent, PucLookupModalComponent],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div>
          <div class="flex items-center gap-2.5">
            <span class="text-2xl">📑</span>
            <h2 class="text-2xl font-bold text-white tracking-tight">Plan Único de Cuentas (PUC NIIF)</h2>
          </div>
          <p class="text-xs text-slate-400 mt-1">
            Catálogo contable multi-tenant bajo DUR 2420 con control de jerarquía, cuentas imputables e integridad histórica.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            (click)="cargarCuentas()"
            [disabled]="cargando()"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-50"
          >
            {{ cargando() ? 'Cargando...' : '🔄 Actualizar' }}
          </button>
          <button
            type="button"
            (click)="abrirModalCrear()"
            class="px-4 py-2 bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-500/20 transition cursor-pointer"
          >
            + Nueva Cuenta PUC
          </button>
        </div>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Total Cuentas</p>
          <p class="text-2xl font-bold text-white mt-1 font-mono">{{ cuentas().length }}</p>
        </div>
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider text-indigo-400 font-semibold">Auxiliares Imputables</p>
          <p class="text-2xl font-bold text-indigo-400 mt-1 font-mono">{{ totalAuxiliares() }}</p>
        </div>
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Cuentas Mayor (Título)</p>
          <p class="text-2xl font-bold text-slate-200 mt-1 font-mono">{{ totalMayores() }}</p>
        </div>
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <p class="text-[11px] uppercase tracking-wider text-rose-400 font-semibold">Inactivas</p>
          <p class="text-2xl font-bold text-rose-400 mt-1 font-mono">{{ totalInactivas() }}</p>
        </div>
      </div>

      <!-- Barra de Filtros -->
      <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div class="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <input
            type="text"
            [ngModel]="busqueda()"
            (ngModelChange)="onBuscar($event)"
            placeholder="🔍 Buscar por código (ej. 1110, 5135) o nombre de cuenta..."
            class="flex-1 px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
          />

          <div class="flex flex-wrap items-center gap-2">
            <select
              [ngModel]="filtroTipo()"
              (ngModelChange)="filtroTipo.set($event); currentPage.set(1)"
              class="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="TODAS">Todas (Mayor + Auxiliar)</option>
              <option value="AUXILIAR">Solo Auxiliares (Imputables)</option>
              <option value="MAYOR">Solo Cuentas Mayor</option>
            </select>

            <label class="flex items-center gap-2 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                [ngModel]="verInactivas()"
                (ngModelChange)="onToggleVerInactivas($event)"
                class="rounded text-indigo-500"
              />
              <span>Incluir inactivas</span>
            </label>
          </div>
        </div>

        <!-- Pills de Clase -->
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="text-slate-500 mr-1">Clase:</span>
          @for (btn of clasesFiltro; track btn.prefijo) {
            <button
              type="button"
              (click)="filtroClase.set(btn.prefijo); currentPage.set(1)"
              [class]="filtroClase() === btn.prefijo
                ? 'bg-indigo-600 text-white font-bold border-indigo-500'
                : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800'"
              class="px-2.5 py-1 rounded-lg border transition cursor-pointer"
            >
              {{ btn.label }}
            </button>
          }
        </div>
      </div>

      <!-- Tabla -->
      <div class="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950/60 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
              <tr>
                <th class="py-3 px-4">Código</th>
                <th class="py-3 px-4">Nombre de la Cuenta</th>
                <th class="py-3 px-4">Clase / Nivel</th>
                <th class="py-3 px-4">Naturaleza</th>
                <th class="py-3 px-4 text-center">Tipo &amp; Controles</th>
                <th class="py-3 px-4 text-center">Estado</th>
                <th class="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (cuenta of cuentasPaginadas(); track cuenta.id) {
                <tr class="hover:bg-slate-800/30 transition" [class.opacity-60]="!cuenta.activo">
                  <td class="py-2.5 px-4 font-mono font-semibold text-emerald-400 whitespace-nowrap">
                    <span [style.padding-left.px]="indentacionPorNivel(cuenta.nivel)">
                      {{ cuenta.codigo }}
                    </span>
                  </td>
                  <td class="py-2.5 px-4">
                    <div class="font-medium text-white">{{ cuenta.nombre }}</div>
                    @if (cuenta.parent) {
                      <div class="text-[10px] text-slate-500 font-mono">
                        Padre: {{ cuenta.parent.codigo }} — {{ cuenta.parent.nombre }}
                      </div>
                    }
                  </td>
                  <td class="py-2.5 px-4 whitespace-nowrap">
                    <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-200 border border-slate-700">
                      {{ cuenta.clase }}
                    </span>
                    <span class="ml-1.5 text-[10px] text-slate-400">Nv. {{ cuenta.nivel }}</span>
                  </td>
                  <td class="py-2.5 px-4 whitespace-nowrap">
                    <span
                      class="font-mono font-semibold text-[11px]"
                      [class]="cuenta.naturaleza === 'DEBITO' ? 'text-indigo-400' : 'text-amber-400'"
                    >
                      {{ cuenta.naturaleza }}
                    </span>
                  </td>
                  <td class="py-2.5 px-4 text-center">
                    <div class="flex flex-wrap items-center justify-center gap-1">
                      @if (cuenta.permite_movimiento) {
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          Auxiliar (Imputable)
                        </span>
                      } @else {
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-400 border border-slate-700">
                          Mayor (Título)
                        </span>
                      }
                      @if (cuenta.exige_tercero) {
                        <span class="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Tercero
                        </span>
                      }
                      @if (cuenta.es_cuenta_banco) {
                        <span class="px-1.5 py-0.5 rounded text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20">
                          Banco/Caja
                        </span>
                      }
                      @if (cuenta.exige_centro_costo) {
                        <span class="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/10 text-purple-300 border border-purple-500/20">
                          C.Costo
                        </span>
                      }
                    </div>
                  </td>
                  <td class="py-2.5 px-4 text-center">
                    @if (cuenta.activo) {
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        Activa
                      </span>
                    } @else {
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                        Inactiva
                      </span>
                    }
                  </td>
                  <td class="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      (click)="abrirModalCrearHija(cuenta)"
                      class="px-2 py-1 rounded-lg text-[11px] bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                      title="Crear subcuenta debajo de esta cuenta"
                    >
                      + Subcuenta
                    </button>
                    <button
                      type="button"
                      (click)="abrirModalEditar(cuenta)"
                      class="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-indigo-600/30 text-slate-200 hover:text-indigo-200 border border-slate-700 transition cursor-pointer"
                    >
                      ✏️ Editar
                    </button>
                    <button
                      type="button"
                      (click)="toggleEstado(cuenta)"
                      class="px-2.5 py-1 rounded-lg text-[11px] border transition cursor-pointer"
                      [class]="cuenta.activo
                        ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'"
                    >
                      {{ cuenta.activo ? '⏸️ Desactivar' : '▶️ Activar' }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="py-10 text-center text-slate-500 text-xs">
                    {{ cargando() ? 'Cargando catálogo PUC...' : 'No se encontraron cuentas con los filtros actuales.' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-table-pagination
          [totalItems]="cuentasFiltradas().length"
          [currentPage]="currentPage()"
          [pageSize]="pageSize()"
          [pageSizeOptions]="[20, 40, 80, 150]"
          (pageChange)="currentPage.set($event)"
          (pageSizeChange)="pageSize.set($event); currentPage.set(1)"
        />
      </div>
    </div>

    <!-- Modal Crear / Editar Cuenta PUC -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-8">
          <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
            <div>
              <h3 class="text-base font-bold text-white">
                {{ modoEdicion() ? '✏️ Editar Cuenta Contable PUC' : '📑 Crear Nueva Cuenta Contable PUC' }}
              </h3>
              <p class="text-[11px] text-slate-400 mt-0.5">
                {{
                  modoEdicion()
                    ? 'Si la cuenta ya tiene apuntes contables, solo se permiten cambios en nombre e indicadores de control.'
                    : 'Reglas NIIF Colombia: el código debe respetar la clase del primer dígito y la jerarquía de la cuenta padre.'
                }}
              </p>
            </div>
            <button
              type="button"
              (click)="cerrarModal()"
              class="text-slate-400 hover:text-white text-xl leading-none cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form (ngSubmit)="guardarCuenta()" class="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
            <!-- Cuenta Padre (Enterprise Lookup Pattern) -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1.5">
                Cuenta Padre (Nivel Superior)
              </label>
              <div class="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5">
                <div class="text-xs truncate">
                  @if (padreSeleccionado(); as padre) {
                    <span class="font-mono font-bold text-emerald-400 mr-2">{{ padre.codigo }}</span>
                    <span class="text-white">{{ padre.nombre }}</span>
                    <span class="ml-2 text-[10px] text-slate-400">(Nivel {{ padre.nivel }})</span>
                  } @else {
                    <span class="text-slate-500">Sin padre asignado (se inferirá automáticamente si aplica)</span>
                  }
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  @if (padreSeleccionado()) {
                    <button
                      type="button"
                      (click)="limpiarPadre()"
                      class="px-2 py-1 text-[11px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    >
                      ✕ Quitar
                    </button>
                  }
                  <button
                    type="button"
                    (click)="mostrarLookupPadre.set(true)"
                    class="px-3 py-1 text-[11px] font-semibold rounded-lg bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 transition cursor-pointer"
                  >
                    🔍 Seleccionar Padre
                  </button>
                </div>
              </div>
            </div>

            <!-- Código y Nivel -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold text-slate-300 mb-1">Código Contable *</label>
                <input
                  type="text"
                  required
                  [(ngModel)]="form.codigo"
                  (ngModelChange)="onCodigoChange($event)"
                  name="codigo"
                  placeholder="Ej: 11100509"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Nivel PUC *</label>
                <input
                  type="number"
                  min="1"
                  max="12"
                  required
                  [(ngModel)]="form.nivel"
                  name="nivel"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Nombre -->
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Nombre de la Cuenta *</label>
              <input
                type="text"
                required
                [(ngModel)]="form.nombre"
                name="nombre"
                placeholder="Ej: Banco Nu Cuenta Corriente"
                class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <!-- Clase y Naturaleza -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Clase Contable *</label>
                <select
                  [(ngModel)]="form.clase"
                  name="clase"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="ACTIVO">1 - ACTIVO</option>
                  <option value="PASIVO">2 - PASIVO</option>
                  <option value="PATRIMONIO">3 - PATRIMONIO</option>
                  <option value="INGRESO">4 - INGRESO</option>
                  <option value="GASTO">5 - GASTO</option>
                  <option value="COSTO">6 - COSTO</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Naturaleza *</label>
                <select
                  [(ngModel)]="form.naturaleza"
                  name="naturaleza"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="DEBITO">DÉBITO</option>
                  <option value="CREDITO">CRÉDITO</option>
                </select>
              </div>
            </div>

            <!-- Controles e Indicadores -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-950/60 border border-slate-800 rounded-xl text-xs">
              <label class="flex items-center gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  [(ngModel)]="form.permite_movimiento"
                  name="permite_movimiento"
                  class="rounded text-indigo-500"
                />
                <span>Permite movimiento (Cuenta Auxiliar imputable)</span>
              </label>

              <label class="flex items-center gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  [(ngModel)]="form.exige_tercero"
                  name="exige_tercero"
                  class="rounded text-indigo-500"
                />
                <span>Exige asociar Tercero en asientos</span>
              </label>

              <label class="flex items-center gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  [(ngModel)]="form.es_cuenta_banco"
                  name="es_cuenta_banco"
                  class="rounded text-indigo-500"
                />
                <span>Es cuenta de Banco / Caja (Tesorería)</span>
              </label>

              <label class="flex items-center gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  [(ngModel)]="form.exige_centro_costo"
                  name="exige_centro_costo"
                  class="rounded text-indigo-500"
                />
                <span>Exige Centro de Costo</span>
              </label>
            </div>

            <div class="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                (click)="cerrarModal()"
                class="px-4 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="guardando()"
                class="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
              >
                {{ guardando() ? 'Guardando...' : (modoEdicion() ? '💾 Guardar Cambios' : '✅ Crear Cuenta PUC') }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Lookup Modal para Cuenta Padre -->
    <app-puc-lookup-modal
      [(visible)]="mostrarLookupPadre"
      [cuentas]="cuentasLookup()"
      [soloAuxiliares]="false"
      titulo="Seleccionar Cuenta Padre en el PUC"
      (cuentaSeleccionada)="onPadreSeleccionado($event)"
    />
  `,
})
export class PucExplorerComponent {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly apiUrl = `${environment.apiUrl}/puc`;

  readonly cuentas = signal<PucCuenta[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);

  readonly busqueda = signal('');
  readonly filtroClase = signal('');
  readonly filtroTipo = signal<'TODAS' | 'AUXILIAR' | 'MAYOR'>('TODAS');
  readonly verInactivas = signal(false);

  readonly currentPage = signal(1);
  readonly pageSize = signal(40);

  readonly modalAbierto = signal(false);
  readonly modoEdicion = signal(false);
  readonly cuentaEditandoId = signal<string | null>(null);
  readonly mostrarLookupPadre = signal(false);
  readonly padreSeleccionado = signal<CuentaPucLookupItem | null>(null);

  readonly clasesFiltro = [
    { prefijo: '', label: 'Todas' },
    { prefijo: '1', label: '1 Activo' },
    { prefijo: '2', label: '2 Pasivo' },
    { prefijo: '3', label: '3 Patrimonio' },
    { prefijo: '4', label: '4 Ingreso' },
    { prefijo: '5', label: '5 Gasto' },
    { prefijo: '6', label: '6 Costo' },
  ];

  form = this.nuevoFormulario();

  readonly totalAuxiliares = computed(
    () => this.cuentas().filter((c) => c.activo && c.permite_movimiento).length,
  );
  readonly totalMayores = computed(
    () => this.cuentas().filter((c) => c.activo && !c.permite_movimiento).length,
  );
  readonly totalInactivas = computed(() => this.cuentas().filter((c) => !c.activo).length);

  readonly cuentasLookup = computed<CuentaPucLookupItem[]>(() =>
    this.cuentas()
      .filter((c) => c.activo && c.id !== this.cuentaEditandoId())
      .map((c) => ({
        id: c.id,
        codigo: c.codigo,
        nombre: c.nombre,
        naturaleza: c.naturaleza,
        permite_movimiento: c.permite_movimiento,
        nivel: c.nivel,
      })),
  );

  readonly cuentasFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const clase = this.filtroClase();
    const tipo = this.filtroTipo();

    return this.cuentas().filter((c) => {
      if (clase && !c.codigo.startsWith(clase)) return false;
      if (tipo === 'AUXILIAR' && !c.permite_movimiento) return false;
      if (tipo === 'MAYOR' && c.permite_movimiento) return false;
      if (!q) return true;
      return c.codigo.toLowerCase().includes(q) || c.nombre.toLowerCase().includes(q);
    });
  });

  readonly cuentasPaginadas = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.cuentasFiltradas().slice(start, start + this.pageSize());
  });

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.cargarCuentas();
      }
    });
  }

  private nuevoFormulario() {
    return {
      codigo: '',
      nombre: '',
      nivel: 8,
      clase: 'ACTIVO' as ClaseCuenta,
      naturaleza: 'DEBITO' as NaturalezaCuenta,
      permite_movimiento: true,
      exige_tercero: false,
      exige_centro_costo: false,
      es_cuenta_banco: false,
      parent_id: undefined as string | undefined,
    };
  }

  indentacionPorNivel(nivel: number): number {
    if (nivel <= 1) return 0;
    if (nivel <= 2) return 8;
    if (nivel <= 4) return 16;
    if (nivel <= 6) return 24;
    return 32;
  }

  onBuscar(val: string): void {
    this.busqueda.set(val);
    this.currentPage.set(1);
  }

  onToggleVerInactivas(val: boolean): void {
    this.verInactivas.set(val);
    this.currentPage.set(1);
    this.cargarCuentas();
  }

  cargarCuentas(): void {
    const emp = this.authService.empresaActiva();
    if (!emp) return;

    this.cargando.set(true);
    const incluir = this.verInactivas() ? '&incluir_inactivas=true' : '';
    this.http
      .get<PucCuenta[]>(`${this.apiUrl}?empresa_id=${emp.empresa_id}${incluir}`)
      .subscribe({
        next: (data) => {
          this.cuentas.set(data || []);
          this.cargando.set(false);
        },
        error: (err) => {
          this.cargando.set(false);
          this.notify.error(err?.error?.message || 'Error al cargar el catálogo PUC.');
        },
      });
  }

  abrirModalCrear(): void {
    this.modoEdicion.set(false);
    this.cuentaEditandoId.set(null);
    this.padreSeleccionado.set(null);
    this.form = this.nuevoFormulario();
    this.modalAbierto.set(true);
  }

  abrirModalCrearHija(padre: PucCuenta): void {
    this.modoEdicion.set(false);
    this.cuentaEditandoId.set(null);
    this.padreSeleccionado.set({
      id: padre.id,
      codigo: padre.codigo,
      nombre: padre.nombre,
      naturaleza: padre.naturaleza,
      permite_movimiento: padre.permite_movimiento,
      nivel: padre.nivel,
    });
    this.form = {
      codigo: padre.codigo,
      nombre: '',
      nivel: Math.min(12, Number(padre.nivel || 1) + 2),
      clase: padre.clase,
      naturaleza: padre.naturaleza,
      permite_movimiento: true,
      exige_tercero: padre.exige_tercero,
      exige_centro_costo: padre.exige_centro_costo,
      es_cuenta_banco: padre.es_cuenta_banco,
      parent_id: padre.id,
    };
    this.modalAbierto.set(true);
  }

  abrirModalEditar(cuenta: PucCuenta): void {
    const copia = JSON.parse(JSON.stringify(cuenta)) as PucCuenta;
    this.modoEdicion.set(true);
    this.cuentaEditandoId.set(copia.id);
    this.padreSeleccionado.set(
      copia.parent
        ? {
            id: copia.parent.id,
            codigo: copia.parent.codigo,
            nombre: copia.parent.nombre,
          }
        : null,
    );
    this.form = {
      codigo: copia.codigo,
      nombre: copia.nombre,
      nivel: Number(copia.nivel),
      clase: copia.clase,
      naturaleza: copia.naturaleza,
      permite_movimiento: !!copia.permite_movimiento,
      exige_tercero: !!copia.exige_tercero,
      exige_centro_costo: !!copia.exige_centro_costo,
      es_cuenta_banco: !!copia.es_cuenta_banco,
      parent_id: copia.parent_id ?? undefined,
    };
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
  }

  onPadreSeleccionado(item: CuentaPucLookupItem): void {
    this.padreSeleccionado.set(item);
    this.form.parent_id = item.id;
    if (!this.modoEdicion()) {
      this.form.codigo = item.codigo;
      this.form.nivel = Math.min(12, Number(item.nivel || 1) + 2);
      this.onCodigoChange(item.codigo);
    }
  }

  limpiarPadre(): void {
    this.padreSeleccionado.set(null);
    this.form.parent_id = undefined;
  }

  onCodigoChange(codigo: string): void {
    const limpio = (codigo || '').trim();
    if (!limpio || this.modoEdicion()) return;

    const mapaClase: Record<string, { clase: ClaseCuenta; naturaleza: NaturalezaCuenta }> = {
      '1': { clase: 'ACTIVO', naturaleza: 'DEBITO' },
      '2': { clase: 'PASIVO', naturaleza: 'CREDITO' },
      '3': { clase: 'PATRIMONIO', naturaleza: 'CREDITO' },
      '4': { clase: 'INGRESO', naturaleza: 'CREDITO' },
      '5': { clase: 'GASTO', naturaleza: 'DEBITO' },
      '6': { clase: 'COSTO', naturaleza: 'DEBITO' },
    };

    const meta = mapaClase[limpio[0]];
    if (meta) {
      this.form.clase = meta.clase;
      this.form.naturaleza = meta.naturaleza;
    }

    if (limpio.length === 1) this.form.nivel = 1;
    else if (limpio.length === 2) this.form.nivel = 2;
    else if (limpio.length <= 4) this.form.nivel = 4;
    else if (limpio.length <= 6) this.form.nivel = 6;
    else this.form.nivel = 8;
  }

  guardarCuenta(): void {
    const emp = this.authService.empresaActiva();
    if (!emp) return;

    const codigo = this.form.codigo.trim();
    const nombre = this.form.nombre.trim();
    if (!codigo || !nombre) {
      this.notify.warning('El código y el nombre de la cuenta son obligatorios.');
      return;
    }

    this.guardando.set(true);

    if (this.modoEdicion() && this.cuentaEditandoId()) {
      const id = this.cuentaEditandoId()!;
      const payloadPatch = {
        codigo,
        nombre,
        nivel: Number(this.form.nivel),
        clase: this.form.clase,
        naturaleza: this.form.naturaleza,
        permite_movimiento: this.form.permite_movimiento,
        exige_tercero: this.form.exige_tercero,
        exige_centro_costo: this.form.exige_centro_costo,
        es_cuenta_banco: this.form.es_cuenta_banco,
        parent_id: this.form.parent_id || undefined,
      };

      this.http.patch<PucCuenta>(`${this.apiUrl}/${id}`, payloadPatch).subscribe({
        next: (res) => {
          this.guardando.set(false);
          this.modalAbierto.set(false);
          this.notify.success(`Cuenta ${res.codigo} - ${res.nombre} actualizada correctamente.`);
          this.cargarCuentas();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notify.error(err?.error?.message || 'No se pudo actualizar la cuenta PUC.');
        },
      });
    } else {
      const payloadCreate = {
        empresa_id: emp.empresa_id,
        codigo,
        nombre,
        nivel: Number(this.form.nivel),
        clase: this.form.clase,
        naturaleza: this.form.naturaleza,
        permite_movimiento: this.form.permite_movimiento,
        exige_tercero: this.form.exige_tercero,
        exige_centro_costo: this.form.exige_centro_costo,
        es_cuenta_banco: this.form.es_cuenta_banco,
        parent_id: this.form.parent_id || undefined,
      };

      this.http.post<PucCuenta>(this.apiUrl, payloadCreate).subscribe({
        next: (res) => {
          this.guardando.set(false);
          this.modalAbierto.set(false);
          this.notify.success(`Cuenta ${res.codigo} - ${res.nombre} creada exitosamente.`);
          this.cargarCuentas();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notify.error(err?.error?.message || 'No se pudo crear la cuenta PUC.');
        },
      });
    }
  }

  async toggleEstado(cuenta: PucCuenta): Promise<void> {
    const nuevoEstado = !cuenta.activo;
    const ok = await this.notify.confirm({
      title: `${nuevoEstado ? 'Activar' : 'Desactivar'} Cuenta PUC`,
      message: `¿Confirmas ${nuevoEstado ? 'activar' : 'desactivar'} la cuenta ${cuenta.codigo} - ${cuenta.nombre}?`,
      confirmText: nuevoEstado ? 'Activar' : 'Desactivar',
      intent: nuevoEstado ? 'info' : 'warning',
    });
    if (!ok) return;

    this.http
      .patch<PucCuenta>(`${this.apiUrl}/${cuenta.id}/estado`, { activo: nuevoEstado })
      .subscribe({
        next: () => {
          this.notify.success(
            `Cuenta ${cuenta.codigo} ${nuevoEstado ? 'activada' : 'desactivada'} correctamente.`,
          );
          this.cargarCuentas();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'No se pudo cambiar el estado de la cuenta.');
        },
      });
  }
}
