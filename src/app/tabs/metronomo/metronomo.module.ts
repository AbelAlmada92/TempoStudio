import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { MetronomoPageRoutingModule } from './metronomo-routing.module';
import { MetronomoPage } from './metronomo.page';
import { MetronomoPanelComponent } from './components/metronomo-panel/metronomo-panel.component';
import { AfinadorPanelComponent } from './components/afinador-panel/afinador-panel.component';

@NgModule({
  imports: [SharedModule, MetronomoPageRoutingModule],
  declarations: [MetronomoPage, MetronomoPanelComponent, AfinadorPanelComponent],
})
export class MetronomoPageModule {}
