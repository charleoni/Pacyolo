import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivosFijosService, ActivoFijoItem } from '../../../core/services/activos-fijos.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-activos-fijos-admin',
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
      <!-- ENCABEZADO -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 class="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <span>🏢</span> Activos Fijos & Propiedad, Planta y Equipo (NIC 16)
          </h1>
          <p class="text-sm text-slate-400">
            Control de placas, depreciación mensual automática (5160/5260 vs 1592), deterioro NIC 36 y bajas
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            (click)="modalDepreciarAbierto.set(true)"
            class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
          >
            ⚡ Depreciación Mensual
          </button>
          <button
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
          <span class="text-xs text-slate-400">Total Activos Registrados</span>
          <div class="text-2xl font-black text-white mt-1">{{ activos().length }}</div>
        </div>
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span class="text-xs text-slate-400">Costo Histórico Total</span>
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

      <!-- TABLA DE ACTIVOS FIJOS -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
              <tr>
                <th class="py-3 px-4">Placa</th>
                <th class="py-3 px-4">Activo / Ubicación</th>
                <th class="py-3 px-4">Categoría</th>
                <th class="py-3 px-4 text-right">Costo</th>
                <th class="py-3 px-4 text-right">Dep. Acum.</th>
                <th class="py-3 px-4 text-right">Valor Libros</th>
                <th class="py-3 px-4 text-center">Estado</th>
                <th class="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (a of activos(); track a.id) {
                <tr class="hover:bg-slate-800/30 transition">
                  <td class="py-3 px-4 font-mono font-bold text-indigo-300">{{ a.codigo_placa }}</td>
                  <td class="py-3 px-4">
                    <div class="font-bold text-white">{{ a.nombre }}</div>
                    <div class="text-[11px] text-slate-400">{{ a.ubicacion_fisica || 'Sin ubicación' }}</div>
                  </td>
                  <td class="py-3 px-4">{{ a.categoria }}</td>
                  <td class="py-3 px-4 text-right font-mono">$ {{ Number(a.costo_adquisicion) | number:'1.2-2' }}</td>
                  <td class="py-3 px-4 text-right font-mono text-amber-400">$ {{ Number(a.depreciacion_acumulada) | number:'1.2-2' }}</td>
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
                  <td class="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      (click)="verFichaTecnica(a)"
                      class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      🖨️ Ficha
                    </button>
                    @if (a.estado === 'ACTIVO' || a.estado === 'TOTALMENTE_DEPRECIADO') {
                      <button
                        (click)="abrirModalDeterioro(a)"
                        class="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        📉 Deterioro
                      </button>
                      <button
                        (click)="abrirModalBaja(a)"
                        class="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        🗑️ Baja / Venta
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="py-10 text-center text-slate-500">
                    No hay activos fijos registrados. Haz clic en "+ Nuevo Activo Fijo" para iniciar.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- MODAL 1: CREAR ACTIVO FIJO -->
    @if (modalCrearAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden">
          <div class="p-5 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-lg font-bold text-white">Registrar Activo Fijo (NIC 16)</h3>
            <button (click)="modalCrearAbierto.set(false)" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <form [formGroup]="formActivo" (ngSubmit)="guardarActivo()" class="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Código de Placa *</label>
                <input type="text" formControlName="codigo_placa" placeholder="AF-0001" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div class="md:col-span-2">
                <label class="block text-slate-300 font-semibold mb-1">Nombre del Activo *</label>
                <input type="text" formControlName="nombre" placeholder="Ej: Portátil Dell Latitude" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Categoría *</label>
                <select formControlName="categoria" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="EQUIPO_COMPUTO">Equipo de Cómputo</option>
                  <option value="EQUIPO_OFICINA">Equipo de Oficina</option>
                  <option value="MAQUINARIA_EQUIPO">Maquinaria y Equipo</option>
                  <option value="FLOTA_TRANSPORTE">Flota y Transporte</option>
                  <option value="EDIFICACIONES">Edificaciones</option>
                  <option value="OTROS">Otros Activos</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Ubicación Física</label>
                <input type="text" formControlName="ubicacion_fisica" placeholder="Oficina / Bodega" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Factura Compra Ref.</label>
                <input type="text" formControlName="factura_compra_ref" placeholder="FE-1020" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Adquisición *</label>
                <input type="date" formControlName="fecha_adquisicion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Inicio Deprec. *</label>
                <input type="date" formControlName="fecha_inicio_depreciacion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Costo ($) *</label>
                <input type="number" formControlName="costo_adquisicion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Salvamento ($)</label>
                <input type="number" formControlName="valor_salvamento" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Vida Útil (Meses) *</label>
                <input type="number" formControlName="vida_util_meses" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
              </div>
            </div>

            <!-- Lookup Proveedor -->
            <div>
              <label class="block text-slate-300 font-semibold mb-1">Proveedor (Opcional)</label>
              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                  @if (proveedorSeleccionado()) {
                    [{{ proveedorSeleccionado()!.numero_identificacion }}] {{ proveedorSeleccionado()!.razon_social || proveedorSeleccionado()!.nombre_completo }}
                  } @else {
                    <span class="text-slate-500 italic">Seleccione proveedor...</span>
                  }
                </div>
                <button type="button" (click)="modalTerceroVisible.set(true)" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar Proveedor</button>
              </div>
            </div>

            <!-- Lookups Cuentas PUC (Enterprise Lookup Pattern) -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Cuenta Activo (15XX) *</label>
                <button type="button" (click)="abrirLookupPuc('activo')" class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                  {{ cuentaActivo() ? cuentaActivo()!.codigo + ' - ' + cuentaActivo()!.nombre : '🔍 Seleccionar 15XX' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Gasto Depreciación (5160/5260) *</label>
                <button type="button" (click)="abrirLookupPuc('gasto_dep')" class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                  {{ cuentaGastoDep() ? cuentaGastoDep()!.codigo + ' - ' + cuentaGastoDep()!.nombre : '🔍 Seleccionar 5160' }}
                </button>
              </div>
              <div>
                <label class="block text-slate-300 font-semibold mb-1">Depreciación Acumulada (1592) *</label>
                <button type="button" (click)="abrirLookupPuc('acum_dep')" class="w-full text-left bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate cursor-pointer hover:border-indigo-500">
                  {{ cuentaAcumDep() ? cuentaAcumDep()!.codigo + ' - ' + cuentaAcumDep()!.nombre : '🔍 Seleccionar 1592' }}
                </button>
              </div>
            </div>

            <div class="pt-4 border-t border-slate-800 flex justify-end gap-2">
              <button type="button" (click)="modalCrearAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
              <button
                type="submit"
                [disabled]="formActivo.invalid || !cuentaActivo() || !cuentaGastoDep() || !cuentaAcumDep()"
                class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-bold cursor-pointer"
              >
                Guardar Activo Fijo
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL 2: DEPRECIACIÓN MENSUAL -->
    @if (modalDepreciarAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 space-y-4">
          <h3 class="text-lg font-bold text-white">Ejecutar Depreciación Mensual (NIC 16)</h3>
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
          <div class="text-xs">
            <label class="block text-slate-400 mb-1">Fecha Comprobante AJU</label>
            <input type="date" [(ngModel)]="depFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button (click)="modalDepreciarAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold">Cancelar</button>
            <button (click)="ejecutarDepreciacion()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer">Contabilizar Depreciación</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 3: DETERIORO NIC 36 -->
    @if (modalDeterioroAbierto() && activoSeleccionado()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-xs">
          <h3 class="text-base font-bold text-white">Registrar Deterioro NIC 36 — {{ activoSeleccionado()!.codigo_placa }}</h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Fecha</label>
              <input type="date" [(ngModel)]="detFecha" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor Deterioro ($)</label>
              <input type="number" [(ngModel)]="detValor" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <button type="button" (click)="abrirLookupPuc('gasto_det')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
              {{ cuentaGastoDet() ? cuentaGastoDet()!.codigo : '🔍 Gasto Deterioro (5199)' }}
            </button>
            <button type="button" (click)="abrirLookupPuc('acum_det')" class="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
              {{ cuentaAcumDet() ? cuentaAcumDet()!.codigo : '🔍 Deterioro Acum. (1599)' }}
            </button>
          </div>
          <div class="flex justify-end gap-2">
            <button (click)="modalDeterioroAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="confirmarDeterioro()" [disabled]="!cuentaGastoDet() || !cuentaAcumDet() || detValor <= 0" class="px-5 py-2 bg-amber-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Registrar Deterioro</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 4: BAJA O ENAJENACIÓN -->
    @if (modalBajaAbierto() && activoSeleccionado()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-xs">
          <h3 class="text-base font-bold text-white">Baja o Venta — {{ activoSeleccionado()!.codigo_placa }}</h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Tipo de Retiro</label>
              <select [(ngModel)]="bajaTipo" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                <option value="BAJA_OBSOLESCENCIA">Baja por Obsolescencia</option>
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
                <label class="block text-slate-400 mb-1">Valor de Venta ($)</label>
                <input type="number" [(ngModel)]="bajaValorVenta" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Cuenta Banco / CxC *</label>
                <button type="button" (click)="abrirLookupPuc('banco_venta')" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-left text-slate-200 truncate cursor-pointer">
                  {{ cuentaBancoVenta() ? cuentaBancoVenta()!.codigo : '🔍 Banco / CxC' }}
                </button>
              </div>
            </div>
          }
          <div class="flex justify-end gap-2">
            <button (click)="modalBajaAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="confirmarBaja()" class="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold cursor-pointer">Contabilizar Retiro</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL 5: FICHA TÉCNICA IMPRIMIBLE (PILAR 2) -->
    @if (modalFichaAbierto() && fichaDetalle()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
          <div class="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
            <h3 class="text-sm font-bold text-white">Hoja de Vida de Activo Fijo — {{ fichaDetalle()!.activo.codigo_placa }}</h3>
            <div class="flex gap-2">
              <button (click)="imprimirFicha()" class="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">🖨️ Imprimir Ficha</button>
              <button (click)="modalFichaAbierto.set(false)" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold cursor-pointer">✕ Cerrar</button>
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
                  <span class="text-sm font-black text-indigo-900">FICHA TÉCNICA ACTIVO FIJO</span>
                  <div class="text-xs font-mono font-bold">Placa: {{ fichaDetalle()!.activo.codigo_placa }}</div>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-3 text-xs mb-4 bg-slate-50 p-3 rounded border">
                <div><strong>Nombre:</strong> {{ fichaDetalle()!.activo.nombre }}</div>
                <div><strong>Categoría:</strong> {{ fichaDetalle()!.activo.categoria }}</div>
                <div><strong>Ubicación:</strong> {{ fichaDetalle()!.activo.ubicacion_fisica || 'N/A' }}</div>
                <div><strong>Estado:</strong> {{ fichaDetalle()!.activo.estado }}</div>
                <div><strong>Costo Histórico:</strong> $ {{ Number(fichaDetalle()!.activo.costo_adquisicion) | number:'1.2-2' }}</div>
                <div><strong>Valor en Libros:</strong> $ {{ Number(fichaDetalle()!.activo.valor_en_libros) | number:'1.2-2' }}</div>
              </div>
              <h4 class="text-xs font-bold uppercase mb-2">Historial de Depreciaciones</h4>
              <table class="w-full text-xs border-collapse mb-6">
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
            </div>
          </div>
        </div>
      </div>
    }

    <!-- LOOKUPS -->
    <app-tercero-lookup-modal
      [(visible)]="modalTerceroVisible"
      titulo="Seleccionar Proveedor del Activo"
      [terceros]="tercerosDisponibles()"
      (seleccionado)="onProveedorSeleccionado($event)">
    </app-tercero-lookup-modal>

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      titulo="Seleccionar Cuenta Contable PUC"
      [cuentas]="cuentasPucDisponibles()"
      (cuentaSeleccionada)="onCuentaPucSeleccionada($event)">
    </app-puc-lookup-modal>
  `,
})
export class ActivosFijosAdminComponent implements OnInit {
  private readonly activosService = inject(ActivosFijosService);
  public readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  activos = signal<ActivoFijoItem[]>([]);
  tercerosDisponibles = signal<TerceroItem[]>([]);
  cuentasPucDisponibles = signal<CuentaPucLookupItem[]>([]);

  totalCosto = computed(() =>
    this.activos().reduce((acc, a) => acc + Number(a.costo_adquisicion || 0), 0),
  );
  totalDepreciado = computed(() =>
    this.activos().reduce(
      (acc, a) => acc + Number(a.depreciacion_acumulada || 0) + Number(a.deterioro_acumulado || 0),
      0,
    ),
  );
  totalValorLibros = computed(() =>
    this.activos().reduce((acc, a) => acc + Number(a.valor_en_libros || 0), 0),
  );

  modalCrearAbierto = signal(false);
  modalDepreciarAbierto = signal(false);
  modalDeterioroAbierto = signal(false);
  modalBajaAbierto = signal(false);
  modalFichaAbierto = signal(false);

  modalTerceroVisible = signal(false);
  modalPucVisible = signal(false);
  pucTarget = signal<'activo' | 'gasto_dep' | 'acum_dep' | 'gasto_det' | 'acum_det' | 'banco_venta'>('activo');

  proveedorSeleccionado = signal<TerceroItem | null>(null);
  cuentaActivo = signal<CuentaPucLookupItem | null>(null);
  cuentaGastoDep = signal<CuentaPucLookupItem | null>(null);
  cuentaAcumDep = signal<CuentaPucLookupItem | null>(null);
  cuentaGastoDet = signal<CuentaPucLookupItem | null>(null);
  cuentaAcumDet = signal<CuentaPucLookupItem | null>(null);
  cuentaBancoVenta = signal<CuentaPucLookupItem | null>(null);

  activoSeleccionado = signal<ActivoFijoItem | null>(null);
  fichaDetalle = signal<any | null>(null);

  depAnio = new Date().getFullYear();
  depMes = new Date().getMonth() + 1;
  depFecha = new Date().toISOString().split('T')[0];

  detFecha = new Date().toISOString().split('T')[0];
  detValor = 0;

  bajaTipo: 'BAJA_OBSOLESCENCIA' | 'ENAJENACION_VENTA' = 'BAJA_OBSOLESCENCIA';
  bajaFecha = new Date().toISOString().split('T')[0];
  bajaValorVenta = 0;

  formActivo: FormGroup;

  constructor() {
    const hoy = new Date().toISOString().split('T')[0];
    this.formActivo = this.fb.group({
      codigo_placa: ['', Validators.required],
      nombre: ['', Validators.required],
      categoria: ['EQUIPO_COMPUTO', Validators.required],
      ubicacion_fisica: [''],
      factura_compra_ref: [''],
      fecha_adquisicion: [hoy, Validators.required],
      fecha_inicio_depreciacion: [hoy, Validators.required],
      costo_adquisicion: [0, [Validators.required, Validators.min(1)]],
      valor_salvamento: [0, [Validators.required, Validators.min(0)]],
      vida_util_meses: [60, [Validators.required, Validators.min(1)]],
    });
  }

  ngOnInit(): void {
    this.cargarActivos();
    this.cargarCatalogos();
  }

  cargarActivos(): void {
    this.activosService.listarActivos().subscribe({
      next: (data) => this.activos.set(data || []),
    });
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    const query = empId ? `?empresa_id=${empId}` : '';
    this.http.get<TerceroItem[]>(`http://localhost:3000/api/v1/terceros${query}`).subscribe({
      next: (t) => this.tercerosDisponibles.set(t || []),
    });
    this.http.get<CuentaPucLookupItem[]>(`http://localhost:3000/api/v1/puc/auxiliares${query}`).subscribe({
      next: (c) => this.cuentasPucDisponibles.set(c || []),
    });
  }

  abrirModalCrear(): void {
    this.modalCrearAbierto.set(true);
  }

  abrirLookupPuc(target: 'activo' | 'gasto_dep' | 'acum_dep' | 'gasto_det' | 'acum_det' | 'banco_venta'): void {
    this.pucTarget.set(target);
    this.modalPucVisible.set(true);
  }

  onProveedorSeleccionado(t: TerceroItem): void {
    this.proveedorSeleccionado.set(t);
    this.modalTerceroVisible.set(false);
  }

  onCuentaPucSeleccionada(c: CuentaPucLookupItem): void {
    const target = this.pucTarget();
    if (target === 'activo') this.cuentaActivo.set(c);
    else if (target === 'gasto_dep') this.cuentaGastoDep.set(c);
    else if (target === 'acum_dep') this.cuentaAcumDep.set(c);
    else if (target === 'gasto_det') this.cuentaGastoDet.set(c);
    else if (target === 'acum_det') this.cuentaAcumDet.set(c);
    else if (target === 'banco_venta') this.cuentaBancoVenta.set(c);
    this.modalPucVisible.set(false);
  }

  guardarActivo(): void {
    if (this.formActivo.invalid || !this.cuentaActivo() || !this.cuentaGastoDep() || !this.cuentaAcumDep()) return;
    const val = this.formActivo.value;
    this.activosService
      .crearActivo({
        ...val,
        proveedor_id: this.proveedorSeleccionado()?.id,
        cuenta_activo_id: this.cuentaActivo()!.id,
        cuenta_depreciacion_gasto_id: this.cuentaGastoDep()!.id,
        cuenta_depreciacion_acumulada_id: this.cuentaAcumDep()!.id,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Activo Fijo registrado con éxito.');
          this.modalCrearAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error al crear activo', err.error?.message || err.message),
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

  abrirModalDeterioro(a: ActivoFijoItem): void {
    this.activoSeleccionado.set(a);
    this.detValor = 0;
    this.modalDeterioroAbierto.set(true);
  }

  confirmarDeterioro(): void {
    const a = this.activoSeleccionado();
    if (!a || !this.cuentaGastoDet() || !this.cuentaAcumDet()) return;
    this.activosService
      .registrarDeterioro(a.id, {
        fecha_movimiento: this.detFecha,
        valor_deterioro: this.detValor,
        cuenta_gasto_deterioro_id: this.cuentaGastoDet()!.id,
        cuenta_deterioro_acumulado_id: this.cuentaAcumDet()!.id,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Deterioro NIC 36 contabilizado.');
          this.modalDeterioroAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error en deterioro', err.error?.message || err.message),
      });
  }

  abrirModalBaja(a: ActivoFijoItem): void {
    this.activoSeleccionado.set(a);
    this.bajaValorVenta = 0;
    this.modalBajaAbierto.set(true);
  }

  confirmarBaja(): void {
    const a = this.activoSeleccionado();
    if (!a) return;
    this.activosService
      .darDeBajaOEnajenar(a.id, {
        tipo_baja: this.bajaTipo,
        fecha_baja: this.bajaFecha,
        valor_venta: this.bajaValorVenta,
        cuenta_ingreso_venta_o_banco_id: this.cuentaBancoVenta()?.id,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Retiro / enajenación contabilizado.');
          this.modalBajaAbierto.set(false);
          this.cargarActivos();
        },
        error: (err) => this.notificaciones.error('Error en retiro', err.error?.message || err.message),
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
