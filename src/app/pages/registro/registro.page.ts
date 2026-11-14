import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, mensajeErrorAuth } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-registro',
  templateUrl: './registro.page.html',
  standalone: false,
})
export class RegistroPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notify = inject(NotificationService);

  nombre = '';
  email = '';
  password = '';
  confirmar = '';
  cargando = false;

  async crearCuenta() {
    if (this.cargando) return;
    const error = this.validar();
    if (error) {
      this.notify.error(error);
      return;
    }
    this.cargando = true;
    try {
      await this.auth.registrar(this.nombre, this.email, this.password);
      // Siguiente paso: completar el perfil musical.
      await this.router.navigateByUrl('/onboarding', { replaceUrl: true });
    } catch (e) {
      console.error(e);
      this.notify.error(mensajeErrorAuth(e));
    } finally {
      this.cargando = false;
    }
  }

  private validar(): string | null {
    if (!this.nombre.trim()) return 'Ingresá tu nombre.';
    if (!/^\S+@\S+\.\S+$/.test(this.email.trim())) return 'Ingresá un email válido.';
    if (this.password.length < 6) return 'La contraseña debe tener al menos 6 caracteres.';
    if (this.password !== this.confirmar) return 'Las contraseñas no coinciden.';
    return null;
  }
}
