import { Component, OnInit, input, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NominaService } from '../../../core/services/nomina.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-nomina-libranzas-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5 text-xs">
      <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-4">
        <div>
          <h2 class="text-lg font-bold text-white">💳 Libranzas, Préstamos Internos y Embargos Judiciales</h2>
          <p class="text-slate-400">
            Las cuotas activas se descuentan automáticamente al liquidar la nómina y reducen saldo al causar (CAU)
          </p>
        </div>
        <button
          (click)="abrirNuevo()"
          class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer"
        >
          + Nueva Libranza / Préstamo
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-slate-300">
          <thead class="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
            <tr>
              <th class="py-2.5 px-3">Empleado / Contrato</th>
              <th class="py-2.5 px-3">Concepto</th>
              <th class="py-2.5 px-3">Descripción</th>
              <th class="py-2.5 px-3 text-right">Valor Total</th>
              <th class="py-2.5 px-3 text-right">Cuota</th>
              <th class="py-2.5 px-3 text-right">Saldo Pend.</th>
              <th class="py-2.5 px-3 text-center">Cuotas</th>
              <th class="py-2.5 px-3 text-center">Estado</th>
              <th class="py-2.5 px-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/60">
            @for (lib of libranzas(); track lib.id) {
              <tr>
                <td class="py-2.5 px-3">
                  <div class="font-bold text-white">{{ lib.contrato?.empleado?.nombre_completo }}</div>
                  <div class="text-[10px] font-mono text-indigo-300">{{ lib.contrato?.codigo_contrato }}</div>
                </td>
                <td class="py-2.5 px-3 font-mono font-bold">{{ lib.codigo_concepto }}</td>
                <td class="py-2.5 px-3">{{ lib.descripcion }}</td>
                <td class="py-2.5 px-3 text-right font-mono">$ {{ Number(lib.valor_total) | number:'1.0-0' }}</td>
                <td class="py-2.5 px-3 text-right font-mono text-amber-300">$ {{ Number(lib.valor_cuota) | number:'1.0-0' }}</td>
                <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-400">$ {{ Number(lib.saldo_pendiente) | number:'1.0-0' }}</td>
                <td class="py-2.5 px-3 text-center font-mono">{{ lib.cuotas_pagadas }} / {{ lib.cuotas_totales }}</td>
                <td class="py-2.5 px-3 text-center">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    [class]="lib.estado === 'ACTIVO' ? 'bg-emerald-500/10 text-emerald-400' : lib.estado === 'PAGADO' ? 'bg-indigo-500/10 text-indigo-300' : 'bg-amber-500/10 text-amber-300'"
                  >
                    {{ lib.estado }}
                  </span>
                </td>
                <td class="py-2.5 px-3 text-right">
                  @if (lib.estado === 'ACTIVO') {
                    <button (click)="cambiarEstado(lib, 'SUSPENDIDO')" class="px-2.5 py-1 bg-amber-600/20 text-amber-300 border border-amber-500/30 rounded-lg font-semibold cursor-pointer">⏸️ Pausar</button>
                  } @else if (lib.estado === 'SUSPENDIDO') {
                    <button (click)="cambiarEstado(lib, 'ACTIVO')" class="px-2.5 py-1 bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-lg font-semibold cursor-pointer">▶️ Reactivar</button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="9" class="py-8 text-center text-slate-500">No hay libranzas ni préstamos registrados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL NUEVA LIBRANZA (CON LOOKUP DE CONTRATO / EMPLEADO SIN <select> MASIVO) -->
    @if (modalAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-4 text-xs">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <h3 class="text-base font-bold text-white">Registrar Libranza, Préstamo o Embargo</h3>
            <button (click)="modalAbierto.set(false)" class="text-slate-400 hover:text-white text-lg cursor-pointer">✕</button>
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-semibold">Empleado / Contrato Activo *</label>
            <div class="flex gap-2">
              <div class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 truncate">
                {{ contratoElegido() ? contratoElegido()!.codigo_contrato + ' — ' + contratoElegido()!.empleado?.nombre_completo : 'Seleccione contrato...' }}
              </div>
              <button type="button" (click)="lookupContratoAbierto.set(true)" class="px-3 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">🔍 Buscar Contrato</button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Tipo / Código Concepto</label>
              <select [(ngModel)]="codigoConcepto" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                <option value="LIBRANZA">LIBRANZA (Crédito / Cooperativa)</option>
                <option value="EMBARGO">EMBARGO (Orden Judicial)</option>
                <option value="OTRAS_DED">OTRAS_DED (Préstamo Interno)</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Fecha Inicio Descuento</label>
              <input type="date" [(ngModel)]="fechaInicio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div class="col-span-2">
              <label class="block text-slate-400 mb-1">Descripción *</label>
              <input type="text" [(ngModel)]="descripcion" placeholder="Ej: Préstamo calamidad / Libranza Bancolombia" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor Total ($) *</label>
              <input type="number" min="1" [(ngModel)]="valorTotal" (ngModelChange)="recalcularCuota()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Número de Cuotas *</label>
              <input type="number" min="1" [(ngModel)]="cuotasTotales" (ngModelChange)="recalcularCuota()" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
            </div>
            <div class="col-span-2">
              <label class="block text-slate-400 mb-1">Valor Cuota por Nómina ($) *</label>
              <input type="number" min="1" [(ngModel)]="valorCuota" class="w-full bg-slate-800 border border-slate-700 text-emerald-300 rounded-xl px-3 py-2 font-mono font-bold" />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button (click)="modalAbierto.set(false)" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cancelar</button>
            <button (click)="guardar()" [disabled]="!contratoElegido() || !descripcion.trim()" class="px-5 py-2 bg-emerald-600 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">Guardar Libranza</button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL BUSCADOR DE CONTRATO (ENTERPRISE LOOKUP PATTERN) -->
    @if (lookupContratoAbierto()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-5 space-y-3 text-xs">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-white">🔍 Seleccionar Contrato Activo</h3>
            <button (click)="lookupContratoAbierto.set(false)" class="text-slate-400 hover:text-white text-lg cursor-pointer">✕</button>
          </div>
          <input
            type="text"
            autofocus
            [ngModel]="filtroContrato()"
            (ngModelChange)="filtroContrato.set($event)"
            placeholder="Buscar por código de contrato, nombre o identificación..."
            class="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3.5 py-2"
          />
          <div class="max-h-72 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl">
            @for (c of contratosCoincidentes(); track c.id) {
              <button
                type="button"
                (click)="elegirContrato(c)"
                class="w-full px-3 py-2.5 text-left hover:bg-indigo-600/20 flex justify-between items-center cursor-pointer"
              >
                <div>
                  <span class="font-mono font-bold text-indigo-300 mr-2">{{ c.codigo_contrato }}</span>
                  <span class="font-semibold text-white">{{ c.empleado?.nombre_completo }}</span>
                  <span class="text-slate-400 ml-2">({{ c.empleado?.numero_identificacion }})</span>
                </div>
                <span class="font-mono text-emerald-400">$ {{ Number(c.salario_basico) | number:'1.0-0' }}</span>
              </button>
            } @empty {
              <div class="p-6 text-center text-slate-500">Sin contratos activos coincidentes.</div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class NominaLibranzasPanelComponent implements OnInit {
  private readonly nominaService = inject(NominaService);
  private readonly notificaciones = inject(NotificationService);

  readonly Number = Number;
  contratosActivos = input<any[]>([]);

  libranzas = signal<any[]>([]);
  modalAbierto = signal(false);
  lookupContratoAbierto = signal(false);
  filtroContrato = signal('');
  contratoElegido = signal<any | null>(null);

  contratosCoincidentes = computed(() => {
    const q = this.filtroContrato().trim().toLowerCase();
    const activos = this.contratosActivos().filter((c) => c.estado === 'ACTIVO');
    const filtrados = q
      ? activos.filter(
          (c) =>
            (c.codigo_contrato || '').toLowerCase().includes(q) ||
            (c.empleado?.nombre_completo || '').toLowerCase().includes(q) ||
            (c.empleado?.numero_identificacion || '').toLowerCase().includes(q),
        )
      : activos;
    return filtrados.slice(0, 40);
  });

  codigoConcepto = 'LIBRANZA';
  descripcion = '';
  valorTotal = 600000;
  cuotasTotales = 6;
  valorCuota = 100000;
  fechaInicio = new Date().toISOString().split('T')[0];

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.nominaService.listarLibranzas().subscribe({ next: (d) => this.libranzas.set(d || []) });
  }

  abrirNuevo(): void {
    this.contratoElegido.set(null);
    this.descripcion = '';
    this.valorTotal = 600000;
    this.cuotasTotales = 6;
    this.valorCuota = 100000;
    this.modalAbierto.set(true);
  }

  elegirContrato(c: any): void {
    this.contratoElegido.set(c);
    this.lookupContratoAbierto.set(false);
  }

  recalcularCuota(): void {
    if (this.valorTotal > 0 && this.cuotasTotales > 0) {
      this.valorCuota = Number((this.valorTotal / this.cuotasTotales).toFixed(0));
    }
  }

  guardar(): void {
    const c = this.contratoElegido();
    if (!c) return;
    this.nominaService
      .crearLibranza({
        contrato_id: c.id,
        codigo_concepto: this.codigoConcepto,
        descripcion: this.descripcion.trim(),
        valor_total: Number(this.valorTotal),
        cuotas_totales: Number(this.cuotasTotales),
        valor_cuota: Number(this.valorCuota),
        fecha_inicio: this.fechaInicio,
      })
      .subscribe({
        next: () => {
          this.notificaciones.success('Libranza / préstamo registrado.');
          this.modalAbierto.set(false);
          this.cargar();
        },
        error: (err) => this.notificaciones.error('Error al crear libranza', err.error?.message || err.message),
      });
  }

  cambiarEstado(lib: any, estado: string): void {
    this.nominaService.cambiarEstadoLibranza(lib.id, estado).subscribe({
      next: () => {
        this.notificaciones.success(`Estado actualizado a ${estado}.`);
        this.cargar();
      },
      error: (err) => this.notificaciones.error('Error', err.error?.message || err.message),
    });
  }
}
