import { Component, inject } from '@angular/core';
import { PomodoroService } from '../../../services/pomodoro.service';
import { ConfigPomodoro, SonidoAlarma } from '../../../models/practica.model';

/** Ajustes del pomodoro (se guardan en el dispositivo). */
@Component({
  selector: 'app-pomodoro-config',
  standalone: false,
  template: `
    @let c = pomodoro.config();
    <div class="row">
      <span>{{ 'Práctica' | t }}</span><strong>{{ c.trabajo }} min</strong>
    </div>
    <ion-range [attr.aria-label]="'Minutos de práctica' | t" [min]="5" [max]="60" [step]="5" [snaps]="true" [value]="c.trabajo"
               (ionChange)="set('trabajo', $event.detail.value)"></ion-range>

    <div class="row">
      <span>{{ 'Descanso corto' | t }}</span><strong>{{ c.descansoCorto }} min</strong>
    </div>
    <ion-range [attr.aria-label]="'Minutos de descanso corto' | t" [min]="1" [max]="15" [step]="1" [value]="c.descansoCorto"
               (ionChange)="set('descansoCorto', $event.detail.value)"></ion-range>

    <div class="row">
      <span>{{ 'Descanso largo' | t }}</span><strong>{{ c.descansoLargo }} min</strong>
    </div>
    <ion-range [attr.aria-label]="'Minutos de descanso largo' | t" [min]="5" [max]="40" [step]="5" [snaps]="true" [value]="c.descansoLargo"
               (ionChange)="set('descansoLargo', $event.detail.value)"></ion-range>

    <div class="row">
      <span>{{ 'Descanso largo cada' | t }}</span><strong>{{ c.cadaLargo }} {{ 'pomodoros' | t }}</strong>
    </div>
    <ion-range [attr.aria-label]="'Pomodoros entre descansos largos' | t" [min]="2" [max]="6" [step]="1" [snaps]="true" [ticks]="true"
               [value]="c.cadaLargo" (ionChange)="set('cadaLargo', $event.detail.value)"></ion-range>

    <ion-toggle [checked]="c.autoDescanso" (ionChange)="pomodoro.setConfig({ autoDescanso: $event.detail.checked })"
                justify="space-between">
      {{ 'Empezar el descanso automáticamente' | t }}
    </ion-toggle>

    <p class="sub">{{ 'Alarma' | t }}</p>
    <div class="sounds" role="radiogroup" [attr.aria-label]="'Sonido de la alarma' | t">
      @for (a of alarmas; track a.id) {
        <button type="button" class="chip" role="radio" [class.is-on]="c.alarma === a.id"
                [attr.aria-checked]="c.alarma === a.id" (click)="elegirAlarma(a.id)">
          {{ a.nombre | t }}
        </button>
      }
    </div>

    @if (c.alarma !== 'ninguno') {
      <div class="row">
        <span>{{ 'Volumen de la alarma' | t }}</span><strong>{{ c.volumenAlarma * 100 | number: '1.0-0' }}%</strong>
      </div>
      <ion-range [attr.aria-label]="'Volumen de la alarma' | t" [min]="0.1" [max]="1" [step]="0.1" [value]="c.volumenAlarma"
                 (ionChange)="pomodoro.setConfig({ volumenAlarma: +$any($event.detail.value) })"></ion-range>

      <div class="test">
        <ion-button size="small" fill="outline" (click)="probar(true)">
          <ion-icon slot="start" name="play" aria-hidden="true"></ion-icon>{{ 'Fin de práctica' | t }}
        </ion-button>
        <ion-button size="small" fill="outline" (click)="probar(false)">
          <ion-icon slot="start" name="play" aria-hidden="true"></ion-icon>{{ 'Fin de descanso' | t }}
        </ion-button>
      </div>

      <ion-toggle [checked]="c.insistir" (ionChange)="pomodoro.setConfig({ insistir: $event.detail.checked })"
                  justify="space-between">
        {{ 'Repetir la alarma hasta que la confirme' | t }}
      </ion-toggle>
    }

    <ion-toggle [checked]="c.sonidoInicio" (ionChange)="pomodoro.setConfig({ sonidoInicio: $event.detail.checked })"
                justify="space-between">
      {{ 'Señal al empezar cada fase' | t }}
    </ion-toggle>
    <ion-toggle [checked]="c.avisoPrevio" (ionChange)="pomodoro.setConfig({ avisoPrevio: $event.detail.checked })"
                justify="space-between">
      {{ 'Avisarme cuando falte 1 minuto' | t }}
    </ion-toggle>
  `,
  styles: `
    .row {
      display: flex;
      justify-content: space-between;
      font-size: 14px;
      margin-top: 10px;
    }
    .row span {
      color: var(--app-muted);
    }
    ion-range {
      padding-top: 0;
    }
    ion-toggle {
      margin-top: 12px;
      font-size: 14px;
      width: 100%;
    }
    .sub {
      margin: 22px 0 8px;
      font-size: 13px;
      font-weight: 700;
      color: var(--app-muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .sounds {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .test {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 4px;
    }
  `,
})
export class PomodoroConfigComponent {
  readonly pomodoro = inject(PomodoroService);

  readonly alarmas: { id: SonidoAlarma; nombre: string }[] = [
    { id: 'marimba', nombre: 'Marimba' },
    { id: 'campana', nombre: 'Campana' },
    { id: 'digital', nombre: 'Despertador' },
    { id: 'gong', nombre: 'Gong' },
    { id: 'ninguno', nombre: 'Sin sonido' },
  ];

  elegirAlarma(id: SonidoAlarma) {
    this.pomodoro.setConfig({ alarma: id });
    if (id !== 'ninguno') this.probar(true);
  }

  probar(final: boolean) {
    this.pomodoro.sonarAlarma(final).catch(() => undefined);
  }

  set(campo: 'trabajo' | 'descansoCorto' | 'descansoLargo' | 'cadaLargo', valor: unknown) {
    this.pomodoro.setConfig({ [campo]: Number(valor) });
  }
}
