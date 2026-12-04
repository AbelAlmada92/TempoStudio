import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { GraficoComponent } from '../../shared/components/grafico/grafico.component';
import { EstadisticasPageRoutingModule } from './estadisticas-routing.module';
import { EstadisticasPage } from './estadisticas.page';

@NgModule({
  imports: [SharedModule, EstadisticasPageRoutingModule],
  // El gráfico (Chart.js) se declara solo acá para no cargarlo en las demás pestañas.
  declarations: [EstadisticasPage, GraficoComponent],
})
export class EstadisticasPageModule {}
