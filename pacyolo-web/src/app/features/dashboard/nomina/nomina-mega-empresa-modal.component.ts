import { Component, input, output, signal, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NominaService } from '../../../core/services/nomina.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-nomina-mega-empresa-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- MODAL IMPORTADOR MASIVO CSV DE NOVEDADES -->
    @if (importarVisible()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">📥 Importador Masivo de Novedades ({{ anio() }}-{{ mes() }})</h3>
              <p class="text-slate-400">Carga ágil para 100 a 10.000+ empleados por Identificación o Código de Contrato</p>
            </div>
            <button (click)="cerrarImportar.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-300 overflow-x-auto">
            <div class="text-indigo-300 font-bold mb-1">Columnas CSV (separador ";" o ","):</div>
            identificacion_o_codigo;dias_trabajados;hed_hrs;hen_hrs;rn_hrs;comisiones;bono_no_salarial;otras_ded;incap_eps_dias;vac_disf_dias<br />
            10203040;25;4;2;0;350000;0;50000;5;0
          </div>

          <textarea
            rows="8"
            [(ngModel)]="csvNovedades"
            placeholder="Pegue aquí las filas CSV (sin encabezado o con encabezado estándar)..."
            class="w-full bg-slate-950 border border-slate-700 text-slate-200 rounded-xl p-3 font-mono text-[11px]"
          ></textarea>

          @if (resultadoImport(); as r) {
            <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
              <div class="font-bold text-white">
                Emparejados: <span class="text-emerald-400">{{ r.contratos_emparejados }}</span> / {{ r.filas_recibidas }} filas
              </div>
              @if (r.advertencias_no_encontrados?.length > 0) {
                <div class="text-amber-300 text-[11px]">
                  No encontrados: {{ r.advertencias_no_encontrados.length }} fila(s) (ej. fila {{ r.advertencias_no_encontrados[0].fila }}: {{ r.advertencias_no_encontrados[0].referencia }})
                </div>
              }
            </div>
          }

          <div class="flex justify-end gap-2">
            <button (click)="cerrarImportar.emit()" class="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-semibold">Cerrar</button>
            <button (click)="ejecutarImportacionNovedades()" [disabled]="procesando() || !csvNovedades.trim()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
              {{ procesando() ? 'Liquidando...' : 'Importar y Liquidar Período' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- MODAL EXPORTADOR PILA RES. 2388 Y DISPERSIÓN BANCARIA ACH/PAB -->
    @if (exportTipo() && periodo()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl p-6 space-y-4 text-xs max-h-[92vh] flex flex-col">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">
                {{ exportTipo() === 'pila' ? '📄 Archivo Plano PILA (Resolución 2388 de 2016)' : '🏦 Dispersión Bancaria Masiva (ACH / PAB / CSV)' }}
              </h3>
              <p class="text-slate-400">Período {{ periodo()!.anio }}-{{ periodo()!.mes }} ({{ periodo()!.numero_periodo }})</p>
            </div>
            <div class="flex items-center gap-2">
              @if (exportData()) {
                <button (click)="descargarArchivo()" class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer">
                  ⬇️ Descargar {{ exportData()!.filename }}
                </button>
              }
              <button (click)="cerrarExport.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
            </div>
          </div>

          @if (exportTipo() === 'pila') {
            <div class="flex items-end gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Código Operador PILA</label>
                <select [(ngModel)]="operadorPila" (ngModelChange)="cargarExport()" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="88">88 - Aportes en Línea / Simple</option>
                  <option value="84">84 - SOI</option>
                  <option value="86">86 - MiPlanilla.com</option>
                  <option value="89">89 - Asopagos</option>
                </select>
              </div>
              @if (exportData()?.resumen_pila; as rp) {
                <div class="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                  <div class="bg-slate-950 border border-slate-800 p-2 rounded-lg"><span class="text-slate-400 block text-[10px]">Cotizantes</span><strong>{{ rp.total_cotizantes }}</strong></div>
                  <div class="bg-slate-950 border border-slate-800 p-2 rounded-lg"><span class="text-slate-400 block text-[10px]">Total IBC</span><strong>$ {{ rp.total_ibc | number:'1.0-0' }}</strong></div>
                  <div class="bg-slate-950 border border-slate-800 p-2 rounded-lg"><span class="text-slate-400 block text-[10px]">Salud + Pensión</span><strong>$ {{ (rp.total_salud + rp.total_pension_y_fsp) | number:'1.0-0' }}</strong></div>
                  <div class="bg-slate-950 border border-emerald-500/30 p-2 rounded-lg"><span class="text-emerald-300 block text-[10px]">Total Planilla PILA</span><strong class="text-emerald-400">$ {{ rp.total_general_pila | number:'1.0-0' }}</strong></div>
                </div>
              }
            </div>
          } @else {
            <div class="flex flex-wrap items-end gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Formato Bancario</label>
                <select [(ngModel)]="formatoAch" (ngModelChange)="cargarExport()" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="BANCOLOMBIA_PAB">Bancolombia PAB (Plano Oficial)</option>
                  <option value="ACH_COLOMBIA">ACH Colombia / CENIT Estándar</option>
                  <option value="CSV_TESORERIA">CSV Universal Tesorería</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-400 mb-1">Cuenta Origen Débito Empresa</label>
                <input type="text" [(ngModel)]="cuentaOrigen" (ngModelChange)="cargarExport()" placeholder="Ej: 12345678901" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono" />
              </div>
              @if (exportData(); as ed) {
                <div class="bg-slate-950 border border-emerald-500/30 p-2.5 rounded-xl font-mono">
                  <span class="text-slate-400 text-[10px] block">Pagos ({{ ed.total_registros }})</span>
                  <strong class="text-emerald-400 text-sm">$ {{ ed.total_dispersion | number:'1.2-2' }}</strong>
                </div>
              }
            </div>

            @if (exportData()?.sin_cuenta_bancaria?.length > 0) {
              <div class="bg-amber-950/40 border border-amber-500/30 rounded-xl p-3 text-amber-300 text-[11px]">
                ⚠️ <strong>{{ exportData()!.sin_cuenta_bancaria.length }} empleado(s) sin cuenta bancaria registrada</strong> (se exportan con campo vacío/SIN_CUENTA; actualícelos en Contratos o Terceros):
                {{ resumenSinCuentas() }}
              </div>
            }
          }

          <pre class="bg-slate-950 border border-slate-800 rounded-xl p-4 text-slate-200 font-mono text-[11px] overflow-auto flex-1 max-h-80">{{ exportData()?.contenido }}</pre>
        </div>
      </div>
    }
  `,
})
export class NominaMegaEmpresaModalComponent {
  private readonly nominaService = inject(NominaService);
  private readonly notificaciones = inject(NotificationService);

  importarVisible = input<boolean>(false);
  anio = input<number>(new Date().getFullYear());
  mes = input<number>(new Date().getMonth() + 1);
  frecuencia = input<string>('MENSUAL');
  fechaInicio = input<string>('');
  fechaFin = input<string>('');
  cerrarImportar = output<void>();
  importado = output<void>();

  exportTipo = input<'pila' | 'ach' | null>(null);
  periodo = input<any | null>(null);
  cerrarExport = output<void>();

  csvNovedades = '';
  procesando = signal(false);
  resultadoImport = signal<any | null>(null);

  operadorPila = '88';
  formatoAch: 'ACH_COLOMBIA' | 'BANCOLOMBIA_PAB' | 'CSV_TESORERIA' = 'BANCOLOMBIA_PAB';
  cuentaOrigen = '';
  exportData = signal<any | null>(null);

  constructor() {
    effect(() => {
      if (this.exportTipo() && this.periodo()) {
        this.cargarExport();
      }
    });
  }

  cargarExport(): void {
    const p = this.periodo();
    const tipo = this.exportTipo();
    if (!p || !tipo) return;

    const req$ =
      tipo === 'pila'
        ? this.nominaService.generarPila(p.id, this.operadorPila)
        : this.nominaService.generarDispersionBancaria(p.id, this.formatoAch, this.cuentaOrigen);

    req$.subscribe({
      next: (res) => this.exportData.set(res),
      error: (err) => this.notificaciones.error('Error al generar plano', err.error?.message || err.message),
    });
  }

  resumenSinCuentas(): string {
    const arr = this.exportData()?.sin_cuenta_bancaria || [];
    return arr
      .slice(0, 5)
      .map((x: any) => `${x.codigo_contrato} (${x.empleado})`)
      .join(', ');
  }

  descargarArchivo(): void {
    const data = this.exportData();
    if (!data?.contenido) return;
    const mime = data.filename?.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([data.contenido], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = data.filename || 'export_nomina.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  ejecutarImportacionNovedades(): void {
    const lineas = this.csvNovedades
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lineas.length === 0) return;

    const filas: any[] = [];
    for (const linea of lineas) {
      const sep = linea.includes(';') ? ';' : ',';
      const cols = linea.split(sep).map((c) => c.trim());
      if (cols[0]?.toLowerCase().includes('identificacion')) continue;
      if (cols.length < 2) continue;
      const ref = cols[0];
      const esCodigo = ref.toUpperCase().startsWith('CTR');
      filas.push({
        ...(esCodigo ? { codigo_contrato: ref } : { numero_identificacion: ref }),
        dias_trabajados: Number(cols[1] || 30),
        horas_hed: Number(cols[2] || 0),
        horas_hen: Number(cols[3] || 0),
        horas_rn: Number(cols[4] || 0),
        comisiones: Number(cols[5] || 0),
        bono_no_salarial: Number(cols[6] || 0),
        otras_deducciones: Number(cols[7] || 0),
        dias_incapacidad_eps: Number(cols[8] || 0),
        dias_vacaciones_disfrutados: Number(cols[9] || 0),
      });
    }

    if (filas.length === 0) {
      this.notificaciones.warning('CSV vacío', 'Verifique las columnas de su archivo CSV.');
      return;
    }

    this.procesando.set(true);
    this.nominaService
      .importarNovedadesMasivo({
        anio: Number(this.anio()),
        mes: Number(this.mes()),
        numero_periodo: 1,
        frecuencia: this.frecuencia(),
        fecha_inicio: this.fechaInicio(),
        fecha_fin: this.fechaFin(),
        fecha_pago: this.fechaFin(),
        filas,
      })
      .subscribe({
        next: (res) => {
          this.procesando.set(false);
          this.resultadoImport.set(res);
          this.notificaciones.success(`Nómina liquidada masivamente (${res.contratos_emparejados} empleado(s)).`);
          this.importado.emit();
        },
        error: (err) => {
          this.procesando.set(false);
          this.notificaciones.error('Error al importar novedades', err.error?.message || err.message);
        },
      });
  }
}
