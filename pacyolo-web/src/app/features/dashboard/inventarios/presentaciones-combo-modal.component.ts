import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ArticuloItem,
  ComboComponenteItem,
  InventariosService,
  PresentacionArticuloItem,
} from '../../../core/services/inventarios.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-presentaciones-combo-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (visible() && articulo(); as art) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>📦</span>
                <span>Presentaciones & Receta/Combo — {{ art.nombre }}</span>
              </h3>
              <p class="text-[11px] text-slate-400 font-mono">
                SKU: {{ art.codigo }} | Stock base: {{ art.stock_actual }} | Precio base: \${{ Number(art.precio_venta_sugerido || 0).toLocaleString('es-CO') }}
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <!-- Pestañas internas -->
          <div class="flex gap-2 border-b border-slate-800 pb-2">
            <button
              type="button"
              (click)="tab.set('presentaciones')"
              [class]="tab() === 'presentaciones' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            >
              📏 Multi-Presentaciones (Paca / Fracción / Docena)
            </button>
            <button
              type="button"
              (click)="tab.set('combo')"
              [class]="tab() === 'combo' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'"
              class="px-3 py-1.5 rounded-lg font-bold cursor-pointer"
            >
              🍱 Receta / Combo Descontable
            </button>
          </div>

          @if (tab() === 'presentaciones') {
            <div class="space-y-4">
              <p class="text-[11px] text-slate-400">
                Configura cómo vendes este producto en mostrador: ej. <b>Caja x12</b> (factor 12), <b>Medio Metro</b> (factor 0.5), <b>Libra 500g</b> (factor 0.5). El POS descontará automáticamente según el factor.
              </p>

              <!-- Formulario agregar -->
              <div class="grid grid-cols-12 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3 items-end">
                <div class="col-span-4">
                  <label class="block text-[10px] text-slate-400 mb-1">Nombre Presentación *</label>
                  <input type="text" [(ngModel)]="nuevaPres.nombre" placeholder="Ej: Six-Pack / Medio Metro" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
                </div>
                <div class="col-span-3">
                  <label class="block text-[10px] text-slate-400 mb-1">Código Barras (opc)</label>
                  <input type="text" [(ngModel)]="nuevaPres.codigo_barras" placeholder="770..." class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
                <div class="col-span-2">
                  <label class="block text-[10px] text-slate-400 mb-1">Factor Base *</label>
                  <input type="number" step="any" min="0.0001" [(ngModel)]="nuevaPres.factor_conversion" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-amber-300" />
                </div>
                <div class="col-span-2">
                  <label class="block text-[10px] text-slate-400 mb-1">Precio Venta *</label>
                  <input type="number" min="0" [(ngModel)]="nuevaPres.precio_venta" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-emerald-300" />
                </div>
                <div class="col-span-1">
                  <button
                    type="button"
                    (click)="agregarPresentacion()"
                    [disabled]="guardando()"
                    class="w-full py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div class="border border-slate-800 rounded-xl overflow-hidden">
                <table class="w-full text-left">
                  <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th class="p-2.5">Presentación</th>
                      <th class="p-2.5">Código Barras</th>
                      <th class="p-2.5 text-right">Factor Stock</th>
                      <th class="p-2.5 text-right">Precio Venta</th>
                      <th class="p-2.5 text-center">Estado</th>
                      <th class="p-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    @for (p of presentaciones(); track p.id) {
                      <tr>
                        <td class="p-2.5 font-semibold text-white">{{ p.nombre }}</td>
                        <td class="p-2.5 font-mono text-slate-400">{{ p.codigo_barras || '—' }}</td>
                        <td class="p-2.5 text-right font-mono text-amber-300">x {{ p.factor_conversion }}</td>
                        <td class="p-2.5 text-right font-mono text-emerald-400 font-bold">
                          \${{ Number(p.precio_venta).toLocaleString('es-CO') }}
                        </td>
                        <td class="p-2.5 text-center">
                          <span [class]="p.activo ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'" class="px-2 py-0.5 rounded-full text-[10px]">
                            {{ p.activo ? 'ACTIVA' : 'INACTIVA' }}
                          </span>
                          @if (p.en_uso) {
                            <span class="ml-1 text-[10px] text-cyan-400" title="Utilizada en ventas">🔒</span>
                          }
                        </td>
                        <td class="p-2.5 text-right space-x-2">
                          <button type="button" (click)="toggleEstadoPresentacion(p)" class="text-amber-400 hover:underline cursor-pointer">
                            {{ p.activo ? 'Inactivar' : 'Activar' }}
                          </button>
                          @if (!p.en_uso) {
                            <button type="button" (click)="eliminarPresentacion(p)" class="text-rose-400 hover:underline cursor-pointer">
                              Eliminar
                            </button>
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="p-6 text-center text-slate-500">
                          Este producto aún no tiene presentaciones adicionales configuradas.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          @if (tab() === 'combo') {
            <div class="space-y-4">
              <p class="text-[11px] text-slate-400">
                Define ingredientes o componentes que se descargarán automáticamente del inventario al vender este ítem (ej. <b>Combo Desayuno Panadería = 1 Café + 2 Panes</b>, o <b>Kit Ferretería</b>).
              </p>

              <div class="space-y-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                @for (comp of componentesForm(); track $index) {
                  <div class="grid grid-cols-12 gap-2 items-center">
                    <select [(ngModel)]="comp.componente_articulo_id" class="col-span-8 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white">
                      <option value="">Seleccione componente...</option>
                      @for (cand of candidatosCombo(); track cand.id) {
                        <option [value]="cand.id">[{{ cand.codigo }}] {{ cand.nombre }} (Stk: {{ cand.stock_actual }})</option>
                      }
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      [(ngModel)]="comp.cantidad"
                      placeholder="Cant"
                      class="col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-amber-300"
                    />
                    <button type="button" (click)="quitarComponente($index)" class="col-span-1 text-rose-400 cursor-pointer">✕</button>
                  </div>
                } @empty {
                  <div class="text-center text-slate-500 py-3">Sin componentes configurados (el producto descuenta su propio stock si es inventariable).</div>
                }

                <div class="flex justify-between pt-2">
                  <button type="button" (click)="agregarComponente()" class="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg font-semibold cursor-pointer">
                    + Agregar Componente
                  </button>
                  <button type="button" (click)="guardarCombo()" [disabled]="guardando()" class="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg cursor-pointer">
                    {{ guardando() ? 'Guardando...' : '💾 Guardar Receta / Combo' }}
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class PresentacionesComboModalComponent {
  readonly visible = model<boolean>(false);
  readonly articulo = input<ArticuloItem | null>(null);
  readonly articulos = input<ArticuloItem[]>([]);
  readonly actualizado = output<void>();

  private readonly invService = inject(InventariosService);
  private readonly notif = inject(NotificationService);

  readonly Number = Number;
  readonly tab = signal<'presentaciones' | 'combo'>('presentaciones');
  readonly presentaciones = signal<PresentacionArticuloItem[]>([]);
  readonly componentesForm = signal<Array<{ componente_articulo_id: string; cantidad: number }>>([]);
  readonly guardando = signal(false);

  nuevaPres = {
    nombre: '',
    codigo_barras: '',
    factor_conversion: 1,
    precio_venta: 0,
  };

  constructor() {
    effect(() => {
      const vis = this.visible();
      const art = this.articulo();
      if (vis && art) {
        this.cargarDatos(art.id);
      }
    });
  }

  candidatosCombo(): ArticuloItem[] {
    const idActual = this.articulo()?.id;
    return (this.articulos() || []).filter((a) => a.id !== idActual && a.activo !== false);
  }

  cargarDatos(articuloId: string): void {
    this.invService.listarPresentaciones(articuloId).subscribe((res) => this.presentaciones.set(res));
    this.invService.obtenerComponentesCombo(articuloId).subscribe((res: ComboComponenteItem[]) => {
      this.componentesForm.set(
        res.map((r) => ({
          componente_articulo_id: r.componente_articulo_id,
          cantidad: Number(r.cantidad),
        })),
      );
    });
  }

  agregarPresentacion(): void {
    const art = this.articulo();
    if (!art || !this.nuevaPres.nombre.trim()) {
      this.notif.warning('Ingresa el nombre de la presentación.');
      return;
    }
    this.guardando.set(true);
    this.invService
      .crearPresentacion({
        articulo_id: art.id,
        nombre: this.nuevaPres.nombre.trim(),
        codigo_barras: this.nuevaPres.codigo_barras?.trim() || undefined,
        factor_conversion: Number(this.nuevaPres.factor_conversion || 1),
        precio_venta: Number(this.nuevaPres.precio_venta || 0),
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.nuevaPres = { nombre: '', codigo_barras: '', factor_conversion: 1, precio_venta: 0 };
          this.notif.success('Presentación agregada.');
          this.cargarDatos(art.id);
          this.actualizado.emit();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notif.error(err.error?.message || 'Error al crear presentación');
        },
      });
  }

  toggleEstadoPresentacion(p: PresentacionArticuloItem): void {
    this.invService.actualizarPresentacion(p.id, { activo: !p.activo }).subscribe({
      next: () => {
        const art = this.articulo();
        if (art) this.cargarDatos(art.id);
        this.actualizado.emit();
      },
      error: (err) => this.notif.error(err.error?.message || 'Error al actualizar estado'),
    });
  }

  eliminarPresentacion(p: PresentacionArticuloItem): void {
    this.invService.eliminarPresentacion(p.id).subscribe({
      next: () => {
        this.notif.success('Presentación eliminada.');
        const art = this.articulo();
        if (art) this.cargarDatos(art.id);
        this.actualizado.emit();
      },
      error: (err) => this.notif.error(err.error?.message || 'No fue posible eliminar la presentación'),
    });
  }

  agregarComponente(): void {
    const first = this.candidatosCombo()[0];
    this.componentesForm.set([
      ...this.componentesForm(),
      { componente_articulo_id: first?.id || '', cantidad: 1 },
    ]);
  }

  quitarComponente(idx: number): void {
    const list = [...this.componentesForm()];
    list.splice(idx, 1);
    this.componentesForm.set(list);
  }

  guardarCombo(): void {
    const art = this.articulo();
    if (!art) return;
    const validos = this.componentesForm().filter((c) => c.componente_articulo_id && Number(c.cantidad) > 0);
    this.guardando.set(true);
    this.invService.guardarComponentesCombo(art.id, validos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.notif.success('Receta / Combo guardada exitosamente.');
        this.actualizado.emit();
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err.error?.message || 'Error al guardar combo');
      },
    });
  }
}
