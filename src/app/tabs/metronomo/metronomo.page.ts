import { Component, inject } from '@angular/core';
import { AfinadorService } from '../../services/audio/afinador.service';

type Vista = 'metronomo' | 'afinador';

@Component({
  selector: 'app-metronomo',
  templateUrl: './metronomo.page.html',
  standalone: false,
})
export class MetronomoPage {
  private afinador = inject(AfinadorService);
  vista: Vista = 'metronomo';

  cambiarVista(ev: CustomEvent) {
    this.vista = ev.detail.value as Vista;
    // El micrófono se apaga al salir del afinador.
    if (this.vista !== 'afinador') this.afinador.detener();
  }

  ionViewWillLeave() {
    this.afinador.detener();
  }
}
