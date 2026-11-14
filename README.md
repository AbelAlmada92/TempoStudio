# TempoStudio

App de metrónomo y organizador de estudio musical.
Stack: **Ionic 8 + Angular 20 (NgModules) + Capacitor 7 + Firebase (Auth + Firestore)**.

## Puesta en marcha

```bash
npm install
npm start          # http://localhost:4200
```

Antes de loguearte, configurá Firebase: ver [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

## Estructura

```
src/app/
├── data/catalogos.ts        Instrumentos, estilos, niveles y colores de acento
├── models/                  Interfaces (PerfilUsuario, PreferenciasTema…)
├── guards/auth.guard.ts     authGuard, noAuthGuard, perfilCompletoGuard
├── services/
│   ├── auth.service.ts      Login, registro, recuperar contraseña, logout
│   ├── perfil.service.ts    Perfil en Firestore (users/{uid})
│   ├── theme.service.ts     Modo claro/oscuro/sistema + color de acento
│   ├── audio/
│   │   ├── audio-context.service.ts  AudioContext compartido + tono de referencia
│   │   ├── metronomo.service.ts      Metrónomo (lookahead scheduling con Web Audio)
│   │   └── afinador.service.ts       Afinador (micrófono + pitchy/McLeod)
│   └── notification.service.ts  Toasts
├── shared/                  BrandComponent, EmptyStateComponent, PerfilFormComponent
├── pages/                   login, registro, onboarding (perfil musical)
└── tabs/                    metronomo, practica, biblioteca, estadisticas, perfil
```

## Flujo

1. **Registro** (nombre, email, contraseña) → crea el usuario en Auth y `users/{uid}` con `perfilCompleto: false`.
2. **Onboarding**: instrumento principal y otros, nivel, estilos y objetivo semanal → `perfilCompleto: true`.
3. **Pestañas**: el `perfilCompletoGuard` solo deja pasar si el perfil está completo.
4. **Perfil**: ver/editar datos, cambiar apariencia (se guarda en localStorage y en `users/{uid}.preferencias`) y cerrar sesión.

## Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Base: auth, perfil musical, pestañas, tema personalizable | ✅ |
| 2 | Metrónomo (Web Audio) + afinador | ✅ |
| 3 | Rutinas diario/semanal/mensual, sesiones y pomodoro | ✅ |
| 4 | Biblioteca: búsqueda de canciones (iTunes API), módulos con URL/PDF | ⏳ |
| 5 | Grabación audio/video, grabar sobre una toma, exportar WAV/MP3 | ⏳ |
| 6 | Estadísticas (Chart.js) | ⏳ |

## Metrónomo y afinador (fase 2)

- **Metrónomo**: 30–300 BPM, compases de 1 a 12 pulsos, subdivisiones (negras, corcheas, tresillos, semicorcheas), acento por pulso (fuerte / normal / suave / silencio), 3 sonidos, volumen, tap tempo y entrenador de velocidad (sube X BPM cada N compases hasta un tope). La configuración se recuerda en el dispositivo.
  Atajos de teclado: `Espacio` play/stop, `↑ ↓` tempo, `T` tap.
- **Afinador**: cromático o por instrumento (guitarra, bajo, ukelele, violín, viola, violonchelo, contrabajo) con afinaciones alternativas, tono de referencia por cuerda y calibración del La (430–450 Hz). Por defecto usa el instrumento principal del perfil.

## Práctica: rutinas, sesiones y pomodoro (fase 3)

- **Rutinas** (`users/{uid}/rutinas`): diarias, semanales (días de la semana) o mensuales (días del mes; si el mes no tiene ese día, cae el último). Cada rutina tiene bloques con minutos, BPM objetivo opcional y notas. Se pueden pausar sin borrarlas.
- **Calendario** semanal/mensual: puntos naranjas = rutinas planificadas; círculo violeta = minutos practicados (más intenso, más tiempo). Al tocar un día se ven sus rutinas y sesiones.
- **Sesión en curso** (`SesionEnCursoService`): cronómetro por bloque con anillo de progreso, aviso al cumplir el tiempo, mini metrónomo que toma el BPM objetivo de cada bloque y registra el BPM final. Sigue corriendo si cambiás de pestaña (pastilla flotante) y se recupera si se recarga la app.
- **Pomodoro** (`PomodoroService`): práctica/descanso corto/descanso largo configurables. Al terminar un pomodoro la sesión se pausa: el descanso no cuenta como práctica. Avisa con sonido, vibración y notificación local (`@capacitor/local-notifications`).
- **Sesiones guardadas** (`users/{uid}/sesiones`): inicio, fin, día, segundos efectivos, bloques (tiempo y BPM), pomodoros y notas. Son la base de las estadísticas (fase 6).

## Android

```bash
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Para el afinador (y más adelante la grabación), agregá en `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<!-- Avisos del pomodoro -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
```
