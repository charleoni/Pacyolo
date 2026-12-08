import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TributarioService } from '../../../core/services/tributario.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-pre-auditoria-tributaria',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 text-xs shadow-xl">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h3 class="text-base font-bold text-white flex items-center gap-2">
            <span>🩺</span>
            <span>Auditoría Pre-Tributaria & Semáforo DIAN</span>
          </h3>
          <p class="text-slate-400 mt-0.5">
            Verifica líneas contables de impuestos sin Tercero o sin Base Gravable, datos DIAN de terceros y cuentas operativas sin mapeo antes de declarar o emitir Exógena.
          </p>
        </div>

        <div class="flex items-end gap-2">
          <div>
            <label class="block text-slate-400 mb-1">Año Gravable</label>
            <input
              type="number"
              [(ngModel)]="anio"
              class="w-24 bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono"
            />
          </div>
          <button
            type="button"
            (click)="ejecutar()"
            [disabled]="cargando()"
            class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50"
          >
            {{ cargando() ? 'Auditando...' : '🔍 Ejecutar Auditoría' }}
          </button>
        </div>
      </div>

      @if (resultado()) {
        <!-- Semáforo Global -->
        <div
          class="p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4"
          [class]="resultado()!.semaforo === 'VERDE'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : resultado()!.semaforo === 'AMARILLO'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'"
        >
          <div class="flex items-center gap-3">
            <span class="text-2xl">
              {{ resultado()!.semaforo === 'VERDE' ? '🟢' : resultado()!.semaforo === 'AMARILLO' ? '🟡' : '🔴' }}
            </span>
            <div>
              <div class="font-black text-sm">
                Semáforo Tributario: {{ resultado()!.semaforo }} (Año {{ resultado()!.anio }})
              </div>
              <div class="text-[11px] opacity-90">
                {{
                  resultado()!.semaforo === 'VERDE'
                    ? 'Contabilidad saneada: lista para declaraciones DIAN y Exógena.'
                    : resultado()!.semaforo === 'AMARILLO'
                      ? 'Sin errores críticos de terceros/bases, pero hay cuentas operativas por mapear a conceptos DIAN.'
                      : 'Hallazgos críticos detectados: corrige los asientos o terceros señalados antes de emitir medios magnéticos o certificados.'
                }}
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center font-mono">
            <div class="bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-800">
              <div class="text-[10px] text-slate-400">Sin Tercero</div>
              <div class="text-sm font-black text-white">{{ resultado()!.resumen.lineas_sin_tercero }}</div>
            </div>
            <div class="bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-800">
              <div class="text-[10px] text-slate-400">Sin Base Gravable</div>
              <div class="text-sm font-black text-white">{{ resultado()!.resumen.retenciones_sin_base }}</div>
            </div>
            <div class="bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-800">
              <div class="text-[10px] text-slate-400">Terceros DIAN</div>
              <div class="text-sm font-black text-white">{{ resultado()!.resumen.terceros_incompletos }}</div>
            </div>
            <div class="bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-800">
              <div class="text-[10px] text-slate-400">Sin Mapeo DIAN</div>
              <div class="text-sm font-black text-white">{{ resultado()!.resumen.cuentas_sin_mapeo_dian }}</div>
            </div>
          </div>
        </div>

        <!-- Tabs internos de hallazgos -->
        <div class="flex flex-wrap gap-2">
          <button type="button" (click)="vista.set('sin_tercero')" [class]="vista() === 'sin_tercero' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
            Líneas sin Tercero ({{ resultado()!.resumen.lineas_sin_tercero }})
          </button>
          <button type="button" (click)="vista.set('sin_base')" [class]="vista() === 'sin_base' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
            Retenciones sin Base ({{ resultado()!.resumen.retenciones_sin_base }})
          </button>
          <button type="button" (click)="vista.set('terceros')" [class]="vista() === 'terceros' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
            Terceros Incompletos DIAN ({{ resultado()!.resumen.terceros_incompletos }})
          </button>
          <button type="button" (click)="vista.set('mapeos')" [class]="vista() === 'mapeos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'" class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer">
            Cuentas sin Mapeo ({{ resultado()!.resumen.cuentas_sin_mapeo_dian }})
          </button>
        </div>

        <!-- Detalles por categoría -->
        @if (vista() === 'sin_tercero') {
          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Fecha</th>
                  <th class="py-2 px-3">Comprobante</th>
                  <th class="py-2 px-3">Cuenta PUC</th>
                  <th class="py-2 px-3 text-right">Débito</th>
                  <th class="py-2 px-3 text-right">Crédito</th>
                  <th class="py-2 px-3">Observación</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (h of resultado()!.detalle.lineas_sin_tercero; track h.linea_id) {
                  <tr>
                    <td class="py-2 px-3 font-mono">{{ h.fecha_contable }}</td>
                    <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ h.numero_comprobante }}</td>
                    <td class="py-2 px-3 font-mono">{{ h.cuenta_codigo }} · {{ h.cuenta_nombre }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ h.debito | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ h.credito | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-rose-300">{{ h.motivo }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="py-6 text-center text-emerald-400">Sin líneas tributarias huérfanas de tercero.</td></tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (vista() === 'sin_base') {
          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Fecha</th>
                  <th class="py-2 px-3">Comprobante</th>
                  <th class="py-2 px-3">Cuenta PUC</th>
                  <th class="py-2 px-3">Tercero</th>
                  <th class="py-2 px-3 text-right">Retención</th>
                  <th class="py-2 px-3 text-right">Base Impuesto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (h of resultado()!.detalle.retenciones_sin_base; track h.linea_id) {
                  <tr>
                    <td class="py-2 px-3 font-mono">{{ h.fecha_contable }}</td>
                    <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ h.numero_comprobante }}</td>
                    <td class="py-2 px-3 font-mono">{{ h.cuenta_codigo }} · {{ h.cuenta_nombre }}</td>
                    <td class="py-2 px-3">{{ h.tercero_nombre || 'Sin tercero' }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ (h.credito || h.debito) | number:'1.2-2' }}</td>
                    <td class="py-2 px-3 text-right font-mono text-rose-400 font-bold">$ {{ h.base_impuesto | number:'1.2-2' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="py-6 text-center text-emerald-400">Todas las retenciones tienen base gravable registrada.</td></tr>
                }
              </tbody>
            </table>
          </div>
        } @else if (vista() === 'terceros') {
          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Identificación</th>
                  <th class="py-2 px-3">Tercero</th>
                  <th class="py-2 px-3">Campos Faltantes para Exógena DIAN</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (t of resultado()!.detalle.terceros_incompletos; track t.tercero_id) {
                  <tr>
                    <td class="py-2 px-3 font-mono">{{ t.tipo_identificacion || '?' }} {{ t.numero_identificacion }}</td>
                    <td class="py-2 px-3 font-medium text-white">{{ t.nombre }}</td>
                    <td class="py-2 px-3">
                      <div class="flex flex-wrap gap-1">
                        @for (c of t.campos_faltantes; track c) {
                          <span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]">{{ c }}</span>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="3" class="py-6 text-center text-emerald-400">Todos los terceros activos del año cumplen campos DIAN.</td></tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="overflow-x-auto border border-slate-800 rounded-xl">
            <table class="w-full text-left text-slate-300">
              <thead class="bg-slate-950 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-3">Cuenta PUC</th>
                  <th class="py-2 px-3">Nombre</th>
                  <th class="py-2 px-3">Formato Sugerido</th>
                  <th class="py-2 px-3 text-right">Movimiento Neto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                @for (c of resultado()!.detalle.cuentas_sin_mapeo_dian; track c.cuenta_id) {
                  <tr>
                    <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ c.codigo }}</td>
                    <td class="py-2 px-3">{{ c.nombre }}</td>
                    <td class="py-2 px-3 font-mono">Formato {{ c.formato_sugerido }}</td>
                    <td class="py-2 px-3 text-right font-mono">$ {{ c.movimiento_neto | number:'1.2-2' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="py-6 text-center text-emerald-400">Todas las cuentas operativas con movimiento están mapeadas.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </div>
  `,
})
export class PreAuditoriaTributariaComponent implements OnInit {
  private readonly tributarioService = inject(TributarioService);
  private readonly authService = inject(AuthService);
  private readonly notificaciones = inject(NotificationService);

  anio = new Date().getFullYear();
  readonly cargando = signal(false);
  readonly resultado = signal<any | null>(null);
  readonly vista = signal<'sin_tercero' | 'sin_base' | 'terceros' | 'mapeos'>('sin_tercero');

  constructor() {
    effect(() => {
      const emp = this.authService.empresaActiva();
      if (emp?.empresa_id) {
        this.ejecutar();
      }
    });
  }

  ngOnInit(): void {
    if (this.authService.empresaActiva()?.empresa_id) {
      this.ejecutar();
    }
  }

  ejecutar(): void {
    this.cargando.set(true);
    this.tributarioService.preAuditoria(this.anio).subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.resultado.set(res);
      },
      error: (err) => {
        this.cargando.set(false);
        this.notificaciones.error('Error ejecutando Pre-Auditoría', err.error?.message || err.message);
      },
    });
  }
}
