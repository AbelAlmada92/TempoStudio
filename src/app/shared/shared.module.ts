import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';

import { BrandComponent } from './components/brand/brand.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { PerfilFormComponent } from './components/perfil-form/perfil-form.component';
import { PomodoroConfigComponent } from './components/pomodoro-config/pomodoro-config.component';

const COMPONENTES = [BrandComponent, EmptyStateComponent, PerfilFormComponent, PomodoroConfigComponent];

/** Componentes reutilizables entre páginas. */
@NgModule({
  imports: [CommonModule, FormsModule, IonicModule],
  declarations: COMPONENTES,
  exports: [...COMPONENTES, CommonModule, FormsModule, IonicModule],
})
export class SharedModule {}
