import { Component, computed, input, model, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ArticuloItem } from '../../../core/services/inventarios.service';
import { AuthService } from '../../../core/services/auth.service';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

interface EtiquetaSeleccionada {
  articulo: ArticuloItem;
  copias: number;
}

@Component({
  selector: 'app-etiquetas-barras-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (visible()) {
      <div class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="visible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-4" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span>🏷️</span>
                <span>Impresión de Etiquetas & Códigos de Barras</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                Ideal para góndolas, empaques de panadería, tornillería de ferretería y productos de salón/tienda.
              </p>
            </div>
            <button type="button" (click)="visible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <!-- Selector -->
            <div class="lg:col-span-5 space-y-3">
              <input
                type="text"
                [(ngModel)]="filtro"
                placeholder="Buscar artículo por SKU, código de barras o nombre..."
                class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <div class="border border-slate-800 rounded-xl max-h-64 overflow-y-auto divide-y divide-slate-800/70 bg-slate-950/50">
                @for (art of articulosFiltrados(); track art.id) {
                  <div class="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-800/40">
                    <div class="min-w-0">
                      <div class="font-semibold text-white truncate">{{ art.nombre }}</div>
                      <div class="text-[10px] font-mono text-slate-400">
                        SKU: {{ art.codigo }} {{ art.codigo_barras ? '| EAN: ' + art.codigo_barras : '' }}
                      </div>
                    </div>
                    <button
                      type="button"
                      (click)="agregarArticulo(art)"
                      class="px-2.5 py-1 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      + Añadir
                    </button>
                  </div>
                }
              </div>

              @if (seleccionados().length > 0) {
                <div class="space-y-2 border border-slate-800 rounded-xl p-3 bg-slate-950/70">
                  <div class="font-bold text-slate-300 uppercase text-[10px]">Cola de Impresión ({{ totalEtiquetas() }} etiquetas)</div>
                  @for (s of seleccionados(); track s.articulo.id; let i = $index) {
                    <div class="flex items-center justify-between gap-2">
                      <span class="truncate text-slate-200">{{ s.articulo.nombre }}</span>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min="1"
                          max="60"
                          [(ngModel)]="s.copias"
                          (ngModelChange)="seleccionados.set([...seleccionados()])"
                          class="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-center font-mono text-white"
                        />
                        <button type="button" (click)="quitar(i)" class="text-rose-400 hover:text-rose-300 cursor-pointer">✕</button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Vista Previa Imprimible -->
            <div class="lg:col-span-7 space-y-3">
              <div class="flex items-center justify-between">
                <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="mostrarPrecio" class="rounded" />
                  <span>Mostrar Precio de Venta</span>
                </label>
                <button
                  type="button"
                  (click)="imprimir()"
                  [disabled]="etiquetasExpandidas().length === 0"
                  class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold rounded-xl cursor-pointer"
                >
                  🖨️ Imprimir {{ etiquetasExpandidas().length }} Etiquetas
                </button>
              </div>

              <div id="hoja-etiquetas-barras" class="bg-white text-slate-950 p-4 rounded-xl border border-slate-300 min-h-[260px]">
                @if (etiquetasExpandidas().length === 0) {
                  <div class="text-center text-slate-400 py-16">
                    Añade artículos de la lista izquierda para generar la plantilla de códigos de barras.
                  </div>
                } @else {
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    @for (et of etiquetasExpandidas(); track $index) {
                      <div class="border border-dashed border-slate-400 rounded-lg p-2.5 flex flex-col justify-between text-center break-inside-avoid">
                        <div class="text-[9px] uppercase tracking-wider text-slate-500 truncate">
                          {{ nombreEmpresa() }}
                        </div>
                        <div class="font-bold text-[11px] leading-tight text-slate-900 line-clamp-2 my-1">
                          {{ et.nombre }}
                        </div>
                        <svg viewBox="0 0 180 42" class="w-full h-9 mx-auto">
                          @for (bar of generarBarras(et.codigo_barras || et.codigo); track $index) {
                            <rect [attr.x]="bar.x" y="2" [attr.width]="bar.w" height="36" fill="#0f172a" />
                          }
                        </svg>
                        <div class="font-mono text-[10px] tracking-widest text-slate-800">
                          {{ et.codigo_barras || et.codigo }}
                        </div>
                        @if (mostrarPrecio) {
                          <div class="font-mono font-black text-sm text-slate-950 mt-0.5">
                            \${{ Number(et.precio_venta_sugerido || 0).toLocaleString('es-CO') }}
                          </div>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class EtiquetasBarrasModalComponent {
  readonly visible = model<boolean>(false);
  readonly articulos = input<ArticuloItem[]>([]);

  readonly Number = Number;
  filtro = '';
  mostrarPrecio = true;
  readonly seleccionados = signal<EtiquetaSeleccionada[]>([]);

  constructor(private readonly authService: AuthService) {}

  nombreEmpresa(): string {
    return this.authService.empresaActiva()?.razon_social || 'PACYOLO';
  }

  articulosFiltrados(): ArticuloItem[] {
    const q = this.filtro.toLowerCase().trim();
    return (this.articulos() || [])
      .filter((a) => a.activo !== false)
      .filter(
        (a) =>
          !q ||
          a.codigo.toLowerCase().includes(q) ||
          a.nombre.toLowerCase().includes(q) ||
          (a.codigo_barras && a.codigo_barras.toLowerCase().includes(q)),
      )
      .slice(0, 40);
  }

  readonly totalEtiquetas = computed(() =>
    this.seleccionados().reduce((s, x) => s + Math.max(1, Number(x.copias || 1)), 0),
  );

  readonly etiquetasExpandidas = computed(() => {
    const out: ArticuloItem[] = [];
    for (const s of this.seleccionados()) {
      const count = Math.min(60, Math.max(1, Number(s.copias || 1)));
      for (let i = 0; i < count; i++) out.push(s.articulo);
    }
    return out;
  });

  agregarArticulo(art: ArticuloItem): void {
    const list = [...this.seleccionados()];
    const idx = list.findIndex((x) => x.articulo.id === art.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], copias: list[idx].copias + 1 };
    } else {
      list.push({ articulo: art, copias: 2 });
    }
    this.seleccionados.set(list);
  }

  quitar(idx: number): void {
    const list = [...this.seleccionados()];
    list.splice(idx, 1);
    this.seleccionados.set(list);
  }

  generarBarras(texto: string): Array<{ x: number; w: number }> {
    const code = (texto || '0000').toUpperCase();
    const bars: Array<{ x: number; w: number }> = [
      { x: 6, w: 2 },
      { x: 10, w: 1.2 },
    ];
    let pos = 14;
    for (let i = 0; i < code.length && pos < 166; i++) {
      const ch = code.charCodeAt(i);
      const pattern = [(ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1];
      for (const w of pattern) {
        if (pos + w >= 168) break;
        bars.push({ x: pos, w });
        pos += w + (((ch + pos) % 2) + 1.2);
      }
    }
    bars.push({ x: 170, w: 1.5 }, { x: 173, w: 2 });
    return bars;
  }

  imprimir(): void {
    imprimirElementoAislado('hoja-etiquetas-barras', 'Etiquetas de Código de Barras');
  }
}
