import { Component, signal, computed, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ActivosFijosService, ActivoFijoItem } from '../../../core/services/activos-fijos.service';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { environment } from '../../../../environments/environment';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { TablePaginationComponent } from '../../../shared/components/table-pagination.component';
import { DiferidosPanelComponent } from './diferidos-panel.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

type PucTarget =
  | 'activo'
  | 'gasto_dep'
  | 'acum_dep'
  | 'contrapartida_alta'
  | 'gasto_det'
  | 'acum_det'
  | 'banco_venta'
  | 'utilidad_venta'
  | 'perdida_baja';

@Component({
  selector: 'app-activos-fijos-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    PucLookupModalComponent,
    TerceroLookupModalComponent,
    TablePaginationComponent,
    DiferidosPanelComponent,
  ],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap gap-2 bg-slate-900 border border-slate-800 p-3 rounded-2xl">
        <button type="button" (click)="vistaModulo.set('activos')" [class]="vistaModulo() === 'activos' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
          🏢 Activos Fijos (NIC 16)
        </button>
        <button type="button" (click)="vistaModulo.set('diferidos')" [class]="vistaModulo() === 'diferidos' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
          📅 Diferidos &amp; Anticipados (Grupo 17)
        </button>
      </div>

      @if (vistaModulo() === 'diferidos') {
        <app-diferidos-panel />
      }

      @if (vistaModulo() === 'activos') {
      <!-- ENCABEZADO -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>🏢</span> Activos Fijos &amp; Propiedad, Planta y Equipo (NIC 16)
          </h1>
          <p class="text-sm text-slate-400">
            Control de placas, alta contable automática (CAU), depreciación mensual (5160 vs 1592), deterioro NIC 36 y bajas
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="cargarActivos()"
            class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            🔄 Actualizar
          </button>
          <button
            type="button"
            (click)="abrirModalDepreciar('EJECUTAR')"
            class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
          >
            ⚡ Depreciación / Reversión
          </button>
          <button
            type="button"
            (click)="abrirModalCrear()"
            class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/20 transition cursor-pointer"
          >
            + Nuevo Activo Fijo
          </button>
        </div>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span class="text-xs text-slate-400">Activos Vigentes</span>
          <div class="text-2xl font-black text-white mt-1">{{ activosVigentes().length }}</div>
        </div>
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span class="text-xs text-slate-400">Costo Histórico Vigente</span>
          <div class="text-2xl font-mono font-black text-indigo-400 mt-1">
            $ {{ totalCosto() | number:'1.2-2' }}
          </div>
        </div>
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span class="text-xs text-slate-400">Depreciación + Deterioro Acum.</span>
          <div class="text-2xl font-mono font-black text-amber-400 mt-1">
            $ {{ totalDepreciado() | number:'1.2-2' }}
          </div>
        </div>
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span class="text-xs text-slate-400">Valor Neto en Libros</span>
          <div class="text-2xl font-mono font-black text-emerald-400 mt-1">
            $ {{ totalValorLibros() | number:'1.2-2' }}
          </div>
        </div>
      </div>

      <!-- FILTROS -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <input
          type="text"
          [ngModel]="busqueda()"
          (ngModelChange)="busqueda.set($event); currentPage.set(1)"
          placeholder="🔍 Buscar por placa, nombre o ubicación..."
          class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
        <select
          [ngModel]="filtroCategoria()"
          (ngModelChange)="filtroCategoria.set($event); currentPage.set(1)"
          class="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 cursor-pointer"
        >
          <option value="">Todas las Categorías</option>
          @for (cat of categoriasActivos(); track cat.id) {
            <option [value]="cat.codigo">{{ cat.nombre }}</option>
          }
        </select>
        <select
          [ngModel]="filtroUbicacion()"
          (ngModelChange)="filtroUbicacion.set($event); currentPage.set(1)"
          class="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 cursor-pointer"
        >
          <option value="">Todas las Ubicaciones</option>
          @for (ubi of ubicacionesActivos(); track ubi.id) {
            <option [value]="ubi.id">{{ ubi.nombre }}</option>
          }
        </select>
        <select
          [ngModel]="filtroEstado()"
          (ngModelChange)="filtroEstado.set($event); currentPage.set(1)"
          class="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 cursor-pointer"
        >
          <option value="">Todos los Estados</option>
          <option value="ACTIVO">ACTIVO</option>
          <option value="TOTALMENTE_DEPRECIADO">TOTALMENTE_DEPRECIADO</option>
          <option value="DADO_DE_BAJA">DADO_DE_BAJA</option>
          <option value="VENDIDO">VENDIDO</option>
          <option value="ANULADO">ANULADO</option>
        </select>
      </div>

      <!-- TABLA DE ACTIVOS FIJOS -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
              <tr>
                <th class="py-3 px-4">Placa</th>
                <th class="py-3 px-4">Activo / Ubicación</th>
                <th class="py-3 px-4">Categoría / Contab.</th>
                <th class="py-3 px-4 text-right">Costo</th>
                <th class="py-3 px-4 text-right">Dep. / Det. Acum.</th>
                <th class="py-3 px-4 text-right">Valor Libros</th>
                <th class="py-3 px-4 text-center">Estado</th>
                <th class="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (a of activosPaginados(); track a.id) {
                <tr class="hover:bg-slate-800/30 transition" [class.opacity-60]="a.estado === 'ANULADO'">
                  <td class="py-3 px-4 font-mono font-bold text-indigo-300 whitespace-nowrap">{{ a.codigo_placa }}</td>
                  <td class="py-3 px-4">
                    <div class="font-bold text-white">{{ a.nombre }}</div>
                    <div class="text-[11px] text-slate-400">
                      {{ a.ubicacion_ref?.nombre || a.ubicacion_fisica || 'Sin ubicación' }}
                      @if (a.factura_compra_ref) {
                        <span class="ml-2 font-mono text-slate-500">Ref: {{ a.factura_compra_ref }}</span>
                      }
                    </div>
                  </td>
                  <td class="py-3 px-4">
                    <div>{{ a.categoria_ref?.nombre || a.categoria }}</div>
                    <div class="text-[10px]">
                      @if (a.asiento_alta_id) {
                        <span class="text-emerald-400">● Alta contabilizada</span>
                      } @else {
                        <span class="text-amber-400">○ Saldo inicial / sin asiento alta</span>
                      }
                    </div>
                  </td>
                  <td class="py-3 px-4 text-right font-mono">$ {{ Number(a.costo_adquisicion) | number:'1.2-2' }}</td>
                  <td class="py-3 px-4 text-right font-mono text-amber-400">
                    $ {{ (Number(a.depreciacion_acumulada) + Number(a.deterioro_acumulado)) | number:'1.2-2' }}
                  </td>
                  <td class="py-3 px-4 text-right font-mono font-bold text-emerald-400">$ {{ Number(a.valor_en_libros) | number:'1.2-2' }}</td>
                  <td class="py-3 px-4 text-center">
                    <span
                      class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                      [class]="a.estado === 'ACTIVO'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : a.estado === 'TOTALMENTE_DEPRECIADO'
                          ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/20'"
                    >
                      {{ a.estado }}
                    </span>
                  </td>
                  <td class="py-3 px-4 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      (click)="verFichaTecnica(a)"
                      class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      🖨️ Ficha
                    </button>
                    @if (a.estado === 'ACTIVO' || a.estado === 'TOTALMENTE_DEPRECIADO') {
                      <button
                        type="button"
                        (click)="abrirModalEditar(a)"
                        class="px-2 py-1 bg-slate-800 hover:bg-indigo-600/30 text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        ✏️ Editar
                      </button>
                      <button
                        type="button"
                        (click)="abrirModalDeterioro(a)"
                        class="px-2 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        📉 Deterioro
                      </button>
                      <button
                        type="button"
                        (click)="abrirModalBaja(a)"
                        class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        🗑️ Baja/Venta
                      </button>
                    }
                    @if (a.estado === 'ACTIVO' && Number(a.depreciacion_acumulada) === 0 && Number(a.deterioro_acumulado) === 0) {
                      <button
                        type="button"
                        (click)="anularActivo(a)"
                        class="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-lg text-[11px] font-semibold cursor-pointer"
                        title="Anular alta del activo y reversar comprobante CAU"
                      >
                        🚫 Anular
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="py-10 text-center text-slate-500">
                    No hay activos fijos que coincidan con el filtro.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-table-pagination
          [totalItems]="activosFiltrados().length"
          [currentPage]="currentPage()"
          [pageSize]="pageSize()"
          [pageSizeOptions]="[15, 30, 60]"
          (pageChange)="currentPage.set($event)"
          (pageSizeChange)="pageSize.set($event); currentPage.set(1)"
        />
      </div>
      }
    </div>

    <!-- MODAL 1: CREAR / EDITAR ACTIVO FIJO -->
    @if (modalCrearAbierto()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-lg font-bold text-white">
                {{ modoEdicion() ? '✏️ Editar Activo Fijo (NIC 16)' : '🏢 Registrar Activo Fijo (NIC 16)' }}
              </h3>
              @if (modoEdicion() && tieneHistoriaEdicion()) {
                <p class="text-[11px] text-amber-400 mt-0.5">
                  🔒 Activo con contabilización o depreciación previa: los campos financieros y cuentas PUC están protegidos.
                </p>
              }
            </div>
            <button type="button" (click)="modalCrearAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <form [formGroup]="formActivo" (ngSubmit)="guardarActivo()" class="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Código de Placa *</label>
                <input
                  type="text"
                  formControlName="codigo_placa"
                  placeholder="AF-0001"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono disabled:opacity-50"
                />
              </div>
              <div class="md:col-span-2">
                <label class="block text-slate-300 font-semibold mb-1">Nombre del Activo *</label>
                <input type="text" formControlName="nombre" placeholder="Ej: Portátil Dell Latitude" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-slate-300 font-semibold">Categoría *</label>
                  <a
                    routerLink="/dashboard/parametros"
                    [queryParams]="{ catalogo: 'categorias-activos' }"
                    class="text-[10px] text-indigo-400 hover:text-indigo-300 underline"
                    title="Crear o administrar categorías de activos en Parámetros"
                  >
                    ⚙️ Parametrizar
                  </a>
                </div>
                <select
                  formControlName="categoria_id"
                  (change)="onCategoriaCambiada()"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2"
                >
                  <option value="">-- Seleccionar categoría --</option>
                  @for (cat of categoriasActivas(); track cat.id) {
                    <option [value]="cat.id">[{{ cat.codigo }}] {{ cat.nombre }}</option>
                  }
                </select>
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="block text-slate-300 font-semibold">Ubicación Física</label>
                  <a
                    routerLink="/dashboard/parametros"
                    [queryParams]="{ catalogo: 'ubicaciones-activos' }"
                    class="text-[10px] text-indigo-400 hover:text-indigo-300 underline"
                    title="Crear o administrar ubicaciones físicas en Parámetros"
                  >
                    ⚙️ Parametrizar
                  </a>
                </div>
                <select
                  formControlName="ubicacion_id"
                  class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2"
                >
                  <option value="">— Sin ubicación asignada —</option>
                  @for (ubi of ubicacionesActivas(); track ubi.id) {
                    <option [value]="ubi.id">[{{ ubi.codigo }}] {{ ubi.nombre }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Factura Compra Ref.</label>
                <input type="text" formControlName="factura_compra_ref" placeholder="FE-1020" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Adquisición *</label>
                <input type="date" formControlName="fecha_adquisicion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 disabled:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Inicio Deprec. *</label>
                <input type="date" formControlName="fecha_inicio_depreciacion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 disabled:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Costo ($) *</label>
                <input type="number" formControlName="costo_adquisicion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono disabled:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Salvamento ($)</label>
                <input type="number" formControlName="valor_salvamento" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono disabled:opacity-50" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Vida Útil (Meses) *</label>
                <input type="number" formControlName="vida_util_meses" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono disabled:opacity-50" />
              </div>
            </div>

            <!-- Lookup Proveedor -->
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Proveedor (Opcional / Recomendado)</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                  @if (proveedorSeleccionado()) {
                    [{{ proveedorSeleccionado()!.numero_identificacion }}] {{ proveedorSeleccionado()!.razon_social || proveedorSeleccionado()!.nombre_completo }}
                  } @else {
                    <span class="text-slate-500 italic">Seleccione proveedor...</span>
                  }
                </div>
                <button type="button" (click)="abrirLookupTercero('proveedor')" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar Proveedor</button>
              </div>
            </div>

            <!-- Lookups Cuentas PUC -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Cuenta Activo (15XX) *</label>
                <button
                  type="button"
                  [disabled]="modoEdicion() && tieneHistoriaEdicion()"
                  (click)="abrirLookupPuc('activo')"
                  class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500 disabled:opacity-50"
                >
                  {{ cuentaActivo() ? cuentaActivo()!.codigo + ' - ' + cuentaActivo()!.nombre : '🔍 Seleccionar 15XX' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gasto Depreciación (5160/5260) *</label>
                <button
                  type="button"
                  [disabled]="modoEdicion() && tieneDepreciacionesEdicion()"
                  (click)="abrirLookupPuc('gasto_dep')"
                  class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500 disabled:opacity-50"
                >
                  {{ cuentaGastoDep() ? cuentaGastoDep()!.codigo + ' - ' + cuentaGastoDep()!.nombre : '🔍 Seleccionar 5160' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Depreciación Acumulada (1592) *</label>
                <button
                  type="button"
                  [disabled]="modoEdicion() && tieneDepreciacionesEdicion()"
                  (click)="abrirLookupPuc('acum_dep')"
                  class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500 disabled:opacity-50"
                >
                  {{ cuentaAcumDep() ? cuentaAcumDep()!.codigo + ' - ' + cuentaAcumDep()!.nombre : '🔍 Seleccionar 1592' }}
                </button>
              </div>
            </div>

            <!-- Contabilización Automática del Alta (Solo en Creación) -->
            @if (!modoEdicion()) {
              <div class="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
                <label class="flex items-center gap-2.5 cursor-pointer font-semibold text-indigo-300">
                  <input
                    type="checkbox"
                    [ngModel]="contabilizarAlta()"
                    (ngModelChange)="contabilizarAlta.set($event)"
                    [ngModelOptions]="{ standalone: true }"
                    class="rounded text-indigo-500"
                  />
                  <span>Contabilizar alta contable automáticamente (Débito 15XX ↔ Crédito Banco / Proveedor CAU)</span>
                </label>

                @if (contabilizarAlta()) {
                  <div>
                    <label class="block text-slate-300 font-semibold mb-1">
                      Cuenta Contrapartida del Alta (Ej. 1110 Bancos / 2205 Proveedores / 2380 Acreedores) *
                    </label>
                    <button
                      type="button"
                      (click)="abrirLookupPuc('contrapartida_alta')"
                      class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-emerald-500"
                    >
                      {{ cuentaContrapartidaAlta() ? cuentaContrapartidaAlta()!.codigo + ' - ' + cuentaContrapartidaAlta()!.nombre : '🔍 Seleccionar Cuenta Contrapartida (1110 / 2205 / 2380)' }}
                    </button>
                  </div>
                } @else {
                  <p class="text-[11px] text-amber-300">
                    ⚠️ Usar solo si el saldo de la cuenta 15XX ya fue cargado previamente en un comprobante de Apertura (APE). De lo contrario, Auditoría Enterprise reportará descuadre en Propiedad, Planta y Equipo.
                  </p>
                }
              </div>
            }

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button type="button" (click)="modalCrearAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
              <button
                type="submit"
                [disabled]="formActivo.invalid || !cuentaActivo() || !cuentaGastoDep() || !cuentaAcumDep() || (!modoEdicion() && contabilizarAlta() && !cuentaContrapartidaAlta())"
                class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer"
              >
                {{ modoEdicion() ? '💾 Guardar Cambios' : '✅ Guardar Activo Fijo' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL 2: DEPRECIACIÓN MENSUAL / REVERSIÓN LIFO -->
    @if (modalDepreciarAbierto()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Depreciación Mensual (NIC 16)</h3>
            <div class="flex rounded-lg bg-slate-950 p-0.5 text-[11px] border border-slate-800">
              <button
                type="button"
                (click)="modoDepreciacion.set('EJECUTAR')"
                [class]="modoDepreciacion() === 'EJECUTAR' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400'"
                class="px-2.5 py-1 rounded-md cursor-pointer"
              >
                Ejecutar
              </button>
              <button
                type="button"
                (click)="modoDepreciacion.set('REVERSAR')"
                [class]="modoDepreciacion() === 'REVERSAR' ? 'bg-rose-600 text-white font-bold' : 'text-slate-400'"
                class="px-2.5 py-1 rounded-md cursor-pointer"
              >
                Reversar LIFO
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label class="block text-slate-400 mb-1">Año</label>
              <input type="number" [(ngModel)]="depAnio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Mes (1-12)</label>
              <input type="number" min="1" max="12" [(ngModel)]="depMes" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          </div>

          @if (modoDepreciacion() === 'EJECUTAR') {
            <div class="text-xs">
              <label class="block text-slate-400 mb-1">Fecha Comprobante AJU</label>
              <input type="date" [(ngModel)]="depFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          } @else {
            <div class="text-xs space-y-2">
              <label class="block text-slate-400 mb-1">Motivo de Reversión *</label>
              <input
                type="text"
                [(ngModel)]="depMotivoReversion"
                placeholder="Ej: Faltó activar activo nuevo del mes"
                class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2"
              />
              <p class="text-[11px] text-amber-300">
                Solo se permite reversar el último período depreciado sin períodos posteriores (orden LIFO).
              </p>
            </div>
          }

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" (click)="modalDepreciarAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer">Cancelar</button>
            @if (modoDepreciacion() === 'EJECUTAR') {
              <button type="button" (click)="ejecutarDepreciacion()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">
                Contabilizar Depreciación
              </button>
            } @else {
              <button
                type="button"
                [disabled]="!depMotivoReversion.trim()"
                (click)="reversarDepreciacion()"
                class="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Reversar Período
              </button>
            }
          </div>
        </div>
      </div>
    }

    <!-- MODAL 3: DETERIORO NIC 36 -->
    @if (modalDeterioroAbierto() && activoSeleccionado()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-xs shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Registrar Deterioro NIC 36 — {{ activoSeleccionado()!.codigo_placa }}</h3>
            <button type="button" (click)="modalDeterioroAbierto.set(false)" class="text-slate-400 hover:text-white text-lg cursor-pointer">✕</button>
          </div>
          <p class="text-slate-400">
            Valor en libros actual: <strong class="text-emerald-400 font-mono">$ {{ Number(activoSeleccionado()!.valor_en_libros) | number:'1.2-2' }}</strong> |
            Salvamento: <strong class="font-mono">$ {{ Number(activoSeleccionado()!.valor_salvamento) | number:'1.2-2' }}</strong> |
            Máx. deterioro: <strong class="text-amber-300 font-mono">$ {{ (Number(activoSeleccionado()!.valor_en_libros) - Number(activoSeleccionado()!.valor_salvamento)) | number:'1.2-2' }}</strong>
          </p>
          @if (detErrorMsg()) {
            <div class="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-rose-200 text-xs font-medium">
              ⚠️ {{ detErrorMsg() }}
            </div>
          }
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Fecha *</label>
              <input type="date" [(ngModel)]="detFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor Deterioro ($) *</label>
              <input type="number" min="1" [(ngModel)]="detValor" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Gasto Deterioro (5199) *</label>
              <button type="button" (click)="abrirLookupPuc('gasto_det')" class="w-full bg-slate-800 border border-slate-700 hover:border-amber-500 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                {{ cuentaGastoDet() ? cuentaGastoDet()!.codigo + ' - ' + cuentaGastoDet()!.nombre : '🔍 Seleccionar 5199' }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Deterioro Acumulado (1599) *</label>
              <button type="button" (click)="abrirLookupPuc('acum_det')" class="w-full bg-slate-800 border border-slate-700 hover:border-amber-500 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                {{ cuentaAcumDet() ? cuentaAcumDet()!.codigo + ' - ' + cuentaAcumDet()!.nombre : '🔍 Seleccionar 1599' }}
              </button>
            </div>
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Observaciones / Soporte Avalúo</label>
            <input type="text" [(ngModel)]="detObs" placeholder="Ej: Deterioro por obsolescencia tecnológica NIC 36" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button type="button" (click)="modalDeterioroAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarDeterioro()" [disabled]="procesandoAccion() || !cuentaGastoDet() || !cuentaAcumDet() || !detFecha || Number(detValor) <= 0" class="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
              {{ procesandoAccion() ? 'Contabilizando...' : 'Registrar Deterioro' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 4: BAJA O ENAJENACIÓN -->
    @if (modalBajaAbierto() && activoSeleccionado()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-4 text-xs shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">Baja o Enajenación — {{ activoSeleccionado()!.codigo_placa }}</h3>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Valor neto en libros actual: <strong class="text-emerald-400 font-mono">$ {{ Number(activoSeleccionado()!.valor_en_libros) | number:'1.2-2' }}</strong>
              </p>
            </div>
            <button type="button" (click)="modalBajaAbierto.set(false)" class="text-slate-400 hover:text-white text-lg cursor-pointer">✕</button>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Tipo de Retiro</label>
              <select [(ngModel)]="bajaTipo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                <option value="BAJA_OBSOLESCENCIA">Baja por Obsolescencia / Siniestro</option>
                <option value="ENAJENACION_VENTA">Enajenación / Venta</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha</label>
              <input type="date" [(ngModel)]="bajaFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          </div>

          @if (bajaTipo === 'ENAJENACION_VENTA') {
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Valor de Venta ($) *</label>
                <input type="number" [(ngModel)]="bajaValorVenta" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Cuenta Banco / Caja / CxC *</label>
                <button type="button" (click)="abrirLookupPuc('banco_venta')" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                  {{ cuentaBancoVenta() ? cuentaBancoVenta()!.codigo + ' - ' + cuentaBancoVenta()!.nombre : '🔍 Seleccionar Banco / CxC' }}
                </button>
              </div>
            </div>
          }

          <div>
            <label class="block text-slate-400 mb-1">
              {{ bajaTipo === 'ENAJENACION_VENTA' ? 'Comprador / Tercero (Obligatorio si PUC 15XX exige tercero)' : 'Tercero / Proveedor o Responsable del Retiro (Exigido por PUC 15XX)' }}
            </label>
            <div class="flex items-center gap-2">
              <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                @if (compradorSeleccionado()) {
                  [{{ compradorSeleccionado()!.numero_identificacion }}] {{ compradorSeleccionado()!.razon_social || compradorSeleccionado()!.nombre_completo }}
                } @else {
                  <span class="text-slate-500 italic">Seleccione tercero...</span>
                }
              </div>
              <button type="button" (click)="abrirLookupTercero('comprador')" class="px-3 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar</button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Utilidad Venta (Auto 424540)</label>
              <button type="button" (click)="abrirLookupPuc('utilidad_venta')" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                {{ cuentaUtilidadVenta() ? cuentaUtilidadVenta()!.codigo : 'Automática (424540)' }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Pérdida Baja (Auto 531035)</label>
              <button type="button" (click)="abrirLookupPuc('perdida_baja')" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                {{ cuentaPerdidaBaja() ? cuentaPerdidaBaja()!.codigo : 'Automática (531035)' }}
              </button>
            </div>
          </div>

          <div>
            <label class="block text-slate-400 mb-1">Observaciones / Acta de Baja</label>
            <input type="text" [(ngModel)]="bajaObs" placeholder="Ej: Acta de baja #04 / Factura venta AF" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
          </div>

          <div class="flex justify-end gap-2">
            <button type="button" (click)="modalBajaAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold cursor-pointer">Cancelar</button>
            <button type="button" (click)="confirmarBaja()" class="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold cursor-pointer">Contabilizar Retiro</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 5: FICHA TÉCNICA IMPRIMIBLE (PILAR 2) -->
    @if (modalFichaAbierto() && fichaDetalle()) {
      <div class="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
            <h3 class="text-sm font-bold text-white">Hoja de Vida de Activo Fijo — {{ fichaDetalle()!.activo.codigo_placa }}</h3>
            <div class="flex gap-2">
              <button type="button" (click)="imprimirFicha()" class="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir Ficha</button>
              <button type="button" (click)="modalFichaAbierto.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer">✕ Cerrar</button>
            </div>
          </div>
          <div class="p-6 overflow-y-auto bg-slate-950/40">
            <div id="documento-ficha-activo" class="bg-white text-slate-900 p-6 rounded shadow">
              <div class="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between">
                <div>
                  <h2 class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</h2>
                  <p class="text-xs text-slate-600">NIT: {{ authService.empresaActiva()?.nit }}</p>
                </div>
                <div class="text-right">
                  <span class="text-sm font-black text-indigo-900">FICHA TÉCNICA ACTIVO FIJO (NIC 16)</span>
                  <div class="text-xs font-mono font-bold">Placa: {{ fichaDetalle()!.activo.codigo_placa }}</div>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2.5 text-xs mb-5 bg-slate-50 p-3 rounded border">
                <div><strong>Nombre:</strong> {{ fichaDetalle()!.activo.nombre }}</div>
                <div><strong>Categoría:</strong> {{ fichaDetalle()!.activo.categoria_ref?.nombre || fichaDetalle()!.activo.categoria }}</div>
                <div><strong>Ubicación:</strong> {{ fichaDetalle()!.activo.ubicacion_ref?.nombre || fichaDetalle()!.activo.ubicacion_fisica || 'N/A' }}</div>
                <div><strong>Estado:</strong> {{ fichaDetalle()!.activo.estado }}</div>
                <div><strong>Factura Ref:</strong> {{ fichaDetalle()!.activo.factura_compra_ref || 'N/A' }}</div>
                <div><strong>Vida Útil:</strong> {{ fichaDetalle()!.activo.vida_util_meses }} meses</div>
                <div><strong>Costo Histórico:</strong> $ {{ Number(fichaDetalle()!.activo.costo_adquisicion) | number:'1.2-2' }}</div>
                <div><strong>Salvamento:</strong> $ {{ Number(fichaDetalle()!.activo.valor_salvamento) | number:'1.2-2' }}</div>
                <div><strong>Depreciación Acumulada:</strong> $ {{ Number(fichaDetalle()!.activo.depreciacion_acumulada) | number:'1.2-2' }}</div>
                <div><strong>Deterioro Acumulado:</strong> $ {{ Number(fichaDetalle()!.activo.deterioro_acumulado) | number:'1.2-2' }}</div>
                <div><strong>Valor Neto en Libros:</strong> $ {{ Number(fichaDetalle()!.activo.valor_en_libros) | number:'1.2-2' }}</div>
                <div><strong>Cuenta PPE:</strong> {{ fichaDetalle()!.activo.cuenta_activo?.codigo }} - {{ fichaDetalle()!.activo.cuenta_activo?.nombre }}</div>
              </div>

              <h4 class="text-xs font-bold uppercase mb-2">Historial de Depreciaciones</h4>
              <table class="w-full text-xs border-collapse mb-5">
                <thead>
                  <tr class="bg-slate-900 text-white">
                    <th class="py-1.5 px-2 text-left">Período</th>
                    <th class="py-1.5 px-2 text-right">Valor Depreciado</th>
                    <th class="py-1.5 px-2 text-right">Acumulada</th>
                    <th class="py-1.5 px-2 text-right">Valor Libros</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of fichaDetalle()!.depreciaciones; track d.id) {
                    <tr class="border-b">
                      <td class="py-1 px-2 font-mono">{{ d.anio }}-{{ d.mes }}</td>
                      <td class="py-1 px-2 text-right font-mono">$ {{ Number(d.valor_depreciado) | number:'1.2-2' }}</td>
                      <td class="py-1 px-2 text-right font-mono">$ {{ Number(d.depreciacion_acumulada_resultante) | number:'1.2-2' }}</td>
                      <td class="py-1 px-2 text-right font-mono font-bold">$ {{ Number(d.valor_libros_resultante) | number:'1.2-2' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="py-3 text-center text-slate-500">Sin depreciaciones registradas.</td></tr>
                  }
                </tbody>
              </table>

              <h4 class="text-xs font-bold uppercase mb-2">Movimientos de Deterioro, Baja o Enajenación</h4>
              <table class="w-full text-xs border-collapse mb-6">
                <thead>
                  <tr class="bg-slate-800 text-white">
                    <th class="py-1.5 px-2 text-left">Fecha</th>
                    <th class="py-1.5 px-2 text-left">Movimiento</th>
                    <th class="py-1.5 px-2 text-right">Valor</th>
                    <th class="py-1.5 px-2 text-right">Utilidad / Pérdida</th>
                  </tr>
                </thead>
                <tbody>
                  @for (m of fichaDetalle()!.movimientos; track m.id) {
                    <tr class="border-b">
                      <td class="py-1 px-2 font-mono">{{ m.fecha_movimiento | date:'yyyy-MM-dd' }}</td>
                      <td class="py-1 px-2">{{ m.tipo_movimiento }}</td>
                      <td class="py-1 px-2 text-right font-mono">$ {{ Number(m.valor_movimiento) | number:'1.2-2' }}</td>
                      <td class="py-1 px-2 text-right font-mono">$ {{ Number(m.utilidad_o_perdida) | number:'1.2-2' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="py-3 text-center text-slate-500">Sin movimientos de deterioro o retiro.</td></tr>
                  }
                </tbody>
              </table>

              <div class="grid grid-cols-3 gap-6 pt-8 text-center text-[11px] text-slate-600">
                <div class="border-t border-slate-400 pt-1.5">Elaboró</div>
                <div class="border-t border-slate-400 pt-1.5">Revisó (Contabilidad)</div>
                <div class="border-t border-slate-400 pt-1.5">Aprobó (Gerencia)</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- LOOKUPS -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      [titulo]="terceroTarget() === 'proveedor' ? 'Seleccionar Proveedor del Activo' : 'Seleccionar Comprador del Activo'"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onTerceroSeleccionado($event)">
    </app-tercero-lookup-modal>

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [titulo]="tituloPucModal()"
      [cuentas]="cuentasPucParaTarget()"
      (cuentaSeleccionada)="onCuentaPucSeleccionada($event)">
    </app-puc-lookup-modal>
  `,
})
export class ActivosFijosAdminComponent {
  private readonly activosService = inject(ActivosFijosService);
  private readonly parametrosService = inject(ParametrosService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly Number = Number;
  vistaModulo = signal<'activos' | 'diferidos'>('activos');
  activos = signal<ActivoFijoItem[]>([]);
  categoriasActivos = signal<ParametroItem[]>([]);
  ubicacionesActivos = signal<ParametroItem[]>([]);
  categoriasActivas = computed(() => this.categoriasActivos().filter((c) => c.activo));
  ubicacionesActivas = computed(() => this.ubicacionesActivos().filter((u) => u.activo));
  tercerosDisponibles = signal<TerceroItem[]>([]);
  cuentasPucDisponibles = signal<CuentaPucLookupItem[]>([]);

  busqueda = signal('');
  filtroCategoria = signal('');
  filtroUbicacion = signal('');
  filtroEstado = signal('');
  currentPage = signal(1);
  pageSize = signal(15);

  activosVigentes = computed(() =>
    this.activos().filter(
      (a) => a.estado !== 'DADO_DE_BAJA' && a.estado !== 'VENDIDO' && a.estado !== 'ANULADO',
    ),
  );
  totalCosto = computed(() =>
    this.activosVigentes().reduce((acc, a) => acc + Number(a.costo_adquisicion || 0), 0),
  );
  totalDepreciado = computed(() =>
    this.activosVigentes().reduce(
      (acc, a) => acc + Number(a.depreciacion_acumulada || 0) + Number(a.deterioro_acumulado || 0),
      0,
    ),
  );
  totalValorLibros = computed(() =>
    this.activosVigentes().reduce((acc, a) => acc + Number(a.valor_en_libros || 0), 0),
  );

  activosFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const cat = this.filtroCategoria();
    const ubi = this.filtroUbicacion();
    const est = this.filtroEstado();

    return this.activos().filter((a) => {
      if (cat && a.categoria !== cat) return false;
      if (ubi) {
        const ubiObj = this.ubicacionesActivos().find((u) => u.id === ubi);
        const coincide =
          a.ubicacion_id === ubi ||
          (ubiObj &&
            (a.ubicacion_fisica || '').trim().toUpperCase() === ubiObj.nombre.trim().toUpperCase());
        if (!coincide) return false;
      }
      if (est && a.estado !== est) return false;
      if (!q) return true;
      const ubiNombre = (a.ubicacion_ref?.nombre || a.ubicacion_fisica || '').toLowerCase();
      return (
        a.codigo_placa.toLowerCase().includes(q) ||
        a.nombre.toLowerCase().includes(q) ||
        ubiNombre.includes(q)
      );
    });
  });

  activosPaginados = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.activosFiltrados().slice(start, start + this.pageSize());
  });

  modalCrearAbierto = signal(false);
  modoEdicion = signal(false);
  activoEditandoId = signal<string | null>(null);
  tieneHistoriaEdicion = signal(false);
  tieneDepreciacionesEdicion = signal(false);
  contabilizarAlta = signal(true);

  modalDepreciarAbierto = signal(false);
  modoDepreciacion = signal<'EJECUTAR' | 'REVERSAR'>('EJECUTAR');
  modalDeterioroAbierto = signal(false);
  modalBajaAbierto = signal(false);
  modalFichaAbierto = signal(false);

  modalTerceroVisible = signal(false);
  terceroTarget = signal<'proveedor' | 'comprador'>('proveedor');
  modalPucVisible = signal(false);
  pucTarget = signal<PucTarget>('activo');

  tituloPucModal = computed(() => {
    switch (this.pucTarget()) {
      case 'activo':
        return 'Seleccionar Cuenta de Activo PPE (Grupo 15)';
      case 'gasto_dep':
        return 'Seleccionar Cuenta de Gasto Depreciación (5160 / 5260 / 7X)';
      case 'acum_dep':
        return 'Seleccionar Cuenta de Depreciación Acumulada (1592)';
      case 'contrapartida_alta':
        return 'Seleccionar Contrapartida de Adquisición (Banco 11 / Proveedor 22-23)';
      case 'gasto_det':
        return 'Seleccionar Cuenta de Gasto por Deterioro (5199 / 5299)';
      case 'acum_det':
        return 'Seleccionar Cuenta de Deterioro Acumulado PPE (1599)';
      case 'banco_venta':
        return 'Seleccionar Cuenta de Ingreso Venta (Banco 11 / CxC 13)';
      case 'utilidad_venta':
        return 'Seleccionar Cuenta de Utilidad en Venta PPE (4245)';
      case 'perdida_baja':
        return 'Seleccionar Cuenta de Pérdida en Retiro / Baja (5310)';
    }
  });

  cuentasPucParaTarget = computed(() => {
    const todas = this.cuentasPucDisponibles();
    const target = this.pucTarget();
    const prefijoPrioritario = (cod: string, prefijos: string[]) =>
      prefijos.some((p) => cod.startsWith(p)) ? 0 : 1;

    switch (target) {
      case 'activo':
        return todas.filter(
          (c) => c.codigo.startsWith('15') && !c.codigo.startsWith('1592') && !c.codigo.startsWith('1599'),
        );
      case 'gasto_dep':
        return todas
          .filter(
            (c) =>
              c.codigo.startsWith('51') ||
              c.codigo.startsWith('52') ||
              c.codigo.startsWith('53') ||
              c.codigo.startsWith('7'),
          )
          .sort(
            (a, b) =>
              prefijoPrioritario(a.codigo, ['5160', '5260']) -
              prefijoPrioritario(b.codigo, ['5160', '5260']),
          );
      case 'acum_dep':
        return todas.filter((c) => c.codigo.startsWith('1592'));
      case 'contrapartida_alta':
        return todas
          .filter(
            (c) =>
              c.codigo.startsWith('11') ||
              c.codigo.startsWith('13') ||
              c.codigo.startsWith('21') ||
              c.codigo.startsWith('22') ||
              c.codigo.startsWith('23') ||
              c.codigo.startsWith('24') ||
              c.codigo.startsWith('28') ||
              c.codigo.startsWith('31'),
          )
          .sort(
            (a, b) =>
              prefijoPrioritario(a.codigo, ['1110', '2205', '2380']) -
              prefijoPrioritario(b.codigo, ['1110', '2205', '2380']),
          );
      case 'gasto_det':
        return todas
          .filter((c) => c.codigo.startsWith('51') || c.codigo.startsWith('52') || c.codigo.startsWith('53'))
          .sort(
            (a, b) =>
              prefijoPrioritario(a.codigo, ['5199', '5299']) -
              prefijoPrioritario(b.codigo, ['5199', '5299']),
          );
      case 'acum_det':
        return todas.filter((c) => c.codigo.startsWith('1599'));
      case 'banco_venta':
        return todas.filter((c) => c.codigo.startsWith('11') || c.codigo.startsWith('13'));
      case 'utilidad_venta':
        return todas
          .filter((c) => c.codigo.startsWith('42') || c.codigo.startsWith('41'))
          .sort(
            (a, b) =>
              prefijoPrioritario(a.codigo, ['4245']) - prefijoPrioritario(b.codigo, ['4245']),
          );
      case 'perdida_baja':
        return todas
          .filter((c) => c.codigo.startsWith('53') || c.codigo.startsWith('51') || c.codigo.startsWith('52'))
          .sort(
            (a, b) =>
              prefijoPrioritario(a.codigo, ['5310']) - prefijoPrioritario(b.codigo, ['5310']),
          );
      default:
        return todas;
    }
  });

  proveedorSeleccionado = signal<TerceroItem | null>(null);
  compradorSeleccionado = signal<TerceroItem | null>(null);
  cuentaActivo = signal<CuentaPucLookupItem | null>(null);
  cuentaGastoDep = signal<CuentaPucLookupItem | null>(null);
  cuentaAcumDep = signal<CuentaPucLookupItem | null>(null);
  cuentaContrapartidaAlta = signal<CuentaPucLookupItem | null>(null);
  cuentaGastoDet = signal<CuentaPucLookupItem | null>(null);
  cuentaAcumDet = signal<CuentaPucLookupItem | null>(null);
  cuentaBancoVenta = signal<CuentaPucLookupItem | null>(null);
  cuentaUtilidadVenta = signal<CuentaPucLookupItem | null>(null);
  cuentaPerdidaBaja = signal<CuentaPucLookupItem | null>(null);

  activoSeleccionado = signal<ActivoFijoItem | null>(null);
  fichaDetalle = signal<any | null>(null);

  depAnio = new Date().getFullYear();
  depMes = new Date().getMonth() + 1;
  depFecha = new Date().toISOString().split('T')[0];
  depMotivoReversion = '';

  detFecha = new Date().toISOString().split('T')[0];
  detValor = 0;
  detObs = '';
  detErrorMsg = signal<string | null>(null);
  procesandoAccion = signal(false);

  bajaTipo: 'BAJA_OBSOLESCENCIA' | 'ENAJENACION_VENTA' = 'BAJA_OBSOLESCENCIA';
  bajaFecha = new Date().toISOString().split('T')[0];
  bajaValorVenta = 0;
  bajaObs = '';

  formActivo: FormGroup;

  constructor() {
    const hoy = new Date().toISOString().split('T')[0];
    this.formActivo = this.fb.group({
      codigo_placa: ['', Validators.required],
      nombre: ['', Validators.required],
      categoria_id: ['', Validators.required],
      ubicacion_id: [''],
      factura_compra_ref: [''],
      fecha_adquisicion: [hoy, Validators.required],
      fecha_inicio_depreciacion: [hoy, Validators.required],
      costo_adquisicion: [0, [Validators.required, Validators.min(1)]],
      valor_salvamento: [0, [Validators.required, Validators.min(0)]],
      vida_util_meses: [60, [Validators.required, Validators.min(1)]],
    });

    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.cargarActivos();
        this.cargarCatalogos();
      }
    });
    this.route.queryParamMap.subscribe((q) => {
      const tab = q.get('tab');
      if (tab === 'diferidos' || tab === 'activos') {
        this.vistaModulo.set(tab);
      }
    });
  }

  cargarActivos(): void {
    this.activosService.listarActivos().subscribe({
      next: (data) => {
        this.activos.set(data || []);
        // Re-sincronizar auxiliares PUC por si listarActivos auto-sembró cuentas nuevas (1599, 5199, 424540, 531035)
        const ctas = this.cuentasPucDisponibles();
        if (!ctas.some((c) => c.codigo.startsWith('1599')) || !ctas.some((c) => c.codigo.startsWith('5199'))) {
          this.cargarCatalogos();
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
      next: (c) => this.cuentasPucDisponibles.set(c || []),
    });
    this.parametrosService.obtenerCategoriasActivos().subscribe({
      next: (cats) => this.categoriasActivos.set(cats || []),
    });
    this.parametrosService.obtenerUbicacionesActivos().subscribe({
      next: (ubis) => this.ubicacionesActivos.set(ubis || []),
    });
  }

  onCategoriaCambiada(): void {
    if (this.modoEdicion()) return;
    const catId = this.formActivo.get('categoria_id')?.value;
    const cat = this.categoriasActivas().find((c) => c.id === catId);
    if (cat?.vida_util_sugerida_meses) {
      this.formActivo.patchValue({ vida_util_meses: Number(cat.vida_util_sugerida_meses) });
    }
  }

  private habilitarCamposEstructura(habilitar: boolean): void {
    const campos = [
      'codigo_placa',
      'fecha_adquisicion',
      'fecha_inicio_depreciacion',
      'costo_adquisicion',
      'valor_salvamento',
      'vida_util_meses',
    ];
    for (const c of campos) {
      if (habilitar) this.formActivo.get(c)?.enable();
      else this.formActivo.get(c)?.disable();
    }
  }

  abrirModalCrear(): void {
    const hoy = new Date().toISOString().split('T')[0];
    this.modoEdicion.set(false);
    this.activoEditandoId.set(null);
    this.tieneHistoriaEdicion.set(false);
    this.tieneDepreciacionesEdicion.set(false);
    this.habilitarCamposEstructura(true);
    const defaultCat =
      this.categoriasActivas().find((c) => c.codigo === 'EQUIPO_COMPUTO') ||
      this.categoriasActivas()[0];
    this.formActivo.reset({
      codigo_placa: '',
      nombre: '',
      categoria_id: defaultCat?.id || '',
      ubicacion_id: '',
      factura_compra_ref: '',
      fecha_adquisicion: hoy,
      fecha_inicio_depreciacion: hoy,
      costo_adquisicion: 0,
      valor_salvamento: 0,
      vida_util_meses: Number(defaultCat?.vida_util_sugerida_meses || 60),
    });
    this.contabilizarAlta.set(true);
    this.proveedorSeleccionado.set(null);
    this.cuentaActivo.set(null);
    this.cuentaGastoDep.set(null);
    this.cuentaAcumDep.set(null);
    this.cuentaContrapartidaAlta.set(null);
    this.modalCrearAbierto.set(true);
  }

  abrirModalEditar(a: ActivoFijoItem): void {
    const copia = JSON.parse(JSON.stringify(a)) as ActivoFijoItem;
    const conDepreciaciones =
      Number(copia.depreciacion_acumulada || 0) > 0 ||
      Number(copia.deterioro_acumulado || 0) > 0;
    const conHistoria = !!copia.asiento_alta_id || conDepreciaciones;

    this.modoEdicion.set(true);
    this.activoEditandoId.set(copia.id);
    this.tieneHistoriaEdicion.set(conHistoria);
    this.tieneDepreciacionesEdicion.set(conDepreciaciones);
    this.habilitarCamposEstructura(!conHistoria);

    const catMatch =
      copia.categoria_id ||
      this.categoriasActivos().find((c) => c.codigo.toUpperCase() === (copia.categoria || '').toUpperCase())?.id ||
      '';
    const ubiMatch =
      copia.ubicacion_id ||
      this.ubicacionesActivos().find(
        (u) => u.nombre.trim().toUpperCase() === (copia.ubicacion_fisica || '').trim().toUpperCase(),
      )?.id ||
      '';

    const toDateInput = (d?: string) => (d ? String(d).split('T')[0] : '');
    this.formActivo.reset({
      codigo_placa: copia.codigo_placa,
      nombre: copia.nombre,
      categoria_id: catMatch,
      ubicacion_id: ubiMatch,
      factura_compra_ref: copia.factura_compra_ref || '',
      fecha_adquisicion: toDateInput(copia.fecha_adquisicion),
      fecha_inicio_depreciacion: toDateInput(copia.fecha_inicio_depreciacion),
      costo_adquisicion: Number(copia.costo_adquisicion),
      valor_salvamento: Number(copia.valor_salvamento),
      vida_util_meses: Number(copia.vida_util_meses),
    });

    this.proveedorSeleccionado.set((copia.proveedor as any) || null);
    this.cuentaActivo.set((copia.cuenta_activo as any) || null);
    this.cuentaGastoDep.set((copia.cuenta_depreciacion_gasto as any) || null);
    this.cuentaAcumDep.set((copia.cuenta_depreciacion_acumulada as any) || null);
    this.modalCrearAbierto.set(true);
  }

  abrirModalDepreciar(modo: 'EJECUTAR' | 'REVERSAR'): void {
    this.modoDepreciacion.set(modo);
    this.depMotivoReversion = '';
    this.modalDepreciarAbierto.set(true);
  }

  abrirLookupTercero(target: 'proveedor' | 'comprador'): void {
    this.terceroTarget.set(target);
    this.modalTerceroVisible.set(true);
  }

  abrirLookupPuc(target: PucTarget): void {
    this.pucTarget.set(target);
    this.modalPucVisible.set(true);
  }

  onTerceroSeleccionado(t: TerceroItem): void {
    if (this.terceroTarget() === 'proveedor') this.proveedorSeleccionado.set(t);
    else this.compradorSeleccionado.set(t);
    this.modalTerceroVisible.set(false);
  }

  onCuentaPucSeleccionada(c: CuentaPucLookupItem): void {
    const target = this.pucTarget();
    if (target === 'activo') this.cuentaActivo.set(c);
    else if (target === 'gasto_dep') this.cuentaGastoDep.set(c);
    else if (target === 'acum_dep') this.cuentaAcumDep.set(c);
    else if (target === 'contrapartida_alta') this.cuentaContrapartidaAlta.set(c);
    else if (target === 'gasto_det') this.cuentaGastoDet.set(c);
    else if (target === 'acum_det') this.cuentaAcumDet.set(c);
    else if (target === 'banco_venta') this.cuentaBancoVenta.set(c);
    else if (target === 'utilidad_venta') this.cuentaUtilidadVenta.set(c);
    else if (target === 'perdida_baja') this.cuentaPerdidaBaja.set(c);
    this.modalPucVisible.set(false);
  }

  guardarActivo(): void {
    if (this.formActivo.invalid || !this.cuentaActivo() || !this.cuentaGastoDep() || !this.cuentaAcumDep()) {
      return;
    }

    const raw = this.formActivo.getRawValue();
    const catSel = this.categoriasActivos().find((c) => c.id === raw.categoria_id);
    const ubiSel = this.ubicacionesActivos().find((u) => u.id === raw.ubicacion_id);

    if (this.modoEdicion() && this.activoEditandoId()) {
      const id = this.activoEditandoId()!;
      const payloadPatch: any = {
        nombre: raw.nombre?.trim(),
        categoria_id: raw.categoria_id,
        categoria: catSel?.codigo || undefined,
        ubicacion_id: raw.ubicacion_id || null,
        ubicacion_fisica: ubiSel?.nombre || '',
        factura_compra_ref: raw.factura_compra_ref?.trim() || undefined,
        proveedor_id: this.proveedorSeleccionado()?.id || undefined,
      };

      if (!this.tieneHistoriaEdicion()) {
        payloadPatch.codigo_placa = raw.codigo_placa?.trim();
        payloadPatch.fecha_adquisicion = raw.fecha_adquisicion;
        payloadPatch.fecha_inicio_depreciacion = raw.fecha_inicio_depreciacion;
        payloadPatch.costo_adquisicion = Number(raw.costo_adquisicion);
        payloadPatch.valor_salvamento = Number(raw.valor_salvamento);
        payloadPatch.vida_util_meses = Number(raw.vida_util_meses);
        payloadPatch.cuenta_activo_id = this.cuentaActivo()!.id;
      }
      if (!this.tieneDepreciacionesEdicion()) {
        payloadPatch.cuenta_depreciacion_gasto_id = this.cuentaGastoDep()!.id;
        payloadPatch.cuenta_depreciacion_acumulada_id = this.cuentaAcumDep()!.id;
      }

      this.activosService.actualizarActivo(id, payloadPatch).subscribe({
        next: () => {
          this.notificaciones.success('Activo Fijo actualizado correctamente.');
          this.modalCrearAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error al actualizar', err.error?.message || err.message),
      });
      return;
    }

    this.activosService
      .crearActivo({
        codigo_placa: raw.codigo_placa?.trim(),
        nombre: raw.nombre?.trim(),
        categoria_id: raw.categoria_id,
        categoria: catSel?.codigo || undefined,
        ubicacion_id: raw.ubicacion_id || undefined,
        ubicacion_fisica: ubiSel?.nombre || undefined,
        factura_compra_ref: raw.factura_compra_ref?.trim() || undefined,
        fecha_adquisicion: raw.fecha_adquisicion,
        fecha_inicio_depreciacion: raw.fecha_inicio_depreciacion,
        costo_adquisicion: Number(raw.costo_adquisicion),
        valor_salvamento: Number(raw.valor_salvamento),
        vida_util_meses: Number(raw.vida_util_meses),
        proveedor_id: this.proveedorSeleccionado()?.id || undefined,
        cuenta_activo_id: this.cuentaActivo()!.id,
        cuenta_depreciacion_gasto_id: this.cuentaGastoDep()!.id,
        cuenta_depreciacion_acumulada_id: this.cuentaAcumDep()!.id,
        contabilizar_alta: this.contabilizarAlta(),
        cuenta_contrapartida_alta_id: this.contabilizarAlta()
          ? this.cuentaContrapartidaAlta()?.id
          : undefined,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success(
            this.contabilizarAlta()
              ? 'Activo Fijo registrado y contabilizado (CAU).'
              : 'Activo Fijo registrado (saldo inicial sin comprobante).',
          );
          this.modalCrearAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error al crear activo', err.error?.message || err.message),
      });
  }

  async anularActivo(a: ActivoFijoItem): Promise<void> {
    const motivo = await this.notificaciones.prompt({
      title: `Anular Alta — ${a.codigo_placa}`,
      message: a.asiento_alta_id
        ? 'Se anulará el activo y se generará reversión automática del comprobante de alta (CAU).'
        : 'Se marcará el activo como ANULADO.',
      placeholder: 'Motivo de anulación...',
      confirmText: 'Confirmar Anulación',
      intent: 'danger',
    });
    if (!motivo?.trim()) return;

    this.activosService.anularActivo(a.id, motivo.trim()).subscribe({
      next: () => {
        this.notificaciones.warning(`Activo ${a.codigo_placa} anulado correctamente.`);
        this.cargarActivos();
      },
      error: (err) => this.notificaciones.error('No se pudo anular', err.error?.message || err.message),
    });
  }

  ejecutarDepreciacion(): void {
    this.activosService.ejecutarDepreciacionMensual(this.depAnio, this.depMes, this.depFecha).subscribe({
      next: (res) => {
        this.notificaciones.success(
          `Depreciación contabilizada (${res.asiento?.numero_comprobante}) por $ ${Number(res.total_depreciado).toLocaleString()}`,
        );
        this.modalDepreciarAbierto.set(false);
        this.cargarActivos();
      },
      error: (err) => this.notificaciones.error('Error al depreciar', err.error?.message || err.message),
    });
  }

  reversarDepreciacion(): void {
    this.activosService
      .reversarDepreciacionMensual(this.depAnio, this.depMes, this.depMotivoReversion.trim())
      .subscribe({
        next: (res) => {
          this.notificaciones.warning(res.mensaje || 'Depreciación reversada.');
          this.modalDepreciarAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error al reversar', err.error?.message || err.message),
      });
  }

  private extraerMensajeError(err: any): string {
    const raw = err?.error?.message ?? err?.message ?? 'Error inesperado en la operación.';
    return Array.isArray(raw) ? raw.join(' | ') : String(raw);
  }

  abrirModalDeterioro(a: ActivoFijoItem): void {
    this.activoSeleccionado.set(a);
    this.detFecha = new Date().toISOString().split('T')[0];
    this.detValor = 0;
    this.detObs = '';
    this.detErrorMsg.set(null);

    const aplicarDefaults = (cuentas: CuentaPucLookupItem[]) => {
      const gasto5199 = cuentas.find((c) => c.codigo === '5199') || cuentas.find((c) => c.codigo.startsWith('5199'));
      const acum1599 = cuentas.find((c) => c.codigo === '1599') || cuentas.find((c) => c.codigo.startsWith('1599'));
      this.cuentaGastoDet.set(gasto5199 || null);
      this.cuentaAcumDet.set(acum1599 || null);
    };

    const actuales = this.cuentasPucDisponibles();
    if (!actuales.some((c) => c.codigo.startsWith('1599'))) {
      const empId = this.authService.empresaActiva()?.empresa_id;
      const query = empId ? `?empresa_id=${empId}` : '';
      this.http.get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${query}`).subscribe({
        next: (c) => {
          this.cuentasPucDisponibles.set(c || []);
          aplicarDefaults(c || []);
        },
      });
    } else {
      aplicarDefaults(actuales);
    }

    this.modalDeterioroAbierto.set(true);
  }

  confirmarDeterioro(): void {
    const a = this.activoSeleccionado();
    if (!a || !this.cuentaGastoDet() || !this.cuentaAcumDet()) return;

    const valor = Number(this.detValor);
    const maxPermitido = Number((Number(a.valor_en_libros) - Number(a.valor_salvamento)).toFixed(2));
    if (!valor || valor <= 0) {
      this.detErrorMsg.set('Debe ingresar un valor de deterioro mayor a $0.');
      return;
    }
    if (valor > maxPermitido) {
      this.detErrorMsg.set(
        `El valor ingresado ($${valor.toLocaleString()}) supera el remanente depreciable disponible ($${maxPermitido.toLocaleString()}).`,
      );
      return;
    }

    this.detErrorMsg.set(null);
    this.procesandoAccion.set(true);
    this.activosService
      .registrarDeterioro(a.id, {
        fecha_movimiento: this.detFecha,
        valor_deterioro: valor,
        cuenta_gasto_deterioro_id: this.cuentaGastoDet()!.id,
        cuenta_deterioro_acumulado_id: this.cuentaAcumDet()!.id,
        ...(this.detObs?.trim() ? { observaciones: this.detObs.trim() } : {}),
      })
      .subscribe({
        next: () => {
          this.procesandoAccion.set(false);
          this.notificaciones.success('Deterioro NIC 36 contabilizado.');
          this.modalDeterioroAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => {
          this.procesandoAccion.set(false);
          const msg = this.extraerMensajeError(err);
          this.detErrorMsg.set(msg);
          this.notificaciones.error(msg, 'Error en deterioro');
        },
      });
  }

  abrirModalBaja(a: ActivoFijoItem): void {
    this.activoSeleccionado.set(a);
    this.bajaTipo = 'BAJA_OBSOLESCENCIA';
    this.bajaValorVenta = 0;
    this.bajaObs = '';
    this.compradorSeleccionado.set((a.proveedor as any) || null);
    this.cuentaBancoVenta.set(null);
    const ctas = this.cuentasPucDisponibles();
    this.cuentaUtilidadVenta.set(
      ctas.find((c) => c.codigo === '424540') || ctas.find((c) => c.codigo.startsWith('4245')) || null,
    );
    this.cuentaPerdidaBaja.set(
      ctas.find((c) => c.codigo === '531035') || ctas.find((c) => c.codigo.startsWith('5310')) || null,
    );
    this.modalBajaAbierto.set(true);
  }

  confirmarBaja(): void {
    const a = this.activoSeleccionado();
    if (!a) return;
    this.activosService
      .darDeBajaOEnajenar(a.id, {
        tipo_baja: this.bajaTipo,
        fecha_baja: this.bajaFecha,
        valor_venta: Number(this.bajaValorVenta || 0),
        cuenta_ingreso_venta_o_banco_id: this.cuentaBancoVenta()?.id || undefined,
        cuenta_utilidad_venta_id: this.cuentaUtilidadVenta()?.id || undefined,
        cuenta_perdida_baja_id: this.cuentaPerdidaBaja()?.id || undefined,
        tercero_id: this.compradorSeleccionado()?.id || undefined,
        observaciones: this.bajaObs.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Retiro / enajenación contabilizado.');
          this.modalBajaAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error(this.extraerMensajeError(err), 'Error en retiro'),
      });
  }

  verFichaTecnica(a: ActivoFijoItem): void {
    this.activosService.obtenerDetalle(a.id).subscribe({
      next: (det) => {
        this.fichaDetalle.set(det);
        this.modalFichaAbierto.set(true);
      },
    });
  }

  imprimirFicha(): void {
    imprimirElementoAislado('documento-ficha-activo', 'Ficha Técnica de Activo Fijo');
  }
}
