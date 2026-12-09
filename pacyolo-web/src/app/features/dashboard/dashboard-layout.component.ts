import { Component, signal, computed, HostListener, inject, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { ThemeService } from '../../core/services/theme.service';
import { EmpresaSesion } from '../../core/models/auth.model';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <!-- Backdrop invisible para captura global de clics al desplegar menú -->
      @if (menuAbierto()) {
        <div
          (click)="cerrarMenus()"
          class="fixed inset-0 z-30 bg-transparent cursor-default"
          aria-hidden="true"
        ></div>
      }

      <!-- Barra Superior y Navegación Sticky Global -->
      <div class="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800 shadow-md">
        <!-- Navbar Superior -->
        <header class="border-b border-slate-800/80 px-6 py-3 flex items-center justify-between">
        <div class="flex items-center gap-6">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-lg bg-gradient-to-tr from-emerald-500 to-indigo-600 flex items-center justify-center font-black text-white text-base shadow-md shadow-indigo-500/20">
              PY
            </div>
            <div>
              <span class="font-bold text-base tracking-tight text-white block leading-tight">PACYOLO</span>
              <span class="text-[10px] text-slate-400 uppercase tracking-widest font-mono">Ledger NIIF</span>
            </div>
          </div>

          <!-- Selector de Empresa Tenant Activa -->
          <div class="relative flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 rounded-xl px-3 py-1.5">
            <span class="text-xs text-slate-400">Tenant:</span>
            <select
              [ngModel]="authService.empresaActiva()?.empresa_id"
              (ngModelChange)="onCambiarEmpresaId($event)"
              class="bg-transparent text-xs font-semibold text-emerald-400 focus:outline-none cursor-pointer"
            >
              @for (emp of authService.usuario()?.empresas || []; track emp.empresa_id) {
                <option [value]="emp.empresa_id" class="bg-slate-900 text-slate-200">
                  {{ emp.razon_social }} (NIT: {{ emp.nit }}) - [{{ emp.rol }}]
                </option>
              }
            </select>
          </div>
        </div>

        <!-- Usuario & Logout -->
        <div class="flex items-center gap-3">
          @if (puedeAlternarVista()) {
            <button
              type="button"
              (click)="alternarVistaOperativa()"
              [class]="vistaModoTienda() ? 'bg-amber-600/20 text-amber-300 border-amber-500/40' : 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'"
              class="px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer"
              title="Alternar entre interfaz simplificada Tienda/PyME y ERP Contable Completo"
            >
              {{ vistaModoTienda() ? '🏪 Vista Tienda Rápida' : '🏢 Vista ERP Full' }}
            </button>
          }

          <div class="text-right">
            <span class="text-xs font-semibold text-white block leading-tight">
              {{ authService.usuario()?.nombres }} {{ authService.usuario()?.apellidos }}
            </span>
            <span class="text-[10px] text-indigo-400 font-mono">
              {{ authService.empresaActiva()?.rol || 'SUPER_ADMIN' }}
            </span>
          </div>

          <button
            type="button"
            (click)="themeService.alternarTema()"
            class="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition cursor-pointer"
            [title]="themeService.tema() === 'light' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro Corporativo'"
          >
            {{ themeService.tema() === 'light' ? '🌙 Oscuro' : '☀️ Claro' }}
          </button>

          <button
            type="button"
            (click)="abrirModalClave()"
            class="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition cursor-pointer"
          >
            🔑 Cambiar Clave
          </button>

          <button
            (click)="authService.logout()"
            class="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition cursor-pointer"
          >
            Cerrar Sesión
          </button>
        </div>
      </header>

      <!-- Sub-Barra de Navegación de Features -->
      @if (vistaModoTienda()) {
        <nav class="px-6 py-1 flex flex-wrap items-center gap-2 bg-slate-900/60">
          <a routerLink="/dashboard" routerLinkActive="border-emerald-500 text-white font-semibold" [routerLinkActiveOptions]="{ exact: true }" class="px-4 py-2.5 text-xs text-slate-300 hover:text-white border-b-2 border-transparent transition">
            📊 Mi Negocio
          </a>
          <a routerLink="/dashboard/ventas" [queryParams]="{ tab: 'POS' }" routerLinkActive="border-amber-500 text-amber-300 font-bold" class="px-4 py-2.5 text-xs text-amber-300 hover:text-amber-200 border-b-2 border-transparent transition">
            ⚡ Vender (POS)
          </a>
          <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'cajas_mayores' }" class="px-4 py-2.5 text-xs text-slate-300 hover:text-white border-b-2 border-transparent transition">
            🏪 Mi Turno & Cuadre Z
          </a>
          <a routerLink="/dashboard/cxc" [queryParams]="{ tab: 'CARTERA' }" class="px-4 py-2.5 text-xs text-slate-300 hover:text-white border-b-2 border-transparent transition">
            💰 Clientes & Fiados
          </a>
          @if (!esRolSoloPos()) {
            <a routerLink="/dashboard/inventarios/articulos" class="px-4 py-2.5 text-xs text-slate-300 hover:text-white border-b-2 border-transparent transition">
              📦 Productos & Stock
            </a>
            <a routerLink="/dashboard/cxp" class="px-4 py-2.5 text-xs text-slate-300 hover:text-white border-b-2 border-transparent transition">
              💵 Gastos & Proveedores
            </a>
            <a routerLink="/dashboard/ventas" [queryParams]="{ tab: 'INFORMES' }" class="px-4 py-2.5 text-xs text-cyan-300 hover:text-cyan-200 border-b-2 border-transparent transition">
              📈 Cómo va mi Negocio
            </a>
          }
        </nav>
      } @else {
      <nav class="px-6 flex items-center gap-2">
        <a
          routerLink="/dashboard"
          routerLinkActive="border-indigo-500 text-white font-medium"
          [routerLinkActiveOptions]="{ exact: true }"
          class="px-4 py-3 text-xs text-slate-400 hover:text-slate-200 border-b-2 border-transparent transition"
        >
          📊 Resumen
        </a>

        <!-- Contenedor / Menú Contabilidad -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('contabilidad', $event)"
            [class]="esRutaContabilidadActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>📖 Contabilidad</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'contabilidad'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'contabilidad') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-56 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Módulo Contable</span>
              </div>

              <a
                routerLink="/dashboard/terceros"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📇</span>
                <span>Maestro de Terceros</span>
              </a>

              <a
                routerLink="/dashboard/puc"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📑</span>
                <span>Catálogo PUC NIIF</span>
              </a>

              <a
                routerLink="/dashboard/asientos"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📖</span>
                <span>Libro Diario</span>
              </a>

              <a
                routerLink="/dashboard/borradores"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📥</span>
                <span>Borradores Integración</span>
              </a>

              <a
                routerLink="/dashboard/cierres"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📊</span>
                <span>Cierres, Libros & EEFF</span>
              </a>

              <a
                routerLink="/dashboard/cierres"
                [queryParams]="{ tab: 'estados_financieros', ef: 'efe' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-cyan-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>💧</span>
                <span>Flujos de Efectivo (NIC 7)</span>
              </a>

              <a
                routerLink="/dashboard/cierres"
                [queryParams]="{ tab: 'estados_financieros', ef: 'comparativos' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>⚖️</span>
                <span>Comparativos & C. Costos</span>
              </a>

              <a
                routerLink="/dashboard/cierres"
                [queryParams]="{ tab: 'presupuestos' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-amber-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📈</span>
                <span>Presupuestos vs. Real</span>
              </a>

              <a
                routerLink="/dashboard/activos-fijos"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🏢</span>
                <span>Activos Fijos (PPE)</span>
              </a>

              <a
                routerLink="/dashboard/activos-fijos"
                [queryParams]="{ tab: 'diferidos' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-emerald-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📅</span>
                <span>Diferidos (Grupo 17)</span>
              </a>

              <a
                routerLink="/dashboard/nomina"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🧾</span>
                <span>Nómina Electrónica</span>
              </a>

              <a
                routerLink="/dashboard/tributario"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🏛️</span>
                <span>Tributario & Exógena</span>
              </a>

              <a
                routerLink="/dashboard/tributario"
                [queryParams]="{ tab: 'rst' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-emerald-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🟢</span>
                <span>Régimen Simple (RST)</span>
              </a>

              <a
                routerLink="/dashboard/auditoria-enterprise"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🛡️</span>
                <span>Auditoría & XBRL</span>
              </a>
            </div>
          }
        </div>

        <!-- Contenedor / Menú Abastecimiento & Stock -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('abastecimiento', $event)"
            [class]="esRutaAbastecimientoActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>📦 Abastecimiento & Pasivos</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'abastecimiento'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'abastecimiento') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-72 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Abastecimiento, CxP & Pagos</span>
              </div>

              <a
                routerLink="/dashboard/inventarios/articulos"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📦</span>
                <span>Catálogo de Artículos (NIC 2)</span>
              </a>

              <a
                routerLink="/dashboard/compras/ordenes"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📑</span>
                <span>Órdenes de Compra & 3-Way Match</span>
              </a>

              <a
                routerLink="/dashboard/cxp"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>💰</span>
                <span>Cuentas por Pagar, NC & Doc. Soporte</span>
              </a>

              <a
                routerLink="/dashboard/tesoreria"
                [queryParams]="{ tab: 'programador' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📅</span>
                <span>Programador de Pagos & Anticipos</span>
              </a>

              <a
                routerLink="/dashboard/tesoreria"
                [queryParams]="{ tab: 'pasivos' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🏦</span>
                <span>Centro Integral de Pasivos</span>
              </a>
            </div>
          }
        </div>

        <!-- Contenedor / Menú Ventas & Cartera (Sprint 9) -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('ventas', $event)"
            [class]="esRutaVentasActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>🛒 Ventas & Cartera</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'ventas'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'ventas') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-60 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Ciclo Comercial & Clientes</span>
              </div>

              <a
                routerLink="/dashboard/ventas"
                [queryParams]="{ tab: 'POS' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-amber-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer font-medium"
              >
                <span>⚡</span>
                <span>POS Caja Rápida</span>
              </a>

              <a
                routerLink="/dashboard/ventas"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🧾</span>
                <span>Facturación & POS</span>
              </a>

              <a
                routerLink="/dashboard/ventas"
                [queryParams]="{ tab: 'B2B' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-indigo-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🤝</span>
                <span>Pipeline B2B (Cotiz/Ped/Rem)</span>
              </a>

              <a
                routerLink="/dashboard/ventas"
                [queryParams]="{ tab: 'INFORMES' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-cyan-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>📈</span>
                <span>Informes & Márgenes</span>
              </a>

              <a
                routerLink="/dashboard/cxc"
                [queryParams]="{ tab: 'RECIBOS' }"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-emerald-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🧾</span>
                <span>Recibos de Caja & Anticipos</span>
              </a>

              <a
                routerLink="/dashboard/cxc"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>💰</span>
                <span>Cuentas por Cobrar (CxC)</span>
              </a>
            </div>
          }
        </div>

        <!-- Contenedor / Menú Tesorería, Programador & Pasivos -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('tesoreria', $event)"
            [class]="esRutaTesoreriaActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>🏦 Tesorería & Pasivos</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'tesoreria'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'tesoreria') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-72 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Tesorería & Dispersión</span>
              </div>

              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'cajas_mayores' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-amber-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer font-medium">
                <span>🏪</span><span>Cajas Mayores & Cuadre Z</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'cajas' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>💵</span><span>Cajas Menores & Arqueos</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'bancos' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🏛️</span><span>Cuentas Bancarias & Libro</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'conciliacion' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>⚖️</span><span>Conciliación Bancaria</span>
              </a>
              <div class="px-3 pt-2 pb-1 border-t border-slate-800/80 mt-1">
                <span class="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">Programador & Pasivos</span>
              </div>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador', sub: 'agenda' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>📅</span><span>Programador de Pagos & ACH</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador', sub: 'flujo_caja' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-cyan-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer font-medium">
                <span>💧</span><span>Flujo de Caja Proyectado 360°</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador', sub: 'recurrentes' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🔁</span><span>Compromisos Recurrentes</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'programador', sub: 'anticipos' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🧾</span><span>Anticipos Proveedores (133005)</span>
              </a>
              <a routerLink="/dashboard/tesoreria" [queryParams]="{ tab: 'pasivos' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🏦</span><span>Centro Pasivos & Créditos</span>
              </a>
            </div>
          }
        </div>

        <!-- Contenedor / Menú Parámetros Globales -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('parametros', $event)"
            [class]="esRutaParametrosActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>⚙️ Parámetros</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'parametros'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'parametros') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-72 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-amber-400 tracking-wider">Parámetros Globales del ERP</span>
              </div>

              <a routerLink="/dashboard/parametros" [queryParams]="{ catalogo: 'reglas-impuestos' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800/80 hover:text-white transition cursor-pointer font-semibold">
                <span>📏</span><span>UVT Anual & Reglas Tributarias</span>
              </a>
              <a routerLink="/dashboard/parametros" [queryParams]="{ catalogo: 'tipos-pasivo-obligacion' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🏛️</span><span>Tipos de Pasivo & Doc. Soporte</span>
              </a>
              <a routerLink="/dashboard/parametros" [queryParams]="{ catalogo: 'reglas-aprobacion-compra' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>🛡️</span><span>Reglas Aprobación Compras/Pagos</span>
              </a>
              <a routerLink="/dashboard/parametros" [queryParams]="{ catalogo: 'conceptos-nomina' }" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer">
                <span>💵</span><span>Conceptos & Contratos Nómina</span>
              </a>
              <div class="border-t border-slate-800/80 mt-1 pt-1">
                <a routerLink="/dashboard/parametros" (click)="cerrarMenus()" class="flex items-center gap-2.5 px-3 py-2 text-xs text-indigo-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer font-bold">
                  <span>⚙️</span><span>Ver Todos los Catálogos (19)</span>
                </a>
              </div>
            </div>
          }
        </div>

        <!-- Contenedor / Menú Seguridad del Sistema -->
        <div class="relative">
          <button
            type="button"
            (click)="toggleMenu('seguridad', $event)"
            [class]="esRutaSeguridadActiva() ? 'border-indigo-500 text-white font-medium' : 'text-slate-400 hover:text-slate-200 border-transparent'"
            class="px-4 py-3 text-xs border-b-2 transition inline-flex items-center gap-1.5 cursor-pointer focus:outline-none select-none"
          >
            <span>🛡️ Seguridad del Sistema</span>
            <svg
              class="w-3.5 h-3.5 transition-transform duration-200 text-slate-400"
              [class.rotate-180]="menuAbierto() === 'seguridad'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          @if (menuAbierto() === 'seguridad') {
            <div
              (click)="$event.stopPropagation()"
              class="absolute top-full left-0 mt-1 w-56 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl py-1.5 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150"
            >
              <div class="px-3 py-1 border-b border-slate-800/80 mb-1">
                <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Control & Auditoría</span>
              </div>

              <a
                routerLink="/dashboard/usuarios"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>👥</span>
                <span>Equipo & Roles RBAC</span>
              </a>

              <a
                routerLink="/dashboard/empresas"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🏢</span>
                <span>Empresas (Super Admin)</span>
              </a>

              <a
                routerLink="/dashboard/auditoria"
                routerLinkActive="bg-indigo-600/20 text-indigo-300 font-semibold border-l-2 border-indigo-500"
                (click)="cerrarMenus()"
                class="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition cursor-pointer"
              >
                <span>🛡️</span>
                <span>Pistas de Auditoría</span>
              </a>
            </div>
          }
        </div>
      </nav>
      }
      </div>

      <!-- Contenedor Principal -->
      <main class="flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full max-w-[1920px] mx-auto">
        <router-outlet />
      </main>

      <!-- Modal Cambiar Contraseña -->
      @if (modalClaveAbierto()) {
        <div class="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div class="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div class="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 class="text-base font-bold text-white">🔑 Cambiar Contraseña</h3>
              <button
                type="button"
                (click)="modalClaveAbierto.set(false)"
                class="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div class="space-y-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Contraseña Actual</label>
                <div class="relative">
                  <input
                    [type]="verClaveActual() ? 'text' : 'password'"
                    [(ngModel)]="claveActual"
                    placeholder="Ingresa tu contraseña actual"
                    class="w-full px-3 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  />
                  <button
                    type="button"
                    (click)="verClaveActual.set(!verClaveActual())"
                    class="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {{ verClaveActual() ? '🙈' : '👁️' }}
                  </button>
                </div>
              </div>

              <div>
                <label class="block text-xs text-slate-400 mb-1">Nueva Contraseña (mín. 8 caracteres)</label>
                <div class="relative">
                  <input
                    [type]="verNuevaClave() ? 'text' : 'password'"
                    [(ngModel)]="nuevaClave"
                    placeholder="Nueva contraseña"
                    class="w-full px-3 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  />
                  <button
                    type="button"
                    (click)="verNuevaClave.set(!verNuevaClave())"
                    class="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {{ verNuevaClave() ? '🙈' : '👁️' }}
                  </button>
                </div>
              </div>

              <div>
                <label class="block text-xs text-slate-400 mb-1">Confirmar Nueva Contraseña</label>
                <div class="relative">
                  <input
                    [type]="verConfirmarClave() ? 'text' : 'password'"
                    [(ngModel)]="confirmarNuevaClave"
                    placeholder="Repite la nueva contraseña"
                    class="w-full px-3 py-2 pr-10 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white"
                  />
                  <button
                    type="button"
                    (click)="verConfirmarClave.set(!verConfirmarClave())"
                    class="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {{ verConfirmarClave() ? '🙈' : '👁️' }}
                  </button>
                </div>
              </div>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="modalClaveAbierto.set(false)"
                class="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="guardarNuevaClave()"
                [disabled]="cambiandoClave()"
                class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {{ cambiandoClave() ? 'Guardando...' : 'Actualizar Clave' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardLayoutComponent {
  public readonly authService = inject(AuthService);
  public readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly elementRef = inject(ElementRef);

  menuAbierto = signal<'contabilidad' | 'abastecimiento' | 'ventas' | 'tesoreria' | 'parametros' | 'seguridad' | null>(null);
  vistaOverride = signal<'TIENDA_PYME' | 'EMPRESA_FULL' | null>(null);

  readonly esRolSoloPos = computed(() => (this.authService.empresaActiva()?.rol || '') === 'CAJERO_POS');

  readonly puedeAlternarVista = computed(() => {
    if (this.authService.usuario()?.es_super_admin) return true;
    const rol = this.authService.empresaActiva()?.rol || '';
    return ['SUPER_ADMIN', 'ADMIN_EMPRESA', 'CONTADOR_LIDER', 'AUXILIAR_CONTABLE'].includes(rol);
  });

  readonly vistaModoTienda = computed(() => {
    if (this.esRolSoloPos()) return true;
    const ov = this.vistaOverride();
    if (ov) return ov === 'TIENDA_PYME';
    return this.authService.empresaActiva()?.perfil_operativo === 'TIENDA_PYME';
  });

  alternarVistaOperativa(): void {
    const actual = this.vistaModoTienda();
    this.vistaOverride.set(actual ? 'EMPRESA_FULL' : 'TIENDA_PYME');
    this.cerrarMenus();
  }

  toggleMenu(menu: 'contabilidad' | 'abastecimiento' | 'ventas' | 'tesoreria' | 'parametros' | 'seguridad', event: MouseEvent): void {
    event.stopPropagation();
    this.menuAbierto.update((actual) => (actual === menu ? null : menu));
  }

  cerrarMenus(): void {
    this.menuAbierto.set(null);
  }

  esRutaContabilidadActiva(): boolean {
    const url = this.router.url;
    return (
      url.includes('/dashboard/terceros') ||
      url.includes('/dashboard/puc') ||
      url.includes('/dashboard/asientos') ||
      url.includes('/dashboard/borradores') ||
      url.includes('/dashboard/cierres') ||
      url.includes('/dashboard/activos-fijos') ||
      url.includes('/dashboard/nomina') ||
      url.includes('/dashboard/tributario') ||
      url.includes('/dashboard/auditoria-enterprise')
    );
  }

  esRutaAbastecimientoActiva(): boolean {
    const url = this.router.url;
    return (
      url.includes('/dashboard/inventarios') ||
      url.includes('/dashboard/compras') ||
      url.includes('/dashboard/cxp')
    );
  }

  esRutaVentasActiva(): boolean {
    const url = this.router.url;
    return url.includes('/dashboard/ventas') || url.includes('/dashboard/cxc');
  }

  esRutaTesoreriaActiva(): boolean {
    return this.router.url.includes('/dashboard/tesoreria');
  }

  esRutaParametrosActiva(): boolean {
    return this.router.url.includes('/dashboard/parametros');
  }

  esRutaSeguridadActiva(): boolean {
    const url = this.router.url;
    return (
      url.includes('/dashboard/usuarios') ||
      url.includes('/dashboard/empresas') ||
      url.includes('/dashboard/auditoria')
    );
  }

    @HostListener('document:click')
  onDocumentClick(): void {
    if (this.menuAbierto()) {
      this.cerrarMenus();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuAbierto()) {
      this.cerrarMenus();
    }
  }

  onCambiarEmpresaId(empresaId: string): void {
    const emp = this.authService.usuario()?.empresas.find((e) => e.empresa_id === empresaId);
    if (emp && emp.empresa_id !== this.authService.empresaActiva()?.empresa_id) {
      this.authService.seleccionarEmpresa(emp);
      window.location.reload();
    }
  }

  private readonly notify = inject(NotificationService);
  modalClaveAbierto = signal(false);
  cambiandoClave = signal(false);
  claveActual = '';
  nuevaClave = '';
  confirmarNuevaClave = '';
  verClaveActual = signal(false);
  verNuevaClave = signal(false);
  verConfirmarClave = signal(false);

  abrirModalClave(): void {
    this.claveActual = '';
    this.nuevaClave = '';
    this.confirmarNuevaClave = '';
    this.verClaveActual.set(false);
    this.verNuevaClave.set(false);
    this.verConfirmarClave.set(false);
    this.modalClaveAbierto.set(true);
  }

  guardarNuevaClave(): void {
    if (!this.claveActual || this.nuevaClave.length < 8) {
      this.notify.warning('Ingresa tu clave actual y una nueva clave de al menos 8 caracteres.');
      return;
    }
    if (this.nuevaClave !== this.confirmarNuevaClave) {
      this.notify.error('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.cambiandoClave.set(true);
    this.authService
      .cambiarClave({ clave_actual: this.claveActual, nueva_clave: this.nuevaClave })
      .subscribe({
        next: (res) => {
          this.cambiandoClave.set(false);
          this.modalClaveAbierto.set(false);
          this.notify.success(res.message || 'Contraseña actualizada correctamente.');
        },
        error: (err) => {
          this.cambiandoClave.set(false);
          this.notify.error(err?.error?.message || 'No se pudo cambiar la contraseña.');
        },
      });
  }
}
