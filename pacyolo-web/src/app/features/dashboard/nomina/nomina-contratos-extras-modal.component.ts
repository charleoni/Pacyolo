import { Component, input, output, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NominaService } from '../../../core/services/nomina.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-nomina-contratos-extras-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- MODAL HISTORIAL / OTROSÍES DE CONTRATO -->
    @if (historialVisible() && contratoHistorial()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl p-6 space-y-4 text-xs max-h-[88vh] flex flex-col">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">📜 Bitácora Contractual & Otrosíes — {{ contratoHistorial()!.codigo_contrato }}</h3>
              <p class="text-slate-400">{{ contratoHistorial()!.empleado?.nombre_completo }}</p>
            </div>
            <button (click)="cerrarHistorial.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <div class="overflow-y-auto space-y-2.5 flex-1">
            @for (h of historialItems(); track h.id) {
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                <div class="flex justify-between items-center">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    [class]="h.tipo_evento === 'ALTA' ? 'bg-emerald-500/10 text-emerald-400' : h.tipo_evento === 'RETIRO' ? 'bg-rose-500/10 text-rose-400' : 'bg-indigo-500/10 text-indigo-300'"
                  >
                    {{ h.tipo_evento }}
                  </span>
                  <span class="font-mono text-[11px] text-slate-400">{{ h.created_at | date:'yyyy-MM-dd HH:mm' }}</span>
                </div>
                <div class="text-slate-200 font-semibold">{{ h.motivo || 'Actualización contractual' }}</div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-400 pt-1">
                  <div>Salario: <span class="font-mono text-slate-300">$ {{ Number(h.salario_anterior || 0) | number:'1.0-0' }} → $ {{ Number(h.salario_nuevo || h.salario_anterior || 0) | number:'1.0-0' }}</span></div>
                  <div>Cargo: <span class="text-slate-300">{{ h.cargo_anterior || '—' }} → {{ h.cargo_nuevo || h.cargo_anterior || '—' }}</span></div>
                  <div>Área: <span class="font-mono text-slate-300">{{ h.area_anterior || '—' }} → {{ h.area_nueva || h.area_anterior || '—' }}</span></div>
                </div>
              </div>
            } @empty {
              <div class="py-8 text-center text-slate-500">Sin movimientos registrados en la bitácora de este contrato.</div>
            }
          </div>
        </div>
      </div>
    }

    <!-- MODAL IMPORTACIÓN MASIVA CSV DE CONTRATOS -->
    @if (importarVisible()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">📥 Importación Masiva de Contratos (CSV)</h3>
              <p class="text-slate-400">Empareja empleados por Número de Identificación del Maestro de Terceros</p>
            </div>
            <button (click)="cerrarImportar.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-300">
            <div class="text-indigo-300 font-bold mb-1">Formato CSV (separado por punto y coma ";" o coma ","):</div>
            numero_identificacion;codigo_contrato;tipo_contrato;cargo;salario_basico;fecha_ingreso;area_contable;fecha_fin_contrato<br />
            10203040;CTR-101;TERMINO_INDEFINIDO;Vendedor;2200000;2026-01-15;VENTAS;<br />
            90807060;CTR-102;TERMINO_FIJO;Operario;1800000;2026-02-01;OPERACION;2026-12-30
          </div>

          <textarea
            rows="7"
            [(ngModel)]="csvTexto"
            placeholder="Pegue aquí las filas CSV (sin encabezado o con encabezado estándar)..."
            class="w-full bg-slate-950 border border-slate-700 text-slate-200 rounded-xl p-3 font-mono text-[11px]"
          ></textarea>

          @if (resultadoImport(); as r) {
            <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
              <div class="font-bold text-white">
                Resultado: <span class="text-emerald-400">{{ r.creados }} creados</span> · <span class="text-rose-400">{{ r.fallidos }} con error</span>
              </div>
              @if (r.errores?.length > 0) {
                <div class="max-h-36 overflow-y-auto space-y-1 text-[11px] text-rose-300">
                  @for (e of r.errores; track $index) {
                    <div>Fila {{ e.fila }} ({{ e.codigo_contrato }} / {{ e.numero_identificacion }}): {{ e.error }}</div>
                  }
                </div>
              }
            </div>
          }

          <div class="flex justify-end gap-2">
            <button (click)="cerrarImportar.emit()" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cerrar</button>
            <button (click)="procesarCsv()" [disabled]="procesando() || !csvTexto.trim()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
              {{ procesando() ? 'Importando...' : 'Importar Contratos' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class NominaContratosExtrasModalComponent {
  private readonly nominaService = inject(NominaService);
  private readonly notificaciones = inject(NotificationService);

  readonly Number = Number;

  historialVisible = input<boolean>(false);
  contratoHistorial = input<any | null>(null);
  historialItems = input<any[]>([]);
  cerrarHistorial = output<void>();

  importarVisible = input<boolean>(false);
  cerrarImportar = output<void>();
  importado = output<void>();

  csvTexto = '';
  procesando = signal(false);
  resultadoImport = signal<any | null>(null);

  procesarCsv(): void {
    const lineas = this.csvTexto
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lineas.length === 0) return;

    const filas: any[] = [];
    for (const linea of lineas) {
      const sep = linea.includes(';') ? ';' : ',';
      const cols = linea.split(sep).map((c) => c.trim());
      if (cols[0]?.toLowerCase() === 'numero_identificacion') continue;
      if (cols.length < 6) continue;
      filas.push({
        numero_identificacion: cols[0],
        codigo_contrato: cols[1],
        tipo_contrato: cols[2] || 'TERMINO_INDEFINIDO',
        cargo: cols[3] || 'Empleado',
        salario_basico: Number(cols[4] || 0),
        fecha_ingreso: cols[5],
        area_contable: cols[6] || 'ADMIN',
        ...(cols[7] ? { fecha_fin_contrato: cols[7] } : {}),
      });
    }

    if (filas.length === 0) {
      this.notificaciones.warning('CSV inválido', 'Verifique que cada fila tenga al menos las 6 columnas requeridas.');
      return;
    }

    this.procesando.set(true);
    this.nominaService.importarContratosMasivo(filas).subscribe({
      next: (res) => {
        this.procesando.set(false);
        this.resultadoImport.set(res);
        this.notificaciones.success(`Importación finalizada: ${res.creados} creados, ${res.fallidos} errores.`);
        if (res.creados > 0) this.importado.emit();
      },
      error: (err) => {
        this.procesando.set(false);
        this.notificaciones.error('Error en importación masiva', err.error?.message || err.message);
      },
    });
  }
}
