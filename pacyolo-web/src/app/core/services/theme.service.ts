import { Injectable, signal } from '@angular/core';

export type TemaPacyolo = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly STORAGE_KEY = 'pacyolo_theme';
  readonly tema = signal<TemaPacyolo>(this.cargarTemaInicial());

  constructor() {
    this.aplicarTemaDom(this.tema());
  }

  private cargarTemaInicial(): TemaPacyolo {
    if (typeof localStorage === 'undefined') return 'light';
    const guardado = localStorage.getItem(this.STORAGE_KEY);
    return guardado === 'dark' ? 'dark' : 'light';
  }

  alternarTema(): void {
    const siguiente: TemaPacyolo = this.tema() === 'light' ? 'dark' : 'light';
    this.establecerTema(siguiente);
  }

  establecerTema(tema: TemaPacyolo): void {
    this.tema.set(tema);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.STORAGE_KEY, tema);
    }
    this.aplicarTemaDom(tema);
  }

  private aplicarTemaDom(tema: TemaPacyolo): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (tema === 'light') {
      root.classList.add('theme-light');
      root.style.colorScheme = 'light';
    } else {
      root.classList.remove('theme-light');
      root.style.colorScheme = 'dark';
    }
  }
}
