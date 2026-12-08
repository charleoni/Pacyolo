import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  ParametrosService,
  ParametroItem,
  DepartamentoItem,
  MunicipioItem,
} from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { NominaParametrosCatalogoComponent } from './nomina-parametros-catalogo.component';
import { ImpuestosReglasCatalogoComponent } from './impuestos-reglas-catalogo.component';
import { PasivosParametrosCatalogoComponent } from './pasivos-parametros-catalogo.component';

export type CatalogoTipo =
  | 'tipos-identificacion'
  | 'tipos-persona'
  | 'regimenes-fiscales'
  | 'clasificaciones-tercero'
  | 'tipos-comprobante'
  | 'metodos-pago'
  | 'departamentos-dane'
  | 'municipios-dane'
  | 'unidades-medida'
  | 'categorias-articulos'
  | 'bodegas'
  | 'tipos-movimiento'
  | 'categorias-activos'
  | 'ubicaciones-activos'
  | 'conceptos-nomina'
  | 'tipos-contrato-nomina'
  | 'reglas-impuestos'
  | 'tipos-pasivo-obligacion'
  | 'reglas-aprobacion-compra'
  | 'centros-costo';

export interface CatalogoConfig {
  id: CatalogoTipo;
  grupoId: 'terceros' | 'contabilidad' | 'geografia' | 'inventarios' | 'activos-fijos' | 'nomina' | 'tributario' | 'pasivos';
  nombre: string;
  descripcion: string;
  icono: string;
  esGeografico?: boolean;
}

export interface GrupoConfig {
  id: 'terceros' | 'contabilidad' | 'geografia' | 'inventarios' | 'activos-fijos' | 'nomina' | 'tributario' | 'pasivos';
  nombre: string;
  icono: string;
  descripcion: string;
}

@Component({
  selector: 'app-tablas-maestras',
  standalone: true,
  imports: [CommonModule, FormsModule, NominaParametrosCatalogoComponent, ImpuestosReglasCatalogoComponent, PasivosParametrosCatalogoComponent],
  template: `
    <div class="space-y-6">
      <!-- Encabezado Principal del Módulo de Parámetros -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 class="text-2xl font-black text-white tracking-tight flex items-center gap-3">
            <span class="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-xl">
              ⚙️
            </span>
            Parámetros del Sistema
          </h2>
          <p class="text-xs text-slate-400 mt-1">
            Arquitectura Maestro-Detalle: configuración modular clasificada por dominios sin datos quemados
          </p>
        </div>

        <div class="flex items-center gap-2">
          <span class="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 font-medium flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            {{ catalogos.length }} Catálogos Operativos
          </span>
        </div>
      </div>

      <!-- Layout Maestro-Detalle (2 Columnas) -->
      <div class="flex flex-col lg:flex-row gap-6 items-start">
        <!-- COLUMNA IZQUIERDA: Sidebar de Navegación Vertical con Buscador -->
        <aside class="w-full lg:w-80 shrink-0 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-4">
          <!-- Buscador Rápido de Catálogos -->
          <div>
            <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Explorador de Parámetros
            </label>
            <div class="relative">
              <input
                type="text"
                [(ngModel)]="busquedaCatalogo"
                placeholder="Buscar parámetro (ej: iva, dian)..."
                class="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
              />
              <svg class="w-4 h-4 text-slate-500 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>

          <!-- Grupos y Sub-Opciones Verticales -->
          <div class="space-y-4 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
            @for (grupo of grupos; track grupo.id) {
              @if (catalogosFiltradosPorGrupo(grupo.id).length > 0) {
                <div class="space-y-1.5">
                  <div class="flex items-center gap-2 px-2 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <span>{{ grupo.icono }}</span>
                    <span>{{ grupo.nombre }}</span>
                  </div>

                  <div class="space-y-1">
                    @for (cat of catalogosFiltradosPorGrupo(grupo.id); track cat.id) {
                      <button
                        type="button"
                        (click)="seleccionarCatalogo(cat.id)"
                        [class]="catalogoActivo === cat.id ? 'bg-indigo-600/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'"
                        class="w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition cursor-pointer group"
                      >
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="text-sm shrink-0">{{ cat.icono }}</span>
                          <span class="truncate">{{ cat.nombre }}</span>
                        </div>
                        <span
                          [class]="catalogoActivo === cat.id ? 'text-indigo-400' : 'text-slate-600 group-hover:text-slate-400'"
                          class="text-xs shrink-0"
                        >
                          →
                        </span>
                      </button>
                    }
                  </div>
                </div>
              }
            }

            @if (catalogosFiltrados().length === 0) {
              <div class="p-6 text-center text-xs text-slate-500">
                No se encontraron parámetros que coincidan con "{{ busquedaCatalogo }}".
              </div>
            }
          </div>
        </aside>

        <!-- COLUMNA DERECHA: Espacio de Trabajo del Catálogo Seleccionado -->
        @if (catalogoActivo === 'conceptos-nomina' || catalogoActivo === 'tipos-contrato-nomina') {
          <app-nomina-parametros-catalogo
            class="flex-1 min-w-0"
            [catalogo]="catalogoActivo"
          />
        } @else if (catalogoActivo === 'reglas-impuestos') {
          <app-impuestos-reglas-catalogo
            class="flex-1 min-w-0"
          />
        } @else if (catalogoActivo === 'tipos-pasivo-obligacion' || catalogoActivo === 'reglas-aprobacion-compra') {
          <app-pasivos-parametros-catalogo
            class="flex-1 min-w-0"
            [catalogo]="catalogoActivo"
          />
        } @else {
        <main class="flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <!-- Encabezado del Catálogo Activo y Botones de Acción -->
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <div class="flex items-center gap-2 text-[11px] text-slate-400 uppercase font-mono tracking-wider mb-1">
                <span>{{ grupoActivo()?.icono }} {{ grupoActivo()?.nombre }}</span>
                <span>/</span>
                <span class="text-indigo-400 font-semibold">{{ configActiva()?.nombre }}</span>
              </div>
              <h3 class="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <span>{{ configActiva()?.icono }}</span>
                <span>{{ configActiva()?.nombre }}</span>
              </h3>
              <p class="text-xs text-slate-400 mt-0.5">
                {{ configActiva()?.descripcion }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                (click)="sembrarDefaults()"
                class="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
                title="Sincronizar semillas oficiales en base de datos"
              >
                🌱 Semillas
              </button>

              <button
                type="button"
                (click)="imprimirCatalogo()"
                class="px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition flex items-center gap-1.5"
                title="Imprimir catálogo para soporte o auditoría"
              >
                <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                    d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                Imprimir
              </button>

              @if (!configActiva()?.esGeografico) {
                <button
                  type="button"
                  (click)="abrirModalNuevo()"
                  class="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-900/30 transition cursor-pointer"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                  </svg>
                  + Nuevo Registro
                </button>
              }
            </div>
          </div>

          <!-- Barra de Filtro en Tabla Activa -->
          <div class="flex items-center justify-between gap-4">
            <div class="relative max-w-sm w-full">
              <input
                type="text"
                [(ngModel)]="filtroTabla"
                placeholder="Filtrar en esta tabla..."
                class="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
              />
              <svg class="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <span class="text-xs text-slate-500 font-mono">
              Registros: {{ totalRegistrosActivos() }}
            </span>
          </div>

          <!-- Tabla de Datos: Catálogos Estándar Dinámicos -->
          @if (!configActiva()?.esGeografico) {
            <div id="seccion-a-imprimir" class="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden shadow-inner">
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
                    <tr>
                      <th class="py-3 px-4">Código</th>
                      <th class="py-3 px-4">Nombre / Denominación</th>
                      <th class="py-3 px-4">Parámetros DIAN / NIIF</th>
                      <th class="py-3 px-4 text-center">Ámbito</th>
                      <th class="py-3 px-4 text-center">Estado</th>
                      <th class="py-3 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (item of itemsFiltrados(); track item.id) {
                      <tr class="hover:bg-slate-800/30 transition">
                        <td class="py-3 px-4 font-mono font-bold text-white">{{ item.codigo }}</td>
                        <td class="py-3 px-4 font-medium text-slate-200">{{ item.nombre }}</td>
                        <td class="py-3 px-4 text-slate-400 text-[11px]">
                          <span *ngIf="item.codigo_dian" class="inline-block mr-2 font-mono">
                            DIAN/ISO: <b class="text-indigo-400">{{ item.codigo_dian }}</b>
                          </span>
                          <span *ngIf="item.aplica_digito_verificacion" class="text-emerald-400 font-semibold mr-2">
                            ✓ Aplica DV
                          </span>
                          <span *ngIf="item.prefijo" class="font-mono text-slate-300 mr-2">
                            Prefijo: [{{ item.prefijo }}]
                          </span>
                          <span *ngIf="item.codigo_responsabilidad_dian" class="font-mono text-amber-400 mr-2">
                            Resp: {{ item.codigo_responsabilidad_dian }}
                          </span>
                          <span *ngIf="item.exige_referencia" class="text-cyan-400 font-medium mr-2">
                            Exige Ref
                          </span>
                          <span *ngIf="item.cuenta_inventario" class="font-mono text-indigo-300 mr-2">
                            Inv: <b>{{ item.cuenta_inventario }}</b>
                          </span>
                          <span *ngIf="item.cuenta_costo_venta" class="font-mono text-amber-300 mr-2">
                            Costo: <b>{{ item.cuenta_costo_venta }}</b>
                          </span>
                          <span *ngIf="item.cuenta_gasto" class="font-mono text-rose-300 mr-2">
                            Gasto: <b>{{ item.cuenta_gasto }}</b>
                          </span>
                          <span *ngIf="item.responsable" class="text-slate-300 mr-2">
                            Resp: <b>{{ item.responsable }}</b>
                          </span>
                          <span *ngIf="item.direccion" class="text-slate-400 text-[10px] mr-2">
                            📍 {{ item.direccion }}
                          </span>
                          <span *ngIf="item.naturaleza" class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase" [class]="item.naturaleza === 'ENTRADA' ? 'bg-emerald-500/20 text-emerald-300' : (item.naturaleza === 'SALIDA' ? 'bg-rose-500/20 text-rose-300' : 'bg-cyan-500/20 text-cyan-300')">
                            {{ item.naturaleza }}
                          </span>
                          <span *ngIf="item.vida_util_sugerida_meses" class="font-mono text-indigo-300 mr-2">
                            Vida útil sugerida: <b>{{ item.vida_util_sugerida_meses }} meses</b>
                          </span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <span
                            [class]="item.es_sistema ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'"
                            class="px-2 py-0.5 rounded text-[10px] font-semibold border"
                          >
                            {{ item.es_sistema ? 'Oficial DIAN' : 'Personalizado' }}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <div class="flex flex-col items-center gap-1">
                            <span
                              [class]="item.activo ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'"
                              class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border"
                            >
                              {{ item.activo ? 'Activo' : 'Inactivo' }}
                            </span>
                            @if (item.en_uso) {
                              <span class="text-[9px] font-mono text-amber-400/90 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.2 rounded" title="En uso por {{ item.conteo_usos }} registro(s)">
                                {{ item.conteo_usos }} en uso
                              </span>
                            }
                          </div>
                        </td>
                        <td class="py-3 px-4 text-right">
                          <div class="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              (click)="abrirModalEditar(item)"
                              class="px-2.5 py-1 text-xs rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-white transition cursor-pointer inline-flex items-center gap-1"
                              title="Editar atributos del parámetro"
                            >
                              <span>✏️</span>
                              <span>Editar</span>
                            </button>

                            @if (item.activo) {
                              <button
                                type="button"
                                (click)="alternarEstado(item)"
                                [disabled]="item.en_uso"
                                [title]="item.en_uso ? 'Asociado a ' + item.conteo_usos + ' registro(s) en el sistema. No se puede anular/inactivar.' : 'Anular / Inactivar parámetro'"
                                class="px-2.5 py-1 text-xs rounded-lg border transition inline-flex items-center gap-1"
                                [class]="item.en_uso 
                                  ? 'opacity-50 cursor-not-allowed bg-slate-800 text-slate-400 border-slate-700 select-none' 
                                  : 'text-amber-400 hover:bg-amber-950/40 border-amber-800/40 cursor-pointer'"
                              >
                                @if (item.en_uso) {
                                  <span class="text-[10px]">🔒</span>
                                  <span>Bloqueado</span>
                                } @else {
                                  <span>Anular</span>
                                }
                              </button>
                            } @else {
                              <button
                                type="button"
                                (click)="alternarEstado(item)"
                                class="px-2.5 py-1 text-xs rounded-lg border transition text-emerald-400 hover:bg-emerald-950/40 border-emerald-800/40 cursor-pointer inline-flex items-center gap-1"
                                title="Reactivar parámetro para nuevas operaciones"
                              >
                                <span>Reactivar</span>
                              </button>
                            }

                            @if (!item.es_sistema) {
                              <button
                                type="button"
                                (click)="eliminarItem(item)"
                                [disabled]="item.en_uso"
                                [title]="item.en_uso ? 'Asociado a ' + item.conteo_usos + ' registro(s). No se puede eliminar.' : 'Eliminar registro personalizado'"
                                class="px-2 py-1 text-xs rounded-lg border transition inline-flex items-center gap-1"
                                [class]="item.en_uso
                                  ? 'opacity-40 cursor-not-allowed bg-slate-800 text-slate-500 border-slate-700 select-none'
                                  : 'text-rose-400 hover:bg-rose-950/40 border-rose-800/40 cursor-pointer'"
                              >
                                <span>🗑️</span>
                              </button>
                            }
                          </div>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="py-12 text-center text-slate-500 text-xs">
                          No se encontraron registros en este catálogo.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <!-- Tabla de Datos: Geografía Departamentos DANE -->
          @if (catalogoActivo === 'departamentos-dane') {
            <div class="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden shadow-inner">
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
                    <tr>
                      <th class="py-3 px-4">Código DANE</th>
                      <th class="py-3 px-4">Departamento</th>
                      <th class="py-3 px-4">País</th>
                      <th class="py-3 px-4 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (dep of departamentosFiltrados(); track dep.id) {
                      <tr class="hover:bg-slate-800/30 transition">
                        <td class="py-3 px-4 font-mono font-bold text-indigo-400">{{ dep.codigo }}</td>
                        <td class="py-3 px-4 font-medium text-white">{{ dep.nombre }}</td>
                        <td class="py-3 px-4 font-mono text-slate-400">{{ dep.pais_codigo }}</td>
                        <td class="py-3 px-4 text-center">
                          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Oficial DANE
                          </span>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="4" class="py-12 text-center text-slate-500 text-xs">
                          No se encontraron departamentos.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <!-- Tabla de Datos: Geografía Municipios Divipola DANE -->
          @if (catalogoActivo === 'municipios-dane') {
            <div class="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden shadow-inner">
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-300">
                  <thead class="bg-slate-950 text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
                    <tr>
                      <th class="py-3 px-4">Código DANE (5 Dígitos)</th>
                      <th class="py-3 px-4">Municipio / Ciudad</th>
                      <th class="py-3 px-4">Departamento</th>
                      <th class="py-3 px-4 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60">
                    @for (mun of municipiosFiltrados(); track mun.id) {
                      <tr class="hover:bg-slate-800/30 transition">
                        <td class="py-3 px-4 font-mono font-bold text-emerald-400">{{ mun.codigo }}</td>
                        <td class="py-3 px-4 font-medium text-white">{{ mun.nombre }}</td>
                        <td class="py-3 px-4 text-slate-300">{{ mun.departamento_nombre }} ({{ mun.departamento_codigo }})</td>
                        <td class="py-3 px-4 text-center">
                          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                            Divipola DANE
                          </span>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="4" class="py-12 text-center text-slate-500 text-xs">
                          No se encontraron municipios.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </main>
        }
      </div>

      <!-- Modal de Creación de Parámetro -->
      <div *ngIf="mostrarModal()" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span class="text-emerald-400">{{ esEdicion() ? '✏️' : '✨' }}</span>
              {{ esEdicion() ? 'Editar Registro en ' + configActiva()?.nombre : 'Crear Nuevo Registro en ' + configActiva()?.nombre }}
            </h3>
            <button (click)="mostrarModal.set(false)" class="text-slate-400 hover:text-slate-200 text-2xl font-bold cursor-pointer">&times;</button>
          </div>

          <div *ngIf="errorMsg()" class="p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-xs text-rose-300">
            {{ errorMsg() }}
          </div>

          <div class="space-y-3 text-xs">
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block font-semibold text-slate-300">Código Único (Mnemónico) *</label>
                @if (esEdicion() && (nuevoRegistro.en_uso || nuevoRegistro.es_sistema)) {
                  <span class="text-[10px] text-amber-400 font-mono">
                    {{ nuevoRegistro.en_uso ? '🔒 Asociado (' + nuevoRegistro.conteo_usos + ' usos)' : '🔒 Código de sistema' }}
                  </span>
                }
              </div>
              <input
                type="text"
                [(ngModel)]="nuevoRegistro.codigo"
                [disabled]="esEdicion() && (nuevoRegistro.en_uso || nuevoRegistro.es_sistema)"
                [class]="esEdicion() && (nuevoRegistro.en_uso || nuevoRegistro.es_sistema) ? 'opacity-50 cursor-not-allowed bg-slate-900 border-slate-800 select-none' : 'bg-slate-950 focus:border-indigo-500'"
                placeholder="Ej: PPT o CHEQUE_GERENCIA"
                class="w-full border border-slate-800 rounded-xl px-3 py-2 text-white font-mono uppercase focus:outline-none"
              />
            </div>

            <div>
              <label class="block font-semibold text-slate-300 mb-1">Nombre / Denominación *</label>
              <input
                type="text"
                [(ngModel)]="nuevoRegistro.nombre"
                placeholder="Ej: Permiso por Protección Temporal"
                class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <!-- Campos específicos según el catálogo -->
            <div *ngIf="catalogoActivo === 'tipos-identificacion'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Código Estándar DIAN</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.codigo_dian"
                  placeholder="Ej: 47"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <label class="flex items-center gap-2 cursor-pointer text-slate-300 pt-1">
                <input type="checkbox" [(ngModel)]="nuevoRegistro.aplica_digito_verificacion" class="rounded text-indigo-600" />
                <span>¿Aplica Dígito de Verificación (Algoritmo Módulo 11)?</span>
              </label>
            </div>

            <div *ngIf="catalogoActivo === 'tipos-comprobante'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Prefijo Oficial</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.prefijo"
                  placeholder="Ej: NC-"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div *ngIf="catalogoActivo === 'regimenes-fiscales'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Código Responsabilidad DIAN</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.codigo_responsabilidad_dian"
                  placeholder="Ej: O-47"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div *ngIf="catalogoActivo === 'metodos-pago'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Código DIAN de Medio de Pago</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.codigo_dian"
                  placeholder="Ej: 47"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <label class="flex items-center gap-2 cursor-pointer text-slate-300 pt-1">
                <input type="checkbox" [(ngModel)]="nuevoRegistro.exige_referencia" class="rounded text-indigo-600" />
                <span>¿Exige número de comprobante o referencia bancaria?</span>
              </label>
            </div>

            <!-- Campos específicos: Centros de Costos -->
            <div *ngIf="catalogoActivo === 'centros-costo'" class="space-y-3">
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block font-semibold text-slate-300 mb-1">Tipo de Centro</label>
                  <select
                    [(ngModel)]="nuevoRegistro.tipo"
                    class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ADMINISTRATIVO">ADMINISTRATIVO</option>
                    <option value="VENTAS">VENTAS</option>
                    <option value="OPERATIVO">OPERATIVO</option>
                    <option value="SUCURSAL">SUCURSAL</option>
                    <option value="PROYECTO">PROYECTO</option>
                  </select>
                </div>
                <div>
                  <label class="block font-semibold text-slate-300 mb-1">Presupuesto Mensual ($)</label>
                  <input
                    type="number"
                    min="0"
                    [(ngModel)]="nuevoRegistro.presupuesto_mensual"
                    placeholder="0"
                    class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Responsable del Centro de Costos</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.responsable"
                  placeholder="Ej: Jefe de Punto de Venta / Gerente Operativo"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Campos específicos: Unidades de Medida -->
            <div *ngIf="catalogoActivo === 'unidades-medida'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Código Oficial DIAN / ISO</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.codigo_dian"
                  placeholder="Ej: 94 para unidad, KGM para kilogramo"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Campos específicos: Categorías de Artículos -->
            <div *ngIf="catalogoActivo === 'categorias-articulos'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Cuenta Contable Inventario (Activo 14)</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.cuenta_inventario"
                  placeholder="Ej: 143505 (Mercancías no fabricadas)"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Cuenta Costo de Venta (Costo 61/71)</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.cuenta_costo_venta"
                  placeholder="Ej: 613505 (Comercio)"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Cuenta de Gasto (Gasto 51/52)</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.cuenta_gasto"
                  placeholder="Ej: 513505 (Servicios) o 519530 (Papelería)"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Campos específicos: Bodegas o Ubicaciones Físicas de Activos -->
            <div *ngIf="catalogoActivo === 'bodegas' || catalogoActivo === 'ubicaciones-activos'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Responsable / Encargado</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.responsable"
                  placeholder="Ej: Carlos Pérez (Jefe de Área)"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Ubicación / Dirección Física</label>
                <input
                  type="text"
                  [(ngModel)]="nuevoRegistro.direccion"
                  placeholder="Ej: Sede Principal — Piso 2 Oficina TI"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Campos específicos: Categorías de Activos Fijos -->
            <div *ngIf="catalogoActivo === 'categorias-activos'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Vida Útil Sugerida NIIF (Meses)</label>
                <input
                  type="number"
                  min="1"
                  [(ngModel)]="nuevoRegistro.vida_util_sugerida_meses"
                  placeholder="Ej: 60 (5 años)"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <!-- Campos específicos: Tipos de Movimiento -->
            <div *ngIf="catalogoActivo === 'tipos-movimiento'" class="space-y-3">
              <div>
                <label class="block font-semibold text-slate-300 mb-1">Naturaleza del Movimiento</label>
                <select
                  [(ngModel)]="nuevoRegistro.naturaleza"
                  class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="ENTRADA">📥 ENTRADA (Suma inventario)</option>
                  <option value="SALIDA">📤 SALIDA (Resta inventario)</option>
                  <option value="TRASLADO">🔄 TRASLADO (Entre bodegas)</option>
                </select>
              </div>
              <label class="flex items-center gap-2 cursor-pointer text-slate-300 pt-1">
                <input type="checkbox" [(ngModel)]="nuevoRegistro.afecta_costo_promedio" class="rounded text-indigo-600" />
                <span>¿Afecta / recalcula el costo promedio ponderado?</span>
              </label>
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              (click)="mostrarModal.set(false)"
              class="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              (click)="guardarNuevo()"
              [disabled]="guardando() || !puedeGuardar()"
              class="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl shadow transition cursor-pointer"
            >
              {{ guardando() ? 'Guardando...' : (esEdicion() ? 'Actualizar Parámetro' : 'Guardar Parámetro') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class TablasMaestrasComponent implements OnInit {
  catalogoActivo: CatalogoTipo = 'tipos-identificacion';
  busquedaCatalogo: string = '';
  filtroTabla: string = '';

  items = signal<ParametroItem[]>([]);
  departamentos = signal<DepartamentoItem[]>([]);
  municipios = signal<MunicipioItem[]>([]);

  mostrarModal = signal<boolean>(false);
  esEdicion = signal<boolean>(false);
  idEditando = signal<string | null>(null);
  guardando = signal<boolean>(false);
  errorMsg = signal<string | null>(null);

  grupos: GrupoConfig[] = [
    {
      id: 'terceros',
      nombre: 'Terceros & Facturación DIAN',
      icono: '📇',
      descripcion: 'Parámetros para identificación de personas, regímenes y clasificaciones fiscales',
    },
    {
      id: 'contabilidad',
      nombre: 'Contabilidad & Tesorería',
      icono: '📊',
      descripcion: 'Tipología de comprobantes contables y medios de pago',
    },
    {
      id: 'geografia',
      nombre: 'División Política DANE',
      icono: '🗺️',
      descripcion: 'Códigos oficiales DANE para localización de terceros y retenciones',
    },
    {
      id: 'inventarios',
      nombre: 'Inventarios & Abastecimiento',
      icono: '📦',
      descripcion: 'Unidades de medida, bodegas, categorías de producto y tipos de movimientos',
    },
    {
      id: 'activos-fijos',
      nombre: 'Activos Fijos (NIC 16)',
      icono: '🏢',
      descripcion: 'Categorías contables/NIIF de PPE y ubicaciones físicas de custodia',
    },
    {
      id: 'nomina',
      nombre: 'Nómina Electrónica & Laboral',
      icono: '🧾',
      descripcion: 'Conceptos de devengos/deducciones y reglas por tipo de contrato sin datos quemados',
    },
    {
      id: 'tributario',
      nombre: 'Global: UVT & Reglas Tributarias',
      icono: '⚖️',
      descripcion: 'Parámetro global UVT anual (transversal a Nómina, Compras, CxP, Ventas e Impuestos) y tarifas DIAN',
    },
    {
      id: 'pasivos',
      nombre: 'Abastecimiento, Pagos & Pasivos',
      icono: '🏛️',
      descripcion: 'Tipos de pasivo, Documento Soporte DIAN y reglas de aprobación sin datos quemados',
    },
  ];

  catalogos: CatalogoConfig[] = [
    {
      id: 'tipos-identificacion',
      grupoId: 'terceros',
      nombre: 'Tipos de Identificación',
      descripcion: 'Catálogo de documentos de identidad oficiales DIAN (CC, NIT, Pasaporte, etc.)',
      icono: '🪪',
    },
    {
      id: 'tipos-persona',
      grupoId: 'terceros',
      nombre: 'Tipos de Persona',
      descripcion: 'Clasificación jurídica (Persona Natural, Persona Jurídica)',
      icono: '👤',
    },
    {
      id: 'regimenes-fiscales',
      grupoId: 'terceros',
      nombre: 'Regímenes Fiscales / IVA',
      descripcion: 'Responsabilidades tributarias frente al IVA y régimen simple',
      icono: '⚖️',
    },
    {
      id: 'clasificaciones-tercero',
      grupoId: 'terceros',
      nombre: 'Clasificaciones de Terceros',
      descripcion: 'Roles de negocio: Clientes, Proveedores, Empleados, Socios',
      icono: '🏷️',
    },
    {
      id: 'tipos-comprobante',
      grupoId: 'contabilidad',
      nombre: 'Tipos de Comprobantes',
      descripcion: 'Comprobantes de contabilidad: Ingreso, Egreso, Factura, Nota Contable',
      icono: '🧾',
    },
    {
      id: 'metodos-pago',
      grupoId: 'contabilidad',
      nombre: 'Métodos de Pago',
      descripcion: 'Medios de recaudo y desembolso DIAN: Efectivo, Transferencia, Tarjeta',
      icono: '💳',
    },
    {
      id: 'centros-costo',
      grupoId: 'contabilidad',
      nombre: 'Centros de Costos',
      descripcion: 'Sucursales, líneas de negocio o departamentos para PyG por Centro de Costos',
      icono: '🎯',
    },
    {
      id: 'departamentos-dane',
      grupoId: 'geografia',
      nombre: 'Departamentos DANE',
      descripcion: '32 Departamentos oficiales de la República de Colombia y Distrito Capital',
      icono: '🗺️',
      esGeografico: true,
    },
    {
      id: 'municipios-dane',
      grupoId: 'geografia',
      nombre: 'Municipios Divipola DANE',
      descripcion: 'Municipios y ciudades oficiales con código Divipola de 5 dígitos para ReteICA',
      icono: '📍',
      esGeografico: true,
    },
    {
      id: 'unidades-medida',
      grupoId: 'inventarios',
      nombre: 'Unidades de Medida',
      descripcion: 'Unidades de medida oficiales DIAN/ISO (UND, KGM, MTR, GLI, CJ, PAQ)',
      icono: '📏',
    },
    {
      id: 'categorias-articulos',
      grupoId: 'inventarios',
      nombre: 'Categorías de Artículos',
      descripcion: 'Familias de productos con cuentas contables NIIF (Inventario 14, Costo 61, Gasto 51)',
      icono: '🏷️',
    },
    {
      id: 'bodegas',
      grupoId: 'inventarios',
      nombre: 'Bodegas de Almacenamiento',
      descripcion: 'Ubicaciones físicas y centros de acopio (Principal, Tienda POS, Averías)',
      icono: '🏢',
    },
    {
      id: 'tipos-movimiento',
      grupoId: 'inventarios',
      nombre: 'Tipos de Movimientos',
      descripcion: 'Clasificación de movimientos de almacén (Entrada Compra, Ajustes, Mermas, Traslados)',
      icono: '🔄',
    },
    {
      id: 'categorias-activos',
      grupoId: 'activos-fijos',
      nombre: 'Categorías de Activos Fijos',
      descripcion: 'Clasificación NIIF de Propiedad, Planta y Equipo con vida útil sugerida',
      icono: '🏷️',
    },
    {
      id: 'ubicaciones-activos',
      grupoId: 'activos-fijos',
      nombre: 'Ubicaciones Físicas (Activos)',
      descripcion: 'Sedes, oficinas, plantas y responsables físicos asignados a activos fijos',
      icono: '📍',
    },
    {
      id: 'conceptos-nomina',
      grupoId: 'nomina',
      nombre: 'Conceptos de Nómina',
      descripcion: 'Devengos (horas extras, recargos, comisiones, bonos) y deducciones parametrizables',
      icono: '💵',
    },
    {
      id: 'tipos-contrato-nomina',
      grupoId: 'nomina',
      nombre: 'Tipos de Contrato Laboral',
      descripcion: 'Reglas de prestaciones, auxilio de transporte, aportes SS e IBC por tipo de contrato',
      icono: '📋',
    },
    {
      id: 'reglas-impuestos',
      grupoId: 'tributario',
      nombre: 'UVT Global & Reglas de Impuestos',
      descripcion: 'UVT oficial transversal del sistema, tarifas (%) y bases mínimas para Compras, Ventas, CxP y Nómina',
      icono: '📏',
    },
    {
      id: 'tipos-pasivo-obligacion',
      grupoId: 'pasivos',
      nombre: 'Tipos de Pasivo & Doc. Soporte',
      descripcion: 'Modalidades de pasivo, créditos, recurrentes y cuentas PUC configurables',
      icono: '🏛️',
    },
    {
      id: 'reglas-aprobacion-compra',
      grupoId: 'pasivos',
      nombre: 'Reglas de Aprobación Compras/Pagos',
      descripcion: 'Montos límite, roles aprobadores y doble aprobación SoD parametrizables',
      icono: '🛡️',
    },
  ];

  nuevoRegistro: any = {
    codigo: '',
    nombre: '',
    codigo_dian: '',
    aplica_digito_verificacion: false,
    exige_razon_social: false,
    codigo_responsabilidad_dian: '',
    prefijo: '',
    exige_referencia: false,
    cuenta_inventario: '',
    cuenta_costo_venta: '',
    cuenta_gasto: '',
    responsable: '',
    direccion: '',
    naturaleza: 'ENTRADA',
    afecta_costo_promedio: true,
    vida_util_sugerida_meses: 60,
  };

  private parametrosService = inject(ParametrosService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.cargarDatos();
      }
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const qp = params.get('catalogo') as CatalogoTipo | null;
      if (qp && this.catalogos.some((c) => c.id === qp)) {
        this.catalogoActivo = qp;
        this.filtroTabla = '';
        this.cargarDatos();
      }
    });
    const qp = this.route.snapshot.queryParamMap.get('catalogo') as CatalogoTipo | null;
    if (qp && this.catalogos.some((c) => c.id === qp)) {
      this.catalogoActivo = qp;
    }
    this.cargarDatos();
  }

  configActiva(): CatalogoConfig | undefined {
    return this.catalogos.find((c) => c.id === this.catalogoActivo);
  }

  grupoActivo(): GrupoConfig | undefined {
    const config = this.configActiva();
    return this.grupos.find((g) => g.id === config?.grupoId);
  }

  catalogosFiltrados(): CatalogoConfig[] {
    const query = this.busquedaCatalogo.trim().toLowerCase();
    if (!query) return this.catalogos;
    return this.catalogos.filter(
      (c) =>
        c.nombre.toLowerCase().includes(query) ||
        c.descripcion.toLowerCase().includes(query) ||
        c.id.toLowerCase().includes(query)
    );
  }

  catalogosFiltradosPorGrupo(grupoId: string): CatalogoConfig[] {
    return this.catalogosFiltrados().filter((c) => c.grupoId === grupoId);
  }

  seleccionarCatalogo(id: CatalogoTipo): void {
    this.catalogoActivo = id;
    this.filtroTabla = '';
    this.cargarDatos();
  }

  cargarDatos(): void {
    if (
      this.catalogoActivo === 'conceptos-nomina' ||
      this.catalogoActivo === 'tipos-contrato-nomina' ||
      this.catalogoActivo === 'reglas-impuestos' ||
      this.catalogoActivo === 'tipos-pasivo-obligacion' ||
      this.catalogoActivo === 'reglas-aprobacion-compra'
    ) {
      return;
    }
    if (this.catalogoActivo === 'departamentos-dane') {
      this.parametrosService.obtenerDepartamentos().subscribe({
        next: (data) => this.departamentos.set(data),
        error: (err) => console.error('Error cargando departamentos:', err),
      });
      return;
    }

    if (this.catalogoActivo === 'municipios-dane') {
      this.parametrosService.buscarMunicipios().subscribe({
        next: (data) => this.municipios.set(data),
        error: (err) => console.error('Error cargando municipios:', err),
      });
      return;
    }

    let obs;
    switch (this.catalogoActivo) {
      case 'tipos-identificacion':
        obs = this.parametrosService.obtenerTiposIdentificacion();
        break;
      case 'tipos-persona':
        obs = this.parametrosService.obtenerTiposPersona();
        break;
      case 'regimenes-fiscales':
        obs = this.parametrosService.obtenerRegimenesFiscales();
        break;
      case 'clasificaciones-tercero':
        obs = this.parametrosService.obtenerClasificacionesTercero();
        break;
      case 'tipos-comprobante':
        obs = this.parametrosService.obtenerTiposComprobante();
        break;
      case 'metodos-pago':
        obs = this.parametrosService.obtenerMetodosPago();
        break;
      case 'unidades-medida':
        obs = this.parametrosService.obtenerUnidadesMedida();
        break;
      case 'categorias-articulos':
        obs = this.parametrosService.obtenerCategoriasArticulos();
        break;
      case 'bodegas':
        obs = this.parametrosService.obtenerBodegas();
        break;
      case 'tipos-movimiento':
        obs = this.parametrosService.obtenerTiposMovimiento();
        break;
      case 'categorias-activos':
        obs = this.parametrosService.obtenerCategoriasActivos();
        break;
      case 'ubicaciones-activos':
        obs = this.parametrosService.obtenerUbicacionesActivos();
        break;
      case 'centros-costo':
        obs = this.parametrosService.obtenerCentrosCosto();
        break;
    }

    if (obs) {
      obs.subscribe({
        next: (data) => this.items.set(data),
        error: (err) => console.error('Error cargando catálogo:', err),
      });
    }
  }

  itemsFiltrados(): ParametroItem[] {
    const q = this.filtroTabla.trim().toLowerCase();
    const list = this.items();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.codigo.toLowerCase().includes(q) ||
        item.nombre.toLowerCase().includes(q) ||
        (item.codigo_dian && item.codigo_dian.toLowerCase().includes(q))
    );
  }

  departamentosFiltrados(): DepartamentoItem[] {
    const q = this.filtroTabla.trim().toLowerCase();
    const list = this.departamentos();
    if (!q) return list;
    return list.filter(
      (dep) =>
        dep.codigo.toLowerCase().includes(q) ||
        dep.nombre.toLowerCase().includes(q)
    );
  }

  municipiosFiltrados(): MunicipioItem[] {
    const q = this.filtroTabla.trim().toLowerCase();
    const list = this.municipios();
    if (!q) return list;
    return list.filter(
      (mun) =>
        mun.codigo.toLowerCase().includes(q) ||
        mun.nombre.toLowerCase().includes(q) ||
        mun.departamento_nombre.toLowerCase().includes(q)
    );
  }

  totalRegistrosActivos(): number {
    if (this.catalogoActivo === 'departamentos-dane') {
      return this.departamentosFiltrados().length;
    }
    if (this.catalogoActivo === 'municipios-dane') {
      return this.municipiosFiltrados().length;
    }
    return this.itemsFiltrados().length;
  }

  sembrarDefaults(): void {
    this.parametrosService.sembrarCatalogos().subscribe({
      next: () => {
        this.notificationService.success('¡Semillas maestras sincronizadas con la base de datos!');
        this.cargarDatos();
      },
      error: (err) => this.notificationService.error('Error sincronizando semillas: ' + err.message),
    });
  }

  async alternarEstado(item: ParametroItem): Promise<void> {
    const nuevoEstado = !item.activo;
    if (!nuevoEstado) {
      const ok = await this.notificationService.confirm({
        title: 'Anular / Inactivar Parámetro',
        message: `¿Desea anular/inactivar '${item.nombre}' (${item.codigo})? No podrá utilizarse en nuevos registros hasta reactivarlo.`,
        confirmText: 'Sí, anular/inactivar',
        intent: 'warning',
      });
      if (!ok) return;
    }

    this.parametrosService.cambiarEstado(this.catalogoActivo, item.id, nuevoEstado).subscribe({
      next: () => {
        this.notificationService.info(`Parámetro marcado como ${nuevoEstado ? 'activo' : 'anulado/inactivo'}.`);
        this.cargarDatos();
      },
      error: (err) => this.notificationService.error(err.error?.message || 'Error cambiando estado.'),
    });
  }

  async eliminarItem(item: ParametroItem): Promise<void> {
    const ok = await this.notificationService.confirm({
      title: 'Eliminar Parámetro Personalizado',
      message: `¿Confirmas eliminar permanentemente '${item.nombre}' (${item.codigo})? Esta acción solo procede si no tiene registros asociados.`,
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;

    this.parametrosService.eliminarParametro(this.catalogoActivo, item.id).subscribe({
      next: (res) => {
        this.notificationService.success(res.mensaje || 'Parámetro eliminado.');
        this.cargarDatos();
      },
      error: (err) => this.notificationService.error(err.error?.message || 'No fue posible eliminar.'),
    });
  }

  abrirModalEditar(item: ParametroItem): void {
    this.esEdicion.set(true);
    this.idEditando.set(item.id);
    this.nuevoRegistro = {
      codigo: item.codigo,
      nombre: item.nombre,
      codigo_dian: item.codigo_dian || '',
      aplica_digito_verificacion: !!item.aplica_digito_verificacion,
      exige_razon_social: !!item.exige_razon_social,
      codigo_responsabilidad_dian: item.codigo_responsabilidad_dian || '',
      prefijo: item.prefijo || '',
      exige_referencia: !!item.exige_referencia,
      cuenta_inventario: item.cuenta_inventario || '',
      cuenta_costo_venta: item.cuenta_costo_venta || '',
      cuenta_gasto: item.cuenta_gasto || '',
      responsable: item.responsable || '',
      direccion: item.direccion || '',
      naturaleza: item.naturaleza || 'ENTRADA',
      afecta_costo_promedio: item.afecta_costo_promedio !== undefined ? !!item.afecta_costo_promedio : true,
      vida_util_sugerida_meses: item.vida_util_sugerida_meses ?? null,
      tipo: item.tipo || 'OPERATIVO',
      presupuesto_mensual: Number(item.presupuesto_mensual || 0),
      es_sistema: !!item.es_sistema,
      en_uso: !!item.en_uso,
      conteo_usos: item.conteo_usos || 0,
    };
    this.errorMsg.set(null);
    this.mostrarModal.set(true);
  }

  abrirModalNuevo(): void {
    this.esEdicion.set(false);
    this.idEditando.set(null);
    this.nuevoRegistro = {
      codigo: '',
      nombre: '',
      codigo_dian: '',
      aplica_digito_verificacion: false,
      exige_razon_social: false,
      codigo_responsabilidad_dian: '',
      prefijo: '',
      exige_referencia: false,
      cuenta_inventario: '',
      cuenta_costo_venta: '',
      cuenta_gasto: '',
      responsable: '',
      direccion: '',
      naturaleza: 'ENTRADA',
      afecta_costo_promedio: true,
      vida_util_sugerida_meses: this.catalogoActivo === 'categorias-activos' ? 60 : null,
      tipo: 'OPERATIVO',
      presupuesto_mensual: 0,
      es_sistema: false,
      en_uso: false,
      conteo_usos: 0,
    };
    this.errorMsg.set(null);
    this.mostrarModal.set(true);
  }

  puedeGuardar(): boolean {
    return (
      this.nuevoRegistro.codigo?.trim().length > 0 &&
      this.nuevoRegistro.nombre?.trim().length > 0
    );
  }

  guardarNuevo(): void {
    if (!this.puedeGuardar()) return;

    const emp = this.authService.empresaActiva();
    this.guardando.set(true);
    this.errorMsg.set(null);

    // Si estamos en modo edición, llamar a actualizarParametro con payload limpio
    if (this.esEdicion() && this.idEditando()) {
      let payloadUpdate: any;
      const canEditCodigo = !this.nuevoRegistro.en_uso && !this.nuevoRegistro.es_sistema && this.nuevoRegistro.codigo;

      if (this.catalogoActivo === 'categorias-activos') {
        payloadUpdate = {
          nombre: this.nuevoRegistro.nombre?.trim(),
          ...(canEditCodigo ? { codigo: this.nuevoRegistro.codigo.trim().toUpperCase() } : {}),
          ...(this.nuevoRegistro.vida_util_sugerida_meses
            ? { vida_util_sugerida_meses: Number(this.nuevoRegistro.vida_util_sugerida_meses) }
            : {}),
        };
      } else if (this.catalogoActivo === 'ubicaciones-activos') {
        payloadUpdate = {
          nombre: this.nuevoRegistro.nombre?.trim(),
          ...(canEditCodigo ? { codigo: this.nuevoRegistro.codigo.trim().toUpperCase() } : {}),
          responsable: this.nuevoRegistro.responsable ? this.nuevoRegistro.responsable.trim() : undefined,
          direccion: this.nuevoRegistro.direccion ? this.nuevoRegistro.direccion.trim() : undefined,
        };
      } else if (this.catalogoActivo === 'centros-costo') {
        payloadUpdate = {
          nombre: this.nuevoRegistro.nombre?.trim(),
          ...(canEditCodigo ? { codigo: this.nuevoRegistro.codigo.trim().toUpperCase() } : {}),
          tipo: this.nuevoRegistro.tipo || 'OPERATIVO',
          responsable: this.nuevoRegistro.responsable ? this.nuevoRegistro.responsable.trim() : undefined,
          presupuesto_mensual: Number(this.nuevoRegistro.presupuesto_mensual || 0),
        };
      } else {
        payloadUpdate = {
          nombre: this.nuevoRegistro.nombre?.trim(),
        };

        if (canEditCodigo) {
          payloadUpdate.codigo = this.nuevoRegistro.codigo.trim().toUpperCase();
        }
        if (this.nuevoRegistro.codigo_dian !== undefined) {
          payloadUpdate.codigo_dian = this.nuevoRegistro.codigo_dian ? this.nuevoRegistro.codigo_dian.trim() : null;
        }
        if (this.nuevoRegistro.aplica_digito_verificacion !== undefined) {
          payloadUpdate.aplica_digito_verificacion = !!this.nuevoRegistro.aplica_digito_verificacion;
        }
        if (this.nuevoRegistro.exige_razon_social !== undefined) {
          payloadUpdate.exige_razon_social = !!this.nuevoRegistro.exige_razon_social;
        }
        if (this.nuevoRegistro.codigo_responsabilidad_dian !== undefined) {
          payloadUpdate.codigo_responsabilidad_dian = this.nuevoRegistro.codigo_responsabilidad_dian ? this.nuevoRegistro.codigo_responsabilidad_dian.trim() : null;
        }
        if (this.nuevoRegistro.prefijo !== undefined) {
          payloadUpdate.prefijo = this.nuevoRegistro.prefijo ? this.nuevoRegistro.prefijo.trim() : null;
        }
        if (this.nuevoRegistro.exige_referencia !== undefined) {
          payloadUpdate.exige_referencia = !!this.nuevoRegistro.exige_referencia;
        }
        if (this.nuevoRegistro.cuenta_inventario !== undefined) {
          payloadUpdate.cuenta_inventario = this.nuevoRegistro.cuenta_inventario ? this.nuevoRegistro.cuenta_inventario.trim() : null;
        }
        if (this.nuevoRegistro.cuenta_costo_venta !== undefined) {
          payloadUpdate.cuenta_costo_venta = this.nuevoRegistro.cuenta_costo_venta ? this.nuevoRegistro.cuenta_costo_venta.trim() : null;
        }
        if (this.nuevoRegistro.cuenta_gasto !== undefined) {
          payloadUpdate.cuenta_gasto = this.nuevoRegistro.cuenta_gasto ? this.nuevoRegistro.cuenta_gasto.trim() : null;
        }
        if (this.nuevoRegistro.responsable !== undefined) {
          payloadUpdate.responsable = this.nuevoRegistro.responsable ? this.nuevoRegistro.responsable.trim() : null;
        }
        if (this.nuevoRegistro.direccion !== undefined) {
          payloadUpdate.direccion = this.nuevoRegistro.direccion ? this.nuevoRegistro.direccion.trim() : null;
        }
        if (this.nuevoRegistro.naturaleza !== undefined) {
          payloadUpdate.naturaleza = this.nuevoRegistro.naturaleza;
        }
        if (this.nuevoRegistro.afecta_costo_promedio !== undefined) {
          payloadUpdate.afecta_costo_promedio = !!this.nuevoRegistro.afecta_costo_promedio;
        }
      }

      this.parametrosService
        .actualizarParametro(this.catalogoActivo, this.idEditando()!, payloadUpdate)
        .subscribe({
          next: () => {
            this.guardando.set(false);
            this.mostrarModal.set(false);
            this.cargarDatos();
          },
          error: (err) => {
            this.guardando.set(false);
            this.errorMsg.set(err.error?.message || 'Error actualizando registro.');
          },
        });
      return;
    }

    const { en_uso, conteo_usos, es_sistema, ...datosLimpios } = this.nuevoRegistro;
    let payload: any;
    if (this.catalogoActivo === 'categorias-activos') {
      payload = {
        empresa_id: emp?.empresa_id || undefined,
        codigo: this.nuevoRegistro.codigo.trim().toUpperCase(),
        nombre: this.nuevoRegistro.nombre.trim(),
        ...(this.nuevoRegistro.vida_util_sugerida_meses
          ? { vida_util_sugerida_meses: Number(this.nuevoRegistro.vida_util_sugerida_meses) }
          : {}),
      };
    } else if (this.catalogoActivo === 'ubicaciones-activos') {
      payload = {
        empresa_id: emp?.empresa_id || undefined,
        codigo: this.nuevoRegistro.codigo.trim().toUpperCase(),
        nombre: this.nuevoRegistro.nombre.trim(),
        ...(this.nuevoRegistro.responsable?.trim() ? { responsable: this.nuevoRegistro.responsable.trim() } : {}),
        ...(this.nuevoRegistro.direccion?.trim() ? { direccion: this.nuevoRegistro.direccion.trim() } : {}),
      };
    } else if (this.catalogoActivo === 'centros-costo') {
      payload = {
        empresa_id: emp?.empresa_id || undefined,
        codigo: this.nuevoRegistro.codigo.trim().toUpperCase(),
        nombre: this.nuevoRegistro.nombre.trim(),
        tipo: this.nuevoRegistro.tipo || 'OPERATIVO',
        ...(this.nuevoRegistro.responsable?.trim() ? { responsable: this.nuevoRegistro.responsable.trim() } : {}),
        presupuesto_mensual: Number(this.nuevoRegistro.presupuesto_mensual || 0),
      };
    } else {
      payload = {
        ...datosLimpios,
        empresa_id: emp?.empresa_id || undefined,
        codigo: this.nuevoRegistro.codigo.trim().toUpperCase(),
        nombre: this.nuevoRegistro.nombre.trim(),
      };
    }

    let obs;
    switch (this.catalogoActivo) {
      case 'tipos-identificacion':
        obs = this.parametrosService.crearTipoIdentificacion(payload);
        break;
      case 'tipos-persona':
        obs = this.parametrosService.crearTipoPersona(payload);
        break;
      case 'regimenes-fiscales':
        obs = this.parametrosService.crearRegimenFiscal(payload);
        break;
      case 'clasificaciones-tercero':
        obs = this.parametrosService.crearClasificacionTercero(payload);
        break;
      case 'tipos-comprobante':
        obs = this.parametrosService.crearTipoComprobante(payload);
        break;
      case 'metodos-pago':
        obs = this.parametrosService.crearMetodoPago(payload);
        break;
      case 'unidades-medida':
        obs = this.parametrosService.crearUnidadMedida(payload);
        break;
      case 'categorias-articulos':
        obs = this.parametrosService.crearCategoriaArticulo(payload);
        break;
      case 'bodegas':
        obs = this.parametrosService.crearBodega(payload);
        break;
      case 'tipos-movimiento':
        obs = this.parametrosService.crearTipoMovimiento(payload);
        break;
      case 'categorias-activos':
        obs = this.parametrosService.crearCategoriaActivo(payload);
        break;
      case 'ubicaciones-activos':
        obs = this.parametrosService.crearUbicacionActivo(payload);
        break;
      case 'centros-costo':
        obs = this.parametrosService.crearCentroCosto(payload);
        break;
    }

    if (obs) {
      obs.subscribe({
        next: () => {
          this.guardando.set(false);
          this.mostrarModal.set(false);
          this.cargarDatos();
        },
        error: (err) => {
          this.guardando.set(false);
          this.errorMsg.set(err.error?.message || 'Error creando registro.');
        },
      });
    }
  }

  imprimirCatalogo(): void {
    window.print();
  }
}
