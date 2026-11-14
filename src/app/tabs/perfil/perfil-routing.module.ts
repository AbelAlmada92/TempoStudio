import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PerfilPage } from './perfil.page';
import { PerfilEditarPage } from './perfil-editar.page';

const routes: Routes = [
  { path: '', component: PerfilPage },
  { path: 'editar', component: PerfilEditarPage },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PerfilPageRoutingModule {}
