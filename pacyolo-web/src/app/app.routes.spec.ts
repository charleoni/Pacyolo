import { routes } from './app.routes';

describe('app.routes — Lazy Loading y Cobertura de Rutas ERP', () => {
  it('debe cargar mediante loadComponent las vistas principales del dashboard', () => {
    const dashboardRoute = routes.find((r) => r.path === 'dashboard');
    expect(dashboardRoute).toBeTruthy();

    const children = dashboardRoute?.children || [];
    const lazyPaths = [
      '',
      'puc',
      'terceros',
      'ventas',
      'cxc',
      'tesoreria',
      'cxp',
      'inventarios/articulos',
      'compras/ordenes',
      'asientos',
      'cierres',
      'activos-fijos',
      'nomina',
      'tributario',
      'borradores',
      'usuarios',
      'empresas',
      'auditoria',
      'auditoria-enterprise',
      'parametros',
    ];

    for (const p of lazyPaths) {
      const found = children.find((c) => c.path === p);
      expect(found, `Ruta faltante: ${p}`).toBeTruthy();
      expect(typeof found?.loadComponent, `Ruta ${p} debe usar loadComponent`).toBe('function');
    }
  });
});
