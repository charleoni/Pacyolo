import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { environment } from '../../../../environments/environment';

interface EmpresaTenant {
  id: string;
  nit: string;
  dv?: string;
  razon_social: string;
  nombre_comercial?: string;
  regimen_tributario: 'COMUN' | 'REGIMEN_SIMPLE' | 'NO_RESPONSABLE_IVA' | 'GRAN_CONTRIBUYENTE' | 'AUTORRETENEDOR' | 'SIMPLIFICADO';
  perfil_operativo?: 'TIENDA_PYME' | 'EMPRESA_FULL';
  codigo_actividad_ciiu?: string;
  modo_contabilizacion_integracion: 'INMEDIATA' | 'BORRADOR';
  api_key_integracion: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  codigo_municipio?: string;
  activo: boolean;
  created_at: string;
}

@Component({
  selector: 'app-empresas-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Encabezado -->
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div>
          <div class="flex items-center gap-2.5">
            <span class="text-2xl">🏢</span>
            <h1 class="text-2xl font-bold text-white tracking-tight">
              Empresas &amp; Tenants (Super Admin)
            </h1>
          </div>
          <p class="text-sm text-slate-400 mt-1">
            Aprovisionamiento multi-empresa con siembra automática de PUC NIIF, impuestos DIAN y plantillas contables.
          </p>
        </div>

        <div class="flex items-center gap-3">
          <button
            (click)="cargarEmpresas()"
            [disabled]="cargando()"
            class="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            {{ cargando() ? 'Actualizando...' : '🔄 Actualizar' }}
          </button>
          <button
            (click)="abrirModalCrear()"
            class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white shadow-lg shadow-indigo-500/20 transition cursor-pointer"
          >
            + Nueva Empresa
          </button>
        </div>
      </div>

      @if (!esSuperAdmin()) {
        <div class="bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-2xl p-4 text-sm flex items-start gap-3">
          <span class="text-lg">⚠️</span>
          <div>
            <p class="font-semibold">Acceso en modo Administrador de Empresa</p>
            <p class="text-xs opacity-90 mt-0.5">
              Tu usuario no tiene el flag global <code class="px-1.5 py-0.5 bg-slate-800 rounded">es_super_admin</code>. Puedes consultar y crear empresas con bootstrap automático, pero suspender o reactivar empresas requiere privilegios de Super Admin.
            </p>
          </div>
        </div>
      }

      <!-- KPIs -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Empresas</p>
          <p class="text-3xl font-bold text-white mt-1">{{ totalEmpresas() }}</p>
        </div>
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
          <p class="text-xs font-semibold uppercase tracking-wider text-emerald-400">Tenants Activos</p>
          <p class="text-3xl font-bold text-emerald-400 mt-1">{{ totalActivas() }}</p>
        </div>
        <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-5">
          <p class="text-xs font-semibold uppercase tracking-wider text-rose-400">Suspendidas</p>
          <p class="text-3xl font-bold text-rose-400 mt-1">{{ totalSuspendidas() }}</p>
        </div>
      </div>

      <!-- Buscador -->
      <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <input
          type="text"
          [ngModel]="busqueda()"
          (ngModelChange)="busqueda.set($event)"
          placeholder="🔍 Buscar por NIT, razón social o nombre comercial..."
          class="flex-1 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
        <span class="text-xs text-slate-400 px-2">
          Mostrando {{ empresasFiltradas().length }} de {{ empresas().length }} empresas
        </span>
      </div>

      <!-- Tabla de Empresas -->
      <div class="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-slate-950/70 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th class="py-3.5 px-4">NIT / DV</th>
                <th class="py-3.5 px-4">Razón Social</th>
                <th class="py-3.5 px-4">Régimen / CIIU</th>
                <th class="py-3.5 px-4">API Key Integración</th>
                <th class="py-3.5 px-4">Estado</th>
                <th class="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/80 text-sm">
              @for (emp of empresasFiltradas(); track emp.id) {
                <tr class="hover:bg-slate-800/40 transition">
                  <td class="py-3.5 px-4 font-mono text-xs text-indigo-300 whitespace-nowrap">
                    {{ emp.nit }}<span *ngIf="emp.dv">-{{ emp.dv }}</span>
                  </td>
                  <td class="py-3.5 px-4">
                    <div class="font-semibold text-white">{{ emp.razon_social }}</div>
                    @if (emp.nombre_comercial) {
                      <div class="text-xs text-slate-400">{{ emp.nombre_comercial }}</div>
                    }
                    @if (emp.email) {
                      <div class="text-[11px] text-slate-500">{{ emp.email }}</div>
                    }
                  </td>
                  <td class="py-3.5 px-4 text-xs text-slate-300">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 font-medium">
                        {{ emp.regimen_tributario }}
                      </span>
                      <button
                        type="button"
                        (click)="alternarPerfilOperativo(emp)"
                        title="Cambiar modo entre Tienda/PyME Ágil y ERP Empresa Full"
                        class="px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition"
                        [class]="emp.perfil_operativo === 'TIENDA_PYME' ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25' : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/25'"
                      >
                        {{ emp.perfil_operativo === 'TIENDA_PYME' ? '🏪 Tienda/PyME' : '🏢 ERP Full' }}
                      </button>
                    </div>
                    @if (emp.codigo_actividad_ciiu) {
                      <div class="mt-1 text-slate-400 font-mono">CIIU {{ emp.codigo_actividad_ciiu }}</div>
                    }
                  </td>
                  <td class="py-3.5 px-4">
                    <div class="flex items-center gap-2">
                      <code class="text-xs font-mono bg-slate-950/80 px-2 py-1 rounded border border-slate-800 text-slate-300">
                        {{ emp.api_key_integracion.slice(0, 12) }}••••
                      </code>
                      <button
                        (click)="copiarApiKey(emp.api_key_integracion)"
                        title="Copiar API Key"
                        class="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      >
                        📋
                      </button>
                      <button
                        (click)="regenerarApiKey(emp)"
                        title="Regenerar API Key"
                        class="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-indigo-600/30 text-indigo-300 cursor-pointer"
                      >
                        🔄
                      </button>
                    </div>
                  </td>
                  <td class="py-3.5 px-4">
                    @if (emp.activo) {
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        ● Activa
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                        ● Suspendida
                      </span>
                    }
                  </td>
                  <td class="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                    @if (emp.activo) {
                      <button
                        (click)="entrarEmpresa(emp)"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 transition cursor-pointer"
                      >
                        🏢 Entrar
                      </button>
                    }
                    @if (esSuperAdmin()) {
                      <button
                        (click)="toggleEstadoEmpresa(emp)"
                        class="px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer"
                        [ngClass]="emp.activo
                          ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'"
                      >
                        {{ emp.activo ? '⏸️ Suspender' : '▶️ Activar' }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="py-10 text-center text-slate-400 text-sm">
                    {{ cargando() ? 'Cargando empresas...' : 'No se encontraron empresas con ese criterio.' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal Crear Empresa -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-8">
          <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
            <div>
              <h2 class="text-lg font-bold text-white">🏢 Crear Nueva Empresa (Tenant)</h2>
              <p class="text-xs text-slate-400">
                Al guardar se sembrarán automáticamente el PUC NIIF, impuestos DIAN y plantillas de contabilización.
              </p>
            </div>
            <button
              (click)="cerrarModal()"
              class="text-slate-400 hover:text-white text-xl leading-none cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form (ngSubmit)="guardarEmpresa()" class="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            <!-- Datos Fiscales -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-300 mb-1">NIT (sin DV) *</label>
                <input
                  type="text"
                  required
                  [(ngModel)]="form.nit"
                  name="nit"
                  placeholder="900123456"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Régimen Tributario</label>
                <select
                  [(ngModel)]="form.regimen_tributario"
                  name="regimen_tributario"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="COMUN">Responsable de IVA (Común)</option>
                  <option value="REGIMEN_SIMPLE">Régimen Simple de Tributación (RST)</option>
                  <option value="NO_RESPONSABLE_IVA">No Responsable de IVA</option>
                  <option value="GRAN_CONTRIBUYENTE">Gran Contribuyente</option>
                  <option value="AUTORRETENEDOR">Autorretenedor</option>
                  <option value="SIMPLIFICADO">Simplificado</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Razón Social *</label>
                <input
                  type="text"
                  required
                  [(ngModel)]="form.razon_social"
                  name="razon_social"
                  placeholder="Comercializadora Andina S.A.S."
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Nombre Comercial</label>
                <input
                  type="text"
                  [(ngModel)]="form.nombre_comercial"
                  name="nombre_comercial"
                  placeholder="Andina"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">CIIU Principal</label>
                <input
                  type="text"
                  [(ngModel)]="form.codigo_actividad_ciiu"
                  name="codigo_actividad_ciiu"
                  placeholder="4649"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Correo Corporativo</label>
                <input
                  type="email"
                  [(ngModel)]="form.email"
                  name="email"
                  placeholder="contabilidad@empresa.com"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Teléfono</label>
                <input
                  type="text"
                  [(ngModel)]="form.telefono"
                  name="telefono"
                  placeholder="3001234567"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-300 mb-1">Dirección Fiscal</label>
                <input
                  type="text"
                  [(ngModel)]="form.direccion"
                  name="direccion"
                  placeholder="Calle 100 # 15-20"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Código DANE Municipio</label>
                <input
                  type="text"
                  [(ngModel)]="form.codigo_municipio"
                  name="codigo_municipio"
                  placeholder="11001"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Perfil Operativo Inicial</label>
                <select
                  [(ngModel)]="form.perfil_operativo"
                  name="perfil_operativo"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="EMPRESA_FULL">🏢 ERP Empresa Full (Contable Completo)</option>
                  <option value="TIENDA_PYME">🏪 Tienda / Negocio Ágil (Modo PyME)</option>
                </select>
              </div>
            </div>

            <!-- Administrador Inicial -->
            <div class="border border-slate-800 rounded-xl p-4 bg-slate-950/50 space-y-4">
              <label class="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  [(ngModel)]="crearAdminInicial"
                  name="crearAdminInicial"
                  class="rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                />
                <span class="text-sm font-semibold text-indigo-300">
                  Crear usuario Administrador inicial (ADMIN_EMPRESA) para esta empresa
                </span>
              </label>

              @if (crearAdminInicial) {
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label class="block text-xs text-slate-400 mb-1">Nombres *</label>
                    <input
                      type="text"
                      [required]="crearAdminInicial"
                      [(ngModel)]="adminForm.nombres"
                      name="admin_nombres"
                      placeholder="Laura"
                      class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-slate-400 mb-1">Apellidos *</label>
                    <input
                      type="text"
                      [required]="crearAdminInicial"
                      [(ngModel)]="adminForm.apellidos"
                      name="admin_apellidos"
                      placeholder="Gómez"
                      class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-slate-400 mb-1">Correo de Acceso *</label>
                    <input
                      type="email"
                      [required]="crearAdminInicial"
                      [(ngModel)]="adminForm.email"
                      name="admin_email"
                      placeholder="admin@nuevaempresa.com"
                      class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label class="block text-xs text-slate-400 mb-1">Contraseña Inicial (mín. 6) *</label>
                    <input
                      type="password"
                      [required]="crearAdminInicial"
                      minlength="6"
                      [(ngModel)]="adminForm.password"
                      name="admin_password"
                      placeholder="ClaveSegura2026*"
                      class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              }
            </div>

            <div class="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                (click)="cerrarModal()"
                class="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="guardando()"
                class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
              >
                {{ guardando() ? 'Aprovisionando Tenant...' : '🚀 Crear Empresa y Sembrar Catálogos' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class EmpresasAdminComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly apiUrl = `${environment.apiUrl}/empresas`;
  private readonly usuariosUrl = `${environment.apiUrl}/usuarios`;

  readonly empresas = signal<EmpresaTenant[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly modalAbierto = signal(false);
  readonly busqueda = signal('');

  readonly esSuperAdmin = computed(() => !!this.authService.usuario()?.es_super_admin);

  readonly empresasFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) return this.empresas();
    return this.empresas().filter(
      (e) =>
        e.nit.toLowerCase().includes(q) ||
        e.razon_social.toLowerCase().includes(q) ||
        (e.nombre_comercial || '').toLowerCase().includes(q),
    );
  });

  readonly totalEmpresas = computed(() => this.empresas().length);
  readonly totalActivas = computed(() => this.empresas().filter((e) => e.activo).length);
  readonly totalSuspendidas = computed(() => this.empresas().filter((e) => !e.activo).length);

  crearAdminInicial = true;

  form: {
    nit: string;
    razon_social: string;
    nombre_comercial: string;
    regimen_tributario: 'COMUN' | 'REGIMEN_SIMPLE' | 'NO_RESPONSABLE_IVA' | 'GRAN_CONTRIBUYENTE' | 'AUTORRETENEDOR' | 'SIMPLIFICADO';
    perfil_operativo: 'TIENDA_PYME' | 'EMPRESA_FULL';
    codigo_actividad_ciiu: string;
    email: string;
    telefono: string;
    direccion: string;
    codigo_municipio: string;
  } = this.nuevoFormulario();

  adminForm = {
    nombres: '',
    apellidos: '',
    email: '',
    password: '',
  };

  ngOnInit(): void {
    this.cargarEmpresas();
  }

  private nuevoFormulario() {
    return {
      nit: '',
      razon_social: '',
      nombre_comercial: '',
      regimen_tributario: 'COMUN' as const,
      perfil_operativo: 'EMPRESA_FULL' as 'TIENDA_PYME' | 'EMPRESA_FULL',
      codigo_actividad_ciiu: '',
      email: '',
      telefono: '',
      direccion: '',
      codigo_municipio: '11001',
    };
  }

  cargarEmpresas(): void {
    this.cargando.set(true);
    this.http.get<EmpresaTenant[]>(this.apiUrl).subscribe({
      next: (lista) => {
        this.empresas.set(lista || []);
        this.cargando.set(false);
      },
      error: (err) => {
        this.cargando.set(false);
        this.notify.error(err?.error?.message || 'No se pudieron cargar las empresas.');
      },
    });
  }

  abrirModalCrear(): void {
    this.form = this.nuevoFormulario();
    this.adminForm = { nombres: '', apellidos: '', email: '', password: '' };
    this.crearAdminInicial = true;
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
  }

  guardarEmpresa(): void {
    if (!this.form.nit.trim() || !this.form.razon_social.trim()) {
      this.notify.warning('NIT y Razón Social son obligatorios.');
      return;
    }

    const payload = {
      nit: this.form.nit.trim(),
      razon_social: this.form.razon_social.trim(),
      nombre_comercial: this.form.nombre_comercial.trim() || undefined,
      regimen_tributario: this.form.regimen_tributario,
      perfil_operativo: this.form.perfil_operativo,
      codigo_actividad_ciiu: this.form.codigo_actividad_ciiu.trim() || undefined,
      email: this.form.email.trim() || undefined,
      telefono: this.form.telefono.trim() || undefined,
      direccion: this.form.direccion.trim() || undefined,
      codigo_municipio: this.form.codigo_municipio.trim() || undefined,
    };

    this.guardando.set(true);
    this.http.post<EmpresaTenant>(this.apiUrl, payload).subscribe({
      next: (empresaCreada) => {
        if (this.crearAdminInicial && this.adminForm.email.trim()) {
          this.http
            .post(this.usuariosUrl, {
              nombres: this.adminForm.nombres.trim(),
              apellidos: this.adminForm.apellidos.trim(),
              email: this.adminForm.email.trim(),
              password: this.adminForm.password,
              empresa_id: empresaCreada.id,
              rol: 'ADMIN_EMPRESA',
            })
            .subscribe({
              next: () => {
                this.guardando.set(false);
                this.modalAbierto.set(false);
                this.notify.success(
                  `Empresa "${empresaCreada.razon_social}" y administrador "${this.adminForm.email}" creados con PUC NIIF e impuestos sembrados.`,
                );
                this.cargarEmpresas();
              },
              error: (errUsr) => {
                this.guardando.set(false);
                this.modalAbierto.set(false);
                this.notify.warning(
                  `Empresa creada, pero falló la creación del administrador: ${errUsr?.error?.message || 'Error desconocido'}`,
                );
                this.cargarEmpresas();
              },
            });
        } else {
          this.guardando.set(false);
          this.modalAbierto.set(false);
          this.notify.success(
            `Empresa "${empresaCreada.razon_social}" creada con catálogos base sembrados.`,
          );
          this.cargarEmpresas();
        }
      },
      error: (err) => {
        this.guardando.set(false);
        this.notify.error(err?.error?.message || 'No se pudo crear la empresa.');
      },
    });
  }

  entrarEmpresa(emp: EmpresaTenant): void {
    this.authService.seleccionarEmpresa({
      empresa_id: emp.id,
      razon_social: emp.razon_social,
      nit: emp.nit,
      rol: this.esSuperAdmin() ? 'SUPER_ADMIN' : 'ADMIN_EMPRESA',
      perfil_operativo: emp.perfil_operativo || 'EMPRESA_FULL',
    });
    this.notify.success(`Contexto cambiado a "${emp.razon_social}".`);
    this.router.navigate(['/dashboard/resumen']);
  }

  alternarPerfilOperativo(emp: EmpresaTenant): void {
    const nuevo: 'TIENDA_PYME' | 'EMPRESA_FULL' =
      emp.perfil_operativo === 'TIENDA_PYME' ? 'EMPRESA_FULL' : 'TIENDA_PYME';
    this.http
      .patch<EmpresaTenant>(`${this.apiUrl}/${emp.id}/perfil-operativo`, { perfil_operativo: nuevo })
      .subscribe({
        next: (upd) => {
          this.notify.success(
            `"${emp.razon_social}" pasó a modo ${nuevo === 'TIENDA_PYME' ? '🏪 Tienda / PyME' : '🏢 ERP Empresa Full'}.`,
          );
          if (this.authService.empresaActiva()?.empresa_id === emp.id) {
            const actual = this.authService.empresaActiva()!;
            this.authService.seleccionarEmpresa({ ...actual, perfil_operativo: upd.perfil_operativo });
          }
          this.cargarEmpresas();
        },
        error: (err) => this.notify.error(err?.error?.message || 'Error cambiando perfil operativo'),
      });
  }

  copiarApiKey(key: string): void {
    navigator.clipboard?.writeText(key);
    this.notify.success('API Key copiada al portapapeles.');
  }

  async regenerarApiKey(emp: EmpresaTenant): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Regenerar API Key',
      message: `¿Regenerar la API Key de "${emp.razon_social}"? Las integraciones externas que usen la llave anterior dejarán de autenticar.`,
      confirmText: 'Sí, regenerar',
      intent: 'warning',
    });
    if (!ok) return;

    this.http.post<{ api_key: string }>(`${this.apiUrl}/${emp.id}/regenerar-api-key`, {}).subscribe({
      next: () => {
        this.notify.success('Nueva API Key generada correctamente.');
        this.cargarEmpresas();
      },
      error: (err) => {
        this.notify.error(err?.error?.message || 'Error regenerando API Key.');
      },
    });
  }

  async toggleEstadoEmpresa(emp: EmpresaTenant): Promise<void> {
    const nuevoEstado = !emp.activo;
    const accion = nuevoEstado ? 'reactivar' : 'suspender';
    const ok = await this.notify.confirm({
      title: `${nuevoEstado ? 'Activar' : 'Suspender'} Empresa`,
      message: `¿Confirmas ${accion} el tenant "${emp.razon_social}" (NIT ${emp.nit})?`,
      confirmText: nuevoEstado ? 'Activar' : 'Suspender',
      intent: nuevoEstado ? 'info' : 'danger',
    });
    if (!ok) return;

    this.http
      .patch<EmpresaTenant>(`${this.apiUrl}/${emp.id}/estado`, { activo: nuevoEstado })
      .subscribe({
        next: () => {
          this.notify.success(
            `Empresa "${emp.razon_social}" ${nuevoEstado ? 'activada' : 'suspendida'} correctamente.`,
          );
          this.cargarEmpresas();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'No se pudo actualizar el estado de la empresa.');
        },
      });
  }
}
