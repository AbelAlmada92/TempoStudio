import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { RegistroPageRoutingModule } from './registro-routing.module';
import { RegistroPage } from './registro.page';

@NgModule({
  imports: [SharedModule, RegistroPageRoutingModule],
  declarations: [RegistroPage],
})
export class RegistroPageModule {}
