export type Nivel = 'principiante' | 'intermedio' | 'avanzado' | 'profesional';
export type ModoTema = 'sistema' | 'claro' | 'oscuro';

export interface PreferenciasTema {
  modo: ModoTema;
  /** id de un color de ACENTOS (data/catalogos.ts) */
  acento: string;
}

/** Datos que el usuario completa en el formulario de perfil. */
export interface DatosPerfil {
  nombre: string;
  apellido: string;
  instrumentoPrincipal: string;
  instrumentos: string[];
  nivel: Nivel;
  estilos: string[];
  objetivoSemanalMin: number;
}

/** Documento guardado en Firestore: users/{uid} */
export interface PerfilUsuario extends DatosPerfil {
  uid: string;
  email: string;
  perfilCompleto: boolean;
  preferencias?: PreferenciasTema;
  /** Foto de perfil como data URL JPEG (320x320) */
  foto?: string | null;
}
