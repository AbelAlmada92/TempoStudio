import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { PracticaPageRoutingModule } from './practica-routing.module';
import { PracticaPage } from './practica.page';
import { RutinaEditorPage } from './rutina-editor/rutina-editor.page';
import { SesionPage } from './sesion/sesion.page';

@NgModule({
  imports: [SharedModule, PracticaPageRoutingModule],
  declarations: [PracticaPage, RutinaEditorPage, SesionPage],
})
export class PracticaPageModule {}
