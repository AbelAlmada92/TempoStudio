import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { BibliotecaPageRoutingModule } from './biblioteca-routing.module';
import { BibliotecaPage } from './biblioteca.page';

@NgModule({
  imports: [SharedModule, BibliotecaPageRoutingModule],
  declarations: [BibliotecaPage],
})
export class BibliotecaPageModule {}
