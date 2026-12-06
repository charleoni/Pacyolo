import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const notificationService = inject(NotificationService);
  const token = authService.token();
  const empresaActiva = authService.empresaActiva();

  let headers = req.headers;

  if (token) {
    headers = headers.set('Authorization', `Bearer ${token}`);
  }

  if (empresaActiva) {
    headers = headers.set('x-empresa-id', empresaActiva.empresa_id);
  }

  const targetUrl = req.url.startsWith('http://localhost:3000/api/v1')
    ? req.url.replace('http://localhost:3000/api/v1', environment.apiUrl)
    : req.url;

  const clonedReq = req.clone({ url: targetUrl, headers });
  return next(clonedReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        notificationService.error(
          'Su sesión ha expirado o no tiene autorización para realizar esta acción. Por favor verifique sus credenciales.',
          'Sesión No Autorizada (401)',
        );
      }
      return throwError(() => error);
    }),
  );
};
