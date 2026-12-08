import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-resumen',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-bold text-white tracking-tight">
            {{ esTienda() ? '🏪 Mi Negocio en Tiempo Real' : '📊 Panel de Control Gerencial & Contable' }}
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Empresa activa:
            <span class="text-emerald-400 font-semibold">{{ authService.empresaActiva()?.razon_social }}</span>
            (NIT: {{ authService.empresaActiva()?.nit }}) • Perfil:
            <span class="font-mono text-amber-300">{{ authService.empresaActiva()?.perfil_operativo || 'EMPRESA_FULL' }}</span>
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="cargarTablero()"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 cursor-pointer"
          >
            🔄 Actualizar KPIs
          </button>
          <span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            ● Ledger Conectado
          </span>
        </div>
      </div>

      <!-- KPIs Reales en Vivo -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Ventas de Hoy / Mes</span>
          <span class="text-2xl font-black text-emerald-400 font-mono">
            {{ tablero()?.ventas_hoy || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </span>
          <p class="text-[11px] text-slate-400 mt-1.5">
            Mes: <strong class="text-white">{{ tablero()?.ventas_mes || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}</strong>
            ({{ tablero()?.facturas_mes || 0 }} facturas)
          </p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Disponible Caja & Bancos (1105/1110)</span>
          <span class="text-2xl font-black text-cyan-400 font-mono">
            {{ tablero()?.saldo_efectivo_bancos || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </span>
          <p class="text-[11px] text-slate-400 mt-1.5">
            Turnos POS abiertos: <strong class="text-amber-300">{{ tablero()?.turnos_pos_abiertos || 0 }}</strong>
          </p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Cartera por Cobrar (CxC)</span>
          <span class="text-2xl font-black text-indigo-400 font-mono">
            {{ tablero()?.cxc_pendiente || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </span>
          <p class="text-[11px] mt-1.5" [class]="(tablero()?.cxc_vencida || 0) > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'">
            Vencida: {{ tablero()?.cxc_vencida || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Pasivos CxP & Stock Crítico</span>
          <span class="text-2xl font-black text-amber-400 font-mono">
            {{ tablero()?.cxp_pendiente || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </span>
          <p class="text-[11px] mt-1.5" [class]="(tablero()?.articulos_stock_bajo_count || 0) > 0 ? 'text-rose-400 font-semibold' : 'text-emerald-400'">
            Productos bajo mínimo: {{ tablero()?.articulos_stock_bajo_count || 0 }} | CxP vencida: {{ tablero()?.cxp_vencida || 0 | currency:'COP':'symbol-narrow':'1.0-0' }}
          </p>
        </div>
      </div>

      <!-- Accesos Directos por Especialidad -->
      <div class="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-white">Accesos Rápidos del Sistema</h3>
          <span class="text-[11px] text-slate-400">Operación diaria ágil y contabilidad NIIF en tiempo real</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <a routerLink="/dashboard/ventas" [queryParams]="{ tab: 'POS' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/30 hover:border-amber-400 transition block">
            <div class="font-bold text-amber-300 flex items-center gap-2"><span>⚡</span> POS Caja Rápida</div>
            <p class="text-[11px] text-slate-400 mt-1">Venta rápida con barras, vueltas, pagos mixtos y tiquete 80mm</p>
          </a>
          <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'cajas_mayores' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>🏪</span> Cajas Mayores & Cuadre Z</div>
            <p class="text-[11px] text-slate-400 mt-1">Turnos POS, arqueo Z diario, traslados a banco y cajas menores</p>
          </a>
          <a routerLink="/dashboard/cxc" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>💰</span> Cartera CxC & Recibos RC</div>
            <p class="text-[11px] text-slate-400 mt-1">Fiados, cobros, recibos de caja RC-XXXX y anticipos 280505</p>
          </a>
          <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador', sub: 'flujo_caja' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500 transition block">
            <div class="font-bold text-cyan-300 flex items-center gap-2"><span>💧</span> Flujo de Caja Proyectado 360°</div>
            <p class="text-[11px] text-slate-400 mt-1">Entradas CxC vs Pagos CxP, Nómina, Impuestos y Créditos</p>
          </a>
          @if (!esTienda()) {
            <a routerLink="/dashboard/cxp" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
              <div class="font-bold text-white flex items-center gap-2"><span>📑</span> Cuentas por Pagar (CxP)</div>
              <p class="text-[11px] text-slate-400 mt-1">Causación, Notas Crédito, Doc. Soporte DS y Cruce Anticipos</p>
            </a>
            <a routerLink="/dashboard/cierres" [queryParams]="{ tab: 'estados_financieros', ef: 'esf' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
              <div class="font-bold text-white flex items-center gap-2"><span>📊</span> Estados Financieros NIIF</div>
              <p class="text-[11px] text-slate-400 mt-1">ESF, ERI, NIC 7, Comparativos y Centro de Costos</p>
            </a>
            <a routerLink="/dashboard/tributario" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
              <div class="font-bold text-white flex items-center gap-2"><span>🏛️</span> Tributario & Exógena</div>
              <p class="text-[11px] text-slate-400 mt-1">Pre-Auditoría, F300, F350, F110, XML Exógena y Certificados</p>
            </a>
            <a routerLink="/dashboard/auditoria" class="p-3.5 rounded-xl bg-slate-950/70 border border-emerald-500/30 hover:border-emerald-400 transition block">
              <div class="font-bold text-emerald-300 flex items-center gap-2"><span>🛡️</span> Pistas WORM SHA-256</div>
              <p class="text-[11px] text-slate-400 mt-1">Bitácora inmutable bloqueada a nivel de BD y verificación cadena</p>
            </a>
          }
        </div>
      </div>

      <!-- Panel Inferior: Stock Crítico + Últimas Pistas Inmutables -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-white">📦 Alertas de Stock Bajo (Reposición)</h3>
            <a routerLink="/dashboard/inventarios/articulos" class="text-indigo-400 hover:underline">Ver Inventario →</a>
          </div>
          @for (a of tablero()?.articulos_stock_bajo || []; track a.id) {
            <div class="flex items-center justify-between py-2 border-b border-slate-800/60">
              <div>
                <span class="font-mono text-slate-400 mr-2">{{ a.codigo }}</span>
                <span class="text-white font-semibold">{{ a.nombre }}</span>
              </div>
              <div class="font-mono text-rose-400 font-bold">
                Stock: {{ a.stock_actual }} / Mín: {{ a.stock_minimo }}
              </div>
            </div>
          } @empty {
            <div class="py-4 text-slate-500">Todos los productos inventariables están por encima del stock mínimo.</div>
          }
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-white">🛡️ Últimas Pistas de Auditoría WORM</h3>
            <a routerLink="/dashboard/auditoria" class="text-emerald-400 hover:underline">Verificar Cadena →</a>
          </div>
          @for (p of tablero()?.ultimas_pistas_auditoria || []; track p.id) {
            <div class="flex items-center justify-between py-2 border-b border-slate-800/60 gap-2">
              <div class="truncate">
                <span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px] mr-1.5">{{ p.modulo }}</span>
                <span class="font-semibold text-white">{{ p.accion }}</span>
                <span class="text-slate-400 ml-1">({{ p.usuario_email }})</span>
              </div>
              <span class="font-mono text-[10px] text-emerald-400 shrink-0">#{{ p.secuencia_cadena || '-' }}</span>
            </div>
          } @empty {
            <div class="py-4 text-slate-500">Sin pistas recientes registradas para esta empresa.</div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ResumenComponent implements OnInit {
  private readonly http = inject(HttpClient);
  public readonly authService = inject(AuthService);

  readonly tablero = signal<any | null>(null);
  readonly esTienda = computed(
    () =>
      this.authService.empresaActiva()?.perfil_operativo === 'TIENDA_PYME' ||
      this.authService.empresaActiva()?.rol === 'CAJERO_POS',
  );

  ngOnInit(): void {
    this.cargarTablero();
  }

  cargarTablero(): void {
    const empId = this.authService.empresaActiva()?.empresa_id;
    if (!empId) return;
    this.http.get<any>(`${environment.apiUrl}/empresas/${empId}/tablero-ejecutivo`).subscribe({
      next: (data) => this.tablero.set(data),
      error: () => {},
    });
  }
}
