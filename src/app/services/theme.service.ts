import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ModoTema, PreferenciasTema } from '../models/perfil.model';
import { ACENTOS, ACENTO_POR_DEFECTO } from '../data/catalogos';

/**
 * Apariencia de la app: modo (sistema / claro / oscuro) y color de acento.
 * - Se guarda en localStorage para aplicarse al instante al abrir la app.
 * - Además se sincroniza con el perfil en Firestore (ver PerfilService).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'ts-tema';
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly prefs$ = new BehaviorSubject<PreferenciasTema>(this.leerGuardado());

  readonly cambios = this.prefs$.asObservable();

  constructor() {
    this.pintar(this.prefs$.value);
    // En modo "sistema" seguimos el cambio del sistema operativo en vivo.
    this.media.addEventListener('change', () => {
      if (this.prefs$.value.modo === 'sistema') this.pintar(this.prefs$.value);
    });
  }

  get preferencias(): PreferenciasTema {
    return this.prefs$.value;
  }

  setModo(modo: ModoTema) {
    this.aplicar({ ...this.prefs$.value, modo });
  }

  setAcento(acento: string) {
    this.aplicar({ ...this.prefs$.value, acento });
  }

  aplicar(prefs: PreferenciasTema) {
    const limpio: PreferenciasTema = {
      modo: ['sistema', 'claro', 'oscuro'].includes(prefs.modo) ? prefs.modo : 'sistema',
      acento: ACENTOS.some(a => a.id === prefs.acento) ? prefs.acento : ACENTO_POR_DEFECTO,
    };
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(limpio));
    } catch {
      /* sin almacenamiento: solo aplicamos */
    }
    this.prefs$.next(limpio);
    this.pintar(limpio);
  }

  private leerGuardado(): PreferenciasTema {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) return JSON.parse(raw) as PreferenciasTema;
    } catch {
      /* ignorar */
    }
    return { modo: 'sistema', acento: ACENTO_POR_DEFECTO };
  }

  private pintar(prefs: PreferenciasTema) {
    const root = document.documentElement;
    const oscuro = prefs.modo === 'oscuro' || (prefs.modo === 'sistema' && this.media.matches);
    root.classList.toggle('ion-palette-dark', oscuro);
    root.style.colorScheme = oscuro ? 'dark' : 'light';

    const acento = ACENTOS.find(a => a.id === prefs.acento) ?? ACENTOS[0];
    // En oscuro aclaramos un poco el acento para mantener el contraste.
    const base = oscuro ? mezclar(acento.hex, '#ffffff', 0.18) : acento.hex;
    const vars: Record<string, string> = {
      '--ion-color-primary': base,
      '--ion-color-primary-rgb': hexARgb(base).join(', '),
      '--ion-color-primary-contrast': '#ffffff',
      '--ion-color-primary-contrast-rgb': '255, 255, 255',
      '--ion-color-primary-shade': mezclar(base, '#000000', 0.12),
      '--ion-color-primary-tint': mezclar(base, '#ffffff', 0.1),
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  }
}

function hexARgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla `hex` con `con` en la proporción `p` (0..1). */
function mezclar(hex: string, con: string, p: number): string {
  const a = hexARgb(hex);
  const b = hexARgb(con);
  return (
    '#' +
    a
      .map((v, i) => Math.round(v + (b[i] - v) * p))
      .map(v => v.toString(16).padStart(2, '0'))
      .join('')
  );
}
