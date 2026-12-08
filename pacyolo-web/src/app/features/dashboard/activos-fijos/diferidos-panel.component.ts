import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ActivosFijosService } from '../../../core/services/activos-fijos.service';
import { ParametrosService, ParametroItem } from '../../../core/services/parametros.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PucLookupModalComponent, CuentaPucLookupItem } from '../../../shared/components/puc-lookup-modal.component';
import { TerceroLookupModalComponent, TerceroItem } from '../../../shared/components/tercero-lookup-modal.component';
import { exportarXlsxMultiHoja } from '../../../core/utils/export.util';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-diferidos-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, PucLookupModalComponent, TerceroLookupModalComponent],
  template: `
    <div class="space-y-6">
      <!-- Encabezado -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div>
          <h2 class="text-xl font-black text-white flex items-center gap-2">
            <span>📅</span> Diferidos &amp; Gastos Pagados por Anticipado (Grupo 17)
          </h2>
          <p class="text-xs text-slate-400">
            Control de pólizas, contratos prepagados, licencias y cargos diferidos con amortización automática mensual CAU (51/52 vs 17xx) y reversión LIFO
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <input type="number" [(ngModel)]="anioAmort" class="w-20 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
          <input type="number" min="1" max="12" [(ngModel)]="mesAmort" class="w-16 bg-slate-800 border border-slate-700 text-white rounded-xl px-2.5 py-2 font-mono" />
          <button type="button" (click)="amortizarMes()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold cursor-pointer">
            ⚡ Amortizar Mes
          </button>
          <button type="button" (click)="reversarMes()" class="px-3.5 py-2 bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 rounded-xl font-bold cursor-pointer">
            ↩️ Reversar Mes (LIFO)
          </button>
          <button type="button" (click)="exportarExcel()" class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl font-bold cursor-pointer">
            📊 Excel .xlsx
          </button>
          <button type="button" (click)="abrirForm()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">
            + Nuevo Diferido
          </button>
        </div>
      </div>

      <!-- Formulario Nuevo Diferido -->
      @if (mostrarForm()) {
        <div class="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4 text-xs">
          <div class="flex justify-between items-center border-b border-slate-800 pb-2">
            <h3 class="text-sm font-bold text-emerald-300">Registrar Gasto Diferido / Anticipado</h3>
            <button type="button" (click)="mostrarForm.set(false)" class="text-slate-400 hover:text-white cursor-pointer">Cancelar</button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Código *</label>
              <input type="text" [(ngModel)]="form.codigo" placeholder="DIF-SEG-01" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div class="md:col-span-2">
              <label class="block text-slate-400 mb-1">Concepto / Nombre *</label>
              <input type="text" [(ngModel)]="form.nombre" placeholder="Póliza todo riesgo anual" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Tipo Grupo 17</label>
              <select [(ngModel)]="form.tipo_diferido" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="GASTO_PAGADO_POR_ANTICIPADO">1705 Gasto Pagado Anticipado</option>
                <option value="CARGO_DIFERIDO">1710 Cargo Diferido</option>
                <option value="INTANGIBLE_AMORTIZABLE">16 Intangible Amortizable</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Valor Total *</label>
              <input type="number" min="1" [(ngModel)]="form.valor_total" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Plazo (Meses) *</label>
              <input type="number" min="1" max="360" [(ngModel)]="form.plazo_meses" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Inicio Amortización *</label>
              <input type="date" [(ngModel)]="form.fecha_inicio_amortizacion" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Centro de Costos</label>
              <select [(ngModel)]="form.centro_costo_id" class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="">Opcional</option>
                @for (cc of centrosCosto(); track cc.id) {
                  <option [value]="cc.id">{{ cc.codigo }} - {{ cc.nombre }}</option>
                }
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Diferido (1705 / 1710) *</label>
              <button type="button" (click)="abrirPuc('diferido')" class="w-full text-left px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 truncate cursor-pointer">
                {{ ctaDiferidoLabel() || '🔍 Seleccionar Cuenta 17xx' }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Cuenta Gasto Amortización (51 / 52) *</label>
              <button type="button" (click)="abrirPuc('gasto')" class="w-full text-left px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 truncate cursor-pointer">
                {{ ctaGastoLabel() || '🔍 Seleccionar Cuenta Gasto' }}
              </button>
            </div>
            <div>
              <label class="block text-slate-400 mb-1">Tercero / Aseguradora / Proveedor</label>
              <button type="button" (click)="terceroModalVisible.set(true)" class="w-full text-left px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-slate-200 truncate cursor-pointer">
                {{ terceroLabel() || '🔍 Seleccionar Tercero (opc.)' }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <div class="flex flex-wrap items-center gap-3">
              <label class="flex items-center gap-2 text-slate-300">
                <input type="checkbox" [(ngModel)]="form.contabilizar_alta" class="rounded bg-slate-800 border-slate-700" />
                <span>Contabilizar alta ahora (Débito 17xx vs Crédito Contrapartida)</span>
              </label>
              @if (form.contabilizar_alta) {
                <button type="button" (click)="abrirPuc('contra')" class="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-200 cursor-pointer">
                  {{ ctaContraLabel() || '🔍 Cuenta Contrapartida (1110/2335)' }}
                </button>
              }
            </div>
            <button type="button" (click)="guardar()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold cursor-pointer">
              💾 Guardar Diferido
            </button>
          </div>
        </div>
      }

      <!-- Tabla Diferidos -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th class="py-3 px-4">Código / Concepto</th>
                <th class="py-3 px-3">Cuentas (Dif → Gasto)</th>
                <th class="py-3 px-3 text-right">Valor Inicial</th>
                <th class="py-3 px-3 text-center">Cuotas</th>
                <th class="py-3 px-3 text-right">Amortizado</th>
                <th class="py-3 px-3 text-right">Saldo Pend.</th>
                <th class="py-3 px-3 text-center">Estado</th>
                <th class="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              @for (d of diferidos(); track d.id) {
                <tr class="hover:bg-slate-800/40">
                  <td class="py-3 px-4">
                    <div class="font-bold text-white">{{ d.codigo }} · {{ d.nombre }}</div>
                    <div class="text-[11px] text-slate-400">Inicio: {{ d.fecha_inicio_amortizacion }} · {{ d.centro_costo?.nombre || 'Sin CC' }}</div>
                  </td>
                  <td class="py-3 px-3 font-mono text-[11px]">
                    <div>{{ d.cuenta_diferido?.codigo }} → {{ d.cuenta_gasto?.codigo }}</div>
                  </td>
                  <td class="py-3 px-3 text-right font-mono">$ {{ Number(d.valor_total) | number:'1.2-2' }}</td>
                  <td class="py-3 px-3 text-center font-mono">{{ d.cuotas_amortizadas }} / {{ d.plazo_meses }}</td>
                  <td class="py-3 px-3 text-right font-mono text-amber-300">$ {{ Number(d.amortizacion_acumulada) | number:'1.2-2' }}</td>
                  <td class="py-3 px-3 text-right font-mono font-bold text-emerald-400">$ {{ Number(d.saldo_por_amortizar) | number:'1.2-2' }}</td>
                  <td class="py-3 px-3 text-center">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      [class]="d.estado === 'ACTIVO' ? 'bg-emerald-500/15 text-emerald-400' : d.estado === 'ANULADO' ? 'bg-rose-500/15 text-rose-400' : 'bg-indigo-500/15 text-indigo-300'">
                      {{ d.estado }}
                    </span>
                  </td>
                  <td class="py-3 px-4 text-right">
                    @if (d.estado !== 'ANULADO' && Number(d.cuotas_amortizadas) === 0) {
                      <button type="button" (click)="anular(d)" class="px-2.5 py-1 bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 rounded-lg font-bold cursor-pointer">
                        Anular
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="py-8 text-center text-slate-500">No hay diferidos Grupo 17 registrados.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <app-puc-lookup-modal
        [(visible)]="pucModalVisible"
        [cuentas]="cuentasPuc()"
        [soloAuxiliares]="true"
        titulo="Seleccionar Cuenta Contable PUC (Diferidos Grupo 17)"
        (cuentaSeleccionada)="onPucSeleccionada($event)"
      />
      <app-tercero-lookup-modal
        [(visible)]="terceroModalVisible"
        [terceros]="terceros()"
        titulo="Seleccionar Tercero"
        (seleccionado)="onTerceroSeleccionado($event)"
      />
    </div>
  `,
})
export class DiferidosPanelComponent implements OnInit {
  private readonly activosService = inject(ActivosFijosService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationService);
  private readonly http = inject(HttpClient);

  readonly Number = Number;
  anioAmort = new Date().getFullYear();
  mesAmort = new Date().getMonth() + 1;

  readonly diferidos = signal<any[]>([]);
  readonly cuentasPuc = signal<CuentaPucLookupItem[]>([]);
  readonly terceros = signal<TerceroItem[]>([]);
  readonly centrosCosto = signal<ParametroItem[]>([]);
  readonly mostrarForm = signal(false);

  readonly pucModalVisible = signal(false);
  readonly terceroModalVisible = signal(false);
  private pucTarget: 'diferido' | 'gasto' | 'contra' = 'diferido';

  readonly ctaDiferidoLabel = signal('');
  readonly ctaGastoLabel = signal('');
  readonly ctaContraLabel = signal('');
  readonly terceroLabel = signal('');

  form = this.nuevoForm();

  ngOnInit(): void {
    this.cargarCatalogos();
    this.cargarDiferidos();
  }

  private nuevoForm() {
    return {
      codigo: '',
      nombre: '',
      tipo_diferido: 'GASTO_PAGADO_POR_ANTICIPADO',
      fecha_inicio_amortizacion: new Date().toISOString().slice(0, 10),
      valor_total: 0,
      plazo_meses: 12,
      centro_costo_id: '',
      tercero_id: '',
      cuenta_diferido_id: '',
      cuenta_gasto_id: '',
      cuenta_contrapartida_alta_id: '',
      contabilizar_alta: false,
    };
  }

  cargarCatalogos(): void {
    const empId = this.authService.empresaActiva()?.empresa_id || '';
    if (!empId) return;
    const params = new HttpParams().set('empresa_id', empId);
    this.http.get<any[]>(`${environment.apiUrl}/puc`, { params }).subscribe({
      next: (c) => this.cuentasPuc.set(c || []),
    });
    this.http.get<any[]>(`${environment.apiUrl}/terceros`, { params }).subscribe({
      next: (t) => this.terceros.set(t || []),
    });
    this.parametrosService.obtenerCentrosCosto().subscribe({
      next: (cc) => this.centrosCosto.set((cc || []).filter((x) => x.activo !== false)),
    });
  }

  cargarDiferidos(): void {
    this.activosService.listarDiferidos().subscribe({
      next: (lista) => this.diferidos.set(lista || []),
    });
  }

  abrirForm(): void {
    this.form = this.nuevoForm();
    this.ctaDiferidoLabel.set('');
    this.ctaGastoLabel.set('');
    this.ctaContraLabel.set('');
    this.terceroLabel.set('');
    this.mostrarForm.set(true);
  }

  abrirPuc(target: 'diferido' | 'gasto' | 'contra'): void {
    this.pucTarget = target;
    this.pucModalVisible.set(true);
  }

  onPucSeleccionada(cta: CuentaPucLookupItem): void {
    const label = `${cta.codigo} · ${cta.nombre}`;
    if (this.pucTarget === 'diferido') {
      this.form.cuenta_diferido_id = cta.id;
      this.ctaDiferidoLabel.set(label);
    } else if (this.pucTarget === 'gasto') {
      this.form.cuenta_gasto_id = cta.id;
      this.ctaGastoLabel.set(label);
    } else {
      this.form.cuenta_contrapartida_alta_id = cta.id;
      this.ctaContraLabel.set(label);
    }
    this.pucModalVisible.set(false);
  }

  onTerceroSeleccionado(t: TerceroItem): void {
    this.form.tercero_id = t.id;
    this.terceroLabel.set(t.razon_social || t.nombre_completo || t.numero_identificacion);
    this.terceroModalVisible.set(false);
  }

  guardar(): void {
    if (!this.form.codigo.trim() || !this.form.nombre.trim() || !this.form.cuenta_diferido_id || !this.form.cuenta_gasto_id) {
      this.notif.warning('Completa código, nombre y las cuentas PUC (17xx y 51/52).');
      return;
    }
    this.activosService
      .crearDiferido({
        codigo: this.form.codigo.trim(),
        nombre: this.form.nombre.trim(),
        tipo_diferido: this.form.tipo_diferido,
        fecha_inicio_amortizacion: this.form.fecha_inicio_amortizacion,
        valor_total: Number(this.form.valor_total),
        plazo_meses: Number(this.form.plazo_meses),
        centro_costo_id: this.form.centro_costo_id || undefined,
        tercero_id: this.form.tercero_id || undefined,
        cuenta_diferido_id: this.form.cuenta_diferido_id,
        cuenta_gasto_id: this.form.cuenta_gasto_id,
        contabilizar_alta: this.form.contabilizar_alta,
        cuenta_contrapartida_alta_id: this.form.cuenta_contrapartida_alta_id || undefined,
      })
      .subscribe({
        next: (creado) => {
          this.mostrarForm.set(false);
          this.notif.success(`Diferido ${creado.codigo} creado.`);
          this.cargarDiferidos();
        },
        error: (err) => this.notif.error(err?.error?.message || 'Error al crear diferido.'),
      });
  }

  async amortizarMes(): Promise<void> {
    const ok = await this.notif.confirm({
      title: `Amortizar Diferidos ${this.anioAmort}-${String(this.mesAmort).padStart(2, '0')}`,
      message: 'Se contabilizarán automáticamente las cuotas del período en comprobantes CAU.',
      confirmText: 'Amortizar ahora',
      intent: 'info',
    });
    if (!ok) return;
    this.activosService.amortizarDiferidosMes(this.anioAmort, this.mesAmort).subscribe({
      next: (res) => {
        this.notif.success(`Amortizados: ${res.total_amortizados} diferido(s) por $ ${Number(res.valor_total_amortizado || 0).toLocaleString('es-CO')}`);
        this.cargarDiferidos();
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error amortizando diferidos.'),
    });
  }

  async reversarMes(): Promise<void> {
    const motivo = await this.notif.prompt({
      title: 'Reversar Amortización de Diferidos (LIFO)',
      message: `Indica el motivo para reversar el período ${this.anioAmort}-${String(this.mesAmort).padStart(2, '0')}:`,
      placeholder: 'Ajuste o reclasificación contable',
      confirmText: 'Reversar',
    });
    if (!motivo) return;
    this.activosService.reversarAmortizacionDiferidosMes(this.anioAmort, this.mesAmort, motivo).subscribe({
      next: (res) => {
        this.notif.success(`Reversados ${res.reversados} movimiento(s) en orden LIFO.`);
        this.cargarDiferidos();
      },
      error: (err) => this.notif.error(err?.error?.message || 'No se pudo reversar.'),
    });
  }

  async anular(d: any): Promise<void> {
    const motivo = await this.notif.prompt({
      title: `Anular Diferido ${d.codigo}`,
      message: 'Motivo de anulación:',
      placeholder: 'Registro errado',
      confirmText: 'Anular',
    });
    if (!motivo) return;
    this.activosService.anularDiferido(d.id, motivo).subscribe({
      next: () => {
        this.notif.success('Diferido anulado.');
        this.cargarDiferidos();
      },
      error: (err) => this.notif.error(err?.error?.message || 'Error anulando diferido.'),
    });
  }

  exportarExcel(): void {
    const lista = this.diferidos();
    if (lista.length === 0) return;
    exportarXlsxMultiHoja('Diferidos_Grupo17_Pacyolo.xlsx', [
      {
        nombre: 'Diferidos_Grupo_17',
        encabezados: ['Código', 'Concepto', 'Tipo', 'Inicio', 'Valor Total', 'Cuotas Amort.', 'Plazo', 'Amortizado', 'Saldo Pendiente', 'Estado'],
        filas: lista.map((d) => [
          d.codigo,
          d.nombre,
          d.tipo_diferido,
          d.fecha_inicio_amortizacion,
          Number(d.valor_total || 0),
          Number(d.cuotas_amortizadas || 0),
          Number(d.plazo_meses || 0),
          Number(d.amortizacion_acumulada || 0),
          Number(d.saldo_por_amortizar || 0),
          d.estado,
        ]),
      },
    ]);
  }
}
