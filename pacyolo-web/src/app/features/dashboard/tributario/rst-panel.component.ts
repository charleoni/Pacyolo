import { Component, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TributarioService } from '../../../core/services/tributario.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-rst-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 text-xs">
      <!-- Liquidador Anticipo Bimestral F2593 -->
      <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 class="text-base font-black text-white flex items-center gap-2">
              <span>🟢</span> Régimen Simple de Tributación (RST) — Anticipo Bimestral F2593
            </h2>
            <p class="text-slate-400">
              Liquidación automática bimestral sobre ingresos netos contables (41 - 4175) usando tramos parametrizables en UVT (Art. 908 / 911 ET)
            </p>
          </div>
          <button type="button" (click)="sembrar()" class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 rounded-xl font-bold cursor-pointer">
            🌱 Sembrar Tarifas Ley 2277
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div>
            <label class="block text-slate-400 mb-1">Año Fiscal</label>
            <input type="number" [(ngModel)]="anio" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Bimestre (1-6)</label>
            <input type="number" min="1" max="6" [(ngModel)]="bimestre" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
          <div class="md:col-span-2">
            <label class="block text-slate-400 mb-1">Grupo Actividad Económica (Art. 908 ET)</label>
            <select [(ngModel)]="grupoActividad" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
              <option value="GRUPO_1_TIENDAS_PELUQUERIAS">Grupo 1: Tiendas pequeñas, minimercados y peluquerías</option>
              <option value="GRUPO_2_COMERCIO_SERVICIOS">Grupo 2: Comercio al por mayor/menor y servicios técnicos</option>
              <option value="GRUPO_3_PROFESIONALES">Grupo 3: Servicios profesionales, consultoría y educación</option>
              <option value="GRUPO_4_COMIDAS_TRANSPORTE">Grupo 4: Expendio de comidas, bebidas y transporte</option>
            </select>
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Desc. Pensión Empleador ($)</label>
            <input type="number" min="0" [(ngModel)]="descPension" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-slate-400 mb-1">Desc. GMF/Bancariz. ($)</label>
            <input type="number" min="0" [(ngModel)]="descBancarizacion" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label class="flex items-center gap-2 text-slate-300">
            <input type="checkbox" [(ngModel)]="contabilizarAnticipo" class="rounded bg-slate-800 border-slate-700" />
            <span>Contabilizar causación del anticipo bimestral RST (AJU)</span>
          </label>
          <button type="button" (click)="liquidarF2593()" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">
            ⚡ Liquidar Anticipo RST F2593
          </button>
        </div>
      </div>

      <!-- Tabla Editable de Tarifas RST -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white">Tabla Parametrizable de Tarifas RST por Grupo y Tramo UVT</h3>
          <button type="button" (click)="mostrarFormTarifa.set(!mostrarFormTarifa())" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">
            + Agregar / Editar Tramo
          </button>
        </div>

        @if (mostrarFormTarifa()) {
          <div class="bg-slate-950/70 border border-indigo-500/30 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5">
            <input type="text" [(ngModel)]="tarifaForm.codigo" placeholder="RST-G1-T1" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono" />
            <select [(ngModel)]="tarifaForm.grupo_actividad" class="md:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white">
              <option value="GRUPO_1_TIENDAS_PELUQUERIAS">Grupo 1</option>
              <option value="GRUPO_2_COMERCIO_SERVICIOS">Grupo 2</option>
              <option value="GRUPO_3_PROFESIONALES">Grupo 3</option>
              <option value="GRUPO_4_COMIDAS_TRANSPORTE">Grupo 4</option>
            </select>
            <input type="number" min="0" [(ngModel)]="tarifaForm.uvt_desde" placeholder="UVT Desde" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono" />
            <input type="number" min="1" [(ngModel)]="tarifaForm.uvt_hasta" placeholder="UVT Hasta" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono" />
            <input type="number" step="0.1" min="0" [(ngModel)]="tarifaForm.tarifa_consolidada_pct" placeholder="% Tarifa" class="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono" />
            <input type="text" [(ngModel)]="tarifaForm.descripcion" placeholder="Descripción del tramo" class="md:col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white" />
            <button type="button" (click)="guardarTarifa()" class="bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg px-3 py-2 font-bold cursor-pointer">Guardar</button>
          </div>
        }

        <div class="overflow-x-auto">
          <table class="w-full text-left text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-2.5 px-3">Código</th>
                <th class="py-2.5 px-3">Grupo / Descripción</th>
                <th class="py-2.5 px-3 text-right">UVT Desde</th>
                <th class="py-2.5 px-3 text-right">UVT Hasta</th>
                <th class="py-2.5 px-3 text-right">Tarifa Simple %</th>
                <th class="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              @for (t of tarifas(); track t.id) {
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3 font-mono font-bold text-white">{{ t.codigo }}</td>
                  <td class="py-2 px-3">{{ t.descripcion }}</td>
                  <td class="py-2 px-3 text-right font-mono">{{ t.uvt_desde | number:'1.0-2' }}</td>
                  <td class="py-2 px-3 text-right font-mono">{{ t.uvt_hasta | number:'1.0-2' }}</td>
                  <td class="py-2 px-3 text-right font-mono font-bold text-emerald-400">{{ t.tarifa_consolidada_pct }} %</td>
                  <td class="py-2 px-3 text-right space-x-1">
                    @if (!t.en_uso) {
                      <button type="button" (click)="eliminarTarifa(t)" class="px-2 py-1 bg-rose-600/20 text-rose-300 rounded font-bold cursor-pointer">🗑️</button>
                    } @else {
                      <span class="text-[10px] text-slate-500">En uso</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class RstPanelComponent implements OnInit {
  readonly liquidada = output<any>();

  private readonly tributarioService = inject(TributarioService);
  private readonly notif = inject(NotificationService);

  anio = new Date().getFullYear();
  bimestre = Math.max(1, Math.min(6, Math.ceil((new Date().getMonth() + 1) / 2)));
  grupoActividad = 'GRUPO_1_TIENDAS_PELUQUERIAS';
  descPension = 0;
  descBancarizacion = 0;
  contabilizarAnticipo = false;

  readonly tarifas = signal<any[]>([]);
  readonly mostrarFormTarifa = signal(false);

  tarifaForm = {
    codigo: '',
    grupo_actividad: 'GRUPO_1_TIENDAS_PELUQUERIAS',
    descripcion: '',
    uvt_desde: 0,
    uvt_hasta: 6000,
    tarifa_consolidada_pct: 1.2,
  };

  ngOnInit(): void {
    this.cargarTarifas();
  }

  cargarTarifas(): void {
    this.tributarioService.listarTarifasRst().subscribe({
      next: (lista) => this.tarifas.set(lista || []),
    });
  }

  sembrar(): void {
    this.tributarioService.sembrarTarifasRst().subscribe({
      next: (lista) => {
        this.tarifas.set(lista || []);
        this.notif.success('Tarifas estándar RST actualizadas.');
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error sembrando tarifas RST.'),
    });
  }

  liquidarF2593(): void {
    this.tributarioService
      .liquidarRst2593({
        anio: Number(this.anio),
        bimestre: Number(this.bimestre),
        grupo_actividad: this.grupoActividad,
        descuento_pension_empleador: Number(this.descPension || 0),
        descuento_bancarizacion: Number(this.descBancarizacion || 0),
        contabilizar_anticipo: this.contabilizarAnticipo,
      })
      .subscribe({
        next: (decl) => {
          this.notif.success(`Anticipo RST F2593 liquidado ($ ${Number(decl.valor_a_pagar || 0).toLocaleString('es-CO')}).`);
          this.cargarTarifas();
          this.liquidada.emit(decl);
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error liquidando F2593.'),
      });
  }

  guardarTarifa(): void {
    if (!this.tarifaForm.codigo.trim() || !this.tarifaForm.descripcion.trim()) {
      this.notif.warning('Completa código y descripción de la tarifa.');
      return;
    }
    this.tributarioService.guardarTarifaRst(this.tarifaForm).subscribe({
      next: () => {
        this.mostrarFormTarifa.set(false);
        this.notif.success('Tarifa RST guardada.');
        this.cargarTarifas();
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error guardando tarifa.'),
    });
  }

  async eliminarTarifa(t: any): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Eliminar ${t.codigo}`,
      message: '¿Eliminar este tramo de tarifa RST?',
      confirmText: 'Eliminar',
      intent: 'danger',
    });
    if (!ok) return;
    this.tributarioService.eliminarTarifaRst(t.id).subscribe({
      next: () => {
        this.notif.success('Tarifa eliminada.');
        this.cargarTarifas();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo eliminar.'),
    });
  }
}
