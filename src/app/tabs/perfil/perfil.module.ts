import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { PerfilPageRoutingModule } from './perfil-routing.module';
import { PerfilPage } from './perfil.page';
import { PerfilEditarPage } from './perfil-editar.page';

@NgModule({
  imports: [SharedModule, PerfilPageRoutingModule],
  declarations: [PerfilPage, PerfilEditarPage],
})
export class PerfilPageModule {}
