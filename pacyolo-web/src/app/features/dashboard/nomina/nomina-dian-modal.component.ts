import { Component, input, output, signal, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NominaService } from '../../../core/services/nomina.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-nomina-dian-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- VISOR XML / NOTA DE AJUSTE 103 POR EMPLEADO -->
    @if (xmlVisor()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl p-6 space-y-4 text-xs max-h-[92vh] flex flex-col">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">
                XML Nómina Electrónica DIAN (TipoXML="{{ xmlVisor()!.tipo_xml_dian || '102' }}")
              </h3>
              <p class="text-slate-400">
                Estado: <strong class="text-emerald-300">{{ xmlVisor()!.estado_dian }}</strong>
                @if (xmlVisor()!.dian_track_id) {
                  · TrackId: <span class="font-mono text-indigo-300">{{ xmlVisor()!.dian_track_id }}</span>
                }
              </p>
            </div>
            <div class="flex items-center gap-2">
              <button (click)="abrirNotaAjuste.set(!abrirNotaAjuste())" class="px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg font-bold cursor-pointer">
                📝 Nota de Ajuste (103)
              </button>
              <button (click)="descargarXml()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer">
                ⬇️ Descargar .xml
              </button>
              <button (click)="cerrarXml.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
            </div>
          </div>

          <div class="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[11px] text-emerald-300 break-all space-y-1">
            <div><strong>CUNE:</strong> {{ xmlVisor()!.cune }}</div>
            @if (xmlVisor()!.cune_predecesor) {
              <div class="text-amber-300"><strong>CUNE Predecesor:</strong> {{ xmlVisor()!.cune_predecesor }}</div>
            }
          </div>

          @if (abrirNotaAjuste()) {
            <div class="bg-slate-950 border border-amber-500/30 rounded-xl p-4 space-y-3">
              <div class="font-bold text-amber-300">Generar &lt;NominaIndividualDeAjuste TipoXML="103"&gt;</div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-slate-400 mb-1">Tipo de Nota</label>
                  <select [(ngModel)]="tipoNota" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                    <option [value]="1">1 - Reemplazar (Corrección)</option>
                    <option [value]="2">2 - Eliminar (Anulación DIAN)</option>
                  </select>
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Devengado Nuevo ($)</label>
                  <input type="number" [(ngModel)]="devengadoNuevo" [disabled]="Number(tipoNota) === 2" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono disabled:opacity-40" />
                </div>
                <div>
                  <label class="block text-slate-400 mb-1">Deducido Nuevo ($)</label>
                  <input type="number" [(ngModel)]="deducidoNuevo" [disabled]="Number(tipoNota) === 2" class="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 font-mono disabled:opacity-40" />
                </div>
                <div class="sm:col-span-3 flex gap-2">
                  <input type="text" [(ngModel)]="motivoNota" placeholder="Motivo del ajuste DIAN..." class="flex-1 bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2" />
                  <button (click)="emitirNotaAjuste()" class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold cursor-pointer">
                    Generar XML 103
                  </button>
                </div>
              </div>
            </div>
          }

          <pre class="bg-slate-950 p-4 rounded-xl border border-slate-800 text-slate-200 overflow-auto flex-1 max-h-80 text-[11px]">{{ xmlVisor()!.xml_dian }}</pre>
        </div>
      </div>
    }

    <!-- TRANSMISIÓN DIAN CONSOLIDADA (CONSOLIDACIÓN Q1+Q2, ZIP Y SOAP) -->
    @if (periodoTransmitir()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl p-6 space-y-4 text-xs max-h-[92vh] flex flex-col">
          <div class="flex justify-between items-center border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-bold text-white">📡 Transmisión DIAN Nómina Electrónica (Res. 000013 v1.0)</h3>
              <p class="text-slate-400">Consolida Q1+Q2 del mes {{ periodoTransmitir()!.anio }}-{{ periodoTransmitir()!.mes }} en &lt;NominaIndividual TipoXML="102"&gt; + ZIP SOAP</p>
            </div>
            <button (click)="cerrarTransmision.emit()" class="text-slate-400 hover:text-white text-xl cursor-pointer">✕</button>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
            <div class="flex flex-wrap items-end gap-3">
              <div>
                <label class="block text-slate-400 mb-1">Modo de Envío</label>
                <select [(ngModel)]="modoTransmision" class="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2">
                  <option value="SIMULADO">Habilitación / Validación Local ZIP+SOAP</option>
                  <option value="DIAN_REAL">Transmisión Directa WebService SOAP DIAN</option>
                </select>
              </div>
              <button (click)="ejecutarTransmision()" [disabled]="procesando()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold disabled:opacity-50 cursor-pointer">
                {{ procesando() ? 'Transmitiendo...' : '🚀 Empaquetar ZIP y Transmitir DIAN' }}
              </button>
            </div>
            @if (consolidado()) {
              <button (click)="descargarZip()" class="px-4 py-2 bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded-xl font-bold cursor-pointer">
                ⬇️ Descargar {{ consolidado()!.nombre_zip }}
              </button>
            }
          </div>

          @if (resultadoTransmision(); as rt) {
            <div class="bg-slate-950 border border-emerald-500/30 rounded-xl p-3 space-y-1 font-mono text-[11px]">
              <div><strong class="text-emerald-300">Estado:</strong> {{ rt.estado_dian }} · <strong>Acción SOAP:</strong> {{ rt.soap_accion }}</div>
              <div><strong>TrackId / ZipKey:</strong> {{ rt.track_id }}</div>
              <div class="text-slate-400 break-all">{{ rt.application_response }}</div>
            </div>
          }

          @if (consolidado(); as c) {
            <div class="overflow-y-auto flex-1 border border-slate-800 rounded-xl">
              <table class="w-full text-left text-slate-300">
                <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th class="py-2 px-3">Documento DIAN</th>
                    <th class="py-2 px-3">Empleado</th>
                    <th class="py-2 px-3 text-right">Devengado</th>
                    <th class="py-2 px-3 text-right">Neto</th>
                    <th class="py-2 px-3">CUNE SHA-384</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800">
                  @for (doc of c.documentos; track doc.cune) {
                    <tr>
                      <td class="py-2 px-3 font-mono font-bold text-indigo-300">{{ doc.numero_documento }}</td>
                      <td class="py-2 px-3">{{ doc.empleado_nombre }} ({{ doc.empleado_identificacion }})</td>
                      <td class="py-2 px-3 text-right font-mono">$ {{ Number(doc.total_devengado) | number:'1.0-0' }}</td>
                      <td class="py-2 px-3 text-right font-mono text-emerald-400">$ {{ Number(doc.neto_pagar) | number:'1.0-0' }}</td>
                      <td class="py-2 px-3 font-mono text-[10px] text-slate-400 truncate max-w-[200px]">{{ doc.cune }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class NominaDianModalComponent {
  private readonly nominaService = inject(NominaService);
  private readonly notificaciones = inject(NotificationService);

  readonly Number = Number;

  xmlVisor = input<any | null>(null);
  cerrarXml = output<void>();
  xmlActualizado = output<any>();

  periodoTransmitir = input<any | null>(null);
  cerrarTransmision = output<void>();
  transmitido = output<void>();

  abrirNotaAjuste = signal(false);
  tipoNota = 1;
  devengadoNuevo = 0;
  deducidoNuevo = 0;
  motivoNota = '';

  consolidado = signal<any | null>(null);
  resultadoTransmision = signal<any | null>(null);
  modoTransmision: 'SIMULADO' | 'DIAN_REAL' = 'SIMULADO';
  procesando = signal(false);

  constructor() {
    effect(() => {
      const p = this.periodoTransmitir();
      if (p) {
        this.resultadoTransmision.set(null);
        this.nominaService.consolidarDianMensual(p.id).subscribe({
          next: (res) => this.consolidado.set(res),
          error: (err) => this.notificaciones.error('Error al consolidar DIAN', err.error?.message || err.message),
        });
      }
    });
    effect(() => {
      const x = this.xmlVisor();
      if (x) {
        this.abrirNotaAjuste.set(false);
      }
    });
  }

  descargarXml(): void {
    const data = this.xmlVisor();
    if (!data?.xml_dian) return;
    const blob = new Blob([data.xml_dian], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NominaDIAN_${data.tipo_xml_dian || '102'}_${data.cune || data.id}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  emitirNotaAjuste(): void {
    const data = this.xmlVisor();
    if (!data?.id) return;
    this.nominaService
      .generarNotaAjusteDian(data.id, {
        tipo_nota: Number(this.tipoNota),
        motivo: this.motivoNota.trim() || undefined,
        ...(Number(this.tipoNota) === 1 && this.devengadoNuevo > 0
          ? { devengado_nuevo: Number(this.devengadoNuevo) }
          : {}),
        ...(Number(this.tipoNota) === 1 && this.deducidoNuevo >= 0
          ? { deducido_nuevo: Number(this.deducidoNuevo) }
          : {}),
      })
      .subscribe({
        next: (res) => {
          this.notificaciones.success(`Nota de Ajuste TipoXML="103" (${res.estado_dian}) generada.`);
          this.abrirNotaAjuste.set(false);
          this.xmlActualizado.emit(res);
        },
        error: (err) => this.notificaciones.error('Error al generar nota 103', err.error?.message || err.message),
      });
  }

  ejecutarTransmision(): void {
    const p = this.periodoTransmitir();
    if (!p) return;
    this.procesando.set(true);
    this.nominaService.transmitirDianPeriodo(p.id, this.modoTransmision).subscribe({
      next: (res) => {
        this.procesando.set(false);
        this.resultadoTransmision.set(res);
        this.notificaciones.success(`Transmisión DIAN (${res.estado_dian}) · TrackId: ${res.track_id}`);
        this.transmitido.emit();
      },
      error: (err) => {
        this.procesando.set(false);
        this.notificaciones.error('Error al transmitir a DIAN', err.error?.message || err.message);
      },
    });
  }

  descargarZip(): void {
    const c = this.consolidado();
    if (!c?.zip_base64) return;
    const bin = atob(c.zip_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = c.nombre_zip || 'NOMINA_DIAN.zip';
    a.click();
    URL.revokeObjectURL(url);
  }
}
