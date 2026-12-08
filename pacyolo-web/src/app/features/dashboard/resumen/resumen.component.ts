import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-resumen',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-white tracking-tight">Panel de Control Contable</h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Empresa activa: <span class="text-emerald-400 font-semibold">{{ authService.empresaActiva()?.razon_social }}</span>
            (NIT: {{ authService.empresaActiva()?.nit }})
          </p>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            ● Ledger Conectado
          </span>
        </div>
      </div>

      <!-- Tarjetas de Métricas -->
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Catálogo NIIF</span>
          <span class="text-2xl font-bold text-white">Activo</span>
          <p class="text-[11px] text-slate-500 mt-2">Árbol de 5 niveles con validación auxiliar</p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Motor de Partida Doble</span>
          <span class="text-2xl font-bold text-emerald-400">Balanceado</span>
          <p class="text-[11px] text-slate-500 mt-2">SUM(Débitos) == SUM(Créditos)</p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Cuentas por Pagar & Retenciones</span>
          <span class="text-2xl font-bold text-indigo-400">DUR 2420</span>
          <p class="text-[11px] text-slate-500 mt-2">Retefuente, ReteICA, ReteIVA e IVA</p>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span class="text-xs text-slate-400 block mb-1">Seguridad & RBAC</span>
          <span class="text-2xl font-bold text-amber-400">{{ authService.empresaActiva()?.rol }}</span>
          <p class="text-[11px] text-slate-500 mt-2">Privilegios contextuales por tenant</p>
        </div>
      </div>

      <!-- Accesos Directos por Especialidad -->
      <div class="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-white">Accesos Rápidos del Sistema</h3>
          <span class="text-[11px] text-slate-400">Navegación directa por dominio funcional</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <a routerLink="/dashboard/cxp" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>💰</span> Cuentas por Pagar (CxP)</div>
            <p class="text-[11px] text-slate-400 mt-1">Causación, Notas Crédito, Doc. Soporte DS y Cruce Anticipos</p>
          </a>
          <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>📅</span> Programador de Pagos</div>
            <p class="text-[11px] text-slate-400 mt-1">Agenda unificada, lotes, pronto pago 421040, ACH y recurrentes</p>
          </a>
          <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'pasivos' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>🏦</span> Centro de Pasivos</div>
            <p class="text-[11px] text-slate-400 mt-1">Tablero consolidado vs caja, cuadre balance y créditos</p>
          </a>
          <a routerLink="/dashboard/parametros" [queryParams]="{ catalogo: 'reglas-impuestos' }" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>📏</span> UVT Global & Impuestos</div>
            <p class="text-[11px] text-slate-400 mt-1">Valor UVT anual y tarifas tributarias transversales del ERP</p>
          </a>
          <a routerLink="/dashboard/compras/ordenes" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>📑</span> Órdenes de Compra</div>
            <p class="text-[11px] text-slate-400 mt-1">Aprobaciones SoD, recepción y Three-Way Match</p>
          </a>
          <a routerLink="/dashboard/tributario" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>🏛️</span> Tributario & Exógena</div>
            <p class="text-[11px] text-slate-400 mt-1">Pre-Auditoría, F300, F350, F110, XML Exógena y Certificados</p>
          </a>
          <a routerLink="/dashboard/nomina" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>🧾</span> Nómina Electrónica</div>
            <p class="text-[11px] text-slate-400 mt-1">Liquidación CST/UGPP, PILA, ACH y transmisión DIAN</p>
          </a>
          <a routerLink="/dashboard/parametros" class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500 transition block">
            <div class="font-bold text-white flex items-center gap-2"><span>⚙️</span> Tablas Maestras</div>
            <p class="text-[11px] text-slate-400 mt-1">19 catálogos configurables sin código quemado</p>
          </a>
        </div>
      </div>
    </div>
  `,
})
export class ResumenComponent {
  constructor(public readonly authService: AuthService) {}
}
