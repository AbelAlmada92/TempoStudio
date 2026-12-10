import { Component, inject } from '@angular/core';
import { NavController } from '@ionic/angular';
import { AuthService, mensajeErrorAuth } from '../../services/auth.service';
import { PerfilService } from '../../services/perfil.service';
import { NotificationService } from '../../services/notification.service';
import { DatosPerfil } from '../../models/perfil.model';

@Component({
  selector: 'app-perfil-editar',
  standalone: false,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/perfil" text=""></ion-back-button>
        </ion-buttons>
        <ion-title>{{ 'Editar perfil' | t }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="page-wrap">
        <app-perfil-form
          [valor]="perfiles.perfil$ | async"
          [guardando]="guardando"
          [textoBoton]="'Guardar cambios' | t"
          (guardar)="guardar($event)">
        </app-perfil-form>
      </div>
    </ion-content>
  `,
})
export class PerfilEditarPage {
  readonly perfiles = inject(PerfilService);
  private auth = inject(AuthService);
  private nav = inject(NavController);
  private notify = inject(NotificationService);

  guardando = false;

  async guardar(datos: DatosPerfil) {
    const user = this.auth.usuarioActual;
    if (!user) return;
    this.guardando = true;
    try {
      await this.perfiles.guardarDatos(user.uid, user.email ?? '', datos);
      this.notify.ok('Perfil actualizado.');
      this.nav.back();
    } catch (e) {
      console.error(e);
      this.notify.error(mensajeErrorAuth(e));
    } finally {
      this.guardando = false;
    }
  }
}
