import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { EstadisticasPageRoutingModule } from './estadisticas-routing.module';
import { EstadisticasPage } from './estadisticas.page';

@NgModule({
  imports: [SharedModule, EstadisticasPageRoutingModule],
  declarations: [EstadisticasPage],
})
export class EstadisticasPageModule {}
