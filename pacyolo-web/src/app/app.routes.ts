import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/auth/login/login.component';
import { DashboardLayoutComponent } from './features/dashboard/dashboard-layout.component';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent,
  },
  {
    path: 'dashboard',
    component: DashboardLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/dashboard/resumen/resumen.component').then((m) => m.ResumenComponent),
      },
      {
        path: 'puc',
        loadComponent: () =>
          import('./features/dashboard/puc/puc-explorer.component').then((m) => m.PucExplorerComponent),
      },
      {
        path: 'terceros',
        loadComponent: () =>
          import('./features/dashboard/terceros/terceros-admin.component').then((m) => m.TercerosAdminComponent),
      },
      {
        path: 'ventas',
        loadComponent: () =>
          import('./features/dashboard/ventas/ventas-admin.component').then((m) => m.VentasAdminComponent),
      },
      {
        path: 'cxc',
        loadComponent: () =>
          import('./features/dashboard/cxc/cxc-admin.component').then((m) => m.CxcAdminComponent),
      },
      {
        path: 'tesoreria',
        loadComponent: () =>
          import('./features/dashboard/tesoreria/tesoreria-admin.component').then((m) => m.TesoreriaAdminComponent),
      },
      {
        path: 'cxp',
        loadComponent: () =>
          import('./features/dashboard/cxp/cxp-admin.component').then((m) => m.CxpAdminComponent),
      },
      {
        path: 'inventarios/articulos',
        loadComponent: () =>
          import('./features/dashboard/inventarios/articulos-admin.component').then((m) => m.ArticulosAdminComponent),
      },
      {
        path: 'inventarios',
        redirectTo: 'inventarios/articulos',
        pathMatch: 'full',
      },
      {
        path: 'articulos',
        redirectTo: 'inventarios/articulos',
        pathMatch: 'full',
      },
      {
        path: 'compras/ordenes',
        loadComponent: () =>
          import('./features/dashboard/compras/compras-admin.component').then((m) => m.ComprasAdminComponent),
      },
      {
        path: 'compras',
        redirectTo: 'compras/ordenes',
        pathMatch: 'full',
      },
      {
        path: 'asientos',
        loadComponent: () =>
          import('./features/dashboard/asientos/libro-diario.component').then((m) => m.LibroDiarioComponent),
      },
      {
        path: 'cierres',
        loadComponent: () =>
          import('./features/dashboard/cierres/cierres-libros-admin.component').then(
            (m) => m.CierresLibrosAdminComponent,
          ),
      },
      {
        path: 'activos-fijos',
        loadComponent: () =>
          import('./features/dashboard/activos-fijos/activos-fijos-admin.component').then(
            (m) => m.ActivosFijosAdminComponent,
          ),
      },
      {
        path: 'nomina',
        loadComponent: () =>
          import('./features/dashboard/nomina/nomina-admin.component').then((m) => m.NominaAdminComponent),
      },
      {
        path: 'tributario',
        loadComponent: () =>
          import('./features/dashboard/tributario/tributario-admin.component').then(
            (m) => m.TributarioAdminComponent,
          ),
      },
      {
        path: 'borradores',
        loadComponent: () =>
          import('./features/dashboard/borradores/borradores.component').then((m) => m.BorradoresComponent),
      },
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./features/dashboard/usuarios/usuarios-admin.component').then((m) => m.UsuariosAdminComponent),
      },
      {
        path: 'empresas',
        loadComponent: () =>
          import('./features/dashboard/empresas/empresas-admin.component').then((m) => m.EmpresasAdminComponent),
      },
      {
        path: 'auditoria',
        loadComponent: () =>
          import('./features/dashboard/auditoria/auditoria.component').then((m) => m.AuditoriaComponent),
      },
      {
        path: 'auditoria-enterprise',
        loadComponent: () =>
          import('./features/dashboard/auditoria-enterprise/auditoria-enterprise-admin.component').then(
            (m) => m.AuditoriaEnterpriseAdminComponent,
          ),
      },
      {
        path: 'parametros',
        loadComponent: () =>
          import('./features/dashboard/configuracion/tablas-maestras.component').then(
            (m) => m.TablasMaestrasComponent,
          ),
      },
      {
        path: 'parametros/maestras',
        redirectTo: 'parametros',
        pathMatch: 'full',
      },
      {
        path: 'configuracion/maestras',
        redirectTo: 'parametros',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
