import { Component } from '@angular/core';

@Component({
  selector: 'app-biblioteca',
  templateUrl: './biblioteca.page.html',
  standalone: false,
})
export class BibliotecaPage {
  readonly proximamente = [
    'Buscar canciones en internet y guardarlas como referencia',
    'Módulos por obra o canción con links y PDF',
    'Grabaciones de audio y video asociadas a cada módulo',
  ];
}
