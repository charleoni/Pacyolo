import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ArticuloItem, InventariosService } from '../../../core/services/inventarios.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-listas-precios-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-5 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>💲</span>
                <span>Listas de Precios por Canal & Escalas de Volumen</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                Crea tarifas diferenciadas (Mostrador, Mayorista, VIP, B2B) con descuento global o precios por cantidad mínima.
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Listado + Formulario Lista -->
            <div class="lg:col-span-5 space-y-3">
              <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                <div class="font-bold text-indigo-300 uppercase text-[10px]">
                  {{ editandoId() ? 'Editar Lista' : 'Nueva Lista de Precios' }}
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <input type="text" [(ngModel)]="form.codigo" placeholder="Código (LP-MAYOR)" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono uppercase" />
                  <select [(ngModel)]="form.canal" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white">
                    <option value="POS">POS Mostrador</option>
                    <option value="MAYORISTA">Mayorista</option>
                    <option value="B2B">Empresas B2B</option>
                    <option value="VIP">Clientes VIP</option>
                    <option value="E_COMMERCE">Domicilio / Web</option>
                  </select>
                  <input type="text" [(ngModel)]="form.nombre" placeholder="Nombre Lista *" class="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
                  <div class="col-span-2 flex items-center gap-2">
                    <span class="text-slate-400 whitespace-nowrap">% Ajuste global:</span>
                    <input type="number" [(ngModel)]="form.porcentaje_ajuste_global" placeholder="-10" class="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono text-amber-300" />
                    <span class="text-[10px] text-slate-500">(-10 = 10% dto sobre precio base)</span>
                  </div>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                  @if (editandoId()) {
                    <button type="button" (click)="resetForm()" class="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-lg cursor-pointer">Cancelar</button>
                  }
                  <button type="button" (click)="guardarLista()" [disabled]="guardando()" class="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg cursor-pointer">
                    {{ editandoId() ? 'Actualizar' : '+ Crear Lista' }}
                  </button>
                </div>
              </div>

              <div class="border border-slate-800 rounded-xl divide-y divide-slate-800/70 bg-slate-950/50 max-h-72 overflow-y-auto">
                @for (lp of listas(); track lp.id) {
                  <div
                    (click)="seleccionarLista(lp)"
                    [class]="listaActiva()?.id === lp.id ? 'bg-indigo-600/20 border-l-2 border-indigo-500' : 'hover:bg-slate-800/40'"
                    class="p-3 cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div>
                      <div class="font-bold text-white flex items-center gap-1.5">
                        <span>{{ lp.nombre }}</span>
                        @if (lp.en_uso) {
                          <span title="En uso por clientes/documentos" class="text-[10px] text-cyan-400">🔒</span>
                        }
                      </div>
                      <div class="text-[10px] font-mono text-slate-400">
                        {{ lp.codigo }} | {{ lp.canal }} | Ajuste: {{ lp.porcentaje_ajuste_global }}%
                      </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0" (click)="$event.stopPropagation()">
                      <button type="button" (click)="editarLista(lp)" class="text-indigo-400 hover:underline cursor-pointer">✏️</button>
                      @if (!lp.en_uso) {
                        <button type="button" (click)="eliminarLista(lp)" class="text-rose-400 hover:underline cursor-pointer">✕</button>
                      }
                    </div>
                  </div>
                } @empty {
                  <div class="p-6 text-center text-slate-500">Sin listas de precios creadas aún.</div>
                }
              </div>
            </div>

            <!-- Escalas por Artículo y Volumen -->
            <div class="lg:col-span-7 bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
              @if (listaActiva(); as la) {
                <div class="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <div class="font-bold text-white">Tarifas Específicas — {{ la.nombre }}</div>
                    <div class="text-[10px] text-slate-400">Define precios por cantidad mínima (ej. desde 12 unds = precio mayorista).</div>
                  </div>
                  <button type="button" (click)="agregarItem()" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 rounded-lg font-semibold cursor-pointer">
                    + Añadir Escala
                  </button>
                </div>

                <div class="max-h-72 overflow-y-auto space-y-2">
                  @for (it of itemsForm(); track $index) {
                    <div class="grid grid-cols-12 gap-2 items-center">
                      <select [(ngModel)]="it.articulo_id" class="col-span-6 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white">
                        @for (a of articulos(); track a.id) {
                          <option [value]="a.id">[{{ a.codigo }}] {{ a.nombre }} (Base: \${{ Number(a.precio_venta_sugerido).toLocaleString('es-CO') }})</option>
                        }
                      </select>
                      <input type="number" step="any" min="0.01" [(ngModel)]="it.cantidad_minima" placeholder="Cant Min" class="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-amber-300" title="Cantidad mínima" />
                      <input type="number" min="0" [(ngModel)]="it.precio_unitario" placeholder="Precio" class="col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-right font-mono text-emerald-300" title="Precio unitario" />
                      <button type="button" (click)="quitarItem($index)" class="col-span-1 text-rose-400 cursor-pointer">✕</button>
                    </div>
                  } @empty {
                    <div class="py-10 text-center text-slate-500">
                      Sin escalas específicas; se aplicará el ajuste global ({{ la.porcentaje_ajuste_global }}%) sobre el precio base.
                    </div>
                  }
                </div>

                <div class="flex justify-end pt-2 border-t border-slate-800">
                  <button type="button" (click)="guardarItems()" [disabled]="guardando()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl cursor-pointer">
                    💾 Guardar Escalas de Precios
                  </button>
                </div>
              } @else {
                <div class="py-20 text-center text-slate-500">
                  Selecciona una lista a la izquierda para configurar precios específicos y tramos por volumen.
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ListasPreciosModalComponent {
  readonly visible = model<boolean>(false);
  readonly articulos = input<ArticuloItem[]>([]);
  readonly actualizado = output<void>();

  private readonly invService = inject(InventariosService);
  private readonly notif = inject(NotificationService);

  readonly Number = Number;
  readonly listas = signal<any[]>([]);
  readonly listaActiva = signal<any | null>(null);
  readonly itemsForm = signal<Array<{ articulo_id: string; cantidad_minima: number; precio_unitario: number }>>([]);
  readonly editandoId = signal<string | null>(null);
  readonly guardando = signal(false);

  form: any = { codigo: '', nombre: '', canal: 'MAYORISTA', porcentaje_ajuste_global: 0 };

  constructor() {
    effect(() => {
      if (this.visible()) this.cargar();
    });
  }

  cargar(): void {
    this.invService.listarListasPrecios().subscribe((res) => {
      this.listas.set(res || []);
      const cur = this.listaActiva();
      if (cur) {
        const refreshed = (res || []).find((l: any) => l.id === cur.id);
        if (refreshed) this.seleccionarLista(refreshed);
      } else if (res?.length > 0) {
        this.seleccionarLista(res[0]);
      }
    });
  }

  resetForm(): void {
    this.editandoId.set(null);
    this.form = { codigo: '', nombre: '', canal: 'MAYORISTA', porcentaje_ajuste_global: 0 };
  }

  seleccionarLista(lp: any): void {
    this.listaActiva.set(lp);
    this.itemsForm.set(
      (lp.items || []).map((it: any) => ({
        articulo_id: it.articulo_id,
        cantidad_minima: Number(it.cantidad_minima || 1),
        precio_unitario: Number(it.precio_unitario || 0),
      })),
    );
  }

  editarLista(lp: any): void {
    this.editandoId.set(lp.id);
    this.form = {
      codigo: lp.codigo,
      nombre: lp.nombre,
      canal: lp.canal,
      porcentaje_ajuste_global: Number(lp.porcentaje_ajuste_global || 0),
    };
  }

  guardarLista(): void {
    if (!this.form.codigo?.trim() || !this.form.nombre?.trim()) {
      this.notif.warning('Código y nombre son obligatorios.');
      return;
    }
    this.guardando.set(true);
    const id = this.editandoId();
    const obs = id
      ? this.invService.actualizarListaPrecio(id, this.form)
      : this.invService.crearListaPrecio(this.form);
    obs.subscribe({
      next: () => {
        this.guardando.set(false);
        this.resetForm();
        this.notif.success(id ? 'Lista actualizada.' : 'Lista de precios creada.');
        this.cargar();
        this.actualizado.emit();
      },
      error: (err) => {
        this.guardando.set(false);
        this.notif.error(err?.error?.message || 'Error guardando lista de precios');
      },
    });
  }

  eliminarLista(lp: any): void {
    this.invService.eliminarListaPrecio(lp.id).subscribe({
      next: () => {
        if (this.listaActiva()?.id === lp.id) this.listaActiva.set(null);
        this.notif.success('Lista eliminada.');
        this.cargar();
        this.actualizado.emit();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo eliminar lista'),
    });
  }

  agregarItem(): void {
    const first = this.articulos()[0];
    this.itemsForm.set([
      ...this.itemsForm(),
      {
        articulo_id: first?.id || '',
        cantidad_minima: 12,
        precio_unitario: Number(first?.precio_venta_sugerido || 0),
      },
    ]);
  }

  quitarItem(idx: number): void {
    const list = [...this.itemsForm()];
    list.splice(idx, 1);
    this.itemsForm.set(list);
  }

  guardarItems(): void {
    const la = this.listaActiva();
    if (!la) return;
    this.guardando.set(true);
    this.invService
      .guardarItemsListaPrecio(
        la.id,
        this.itemsForm().filter((x) => x.articulo_id),
      )
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.notif.success('Tarifas por volumen guardadas.');
          this.cargar();
          this.actualizado.emit();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notif.error(err?.error?.message || 'Error guardando ítems');
        },
      });
  }
}
