import { Component, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-pasivos-parametros-catalogo',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
      <div class="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-900/90">
        <div>
          <h3 class="text-lg font-bold text-white flex items-center gap-2">
            <span>{{ esTiposPasivo() ? '🏛️' : '🛡️' }}</span>
            <span>{{ esTiposPasivo() ? 'Tipos de Pasivo, Documento Soporte y Obligaciones' : 'Reglas de Aprobación de Compras y Pagos' }}</span>
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">
            {{ esTiposPasivo()
              ? 'Alimenta Compras, CxP, Pagos Recurrentes y Obligaciones Financieras sin cuentas ni prefijos quemados.'
              : 'Define umbrales de monto, rol aprobador y segregación de funciones (SoD) para OC y lotes de pago.' }}
          </p>
        </div>

        <button
          type="button"
          (click)="abrirModalCrear()"
          class="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition cursor-pointer"
        >
          + {{ esTiposPasivo() ? 'Nuevo Tipo de Pasivo' : 'Nueva Regla de Aprobación' }}
        </button>
      </div>

      <div class="p-4 bg-slate-950/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <input
          type="text"
          [(ngModel)]="busqueda"
          placeholder="Filtrar por código, nombre, cuenta PUC o rol..."
          class="w-full max-w-md bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
        <span class="text-slate-400 font-mono">Mostrando <strong class="text-white">{{ registrosFiltrados().length }}</strong> registros</span>
      </div>

      @if (esTiposPasivo()) {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código / Nombre</th>
                <th class="py-2.5 px-3">Módulo / Prefijo</th>
                <th class="py-2.5 px-3">Cuentas PUC (Pasivo / Gasto / Puente)</th>
                <th class="py-2.5 px-3 text-center">Doc. Soporte DIAN</th>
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
                  <td class="py-2.5 px-3 font-mono">
                    <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">{{ item.naturaleza_modulo }}</span>
                    <span class="ml-1.5 text-amber-300">{{ item.prefijo_documento }}</span>
                  </td>
                  <td class="py-2.5 px-3 font-mono text-[11px]">
                    <div>Pas: <strong class="text-white">{{ item.cuenta_pasivo_codigo || '—' }}</strong></div>
                    <div class="text-slate-400">Gto/Int: {{ item.cuenta_gasto_o_interes_codigo || '—' }} · Pte: {{ item.cuenta_puente_codigo || '—' }}</div>
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span [class]="item.requiere_documento_soporte ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'" class="px-2 py-0.5 rounded-full text-[10px] font-bold border">
                      {{ item.requiere_documento_soporte ? 'SÍ (DS)' : 'NO' }}
                    </span>
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span [class]="item.activo ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'" class="px-2 py-0.5 rounded-full text-[10px] font-bold border">
                      {{ item.activo ? 'ACTIVO' : 'INACTIVO' }}
                    </span>
                    @if (item.en_uso) {
                      <div class="text-[10px] text-indigo-300 mt-0.5 font-mono">En uso ({{ item.conteo_usos }})</div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button type="button" (click)="abrirModalEditar(item)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded cursor-pointer">✏️</button>
                    <button type="button" (click)="cambiarEstado(item, !item.activo)" [disabled]="item.en_uso && item.activo" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded disabled:opacity-40 cursor-pointer" [title]="item.en_uso ? 'En uso: no se puede inactivar' : 'Cambiar estado'">{{ item.activo ? '⏸' : '▶' }}</button>
                    <button type="button" (click)="eliminar(item)" [disabled]="item.es_sistema || item.en_uso" class="px-2 py-1 bg-rose-950/60 hover:bg-rose-900 text-rose-300 rounded disabled:opacity-40 cursor-pointer" [title]="item.es_sistema ? 'Sistema' : item.en_uso ? 'En uso' : 'Eliminar'">🗑️</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código / Regla</th>
                <th class="py-2.5 px-3">Módulo</th>
                <th class="py-2.5 px-3 text-right">Rango Monto ($ COP)</th>
                <th class="py-2.5 px-3 text-center">Rol Aprobador & SoD</th>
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
                  <td class="py-2.5 px-3 font-mono">{{ item.modulo }}</td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    $ {{ Number(item.monto_desde || 0) | number:'1.0-0' }} →
                    {{ item.monto_hasta !== null && item.monto_hasta !== undefined ? ('$ ' + (Number(item.monto_hasta) | number:'1.0-0')) : 'Sin límite' }}
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span class="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono text-[10px] font-bold">{{ item.rol_aprobador_requerido }}</span>
                    @if (item.requiere_doble_aprobacion) {
                      <div class="text-[10px] text-amber-300 mt-0.5">🔒 Doble aprobación (SoD)</div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-center">
                    <span [class]="item.activo ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'" class="px-2 py-0.5 rounded-full text-[10px] font-bold border">
                      {{ item.activo ? 'ACTIVO' : 'INACTIVO' }}
                    </span>
                    @if (item.en_uso) {
                      <div class="text-[10px] text-indigo-300 mt-0.5 font-mono">En uso ({{ item.conteo_usos }})</div>
                    }
                  </td>
                  <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    <button type="button" (click)="abrirModalEditar(item)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded cursor-pointer">✏️</button>
                    <button type="button" (click)="cambiarEstado(item, !item.activo)" [disabled]="item.en_uso && item.activo" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded disabled:opacity-40 cursor-pointer">{{ item.activo ? '⏸' : '▶' }}</button>
                    <button type="button" (click)="eliminar(item)" [disabled]="item.es_sistema || item.en_uso" class="px-2 py-1 bg-rose-950/60 hover:bg-rose-900 text-rose-300 rounded disabled:opacity-40 cursor-pointer">🗑️</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    <!-- MODAL CREAR / EDITAR -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-40 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 class="text-base font-bold text-white">{{ editandoId() ? 'Editar Parámetro' : 'Nuevo Parámetro' }}</h3>
            <button type="button" (click)="modalAbierto.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>
          <div class="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Código *</label>
                <input type="text" [(ngModel)]="form.codigo" [readonly]="editandoEnUso()" [class.opacity-60]="editandoEnUso()" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono uppercase" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Nombre *</label>
                <input type="text" [(ngModel)]="form.nombre" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2" />
              </div>
            </div>

            @if (esTiposPasivo()) {
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-slate-400 mb-1">Módulo / Naturaleza</label>
                  <select [(ngModel)]="form.naturaleza_modulo" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2">
                    <option value="CXP">CXP — Proveedores / Gastos</option>
                    <option value="RECURRENTE">RECURRENTE — Compromisos periódicos</option>
                    <option value="FINANCIERO">FINANCIERO — Créditos / Leasing</option>
                    <option value="ANTICIPO">ANTICIPO — Anticipos a Proveedores</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Prefijo Documental</label>
                  <input type="text" [(ngModel)]="form.prefijo_documento" placeholder="CAU / DS / OBL / REC" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono uppercase" />
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label class="block text-slate-400 mb-1">Cuenta PUC Pasivo</label>
                  <button type="button" (click)="abrirPuc('pasivo')" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-indigo-300 cursor-pointer">
                    {{ form.cuenta_pasivo_codigo || '🔍 Elegir PUC' }}
                  </button>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Cuenta Gasto / Interés</label>
                  <button type="button" (click)="abrirPuc('gasto')" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-indigo-300 cursor-pointer">
                    {{ form.cuenta_gasto_o_interes_codigo || '🔍 Opcional PUC' }}
                  </button>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Cuenta Puente (Remisión)</label>
                  <button type="button" (click)="abrirPuc('puente')" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-indigo-300 cursor-pointer">
                    {{ form.cuenta_puente_codigo || '🔍 Opcional PUC' }}
                  </button>
                </div>
              </div>

              <label class="flex items-center gap-2 text-slate-300">
                <input type="checkbox" [(ngModel)]="form.requiere_documento_soporte" class="rounded bg-slate-950 border-slate-700" />
                <span>Genera Documento Soporte DIAN (No Obligados a Facturar - Res. 000167)</span>
              </label>
            } @else {
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-slate-400 mb-1">Módulo</label>
                  <select [(ngModel)]="form.modulo" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2">
                    <option value="COMPRAS_OC">COMPRAS_OC — Órdenes de Compra</option>
                    <option value="PROGRAMADOR_PAGOS">PROGRAMADOR_PAGOS — Lotes de Pago</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Rol Aprobador Requerido</label>
                  <select [(ngModel)]="form.rol_aprobador_requerido" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2">
                    <option value="CONTADOR_LIDER">CONTADOR_LIDER</option>
                    <option value="ADMIN_EMPRESA">ADMIN_EMPRESA</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Monto Desde ($)</label>
                  <input type="number" min="0" [(ngModel)]="form.monto_desde" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Monto Hasta ($ - vacío = ilimitado)</label>
                  <input type="number" min="0" [(ngModel)]="form.monto_hasta" class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
                </div>
              </div>

              <label class="flex items-center gap-2 text-slate-300">
                <input type="checkbox" [(ngModel)]="form.requiere_doble_aprobacion" class="rounded bg-slate-950 border-slate-700" />
                <span>Exigir doble aprobación (prohíbe que quien creó la OC/lote la apruebe — SoD)</span>
              </label>
            }
          </div>
          <div class="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex justify-end gap-2 text-xs">
            <button type="button" (click)="modalAbierto.set(false)" class="px-4 py-2 border border-slate-700 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
            <button type="button" (click)="guardar()" [disabled]="guardando()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl disabled:opacity-50 cursor-pointer">
              {{ guardando() ? 'Guardando...' : (editandoId() ? 'Actualizar' : 'Crear') }}
            </button>
          </div>
        </div>
      </div>
    }

    <app-puc-lookup-modal
      [(visible)]="modalPucVisible"
      [cuentas]="cuentasPuc()"
      titulo="Seleccionar Cuenta PUC"
      [soloAuxiliares]="true"
      (cuentaSeleccionada)="onPuc($event)"
    />
  `,
})
export class PasivosParametrosCatalogoComponent implements OnInit {
  private readonly parametrosService = inject(ParametrosService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly catalogo = input.required<'tipos-pasivo-obligacion' | 'reglas-aprobacion-compra'>();
  readonly Number = Number;
  readonly registros = signal<ParametroItem[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  busqueda = '';

  readonly modalAbierto = signal(false);
  readonly editandoId = signal<string | null>(null);
  readonly editandoEnUso = signal(false);
  readonly guardando = signal(false);
  readonly modalPucVisible = signal(false);
  readonly pucTarget = signal<'pasivo' | 'gasto' | 'puente'>('pasivo');

  form: any = {};

  readonly esTiposPasivo = computed(() => this.catalogo() === 'tipos-pasivo-obligacion');
  readonly registrosFiltrados = computed(() => {
    const q = this.busqueda.trim().toLowerCase();
    return this.registros().filter((r) => {
      if (!q) return true;
      return (
        r.codigo?.toLowerCase().includes(q) ||
        r.nombre?.toLowerCase().includes(q) ||
        (r.cuenta_pasivo_codigo || '').toLowerCase().includes(q) ||
        (r.rol_aprobador_requerido || '').toLowerCase().includes(q)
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
    const q = empId ? `?empresa_id=${empId}` : '';
    this.http
      .get<CuentaPucLookupItem[]>(`${environment.apiUrl}/puc/auxiliares${q}`)
      .subscribe({ next: (c) => this.cuentasPuc.set(c || []) });
  }

  cargarRegistros(): void {
    const obs = this.esTiposPasivo()
      ? this.parametrosService.obtenerTiposPasivoObligacion()
      : this.parametrosService.obtenerReglasAprobacionCompra();
    obs.subscribe({
      next: (d) => this.registros.set(d || []),
      error: (err) => this.notificaciones.error('Error cargando catálogo', err.error?.message || err.message),
    });
  }

  abrirModalCrear(): void {
    this.editandoId.set(null);
    this.editandoEnUso.set(false);
    this.form = this.esTiposPasivo()
      ? {
          codigo: '',
          nombre: '',
          naturaleza_modulo: 'CXP',
          prefijo_documento: 'CAU',
          cuenta_pasivo_codigo: '',
          cuenta_gasto_o_interes_codigo: '',
          cuenta_puente_codigo: '',
          requiere_documento_soporte: false,
        }
      : {
          codigo: '',
          nombre: '',
          modulo: 'COMPRAS_OC',
          rol_aprobador_requerido: 'ADMIN_EMPRESA',
          monto_desde: 0,
          monto_hasta: null,
          requiere_doble_aprobacion: false,
        };
    this.modalAbierto.set(true);
  }

  abrirModalEditar(item: ParametroItem): void {
    this.editandoId.set(item.id);
    this.editandoEnUso.set(Boolean(item.en_uso));
    this.form = { ...item };
    this.modalAbierto.set(true);
  }

  abrirPuc(t: 'pasivo' | 'gasto' | 'puente'): void {
    this.pucTarget.set(t);
    this.modalPucVisible.set(true);
  }

  onPuc(c: CuentaPucLookupItem): void {
    if (this.pucTarget() === 'pasivo') this.form.cuenta_pasivo_codigo = c.codigo;
    else if (this.pucTarget() === 'gasto') this.form.cuenta_gasto_o_interes_codigo = c.codigo;
    else this.form.cuenta_puente_codigo = c.codigo;
    this.modalPucVisible.set(false);
  }

  guardar(): void {
    if (!this.form.codigo?.trim() || !this.form.nombre?.trim()) {
      this.notificaciones.warning('Código y nombre son obligatorios.');
      return;
    }
    const empId = this.authService.empresaActiva()?.empresa_id || undefined;
    this.guardando.set(true);

    if (this.editandoId()) {
      const payload: Partial<ParametroItem> = this.esTiposPasivo()
        ? {
            ...(!this.editandoEnUso() ? { codigo: this.form.codigo.trim().toUpperCase() } : {}),
            nombre: this.form.nombre.trim(),
            naturaleza_modulo: this.form.naturaleza_modulo,
            prefijo_documento: this.form.prefijo_documento?.trim().toUpperCase() || undefined,
            cuenta_pasivo_codigo: this.form.cuenta_pasivo_codigo?.trim() || undefined,
            cuenta_gasto_o_interes_codigo: this.form.cuenta_gasto_o_interes_codigo?.trim() || undefined,
            cuenta_puente_codigo: this.form.cuenta_puente_codigo?.trim() || undefined,
            requiere_documento_soporte: Boolean(this.form.requiere_documento_soporte),
          }
        : {
            ...(!this.editandoEnUso() ? { codigo: this.form.codigo.trim().toUpperCase() } : {}),
            nombre: this.form.nombre.trim(),
            modulo: this.form.modulo,
            rol_aprobador_requerido: this.form.rol_aprobador_requerido,
            monto_desde: Number(this.form.monto_desde ?? 0),
            monto_hasta:
              this.form.monto_hasta !== null && this.form.monto_hasta !== '' && this.form.monto_hasta !== undefined
                ? Number(this.form.monto_hasta)
                : null,
            requiere_doble_aprobacion: Boolean(this.form.requiere_doble_aprobacion),
          };
      this.parametrosService.actualizarParametro(this.catalogo(), this.editandoId()!, payload).subscribe({
        next: () => {
          this.guardando.set(false);
          this.modalAbierto.set(false);
          this.notificaciones.success('Parámetro actualizado.');
          this.cargarRegistros();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notificaciones.error('Error actualizando', err.error?.message || err.message);
        },
      });
      return;
    }

    const createPayload: any = this.esTiposPasivo()
      ? {
          empresa_id: empId,
          codigo: this.form.codigo.trim().toUpperCase(),
          nombre: this.form.nombre.trim(),
          naturaleza_modulo: this.form.naturaleza_modulo,
          prefijo_documento: this.form.prefijo_documento?.trim().toUpperCase() || 'CAU',
          ...(this.form.cuenta_pasivo_codigo?.trim() ? { cuenta_pasivo_codigo: this.form.cuenta_pasivo_codigo.trim() } : {}),
          ...(this.form.cuenta_gasto_o_interes_codigo?.trim() ? { cuenta_gasto_o_interes_codigo: this.form.cuenta_gasto_o_interes_codigo.trim() } : {}),
          ...(this.form.cuenta_puente_codigo?.trim() ? { cuenta_puente_codigo: this.form.cuenta_puente_codigo.trim() } : {}),
          requiere_documento_soporte: Boolean(this.form.requiere_documento_soporte),
        }
      : {
          empresa_id: empId,
          codigo: this.form.codigo.trim().toUpperCase(),
          nombre: this.form.nombre.trim(),
          modulo: this.form.modulo,
          rol_aprobador_requerido: this.form.rol_aprobador_requerido,
          monto_desde: Number(this.form.monto_desde ?? 0),
          ...(this.form.monto_hasta !== null && this.form.monto_hasta !== '' && this.form.monto_hasta !== undefined
            ? { monto_hasta: Number(this.form.monto_hasta) }
            : {}),
          requiere_doble_aprobacion: Boolean(this.form.requiere_doble_aprobacion),
        };

    const obs = this.esTiposPasivo()
      ? this.parametrosService.crearTipoPasivoObligacion(createPayload)
      : this.parametrosService.crearReglaAprobacionCompra(createPayload);

    obs.subscribe({
      next: () => {
        this.guardando.set(false);
        this.modalAbierto.set(false);
        this.notificaciones.success('Parámetro creado.');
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
      error: (err) => this.notificaciones.error('Bloqueado por integridad referencial', err.error?.message || err.message),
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
