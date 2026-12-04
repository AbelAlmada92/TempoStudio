import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { BibliotecaPage } from './biblioteca.page';
import { PiezaPage } from './pieza/pieza.page';

const routes: Routes = [
  { path: '', component: BibliotecaPage },
  { path: 'pieza/:id', component: PiezaPage },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class BibliotecaPageRoutingModule {}
