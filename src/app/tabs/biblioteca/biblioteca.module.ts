import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { BibliotecaPageRoutingModule } from './biblioteca-routing.module';
import { BibliotecaPage } from './biblioteca.page';
import { BuscarCancionComponent } from './buscar-cancion/buscar-cancion.component';
import { PiezaPage } from './pieza/pieza.page';

@NgModule({
  imports: [SharedModule, BibliotecaPageRoutingModule],
  declarations: [BibliotecaPage, BuscarCancionComponent, PiezaPage],
})
export class BibliotecaPageModule {}
