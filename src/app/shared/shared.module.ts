import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';

import { BrandComponent } from './components/brand/brand.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { PerfilFormComponent } from './components/perfil-form/perfil-form.component';
import { PomodoroConfigComponent } from './components/pomodoro-config/pomodoro-config.component';
import { TipDirective } from './directives/tip.directive';
import { AriaDirective } from './directives/aria.directive';
import { CamaraModalComponent } from './components/camara-modal/camara-modal.component';
import { AvatarPerfilComponent } from './components/avatar-perfil/avatar-perfil.component';
import { FechaPipe, TraducirPipe } from '../i18n/i18n.pipes';

const COMPONENTES = [BrandComponent, EmptyStateComponent, PerfilFormComponent, PomodoroConfigComponent, TipDirective, AriaDirective, CamaraModalComponent, AvatarPerfilComponent, TraducirPipe, FechaPipe];

/** Componentes reutilizables entre páginas. */
@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, RouterModule],
  declarations: COMPONENTES,
  exports: [...COMPONENTES, CommonModule, FormsModule, IonicModule],
})
export class SharedModule {}
