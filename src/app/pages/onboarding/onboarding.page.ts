import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, mensajeErrorAuth } from '../../services/auth.service';
import { PerfilService } from '../../services/perfil.service';
import { BienvenidaService } from '../../services/bienvenida.service';
import { NotificationService } from '../../services/notification.service';
import { DatosPerfil } from '../../models/perfil.model';

/** Paso 2 del registro: perfil musical (instrumento, nivel, estilos, objetivo). */
@Component({
  selector: 'app-onboarding',
  templateUrl: './onboarding.page.html',
  standalone: false,
})
export class OnboardingPage implements OnInit {
  private bienvenida = inject(BienvenidaService);
  private auth = inject(AuthService);
  private perfiles = inject(PerfilService);
  private router = inject(Router);
  private notify = inject(NotificationService);

  inicial: Partial<DatosPerfil> | null = null;
  guardando = false;

  async ngOnInit() {
    const user = this.auth.usuarioActual;
    if (!user) return;
    try {
      const perfil = await this.perfiles.cargar(user.uid);
      this.inicial = perfil ?? { nombre: user.displayName ?? '' };
    } catch {
      this.inicial = { nombre: user.displayName ?? '' };
    }
  }

  async guardar(datos: DatosPerfil) {
    const user = this.auth.usuarioActual;
    if (!user) return;
    this.guardando = true;
    try {
      await this.perfiles.guardarDatos(user.uid, user.email ?? '', datos);
      this.bienvenida.marcarUsuarioNuevo();
      await this.router.navigateByUrl('/tabs', { replaceUrl: true });
    } catch (e) {
      console.error(e);
      this.notify.error(mensajeErrorAuth(e));
    } finally {
      this.guardando = false;
    }
  }

  async salir() {
    await this.auth.logout();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
