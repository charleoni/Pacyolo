import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuditoriaEnterpriseService } from '../../../core/services/auditoria-enterprise.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent } from '../../../shared/components/puc-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-auditoria-enterprise-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent],
  template: `
    <div class="p-6 max-w-7xl mx-auto space-y-6">
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white flex items-center gap-2">
            <span>🛡️</span>
            <span>Auditoría Enterprise, Inmutabilidad & Exportación XBRL</span>
          </h1>
          <p class="text-sm text-slate-400 mt-1">
            Pruebas sustantivas de Revisoría Fiscal, cadena SHA-256 en pistas de auditoría y taxonomía Supersociedades STORM.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="tabActivo.set('AUDITORIA')"
            [class]="tabActivo() === 'AUDITORIA' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            🔍 Pruebas Sustantivas
          </button>
          <button
            type="button"
            (click)="tabActivo.set('XBRL')"
            [class]="tabActivo() === 'XBRL' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            🧬 Exportación XBRL
          </button>
          <button
            type="button"
            (click)="tabActivo.set('HISTORIAL')"
            [class]="tabActivo() === 'HISTORIAL' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'"
            class="px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            📜 Certificaciones
          </button>
        </div>
      </div>

      @if (tabActivo() === 'AUDITORIA') {
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex items-end gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Fecha de Corte Auditoría</label>
                <input
                  type="date"
                  [ngModel]="fechaCorteAuditoria()"
                  (ngModelChange)="fechaCorteAuditoria.set($event)"
                  class="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="button"
                (click)="ejecutarAuditoria()"
                [disabled]="cargando()"
                class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                {{ cargando() ? 'Ejecutando pruebas...' : '⚡ Ejecutar Auditoría Completa & Certificar' }}
              </button>
            </div>

            @if (resultadoAuditoria()) {
              <button
                type="button"
                (click)="imprimirCertificado()"
                class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                🖨️ Imprimir Dictamen & Certificado
              </button>
            }
          </div>

          @if (resultadoAuditoria(); as res) {
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <div class="text-xs text-slate-400">Puntaje de Salud Contable</div>
                <div class="text-3xl font-bold text-white mt-1">{{ res.certificacion.puntaje_salud }} / 100</div>
                <div class="mt-2">
                  <span
                    [class]="
                      res.certificacion.dictamen === 'LIMPIO'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : res.certificacion.dictamen === 'CON_SALVEDADES'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    "
                    class="px-2 py-0.5 rounded text-xs font-semibold border"
                  >
                    {{ res.certificacion.dictamen }}
                  </span>
                </div>
              </div>

              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <div class="text-xs text-slate-400">Partida Doble (Sumas Iguales)</div>
                <div class="text-lg font-bold mt-1" [class]="res.resumen_pruebas.partida_doble.cumple ? 'text-emerald-400' : 'text-rose-400'">
                  {{ res.resumen_pruebas.partida_doble.cumple ? '✅ 100% Cuadrado' : '❌ Descuadre' }}
                </div>
                <div class="text-xs text-slate-400 mt-1">
                  {{ res.resumen_pruebas.partida_doble.total_asientos_revisados }} comprobantes auditados
                </div>
              </div>

              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <div class="text-xs text-slate-400">Inmutabilidad SHA-256 (Pistas)</div>
                <div class="text-lg font-bold mt-1" [class]="res.resumen_pruebas.inmutabilidad.integridad_verificada ? 'text-emerald-400' : 'text-rose-400'">
                  {{ res.resumen_pruebas.inmutabilidad.integridad_verificada ? '🔒 Cadena Íntegra' : '⚠️ Alteración Detectada' }}
                </div>
                <div class="text-xs text-slate-400 mt-1">
                  {{ res.resumen_pruebas.inmutabilidad.registros_sellados_sha256 }} sellados SHA-256
                </div>
              </div>

              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <div class="text-xs text-slate-400">Hallazgos Totales</div>
                <div class="text-3xl font-bold text-white mt-1">{{ res.hallazgos.length }}</div>
                <div class="text-xs text-slate-400 mt-1 font-mono truncate">
                  Sello: {{ res.certificacion.hash_certificacion.slice(0, 16) }}...
                </div>
              </div>
            </div>

            <!-- Cuadre Contabilidad vs Auxiliares -->
            <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
              <h3 class="text-sm font-semibold text-white mb-3">Cuadre Contabilidad General vs. Submódulos Auxiliares</h3>
              <div class="overflow-x-auto">
                <table class="w-full text-xs text-left">
                  <thead class="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th class="py-2">Módulo / Cuenta Control</th>
                      <th class="py-2 text-right">Saldo Contable (PUC)</th>
                      <th class="py-2 text-right">Saldo Auxiliar</th>
                      <th class="py-2 text-right">Diferencia</th>
                      <th class="py-2 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60 text-slate-200">
                    @for (c of res.resumen_pruebas.cuadre_auxiliares.comparativos; track c.modulo) {
                      <tr>
                        <td class="py-2 font-medium">{{ c.modulo }}</td>
                        <td class="py-2 text-right font-mono">{{ c.saldo_contable | number:'1.2-2' }}</td>
                        <td class="py-2 text-right font-mono">{{ c.saldo_auxiliar | number:'1.2-2' }}</td>
                        <td class="py-2 text-right font-mono">{{ c.diferencia | number:'1.2-2' }}</td>
                        <td class="py-2 text-center">
                          <span [class]="c.cuadra ? 'text-emerald-400' : 'text-rose-400 font-semibold'">
                            {{ c.cuadra ? '✅ Cuadra' : '❌ Descuadre' }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Lista de Hallazgos -->
            @if (res.hallazgos.length > 0) {
              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <h3 class="text-sm font-semibold text-amber-300 mb-3">Detalle de Hallazgos & Banderas Rojas</h3>
                <div class="space-y-2 max-h-80 overflow-y-auto">
                  @for (h of res.hallazgos; track $index) {
                    <div class="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-start justify-between gap-4">
                      <div>
                        <div class="text-xs font-semibold text-white">
                          [{{ h.categoria }}] {{ h.titulo }}
                        </div>
                        <div class="text-xs text-slate-400 mt-0.5">{{ h.detalle }}</div>
                      </div>
                      <span
                        [class]="
                          h.severidad === 'CRITICA'
                            ? 'bg-rose-500/20 text-rose-300'
                            : h.severidad === 'ALTA'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                        "
                        class="px-2 py-0.5 rounded text-[11px] font-semibold shrink-0"
                      >
                        {{ h.severidad }}
                      </span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Área imprimible oculta en pantalla / visible en impresión formal -->
            <div id="certificado-auditoria-print" class="hidden print:block bg-white text-black p-8">
              <div class="border-b-2 border-black pb-4 mb-4 flex justify-between">
                <div>
                  <h2 class="text-xl font-bold">{{ res.empresa?.razon_social || 'EMPRESA PACYOLO' }}</h2>
                  <p class="text-sm">NIT: {{ res.empresa?.nit }}</p>
                  <p class="text-xs">{{ res.empresa?.direccion }} | Tel: {{ res.empresa?.telefono }}</p>
                </div>
                <div class="text-right">
                  <div class="text-sm font-bold">CERTIFICADO DE AUDITORÍA ENTERPRISE</div>
                  <div class="text-xs">Consecutivo: {{ res.certificacion.consecutivo }}</div>
                  <div class="text-xs">Fecha de Corte: {{ res.certificacion.fecha_corte }}</div>
                </div>
              </div>
              <p class="text-sm mb-3">
                Dictamen Técnico: <strong>{{ res.certificacion.dictamen }}</strong> |
                Puntaje de Salud Contable: <strong>{{ res.certificacion.puntaje_salud }}/100</strong>
              </p>
              <p class="text-xs font-mono mb-4">Hash SHA-256: {{ res.certificacion.hash_certificacion }}</p>
              <table class="w-full text-xs border-collapse border border-black mb-6">
                <thead>
                  <tr class="bg-gray-100">
                    <th class="border border-black p-1.5 text-left">Prueba / Módulo</th>
                    <th class="border border-black p-1.5 text-right">Saldo PUC</th>
                    <th class="border border-black p-1.5 text-right">Saldo Auxiliar</th>
                    <th class="border border-black p-1.5 text-center">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of res.resumen_pruebas.cuadre_auxiliares.comparativos; track c.modulo) {
                    <tr>
                      <td class="border border-black p-1.5">{{ c.modulo }}</td>
                      <td class="border border-black p-1.5 text-right">{{ c.saldo_contable | number:'1.2-2' }}</td>
                      <td class="border border-black p-1.5 text-right">{{ c.saldo_auxiliar | number:'1.2-2' }}</td>
                      <td class="border border-black p-1.5 text-center">{{ c.cuadra ? 'CUADRA' : 'DESCUADRE' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <div class="grid grid-cols-3 gap-6 mt-12 text-center text-xs">
                <div class="border-t border-black pt-2">Elaboró (Sistema / Auditor)</div>
                <div class="border-t border-black pt-2">Revisó (Contador Público)</div>
                <div class="border-t border-black pt-2">Aprobó (Revisor Fiscal)</div>
              </div>
            </div>
          }
        </div>
      }

      @if (tabActivo() === 'XBRL') {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 class="text-base font-semibold text-white">Generador XBRL Supersociedades</h2>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Taxonomía NIIF</label>
              <select
                [ngModel]="grupoNiif()"
                (ngModelChange)="grupoNiif.set($event)"
                class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="GRUPO_2_PYMES">Grupo 2 - NIIF para Pymes (ifrs-smes)</option>
                <option value="GRUPO_1_PLENAS">Grupo 1 - NIIF Plenas (ifrs-full)</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Fecha Inicio</label>
                <input
                  type="date"
                  [ngModel]="xbrlInicio()"
                  (ngModelChange)="xbrlInicio.set($event)"
                  class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Fecha Corte</label>
                <input
                  type="date"
                  [ngModel]="xbrlCorte()"
                  (ngModelChange)="xbrlCorte.set($event)"
                  class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label class="block text-xs text-slate-400 mb-1">Código CIIU Principal</label>
              <input
                type="text"
                [ngModel]="codigoCiiu()"
                (ngModelChange)="codigoCiiu.set($event)"
                class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="button"
              (click)="generarXbrl()"
              [disabled]="cargando()"
              class="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold transition cursor-pointer"
            >
              🧬 Generar Instancia XBRL XML
            </button>

            @if (resultadoXbrl()) {
              <button
                type="button"
                (click)="descargarXmlXbrl()"
                class="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                ⬇️ Descargar {{ resultadoXbrl().archivo_nombre }}
              </button>
            }
          </div>

          <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-semibold text-white">Mapeo PUC → Etiquetas Taxonomía XBRL</h2>
              <button
                type="button"
                (click)="abrirLookupPuc.set(true)"
                class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg text-xs font-semibold cursor-pointer"
              >
                🔍 Seleccionar Cuenta PUC
              </button>
            </div>

            @if (cuentaPucSeleccionada()) {
              <div class="p-3 bg-slate-950 border border-indigo-500/40 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <div class="text-[11px] text-slate-400">Cuenta PUC</div>
                  <div class="text-xs font-semibold text-white">
                    {{ cuentaPucSeleccionada().codigo }} - {{ cuentaPucSeleccionada().nombre }}
                  </div>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">Estado Financiero</label>
                  <select
                    [ngModel]="nuevoMapeoEstado()"
                    (ngModelChange)="nuevoMapeoEstado.set($event)"
                    class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white"
                  >
                    <option value="ESF">ESF (Situación Financiera)</option>
                    <option value="ERI">ERI (Resultado Integral)</option>
                    <option value="EFE">EFE (Flujos de Efectivo)</option>
                    <option value="ECP">ECP (Cambios Patrimonio)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">Etiqueta XBRL (Ej: Assets)</label>
                  <input
                    type="text"
                    [ngModel]="nuevoMapeoEtiqueta()"
                    (ngModelChange)="nuevoMapeoEtiqueta.set($event)"
                    placeholder="CashAndCashEquivalents"
                    class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  (click)="guardarMapeoXbrl()"
                  class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  💾 Guardar Mapeo
                </button>
              </div>
            }

            @if (resultadoXbrl(); as xbrl) {
              <div class="bg-slate-950 border border-slate-800 rounded-lg p-4">
                <h3 class="text-xs font-semibold text-slate-300 mb-2">Vista Previa Hechos XBRL Generados</h3>
                <div class="max-h-60 overflow-y-auto">
                  <table class="w-full text-xs">
                    <thead class="text-slate-400 border-b border-slate-800">
                      <tr>
                        <th class="py-1.5 text-left">Etiqueta Taxonomía</th>
                        <th class="py-1.5 text-left">Contexto</th>
                        <th class="py-1.5 text-right">Valor (COP)</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/50 text-slate-200">
                      @for (c of xbrl.conceptos; track c.tag) {
                        <tr>
                          <td class="py-1.5 font-mono text-indigo-300">{{ c.tag }}</td>
                          <td class="py-1.5 text-slate-400">{{ c.context }}</td>
                          <td class="py-1.5 text-right font-mono">{{ c.valor | number:'1.2-2' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }

            @if (mapeosXbrl().length > 0) {
              <div class="overflow-x-auto">
                <table class="w-full text-xs text-left">
                  <thead class="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th class="py-2">PUC</th>
                      <th class="py-2">Grupo NIIF</th>
                      <th class="py-2">Estado</th>
                      <th class="py-2">Etiqueta XBRL</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/60 text-slate-300">
                    @for (m of mapeosXbrl(); track m.id) {
                      <tr>
                        <td class="py-2 font-mono">{{ m.puc?.codigo }} - {{ m.puc?.nombre }}</td>
                        <td class="py-2">{{ m.grupo_niif }}</td>
                        <td class="py-2">{{ m.estado_financiero }}</td>
                        <td class="py-2 font-mono text-emerald-300">{{ m.etiqueta_xbrl }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </div>
      }

      @if (tabActivo() === 'HISTORIAL') {
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h2 class="text-base font-semibold text-white mb-4">Historial de Certificaciones Emitidas</h2>
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="text-slate-400 border-b border-slate-800">
                <tr>
                  <th class="py-2">Consecutivo</th>
                  <th class="py-2">Fecha Corte</th>
                  <th class="py-2">Dictamen</th>
                  <th class="py-2 text-center">Puntaje</th>
                  <th class="py-2">Sello SHA-256</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60 text-slate-200">
                @for (cert of certificaciones(); track cert.id) {
                  <tr>
                    <td class="py-2.5 font-mono font-semibold">{{ cert.consecutivo }}</td>
                    <td class="py-2.5">{{ cert.fecha_corte }}</td>
                    <td class="py-2.5">{{ cert.dictamen }}</td>
                    <td class="py-2.5 text-center font-bold">{{ cert.puntaje_salud }}/100</td>
                    <td class="py-2.5 font-mono text-slate-400">{{ cert.hash_certificacion }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-6 text-center text-slate-500">
                      Aún no se han emitido certificaciones de auditoría.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>

    <app-puc-lookup-modal
      [(visible)]="abrirLookupPuc"
      [cuentas]="cuentasPuc()"
      (cuentaSeleccionada)="onSeleccionarPuc($event)"
    />
  `,
})
export class AuditoriaEnterpriseAdminComponent implements OnInit {
  private readonly service = inject(AuditoriaEnterpriseService);
  private readonly notify = inject(NotificationService);

  tabActivo = signal<'AUDITORIA' | 'XBRL' | 'HISTORIAL'>('AUDITORIA');
  cargando = signal(false);

  fechaCorteAuditoria = signal(new Date().toISOString().slice(0, 10));
  resultadoAuditoria = signal<any | null>(null);
  certificaciones = signal<any[]>([]);

  grupoNiif = signal<'GRUPO_1_PLENAS' | 'GRUPO_2_PYMES'>('GRUPO_2_PYMES');
  xbrlInicio = signal(`${new Date().getFullYear()}-01-01`);
  xbrlCorte = signal(new Date().toISOString().slice(0, 10));
  codigoCiiu = signal('6201');
  resultadoXbrl = signal<any | null>(null);
  mapeosXbrl = signal<any[]>([]);
  cuentasPuc = signal<any[]>([]);

  abrirLookupPuc = signal(false);
  cuentaPucSeleccionada = signal<any | null>(null);
  nuevoMapeoEstado = signal('ESF');
  nuevoMapeoEtiqueta = signal('');

  ngOnInit(): void {
    this.cargarHistorial();
    this.cargarMapeos();
    this.service.listarCuentasPuc().subscribe({
      next: (data) => this.cuentasPuc.set(data || []),
    });
  }

  cargarHistorial(): void {
    this.service.listarCertificaciones().subscribe({
      next: (data) => this.certificaciones.set(data),
    });
  }

  cargarMapeos(): void {
    this.service.listarMapeosXbrl().subscribe({
      next: (data) => this.mapeosXbrl.set(data),
    });
  }

  ejecutarAuditoria(): void {
    this.cargando.set(true);
    this.service.ejecutarYCertificar(this.fechaCorteAuditoria()).subscribe({
      next: (res) => {
        this.resultadoAuditoria.set(res);
        this.cargarHistorial();
        this.cargando.set(false);
        this.notify.success(`Auditoría completada: ${res.certificacion.dictamen} (${res.certificacion.puntaje_salud}/100)`);
      },
      error: (err) => {
        this.cargando.set(false);
        this.notify.error(err?.error?.message || 'Error ejecutando auditoría');
      },
    });
  }

  imprimirCertificado(): void {
    imprimirElementoAislado('certificado-auditoria-print', 'Certificado de Auditoría Enterprise');
  }

  generarXbrl(): void {
    this.cargando.set(true);
    this.service
      .exportarXbrl({
        fecha_inicio: this.xbrlInicio(),
        fecha_corte: this.xbrlCorte(),
        grupo_niif: this.grupoNiif(),
        codigo_ciiu: this.codigoCiiu(),
      })
      .subscribe({
        next: (res) => {
          this.resultadoXbrl.set(res);
          this.cargando.set(false);
          this.notify.success('Instancia XBRL Supersociedades generada.');
        },
        error: (err) => {
          this.cargando.set(false);
          this.notify.error(err?.error?.message || 'Error generando XBRL');
        },
      });
  }

  descargarXmlXbrl(): void {
    const res = this.resultadoXbrl();
    if (!res?.xml) return;
    const blob = new Blob([res.xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.archivo_nombre || 'exportacion_xbrl.xml';
    a.click();
    URL.revokeObjectURL(url);
  }

  onSeleccionarPuc(cuenta: any): void {
    this.cuentaPucSeleccionada.set(cuenta);
    this.abrirLookupPuc.set(false);
  }

  guardarMapeoXbrl(): void {
    const cuenta = this.cuentaPucSeleccionada();
    if (!cuenta || !this.nuevoMapeoEtiqueta().trim()) {
      this.notify.warning('Selecciona una cuenta PUC e ingresa la etiqueta XBRL.');
      return;
    }
    this.service
      .guardarMapeoXbrl({
        puc_id: cuenta.id,
        grupo_niif: this.grupoNiif(),
        etiqueta_xbrl: this.nuevoMapeoEtiqueta().trim(),
        estado_financiero: this.nuevoMapeoEstado(),
      })
      .subscribe({
        next: () => {
          this.notify.success('Mapeo XBRL guardado.');
          this.nuevoMapeoEtiqueta.set('');
          this.cuentaPucSeleccionada.set(null);
          this.cargarMapeos();
        },
        error: (err) => this.notify.error(err?.error?.message || 'Error guardando mapeo XBRL'),
      });
  }
}
