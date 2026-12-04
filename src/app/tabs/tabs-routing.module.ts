import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { TabsPage } from './tabs.page';

const routes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      { path: 'metronomo', loadChildren: () => import('./metronomo/metronomo.module').then(m => m.MetronomoPageModule) },
      { path: 'practica', loadChildren: () => import('./practica/practica.module').then(m => m.PracticaPageModule) },
      { path: 'estudio', loadChildren: () => import('./estudio/estudio.module').then(m => m.EstudioPageModule) },
      { path: 'biblioteca', loadChildren: () => import('./biblioteca/biblioteca.module').then(m => m.BibliotecaPageModule) },
      { path: 'estadisticas', loadChildren: () => import('./estadisticas/estadisticas.module').then(m => m.EstadisticasPageModule) },
      { path: 'perfil', loadChildren: () => import('./perfil/perfil.module').then(m => m.PerfilPageModule) },
      { path: '', redirectTo: 'metronomo', pathMatch: 'full' },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TabsPageRoutingModule {}
