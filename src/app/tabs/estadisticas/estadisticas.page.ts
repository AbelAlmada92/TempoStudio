import { Component } from '@angular/core';

@Component({
  selector: 'app-estadisticas',
  templateUrl: './estadisticas.page.html',
  standalone: false,
})
export class EstadisticasPage {
  readonly proximamente = [
    'Minutos practicados por día, semana y mes',
    'Racha de días seguidos y cumplimiento del objetivo',
    'Evolución del BPM por ejercicio o canción',
  ];
}
