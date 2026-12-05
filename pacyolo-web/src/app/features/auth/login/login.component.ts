import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen flex items-center justify-center p-4 bg-slate-950 relative">
      <button
        type="button"
        (click)="themeService.alternarTema()"
        class="absolute top-4 right-4 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 transition cursor-pointer"
      >
        {{ themeService.tema() === 'light' ? '🌙 Modo Oscuro' : '☀️ Modo Claro' }}
      </button>
      <div class="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-gradient-to-tr from-emerald-500 to-indigo-600 mb-4 shadow-lg shadow-indigo-500/20">
            <span class="text-2xl font-black text-white tracking-wider">PY</span>
          </div>
          <h1 class="text-2xl font-bold tracking-tight text-white">PACYOLO Core Ledger</h1>
          <p class="text-xs text-slate-400 mt-1">
            @switch (modo()) {
              @case ('login') { Contabilidad NIIF Multi-tenant & API-First }
              @case ('seleccionar-empresa') { Selecciona la Empresa (Tenant) a Operar }
              @case ('solicitar') { Recuperación de Acceso — Solicitar Código }
              @case ('restablecer') { Recuperación de Acceso — Nueva Contraseña }
            }
          </p>
        </div>

        @if (errorMensaje()) {
          <div class="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{{ errorMensaje() }}</span>
          </div>
        }

        @if (exitoMensaje()) {
          <div class="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
            <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{{ exitoMensaje() }}</span>
          </div>
        }

        <!-- MODO 1: LOGIN NORMAL -->
        @if (modo() === 'login') {
          <form (ngSubmit)="onLogin()" class="space-y-5">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">Correo Corporativo</label>
              <input
                type="email"
                [(ngModel)]="email"
                name="email"
                required
                placeholder="contador@empresa.com"
                class="w-full px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
              />
            </div>

            <div>
              <div class="flex items-center justify-between mb-2">
                <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300">Contraseña</label>
                <button
                  type="button"
                  (click)="cambiarModo('solicitar')"
                  class="text-xs text-indigo-400 hover:text-indigo-300 font-medium transition cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div class="relative">
                <input
                  [type]="verPassword() ? 'text' : 'password'"
                  [(ngModel)]="password"
                  name="password"
                  required
                  placeholder="••••••••••••"
                  class="w-full px-4 py-2.5 pr-11 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                />
                <button
                  type="button"
                  (click)="verPassword.set(!verPassword())"
                  class="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  [attr.aria-label]="verPassword() ? 'Ocultar contraseña' : 'Ver contraseña'"
                >
                  {{ verPassword() ? '🙈' : '👁️' }}
                </button>
              </div>
            </div>

            <!-- CAPTCHA 5 DÍGITOS -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300">Verificación (5 Dígitos)</label>
                <button
                  type="button"
                  (click)="cargarCaptcha()"
                  class="text-xs text-indigo-400 hover:text-indigo-300 font-medium transition cursor-pointer"
                >
                  🔄 Nuevo código
                </button>
              </div>
              <div class="flex items-center gap-3">
                @if (captchaImgUrl()) {
                  <img
                    [src]="captchaImgUrl()"
                    alt="Código CAPTCHA de 5 dígitos"
                    class="h-[46px] w-[160px] rounded-xl border border-slate-700 shrink-0 select-none"
                  />
                } @else {
                  <div class="h-[46px] w-[160px] rounded-xl border border-slate-700 bg-slate-950 flex items-center justify-center text-xs text-slate-500 shrink-0">
                    Cargando...
                  </div>
                }
                <input
                  type="text"
                  inputmode="numeric"
                  maxlength="5"
                  [(ngModel)]="captchaCodigo"
                  name="captchaCodigo"
                  required
                  placeholder="5 dígitos"
                  class="w-full px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-center text-base font-mono font-bold tracking-[0.35em] text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                />
              </div>
            </div>

            <button
              type="submit"
              [disabled]="cargando()"
              class="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-emerald-500 hover:from-indigo-600 hover:to-emerald-600 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-500/25 transition disabled:opacity-50 cursor-pointer"
            >
              @if (cargando()) {
                <span>Verificando credenciales...</span>
              } @else {
                <span>Iniciar Sesión en el Ledger</span>
              }
            </button>
          </form>
        }

        <!-- MODO 1B: SELECCIONAR EMPRESA (MULTI-TENANT) -->
        @if (modo() === 'seleccionar-empresa') {
          <div class="space-y-3">
            <p class="text-xs text-slate-400 text-center mb-2">
              Tu usuario tiene acceso a {{ empresasDisponibles().length }} empresas. Elige con cuál deseas trabajar en esta sesión:
            </p>
            <div class="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              @for (emp of empresasDisponibles(); track emp.empresa_id) {
                <button
                  type="button"
                  (click)="entrarConEmpresa(emp)"
                  class="w-full text-left p-3.5 rounded-xl bg-slate-800/80 hover:bg-indigo-600/20 border border-slate-700 hover:border-indigo-500 transition flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div>
                    <div class="text-sm font-bold text-white group-hover:text-indigo-300">{{ emp.razon_social }}</div>
                    <div class="text-xs text-slate-400 font-mono mt-0.5">NIT: {{ emp.nit }} · Rol: {{ emp.rol }}</div>
                  </div>
                  <span class="text-emerald-400 text-sm font-bold">Entrar →</span>
                </button>
              }
            </div>
            <button
              type="button"
              (click)="cambiarModo('login')"
              class="w-full py-2 text-xs text-slate-400 hover:text-white transition cursor-pointer mt-2"
            >
              ← Volver / Cambiar de usuario
            </button>
          </div>
        }

        <!-- MODO 2: SOLICITAR CÓDIGO DE RECUPERACIÓN -->
        @if (modo() === 'solicitar') {
          <form (ngSubmit)="onSolicitarRecuperacion()" class="space-y-5">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">Correo Registrado</label>
              <input
                type="email"
                [(ngModel)]="email"
                name="emailRecuperacion"
                required
                placeholder="usuario@empresa.com"
                class="w-full px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
              />
              <p class="text-[11px] text-slate-400 mt-2">
                Se generará un código temporal de un solo uso válido por 15 minutos.
              </p>
            </div>

            <button
              type="submit"
              [disabled]="cargando()"
              class="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-emerald-500 hover:from-indigo-600 hover:to-emerald-600 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-500/25 transition disabled:opacity-50 cursor-pointer"
            >
              @if (cargando()) {
                <span>Generando código...</span>
              } @else {
                <span>Solicitar Código de Recuperación</span>
              }
            </button>

            <div class="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                (click)="cambiarModo('login')"
                class="text-slate-400 hover:text-white transition cursor-pointer"
              >
                ← Volver al inicio de sesión
              </button>
              <button
                type="button"
                (click)="cambiarModo('restablecer')"
                class="text-indigo-400 hover:text-indigo-300 font-medium transition cursor-pointer"
              >
                Ya tengo un código →
              </button>
            </div>
          </form>
        }

        <!-- MODO 3: RESTABLECER CONTRASEÑA CON CÓDIGO -->
        @if (modo() === 'restablecer') {
          <form (ngSubmit)="onRestablecerClave()" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">Correo Corporativo</label>
              <input
                type="email"
                [(ngModel)]="email"
                name="emailReset"
                required
                placeholder="usuario@empresa.com"
                class="w-full px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">Código de Recuperación</label>
              <input
                type="text"
                [(ngModel)]="codigoRecuperacion"
                name="codigoRecuperacion"
                required
                placeholder="Ej: A1B2C3D4"
                class="w-full px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white font-mono uppercase placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">Nueva Contraseña</label>
              <div class="relative">
                <input
                  [type]="verNuevaPassword() ? 'text' : 'password'"
                  [(ngModel)]="nuevaPassword"
                  name="nuevaPassword"
                  required
                  minlength="8"
                  placeholder="Mínimo 8 caracteres"
                  class="w-full px-4 py-2.5 pr-11 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                />
                <button
                  type="button"
                  (click)="verNuevaPassword.set(!verNuevaPassword())"
                  class="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                >
                  {{ verNuevaPassword() ? '🙈' : '👁️' }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">Confirmar Nueva Contraseña</label>
              <div class="relative">
                <input
                  [type]="verConfirmarPassword() ? 'text' : 'password'"
                  [(ngModel)]="confirmarPassword"
                  name="confirmarPassword"
                  required
                  placeholder="Repita su nueva contraseña"
                  class="w-full px-4 py-2.5 pr-11 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
                />
                <button
                  type="button"
                  (click)="verConfirmarPassword.set(!verConfirmarPassword())"
                  class="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                >
                  {{ verConfirmarPassword() ? '🙈' : '👁️' }}
                </button>
              </div>
            </div>

            <button
              type="submit"
              [disabled]="cargando()"
              class="w-full py-3 px-4 bg-gradient-to-r from-indigo-500 to-emerald-500 hover:from-indigo-600 hover:to-emerald-600 text-white font-semibold rounded-xl text-sm shadow-lg shadow-indigo-500/25 transition disabled:opacity-50 cursor-pointer"
            >
              @if (cargando()) {
                <span>Actualizando contraseña...</span>
              } @else {
                <span>Restablecer Contraseña</span>
              }
            </button>

            <div class="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                (click)="cambiarModo('solicitar')"
                class="text-slate-400 hover:text-white transition cursor-pointer"
              >
                ← Solicitar otro código
              </button>
              <button
                type="button"
                (click)="cambiarModo('login')"
                class="text-indigo-400 hover:text-indigo-300 font-medium transition cursor-pointer"
              >
                Ir al login
              </button>
            </div>
          </form>
        }

        <div class="mt-8 pt-6 border-t border-slate-800 text-center">
          <p class="text-[11px] text-slate-500">
            Seguridad Multi-Tenant blindada con JWT & Hashing BCrypt. DUR 2420 Colombia.
          </p>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent implements OnInit {
  modo = signal<'login' | 'seleccionar-empresa' | 'solicitar' | 'restablecer'>('login');
  email = '';
  password = '';
  captchaCodigo = '';
  captchaToken = '';
  captchaImgUrl = signal<SafeUrl | null>(null);
  empresasDisponibles = signal<any[]>([]);
  codigoRecuperacion = '';
  nuevaPassword = '';
  confirmarPassword = '';

  cargando = signal(false);
  errorMensaje = signal<string | null>(null);
  exitoMensaje = signal<string | null>(null);
  verPassword = signal(false);
  verNuevaPassword = signal(false);
  verConfirmarPassword = signal(false);

  private readonly sanitizer = inject(DomSanitizer);
  public readonly themeService = inject(ThemeService);

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.cargarCaptcha();
  }

  cargarCaptcha(): void {
    this.captchaCodigo = '';
    this.authService.obtenerCaptcha().subscribe({
      next: (res) => {
        this.captchaToken = res.captcha_token;
        this.captchaImgUrl.set(this.sanitizer.bypassSecurityTrustUrl(res.svg_data_url));
      },
      error: () => {
        this.captchaImgUrl.set(null);
      },
    });
  }

  cambiarModo(nuevoModo: 'login' | 'seleccionar-empresa' | 'solicitar' | 'restablecer'): void {
    this.modo.set(nuevoModo);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);
    if (nuevoModo === 'login') {
      this.cargarCaptcha();
    }
  }

  entrarConEmpresa(emp: any): void {
    this.authService.seleccionarEmpresa(emp);
    this.router.navigate(['/dashboard']);
  }

  onLogin(): void {
    if (!this.email || !this.password) {
      this.errorMensaje.set('Por favor ingrese su correo y contraseña.');
      return;
    }
    if (!/^\d{5}$/.test((this.captchaCodigo || '').trim())) {
      this.errorMensaje.set('Ingrese los 5 dígitos numéricos del código de verificación.');
      return;
    }

    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    this.authService
      .login({
        email: this.email,
        password: this.password,
        captcha_token: this.captchaToken,
        captcha_codigo: this.captchaCodigo.trim(),
      })
      .subscribe({
        next: (res) => {
          this.cargando.set(false);
          const empresas = res?.usuario?.empresas || [];
          if (empresas.length > 1) {
            this.empresasDisponibles.set(empresas);
            this.modo.set('seleccionar-empresa');
            return;
          }
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.cargando.set(false);
          const msg = err.error?.message || 'Error de autenticación. Verifique sus credenciales.';
          this.errorMensaje.set(Array.isArray(msg) ? msg.join(' ') : msg);
          this.cargarCaptcha();
        },
      });
  }

  onSolicitarRecuperacion(): void {
    if (!this.email) {
      this.errorMensaje.set('Por favor ingrese su correo registrado.');
      return;
    }

    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    this.authService.solicitarRecuperacion(this.email).subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.modo.set('restablecer');
        this.exitoMensaje.set(res.message);
      },
      error: (err) => {
        this.cargando.set(false);
        const msg = err.error?.message || 'No se pudo procesar la solicitud de recuperación.';
        this.errorMensaje.set(Array.isArray(msg) ? msg.join(' ') : msg);
      },
    });
  }

  onRestablecerClave(): void {
    if (!this.email || !this.codigoRecuperacion || !this.nuevaPassword) {
      this.errorMensaje.set('Complete todos los campos obligatorios.');
      return;
    }

    if (this.nuevaPassword.length < 8) {
      this.errorMensaje.set('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (this.nuevaPassword !== this.confirmarPassword) {
      this.errorMensaje.set('Las contraseñas no coinciden.');
      return;
    }

    this.cargando.set(true);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    this.authService
      .restablecerClave({
        email: this.email,
        codigo: this.codigoRecuperacion,
        nueva_password: this.nuevaPassword,
      })
      .subscribe({
        next: (res) => {
          this.cargando.set(false);
          this.password = '';
          this.codigoRecuperacion = '';
          this.nuevaPassword = '';
          this.confirmarPassword = '';
          this.modo.set('login');
          this.exitoMensaje.set(res.message);
        },
        error: (err) => {
          this.cargando.set(false);
          const msg = err.error?.message || 'Código inválido o expirado.';
          this.errorMensaje.set(Array.isArray(msg) ? msg.join(' ') : msg);
        },
      });
  }
}
