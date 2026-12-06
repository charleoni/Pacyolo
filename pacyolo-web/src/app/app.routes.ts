import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/auth/login/login.component';
import { DashboardLayoutComponent } from './features/dashboard/dashboard-layout.component';
import { ResumenComponent } from './features/dashboard/resumen/resumen.component';
import { PucExplorerComponent } from './features/dashboard/puc/puc-explorer.component';
import { LibroDiarioComponent } from './features/dashboard/asientos/libro-diario.component';
import { BorradoresComponent } from './features/dashboard/borradores/borradores.component';
import { UsuariosAdminComponent } from './features/dashboard/usuarios/usuarios-admin.component';
import { AuditoriaComponent } from './features/dashboard/auditoria/auditoria.component';
import { TablasMaestrasComponent } from './features/dashboard/configuracion/tablas-maestras.component';
import { TercerosAdminComponent } from './features/dashboard/terceros/terceros-admin.component';
import { CxpAdminComponent } from './features/dashboard/cxp/cxp-admin.component';
import { ArticulosAdminComponent } from './features/dashboard/inventarios/articulos-admin.component';
import { ComprasAdminComponent } from './features/dashboard/compras/compras-admin.component';
import { VentasAdminComponent } from './features/dashboard/ventas/ventas-admin.component';
import { CxcAdminComponent } from './features/dashboard/cxc/cxc-admin.component';
import { TesoreriaAdminComponent } from './features/dashboard/tesoreria/tesoreria-admin.component';
import { CierresLibrosAdminComponent } from './features/dashboard/cierres/cierres-libros-admin.component';
import { ActivosFijosAdminComponent } from './features/dashboard/activos-fijos/activos-fijos-admin.component';
import { NominaAdminComponent } from './features/dashboard/nomina/nomina-admin.component';
import { TributarioAdminComponent } from './features/dashboard/tributario/tributario-admin.component';
import { AuditoriaEnterpriseAdminComponent } from './features/dashboard/auditoria-enterprise/auditoria-enterprise-admin.component';
import { EmpresasAdminComponent } from './features/dashboard/empresas/empresas-admin.component';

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
        component: ResumenComponent,
      },
      {
        path: 'puc',
        component: PucExplorerComponent,
      },
      {
        path: 'terceros',
        component: TercerosAdminComponent,
      },
      {
        path: 'ventas',
        component: VentasAdminComponent,
      },
      {
        path: 'cxc',
        component: CxcAdminComponent,
      },
      {
        path: 'tesoreria',
        component: TesoreriaAdminComponent,
      },
      {
        path: 'cxp',
        component: CxpAdminComponent,
      },
      {
        path: 'inventarios/articulos',
        component: ArticulosAdminComponent,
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
        component: ComprasAdminComponent,
      },
      {
        path: 'compras',
        redirectTo: 'compras/ordenes',
        pathMatch: 'full',
      },
      {
        path: 'asientos',
        component: LibroDiarioComponent,
      },
      {
        path: 'cierres',
        component: CierresLibrosAdminComponent,
      },
      {
        path: 'activos-fijos',
        component: ActivosFijosAdminComponent,
      },
      {
        path: 'nomina',
        component: NominaAdminComponent,
      },
      {
        path: 'tributario',
        component: TributarioAdminComponent,
      },
      {
        path: 'borradores',
        component: BorradoresComponent,
      },
      {
        path: 'usuarios',
        component: UsuariosAdminComponent,
      },
      {
        path: 'empresas',
        component: EmpresasAdminComponent,
      },
      {
        path: 'auditoria',
        component: AuditoriaComponent,
      },
      {
        path: 'auditoria-enterprise',
        component: AuditoriaEnterpriseAdminComponent,
      },
      {
        path: 'parametros',
        component: TablasMaestrasComponent,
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
