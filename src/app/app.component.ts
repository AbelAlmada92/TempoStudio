import { Component } from '@angular/core';
import { ThemeService } from './services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  standalone: false,
})
export class AppComponent {
  // Se inyecta acá para aplicar el tema guardado apenas abre la app.
  constructor(private theme: ThemeService) {}
}
