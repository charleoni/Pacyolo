import { Component, inject, model, output, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentasService } from '../../../core/services/ventas.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-resoluciones-dian-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-5 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>🏛️</span>
                <span>Resoluciones DIAN & Numeración Electrónica</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                Si aún no tienes autorización DIAN activa, usa el modo <b>SIN AUTORIZACIÓN (Local)</b> para numerar documentos y generar CUFE/XML UBL 2.1 sin bloqueos.
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <!-- Formulario Nueva / Editar Resolución -->
          <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div class="font-bold text-indigo-300 uppercase text-[10px] tracking-wider">
              {{ editandoId() ? 'Editar Resolución' : 'Nueva Resolución / Prefijo de Numeración' }}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Tipo Documento</label>
                <select [(ngModel)]="form.tipo_documento" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white">
                  <option value="FACTURA_VENTA">Factura de Venta</option>
                  <option value="TIQUETE_POS">Tiquete POS</option>
                  <option value="NOTA_CREDITO">Nota Crédito</option>
                  <option value="DOCUMENTO_SOPORTE">Documento Soporte</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Prefijo *</label>
                <input type="text" [(ngModel)]="form.prefijo" placeholder="FAC / SETP / POS" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono uppercase" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Ambiente DIAN</label>
                <select [(ngModel)]="form.ambiente" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white">
                  <option value="SIN_AUTORIZACION">🏠 Sin Autorización DIAN (Local)</option>
                  <option value="PRUEBAS_HABILITACION">🧪 Pruebas / Habilitación DIAN</option>
                  <option value="PRODUCCION">🏛️ Producción DIAN</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">N° Resolución (opcional local)</label>
                <input type="text" [(ngModel)]="form.numero_resolucion" placeholder="SIN-AUTORIZACION-LOCAL" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
              </div>

              <div>
                <label class="block text-slate-400 mb-1">Vigencia Desde</label>
                <input type="date" [(ngModel)]="form.fecha_vigencia_desde" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Vigencia Hasta</label>
                <input type="date" [(ngModel)]="form.fecha_vigencia_hasta" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Rango Desde / Hasta</label>
                <div class="flex gap-1.5">
                  <input type="number" min="1" [(ngModel)]="form.rango_desde" class="w-1/2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-white" />
                  <input type="number" min="1" [(ngModel)]="form.rango_hasta" class="w-1/2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-white" />
                </div>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Clave Técnica (si tiene DIAN)</label>
                <input type="text" [(ngModel)]="form.clave_tecnica" placeholder="Opcional..." class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div class="flex items-center gap-4">
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.predeterminada" class="rounded" />
                  <span>Usar como predeterminada</span>
                </label>
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="form.activa" class="rounded" />
                  <span>Activa</span>
                </label>
              </div>
              <div class="flex gap-2">
                @if (editandoId()) {
                  <button type="button" (click)="resetForm()" class="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg cursor-pointer">Cancelar edición</button>
                }
                <button type="button" (click)="guardar()" [disabled]="guardando()" class="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer">
                  {{ guardando() ? 'Guardando...' : (editandoId() ? 'Actualizar Resolución' : '+ Crear Resolución') }}
                </button>
              </div>
            </div>
          </div>

          <!-- Listado -->
          <div class="border border-slate-800 rounded-xl overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
                <tr>
                  <th class="p-2.5">Prefijo / Tipo</th>
                  <th class="p-2.5">N° Resolución</th>
                  <th class="p-2.5">Ambiente</th>
                  <th class="p-2.5">Vigencia</th>
                  <th class="p-2.5 text-center">Rango / Actual</th>
                  <th class="p-2.5 text-center">Estado</th>
                  <th class="p-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (r of resoluciones(); track r.id) {
                  <tr>
                    <td class="p-2.5">
                      <span class="font-mono font-bold text-white">{{ r.prefijo }}</span>
                      @if (r.predeterminada) {
                        <span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px]">DEFAULT</span>
                      }
                      <div class="text-[10px] text-slate-400">{{ r.tipo_documento }}</div>
                    </td>
                    <td class="p-2.5 font-mono text-slate-300">{{ r.numero_resolucion }}</td>
                    <td class="p-2.5">
                      <span [class]="r.ambiente === 'PRODUCCION' ? 'text-emerald-300' : r.ambiente === 'PRUEBAS_HABILITACION' ? 'text-cyan-300' : 'text-amber-300'" class="font-semibold">
                        {{ r.ambiente }}
                      </span>
                    </td>
                    <td class="p-2.5 font-mono text-[11px] text-slate-400">{{ r.fecha_vigencia_desde }} a {{ r.fecha_vigencia_hasta }}</td>
                    <td class="p-2.5 text-center font-mono">
                      {{ r.rango_desde }} - {{ r.rango_hasta }}
                      <div class="text-[10px] text-indigo-300">Actual: {{ r.consecutivo_actual }}</div>
                    </td>
                    <td class="p-2.5 text-center">
                      <span [class]="r.activa ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'" class="px-2 py-0.5 rounded-full text-[10px]">
                        {{ r.activa ? 'ACTIVA' : 'INACTIVA' }}
                      </span>
                      @if (r.en_uso) {
                        <span class="ml-1 text-[10px] text-cyan-400" title="Con facturas emitidas">🔒 ({{ r.usos_count }})</span>
                      }
                    </td>
                    <td class="p-2.5 text-right space-x-2">
                      <button type="button" (click)="editar(r)" class="text-indigo-400 hover:underline cursor-pointer">Editar</button>
                      @if (!r.en_uso) {
                        <button type="button" (click)="eliminar(r)" class="text-rose-400 hover:underline cursor-pointer">Eliminar</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="p-6 text-center text-slate-500">
                      Sin resoluciones configuradas. El sistema numera localmente FAC-XXXX y POS-XXXX con CUFE local sin bloqueos.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    }
  `,
})
export class ResolucionesDianModalComponent {
  readonly visible = model<boolean>(false);
  readonly actualizado = output<void>();

  private readonly ventasService = inject(VentasService);
  private readonly notif = inject(NotificationService);

  readonly resoluciones = signal<any[]>([]);
  readonly editandoId = signal<string | null>(null);
  readonly guardando = signal(false);

  form: any = this.emptyForm();

  constructor() {
    effect(() => {
      if (this.visible()) this.cargar();
    });
  }

  private emptyForm() {
    const hoy = new Date().toISOString().slice(0, 10);
    const fin = `${new Date().getFullYear() + 2}-12-31`;
    return {
      tipo_documento: 'FACTURA_VENTA',
      prefijo: 'FAC',
      numero_resolucion: 'SIN-AUTORIZACION-LOCAL',
      fecha_resolucion: hoy,
      fecha_vigencia_desde: hoy,
      fecha_vigencia_hasta: fin,
      rango_desde: 1,
      rango_hasta: 100000,
      consecutivo_actual: 0,
      clave_tecnica: '',
      ambiente: 'SIN_AUTORIZACION',
      activa: true,
      predeterminada: true,
    };
  }

  cargar(): void {
    this.ventasService.listarResolucionesDian().subscribe((res) => this.resoluciones.set(res || []));
  }

  resetForm(): void {
    this.editandoId.set(null);
    this.form = this.emptyForm();
  }

  editar(r: any): void {
    this.editandoId.set(r.id);
    this.form = {
      tipo_documento: r.tipo_documento,
      prefijo: r.prefijo,
      numero_resolucion: r.numero_resolucion,
      fecha_resolucion: r.fecha_resolucion,
      fecha_vigencia_desde: r.fecha_vigencia_desde,
      fecha_vigencia_hasta: r.fecha_vigencia_hasta,
      rango_desde: Number(r.rango_desde),
      rango_hasta: Number(r.rango_hasta),
      consecutivo_actual: Number(r.consecutivo_actual),
      clave_tecnica: r.clave_tecnica || '',
      ambiente: r.ambiente || 'SIN_AUTORIZACION',
      activa: Boolean(r.activa),
      predeterminada: Boolean(r.predeterminada),
    };
  }

  guardar(): void {
    if (!this.form.prefijo?.trim()) {
      this.notif.warning('El prefijo es obligatorio.');
      return;
    }
    const payload = {
      ...this.form,
      prefijo: this.form.prefijo.trim().toUpperCase(),
      numero_resolucion: this.form.numero_resolucion?.trim() || 'SIN-AUTORIZACION-LOCAL',
      rango_desde: Number(this.form.rango_desde || 1),
      rango_hasta: Number(this.form.rango_hasta || 100000),
      consecutivo_actual: Number(this.form.consecutivo_actual || 0),
      clave_tecnica: this.form.clave_tecnica?.trim() || undefined,
    };
    this.guardando.set(true);
    const id = this.editandoId();
    const obs = id
      ? this.ventasService.actualizarResolucionDian(id, payload)
      : this.ventasService.crearResolucionDian(payload);
    obs.subscribe({
      next: () => {
        this.guardando.set(false);
        this.notif.success(id ? 'Resolución actualizada.' : 'Resolución registrada.');
        this.resetForm();
        this.cargar();
        this.actualizado.emit();
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err?.error?.message || 'Error guardando resolución DIAN');
      },
    });
  }

  eliminar(r: any): void {
    this.ventasService.eliminarResolucionDian(r.id).subscribe({
      next: () => {
        this.notif.success('Resolución eliminada.');
        this.cargar();
        this.actualizado.emit();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo eliminar'),
    });
  }
}
