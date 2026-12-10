import { Pipe, PipeTransform } from '@angular/core';
import { fecha, t } from './i18n';

/**
 * `{{ 'Texto en español' | t }}` · `{{ 'Hola, {nombre}' | t: { nombre: n } }}`
 * Impuro para que cambie al instante al elegir otro idioma (es solo una búsqueda en un mapa).
 */
@Pipe({ name: 't', standalone: false, pure: false })
export class TraducirPipe implements PipeTransform {
  transform(texto: string | null | undefined, params?: Record<string, string | number | null | undefined>): string {
    return texto ? t(texto, params) : '';
  }
}

const FORMATOS: Record<string, Intl.DateTimeFormatOptions> = {
  /** 20/11 18:30 */
  corta: { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' },
  /** 20/11/26 18:30 */
  completa: { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' },
  /** 18:30 */
  hora: { hour: '2-digit', minute: '2-digit' },
  /** 20 nov 2026 */
  dia: { day: 'numeric', month: 'short', year: 'numeric' },
};

/** `{{ ms | fecha: 'corta' }}` con el formato del idioma activo. */
@Pipe({ name: 'fecha', standalone: false, pure: false })
export class FechaPipe implements PipeTransform {
  transform(valor: number | Date | null | undefined, formato: keyof typeof FORMATOS | string = 'corta'): string {
    if (valor == null) return '';
    return fecha(valor, FORMATOS[formato] ?? FORMATOS['corta']);
  }
}
