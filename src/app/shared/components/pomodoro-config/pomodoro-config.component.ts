import { Component, inject } from '@angular/core';
import { PomodoroService } from '../../../services/pomodoro.service';
import { ConfigPomodoro } from '../../../models/practica.model';

/** Ajustes del pomodoro (se guardan en el dispositivo). */
@Component({
  selector: 'app-pomodoro-config',
  standalone: false,
  template: `
    @let c = pomodoro.config();
    <div class="row">
      <span>Práctica</span><strong>{{ c.trabajo }} min</strong>
    </div>
    <ion-range aria-label="Minutos de práctica" [min]="5" [max]="60" [step]="5" [snaps]="true" [value]="c.trabajo"
               (ionChange)="set('trabajo', $event.detail.value)"></ion-range>

    <div class="row">
      <span>Descanso corto</span><strong>{{ c.descansoCorto }} min</strong>
    </div>
    <ion-range aria-label="Minutos de descanso corto" [min]="1" [max]="15" [step]="1" [value]="c.descansoCorto"
               (ionChange)="set('descansoCorto', $event.detail.value)"></ion-range>

    <div class="row">
      <span>Descanso largo</span><strong>{{ c.descansoLargo }} min</strong>
    </div>
    <ion-range aria-label="Minutos de descanso largo" [min]="5" [max]="40" [step]="5" [snaps]="true" [value]="c.descansoLargo"
               (ionChange)="set('descansoLargo', $event.detail.value)"></ion-range>

    <div class="row">
      <span>Descanso largo cada</span><strong>{{ c.cadaLargo }} pomodoros</strong>
    </div>
    <ion-range aria-label="Pomodoros entre descansos largos" [min]="2" [max]="6" [step]="1" [snaps]="true" [ticks]="true"
               [value]="c.cadaLargo" (ionChange)="set('cadaLargo', $event.detail.value)"></ion-range>

    <ion-toggle [checked]="c.autoDescanso" (ionChange)="pomodoro.setConfig({ autoDescanso: $event.detail.checked })"
                justify="space-between">
      Empezar el descanso automáticamente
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
    }
  `,
})
export class PomodoroConfigComponent {
  readonly pomodoro = inject(PomodoroService);

  set(campo: keyof Omit<ConfigPomodoro, 'autoDescanso'>, valor: unknown) {
    this.pomodoro.setConfig({ [campo]: Number(valor) });
  }
}
