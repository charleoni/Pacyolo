import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentasService } from '../../../core/services/ventas.service';
import { InventariosService } from '../../../core/services/inventarios.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { ArticuloLookupModalComponent } from '../../../shared/components/articulo-lookup-modal.component';
import { imprimirElementoAislado } from '../../../core/utils/print.util';

@Component({
  selector: 'app-b2b-pipeline',
  standalone: true,
  imports: [CommonModule, FormsModule, TerceroLookupModalComponent, ArticuloLookupModalComponent],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-white flex items-center gap-2">
            <span>🔁</span>
            <span>Ciclo Comercial B2B: Cotización → Pedido → Remisión → Factura</span>
          </h2>
          <p class="text-[11px] text-slate-400">
            Cotiza con Listas de Precios, confirma Pedidos, despacha Remisiones (con salida Kardex 6135/1435 sin doble cobro) y factura en 1 clic.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" (click)="abrirNuevo('COTIZACION')" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">+ Cotización</button>
          <button type="button" (click)="abrirNuevo('PEDIDO')" class="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold cursor-pointer">+ Pedido</button>
          <button type="button" (click)="abrirNuevo('REMISION')" class="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer">+ Remisión Entrega</button>
        </div>
      </div>

      <!-- Filtros -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
          @for (tp of ['', 'COTIZACION', 'PEDIDO', 'REMISION']; track tp) {
            <button
              type="button"
              (click)="filtroTipo.set(tp)"
              [class]="filtroTipo() === tp ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'"
              class="px-3 py-1 rounded-lg font-semibold cursor-pointer"
            >
              {{ tp === '' ? 'Todos' : tp }}
            </button>
          }
        </div>
        <input
          type="text"
          [(ngModel)]="busqueda"
          placeholder="Buscar por consecutivo o cliente..."
          class="w-full sm:w-72 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
        />
      </div>

      <!-- Tabla B2B -->
      <div class="border border-slate-800 rounded-xl overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
            <tr>
              <th class="p-3">Documento</th>
              <th class="p-3">Fecha</th>
              <th class="p-3">Cliente</th>
              <th class="p-3">Bodega</th>
              <th class="p-3 text-right">Total</th>
              <th class="p-3 text-center">Estado</th>
              <th class="p-3 text-right">Flujo / Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            @for (d of documentosFiltrados(); track d.id) {
              <tr class="hover:bg-slate-800/30">
                <td class="p-3 font-mono font-bold text-white">
                  {{ d.consecutivo }}
                  <div class="text-[10px] text-indigo-400">{{ d.tipo_documento }}</div>
                </td>
                <td class="p-3 font-mono text-slate-300">{{ d.fecha_emision }}</td>
                <td class="p-3">
                  <div class="font-semibold text-white">{{ d.cliente?.razon_social || d.cliente?.nombre_completo }}</div>
                  <div class="text-[10px] font-mono text-slate-400">{{ d.cliente?.numero_identificacion }}</div>
                </td>
                <td class="p-3 text-slate-300">{{ d.bodega?.nombre || 'Principal' }}</td>
                <td class="p-3 text-right font-mono font-bold text-emerald-400">\${{ Number(d.total || 0).toLocaleString('es-CO') }}</td>
                <td class="p-3 text-center">
                  <span
                    [class]="
                      d.estado === 'FACTURADO' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' :
                      d.estado === 'ANULADO' ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' :
                      d.estado === 'CONVERTIDO' ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' :
                      'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    "
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                  >
                    {{ d.estado }}
                  </span>
                </td>
                <td class="p-3 text-right space-x-1 whitespace-nowrap">
                  @if (d.estado === 'APROBADO' || d.estado === 'ENTREGADA') {
                    @if (d.tipo_documento === 'COTIZACION') {
                      <button type="button" (click)="convertir(d, 'PEDIDO')" class="px-2 py-1 bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white rounded-lg cursor-pointer">➜ Pedido</button>
                    }
                    @if (d.tipo_documento === 'COTIZACION' || d.tipo_documento === 'PEDIDO') {
                      <button type="button" (click)="convertir(d, 'REMISION')" class="px-2 py-1 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white rounded-lg cursor-pointer">📦 Remitir</button>
                    }
                    <button type="button" (click)="convertir(d, 'FACTURA_VENTA')" class="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white rounded-lg font-bold cursor-pointer">🧾 Facturar</button>
                  }
                  <button type="button" (click)="docImprimir.set(d)" class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer">🖨️</button>
                  @if (d.estado === 'APROBADO' || d.estado === 'ENTREGADA') {
                    <button type="button" (click)="anular(d)" class="px-2 py-1 bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white rounded-lg cursor-pointer">🚫</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="p-8 text-center text-slate-500">No hay documentos B2B registrados aún.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL NUEVO DOCUMENTO B2B -->
    @if (modalNuevoVisible()) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" (click)="modalNuevoVisible.set(false)">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-4 text-xs" (click)="$event.stopPropagation()">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Nuevo Documento B2B — {{ form.tipo_documento }}</h3>
            <button type="button" (click)="modalNuevoVisible.set(false)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Cliente *</label>
              <button type="button" (click)="modalCliente.set(true)" class="w-full text-left bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white truncate cursor-pointer">
                🔍 {{ nombreCliente() }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Lista de Precios</label>
              <select [(ngModel)]="form.lista_precio_id" (ngModelChange)="recotizarLineas()" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                <option value="">Precio Base Catálogo</option>
                @for (lp of listasPrecios(); track lp.id) {
                  <option [value]="lp.id">{{ lp.nombre }} ({{ lp.canal }})</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Bodega Despacho</label>
              <select [(ngModel)]="form.bodega_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                @for (b of bodegas(); track b.id) {
                  <option [value]="b.id">{{ b.codigo }} - {{ b.nombre }}</option>
                }
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha Emisión</label>
              <input type="date" [(ngModel)]="form.fecha_emision" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha Vencimiento</label>
              <input type="date" [(ngModel)]="form.fecha_vencimiento" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Condición Pactada</label>
              <select [(ngModel)]="form.condicion_pago" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                <option value="CREDITO">Crédito</option>
                <option value="CONTADO">Contado</option>
              </select>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex justify-between items-center">
              <span class="font-bold text-slate-300 uppercase text-[10px]">Artículos del Documento</span>
              <button type="button" (click)="modalArticulos.set(true)" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold cursor-pointer">
                + Agregar Artículos
              </button>
            </div>

            <div class="border border-slate-800 rounded-xl overflow-x-auto">
              <table class="w-full text-left">
                <thead class="bg-slate-950 text-slate-400 text-[10px] uppercase">
                  <tr>
                    <th class="p-2.5">Artículo</th>
                    <th class="p-2.5 text-center w-24">Cantidad</th>
                    <th class="p-2.5 text-right w-28">Precio Unit</th>
                    <th class="p-2.5 text-center w-16">% Desc</th>
                    <th class="p-2.5 text-center w-14">IVA%</th>
                    <th class="p-2.5 text-right">Total</th>
                    <th class="p-2.5 w-8"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (l of form.lineas; track l.articulo_id; let i = $index) {
                    <tr>
                      <td class="p-2.5 text-white font-semibold">{{ l.nombre }}</td>
                      <td class="p-2.5"><input type="number" step="any" min="0.01" [(ngModel)]="l.cantidad" (ngModelChange)="recotizarLinea(i)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-center font-mono text-white" /></td>
                      <td class="p-2.5"><input type="number" min="0" [(ngModel)]="l.precio_unitario" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-right font-mono text-emerald-300" /></td>
                      <td class="p-2.5"><input type="number" min="0" max="100" [(ngModel)]="l.porcentaje_descuento" class="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-center font-mono text-amber-300" /></td>
                      <td class="p-2.5 text-center font-mono text-slate-400">{{ l.tarifa_iva }}%</td>
                      <td class="p-2.5 text-right font-mono font-bold text-white">\${{ totalLinea(l).toLocaleString('es-CO') }}</td>
                      <td class="p-2.5 text-center"><button type="button" (click)="form.lineas.splice(i, 1)" class="text-rose-400 cursor-pointer">✕</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="7" class="p-6 text-center text-slate-500">Agrega artículos para construir el documento.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-slate-800">
            <div class="text-base font-black font-mono text-emerald-400">
              TOTAL ESTIMADO: \${{ totalForm().toLocaleString('es-CO') }}
            </div>
            <div class="flex gap-2">
              <button type="button" (click)="modalNuevoVisible.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl cursor-pointer">Cancelar</button>
              <button type="button" (click)="guardarDocumento()" [disabled]="guardando()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl cursor-pointer">
                {{ guardando() ? 'Guardando...' : '💾 Emitir ' + form.tipo_documento }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL IMPRESIÓN DOCUMENTO B2B -->
    @if (docImprimir(); as doc) {
      <div class="fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" (click)="docImprimir.set(null)">
        <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-3" (click)="$event.stopPropagation()">
          <div class="flex justify-between items-center print:hidden">
            <span class="font-bold text-white">{{ doc.tipo_documento }} {{ doc.consecutivo }}</span>
            <div class="flex gap-2">
              <button type="button" (click)="imprimirDoc()" class="px-3 py-1.5 bg-indigo-600 text-white rounded-lg font-bold cursor-pointer">🖨️ Imprimir</button>
              <button type="button" (click)="docImprimir.set(null)" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
          </div>
          <div id="printable-doc-b2b" class="bg-white text-slate-950 p-6 rounded-xl text-xs space-y-4">
            <div class="flex justify-between border-b-2 border-slate-800 pb-3">
              <div>
                <div class="text-base font-black uppercase">{{ authService.empresaActiva()?.razon_social }}</div>
                <div>NIT: {{ authService.empresaActiva()?.nit }}</div>
              </div>
              <div class="text-right">
                <div class="font-black text-base">{{ doc.tipo_documento }} N° {{ doc.consecutivo }}</div>
                <div>Emisión: {{ doc.fecha_emision }} | Vence: {{ doc.fecha_vencimiento }}</div>
              </div>
            </div>
            <div>
              <div><b>Cliente:</b> {{ doc.cliente?.razon_social || doc.cliente?.nombre_completo }}</div>
              <div><b>NIT / CC:</b> {{ doc.cliente?.numero_identificacion }}</div>
            </div>
            <table class="w-full border border-slate-300 text-left">
              <thead class="bg-slate-100">
                <tr>
                  <th class="p-2 border-b">Descripción</th>
                  <th class="p-2 border-b text-center">Cant</th>
                  <th class="p-2 border-b text-right">Precio Unit</th>
                  <th class="p-2 border-b text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                @for (l of doc.lineas || []; track l.id) {
                  <tr class="border-b border-slate-200">
                    <td class="p-2">{{ l.articulo?.nombre }}</td>
                    <td class="p-2 text-center">{{ l.cantidad }}</td>
                    <td class="p-2 text-right">\${{ Number(l.precio_unitario).toLocaleString('es-CO') }}</td>
                    <td class="p-2 text-right font-bold">\${{ Number(l.total).toLocaleString('es-CO') }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <div class="text-right font-black text-sm">
              TOTAL {{ doc.tipo_documento }}: \${{ Number(doc.total).toLocaleString('es-CO') }}
            </div>
          </div>
        </div>
      </div>
    }

    <app-tercero-lookup-modal
      [(visible)]="modalCliente"
      [terceros]="terceros()"
      titulo="Seleccionar Cliente B2B"
      (seleccionado)="alSeleccionarCliente($event)"
    />
    <app-articulo-lookup-modal
      [(visible)]="modalArticulos"
      [articulos]="articulos()"
      modoSeleccion="MULTIPLE"
      titulo="Seleccionar Artículos B2B"
      (articulosSeleccionados)="alSeleccionarArticulos($event)"
    />
  `,
})
export class B2bPipelineComponent implements OnInit {
  readonly terceros = input<TerceroItem[]>([]);
  readonly articulos = input<any[]>([]);
  readonly bodegas = input<any[]>([]);
  readonly listasPrecios = input<any[]>([]);
  readonly facturado = output<void>();

  private readonly ventasService = inject(VentasService);
  private readonly invService = inject(InventariosService);
  public readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);

  readonly Number = Number;
  readonly documentos = signal<any[]>([]);
  readonly filtroTipo = signal<string>('');
  readonly modalNuevoVisible = signal(false);
  readonly modalCliente = signal(false);
  readonly modalArticulos = signal(false);
  readonly docImprimir = signal<any | null>(null);
  readonly guardando = signal(false);

  busqueda = '';
  form: any = {
    tipo_documento: 'COTIZACION',
    cliente_id: '',
    bodega_id: '',
    lista_precio_id: '',
    fecha_emision: new Date().toISOString().slice(0, 10),
    fecha_vencimiento: new Date().toISOString().slice(0, 10),
    condicion_pago: 'CREDITO',
    lineas: [],
  };

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.ventasService.listarDocumentosB2B().subscribe((res) => this.documentos.set(res || []));
  }

  readonly documentosFiltrados = computed(() => {
    const t = this.filtroTipo();
    const q = this.busqueda.toLowerCase().trim();
    return (this.documentos() || [])
      .filter((d) => !t || d.tipo_documento === t)
      .filter(
        (d) =>
          !q ||
          (d.consecutivo && d.consecutivo.toLowerCase().includes(q)) ||
          (d.cliente?.nombre_completo && d.cliente.nombre_completo.toLowerCase().includes(q)) ||
          (d.cliente?.numero_identificacion && d.cliente.numero_identificacion.toLowerCase().includes(q)),
      );
  });

  nombreCliente(): string {
    const cli = this.terceros().find((t) => t.id === this.form.cliente_id);
    return cli ? `${cli.numero_identificacion} - ${cli.razon_social || cli.nombre_completo}` : 'Seleccionar cliente...';
  }

  abrirNuevo(tipo: 'COTIZACION' | 'PEDIDO' | 'REMISION'): void {
    const hoy = new Date().toISOString().slice(0, 10);
    this.form = {
      tipo_documento: tipo,
      cliente_id: this.terceros()[0]?.id || '',
      bodega_id: this.bodegas()[0]?.id || '',
      lista_precio_id: (this.terceros()[0] as any)?.lista_precio_id || '',
      fecha_emision: hoy,
      fecha_vencimiento: hoy,
      condicion_pago: 'CREDITO',
      lineas: [],
    };
    this.modalNuevoVisible.set(true);
  }

  alSeleccionarCliente(t: any): void {
    this.form.cliente_id = t.id;
    if (t.lista_precio_id) {
      this.form.lista_precio_id = t.lista_precio_id;
      this.recotizarLineas();
    }
  }

  alSeleccionarArticulos(arts: any[]): void {
    for (const a of arts || []) {
      if (this.form.lineas.some((l: any) => l.articulo_id === a.id)) continue;
      this.form.lineas.push({
        articulo_id: a.id,
        nombre: a.nombre,
        cantidad: 1,
        precio_unitario: Number(a.precio_venta_sugerido || 0),
        porcentaje_descuento: 0,
        tarifa_iva: Number(a.tarifa_iva || 0),
        tarifa_inc: Number(a.tarifa_inc || 0),
      });
      this.recotizarLinea(this.form.lineas.length - 1);
    }
  }

  recotizarLineas(): void {
    for (let i = 0; i < this.form.lineas.length; i++) {
      this.recotizarLinea(i);
    }
  }

  recotizarLinea(idx: number): void {
    const lin = this.form.lineas[idx];
    if (!lin || !this.form.lista_precio_id) return;
    this.invService.cotizarPrecioLista(this.form.lista_precio_id, lin.articulo_id, Number(lin.cantidad || 1)).subscribe({
      next: (r) => {
        if (r?.precio_unitario !== undefined) {
          this.form.lineas[idx].precio_unitario = Number(r.precio_unitario);
        }
      },
      error: () => null,
    });
  }

  totalLinea(l: any): number {
    const net = Number(l.cantidad || 0) * Number(l.precio_unitario || 0) * (1 - Number(l.porcentaje_descuento || 0) / 100);
    return net * (1 + (Number(l.tarifa_iva || 0) + Number(l.tarifa_inc || 0)) / 100);
  }

  totalForm(): number {
    return (this.form.lineas || []).reduce((s: number, l: any) => s + this.totalLinea(l), 0);
  }

  guardarDocumento(): void {
    if (!this.form.cliente_id || !this.form.lineas.length) {
      this.notif.warning('Selecciona cliente y al menos un artículo.');
      return;
    }
    this.guardando.set(true);
    this.ventasService
      .crearDocumentoB2B({
        tipo_documento: this.form.tipo_documento,
        cliente_id: this.form.cliente_id,
        bodega_id: this.form.bodega_id || undefined,
        lista_precio_id: this.form.lista_precio_id || undefined,
        fecha_emision: this.form.fecha_emision,
        fecha_vencimiento: this.form.fecha_vencimiento,
        condicion_pago: this.form.condicion_pago,
        lineas: this.form.lineas.map((l: any) => ({
          articulo_id: l.articulo_id,
          cantidad: Number(l.cantidad),
          precio_unitario: Number(l.precio_unitario),
          porcentaje_descuento: Number(l.porcentaje_descuento || 0),
          tarifa_iva: Number(l.tarifa_iva || 0),
          tarifa_inc: Number(l.tarifa_inc || 0),
        })),
      })
      .subscribe({
        next: (doc) => {
          this.guardando.set(false);
          this.modalNuevoVisible.set(false);
          this.notif.success(`${doc.tipo_documento} ${doc.consecutivo} emitida correctamente.`);
          this.cargar();
          if (doc.tipo_documento === 'REMISION') this.facturado.emit();
        },
        error: (err) => {
          this.guardando.set(false);
          this.notif.error(err?.error?.message || 'Error al emitir documento B2B');
        },
      });
  }

  convertir(doc: any, destino: 'PEDIDO' | 'REMISION' | 'FACTURA_VENTA'): void {
    this.ventasService.convertirDocumentoB2B(doc.id, { destino }).subscribe({
      next: (res) => {
        const msg =
          destino === 'FACTURA_VENTA'
            ? `${doc.consecutivo} facturado como ${res?.factura_generada?.consecutivo}.`
            : `${doc.consecutivo} convertido a ${res?.documento_generado?.consecutivo}.`;
        this.notif.success(msg);
        this.cargar();
        this.facturado.emit();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo convertir el documento'),
    });
  }

  async anular(doc: any): Promise<void> {
    const confirmed = await this.notif.confirm({
      title: 'Anular Documento B2B',
      message: `¿Anular ${doc.consecutivo}? Si es Remisión, reingresará el inventario al Kardex y anulará su asiento de costo.`,
      confirmText: 'Sí, anular',
      intent: 'danger',
    });
    if (!confirmed) return;

    this.ventasService.anularDocumentoB2B(doc.id, 'Anulación B2B desde panel').subscribe({
      next: () => {
        this.notif.success(`${doc.consecutivo} anulado.`);
        this.cargar();
        this.facturado.emit();
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error al anular'),
    });
  }

  imprimirDoc(): void {
    imprimirElementoAislado('printable-doc-b2b', 'Documento B2B');
  }
}
