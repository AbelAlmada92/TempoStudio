import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { DatosPerfil, Nivel } from '../../../models/perfil.model';
import { ESTILOS, INSTRUMENTOS, NIVELES } from '../../../data/catalogos';

/**
 * Formulario del perfil musical. Se usa en el onboarding y en Perfil > Editar.
 */
@Component({
  selector: 'app-perfil-form',
  templateUrl: './perfil-form.component.html',
  styleUrls: ['./perfil-form.component.scss'],
  standalone: false,
})
export class PerfilFormComponent implements OnChanges {
  @Input() valor: Partial<DatosPerfil> | null = null;
  @Input() textoBoton = 'Guardar';
  @Input() guardando = false;
  @Output() guardar = new EventEmitter<DatosPerfil>();

  readonly instrumentos = INSTRUMENTOS;
  readonly estilos = ESTILOS;
  readonly niveles = NIVELES;

  datos: DatosPerfil = this.vacio();
  intentoEnviar = false;

  ngOnChanges() {
    this.datos = { ...this.vacio(), ...(this.valor ?? {}) };
    this.datos.instrumentos = [...(this.datos.instrumentos ?? [])];
    this.datos.estilos = [...(this.datos.estilos ?? [])];
  }

  get otrosInstrumentos() {
    return this.instrumentos.filter(i => i.id !== this.datos.instrumentoPrincipal);
  }

  get objetivoTexto(): string {
    const h = Math.floor(this.datos.objetivoSemanalMin / 60);
    const m = this.datos.objetivoSemanalMin % 60;
    const porDia = Math.round(this.datos.objetivoSemanalMin / 7);
    return `${h} h${m ? ` ${m} min` : ''} por semana · ~${porDia} min por día`;
  }

  get errores() {
    return {
      nombre: !this.datos.nombre.trim(),
      instrumento: !this.datos.instrumentoPrincipal,
      estilos: this.datos.estilos.length === 0,
    };
  }

  get valido(): boolean {
    const e = this.errores;
    return !e.nombre && !e.instrumento && !e.estilos;
  }

  alternar(lista: string[], id: string) {
    const i = lista.indexOf(id);
    if (i >= 0) lista.splice(i, 1);
    else lista.push(id);
  }

  setNivel(nivel: Nivel) {
    this.datos.nivel = nivel;
  }

  onPrincipal() {
    // El instrumento principal no se repite en "otros".
    this.datos.instrumentos = this.datos.instrumentos.filter(i => i !== this.datos.instrumentoPrincipal);
  }

  enviar() {
    this.intentoEnviar = true;
    if (!this.valido || this.guardando) return;
    this.guardar.emit({
      ...this.datos,
      nombre: this.datos.nombre.trim(),
      apellido: this.datos.apellido.trim(),
    });
  }

  private vacio(): DatosPerfil {
    return {
      nombre: '',
      apellido: '',
      instrumentoPrincipal: '',
      instrumentos: [],
      nivel: 'principiante',
      estilos: [],
      objetivoSemanalMin: 300,
    };
  }
}
