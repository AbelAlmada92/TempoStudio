import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { AfinadorService } from '../../../../services/audio/afinador.service';
import { AudioContextService } from '../../../../services/audio/audio-context.service';
import { PerfilService } from '../../../../services/perfil.service';
import { AFINACIONES, Afinacion, midiAFrecuencia, nombreMidi, notaAMidi } from '../../../../data/afinaciones';
import { INSTRUMENTOS } from '../../../../data/catalogos';

const CROMATICO = 'cromatico';
/** Margen (en cents) para considerar la nota afinada. */
const TOLERANCIA = 5;

interface Cuerda {
  nota: string;
  midi: number;
  etiqueta: string;
  octava: number;
}

@Component({
  selector: 'app-afinador-panel',
  templateUrl: './afinador-panel.component.html',
  styleUrls: ['./afinador-panel.component.scss'],
  standalone: false,
})
export class AfinadorPanelComponent implements OnInit, OnDestroy {
  readonly af = inject(AfinadorService);
  private audio = inject(AudioContextService);
  private perfiles = inject(PerfilService);
  private readonly storageKey = 'ts-afinador-modo';

  /** Instrumentos que tienen afinaciones predefinidas + modo cromático. */
  readonly instrumentos = [
    { id: CROMATICO, nombre: 'Cromático (cualquier instrumento)' },
    ...Object.keys(AFINACIONES).map(id => ({ id, nombre: INSTRUMENTOS.find(o => o.id === id)?.nombre ?? id })),
  ];

  readonly instrumento = signal<string>(CROMATICO);
  readonly afinacionId = signal<string>('');

  readonly afinaciones = computed<Afinacion[]>(() => AFINACIONES[this.instrumento()] ?? []);
  readonly afinacion = computed<Afinacion | undefined>(
    () => this.afinaciones().find(a => a.id === this.afinacionId()) ?? this.afinaciones()[0]
  );
  readonly cuerdas = computed<Cuerda[]>(() =>
    (this.afinacion()?.cuerdas ?? []).map(nota => {
      const midi = notaAMidi(nota);
      const n = nombreMidi(midi);
      return { nota, midi, etiqueta: n.nota, octava: n.octava };
    })
  );

  /** Cents recortados a ±50 para la aguja. */
  readonly aguja = computed(() => {
    const l = this.af.lectura();
    return l ? Math.max(-50, Math.min(50, l.cents)) : 0;
  });

  readonly estado = computed<'afinado' | 'bajo' | 'alto' | 'nada'>(() => {
    const l = this.af.lectura();
    if (!l) return 'nada';
    if (Math.abs(l.cents) <= TOLERANCIA) return 'afinado';
    return l.cents < 0 ? 'bajo' : 'alto';
  });

  readonly marcas = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

  ngOnInit() {
    const guardado = this.leerModo();
    const principal = this.perfiles.perfil?.instrumentoPrincipal ?? '';
    const inicial = guardado?.instrumento ?? (AFINACIONES[principal] ? principal : CROMATICO);
    this.instrumento.set(inicial);
    this.afinacionId.set(guardado?.afinacion ?? '');
    this.actualizarObjetivos();
  }

  ngOnDestroy() {
    this.af.detener();
  }

  onInstrumento(ev: CustomEvent) {
    this.instrumento.set(ev.detail.value);
    this.afinacionId.set('');
    this.actualizarObjetivos();
  }

  elegirAfinacion(id: string) {
    this.afinacionId.set(id);
    this.actualizarObjetivos();
  }

  /** Toca la nota de referencia de una cuerda. */
  escuchar(c: Cuerda) {
    this.audio.tono(midiAFrecuencia(c.midi, this.af.a4()));
  }

  cuerdaActiva(c: Cuerda): boolean {
    return this.af.lectura()?.midiObjetivo === c.midi;
  }

  onA4(ev: CustomEvent) {
    this.af.setA4(Number(ev.detail.value));
  }

  /** Posición X (en el SVG de 300 de ancho) para un valor en cents. */
  x(cents: number): number {
    return 150 + cents * 2.6;
  }

  private actualizarObjetivos() {
    this.af.objetivos = this.cuerdas().map(c => c.midi);
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({ instrumento: this.instrumento(), afinacion: this.afinacion()?.id ?? '' })
      );
    } catch {
      /* sin almacenamiento */
    }
  }

  private leerModo(): { instrumento: string; afinacion: string } | null {
    try {
      const raw = localStorage.getItem(this.storageKey);
      const v = raw ? JSON.parse(raw) : null;
      if (v && (v.instrumento === CROMATICO || AFINACIONES[v.instrumento])) return v;
    } catch {
      /* ignorar */
    }
    return null;
  }
}
