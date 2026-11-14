import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PracticaPage } from './practica.page';
import { RutinaEditorPage } from './rutina-editor/rutina-editor.page';
import { SesionPage } from './sesion/sesion.page';

const routes: Routes = [
  { path: '', component: PracticaPage },
  { path: 'rutina/:id', component: RutinaEditorPage },
  { path: 'sesion', component: SesionPage },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class PracticaPageRoutingModule {}
