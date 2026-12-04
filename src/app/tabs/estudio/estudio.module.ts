import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { EstudioPage } from './estudio.page';
import { ProyectoPage } from './proyecto/proyecto.page';

const routes: Routes = [
  { path: '', component: EstudioPage },
  { path: 'proyecto/:id', component: ProyectoPage },
];

@NgModule({
  imports: [SharedModule, RouterModule.forChild(routes)],
  declarations: [EstudioPage, ProyectoPage],
})
export class EstudioPageModule {}
