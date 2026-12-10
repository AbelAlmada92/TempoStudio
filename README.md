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
4. **Perfil** (avatar arriba a la derecha en cada pestaña): ver/editar datos, cambiar apariencia (se guarda en localStorage y en `users/{uid}.preferencias`) y cerrar sesión.

## Roadmap

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Base: auth, perfil musical, pestañas, tema personalizable | ✅ |
| 2 | Metrónomo (Web Audio) + afinador | ✅ |
| 3 | Rutinas diario/semanal/mensual, sesiones y pomodoro | ✅ |
| 4 | Biblioteca: búsqueda de canciones (iTunes API), módulos con URL/PDF | ✅ |
| 5 | Estudio: grabación multipista, tono, batería, mezcla WAV/MP3 | ✅ |
| 6 | Progreso: estadísticas con Chart.js | ✅ |
| — | Grabación de video | ⏳ |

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

## Mejoras de uso

- **Foto de perfil**: tocá el avatar para sacar una foto o elegirla de la galería (`@capacitor/camera` en Android; cámara del navegador en la web). Se recorta cuadrada a 320 px y se guarda en `users/{uid}.foto` (sin Firebase Storage).
- **Ayudas en botones** (`appTip`): pasando el mouse, manteniendo apretado con el dedo o enfocando con Tab aparece una etiqueta explicativa.
- **Bienvenida**: saludo al entrar a la app y un recorrido corto para usuarios recién registrados.
- **Tap tempo**: hacen falta 4 toques para fijar el tempo (los puntitos muestran el avance); después sigue afinando con los últimos 8 y descarta toques desparejos.
- **Pomodoro**: tarjeta visible en Práctica, se puede activar en una sesión ya empezada; alarma configurable (marimba, campana, despertador, gong), volumen, repetición hasta confirmar, señal al empezar cada fase y aviso cuando falta 1 minuto.

## Biblioteca (fase 4)

- **Búsqueda en internet** con la API pública de iTunes (sin clave): título, artista, álbum, carátula y fragmento de 30 s.
- **Piezas** (`users/{uid}/piezas`): canción, obra o ejercicio; estado (por aprender → aprendiendo → puliendo → dominada), tempo actual y objetivo, tonalidad y notas. Los cambios se guardan solos.
- **Enlaces** de referencia (video, audio, partitura, tablatura) y accesos rápidos para buscar la pieza en YouTube, Spotify, Songsterr, Ultimate Guitar y MuseScore.
- **PDFs**: se guardan en el dispositivo (IndexedDB, hasta 25 MB cada uno); en Firestore queda solo el nombre y el tamaño. Para sincronizarlos entre dispositivos haría falta Firebase Storage (plan Blaze).
- **Practicar** una pieza abre una sesión vinculada: al guardarla suma el tiempo practicado, la fecha y el último BPM a la pieza.

## Estudio (fase 5)

- **Proyectos** con tempo, compás (4/4 o 3/4) y largo en compases. Se guardan **en el dispositivo** (IndexedDB: `datos` para el proyecto, `archivos` para el audio WAV); no se suben a Firebase.
- **Grabación multipista**: cada toma se suma como pista nueva y se escucha todo lo anterior mientras grabás (usá auriculares). Cuenta previa de 1 compás y clic opcionales. La captura usa un AudioWorklet, así la toma queda alineada al tiempo; la **latencia** se compensa en *Ajustes de grabación*, a mano o con **Medir automáticamente** (8 clics por el parlante que se buscan en el micrófono).
- **Pistas**: volumen, paneo, mute/solo, renombrar, importar un archivo de audio (hasta 10 min). Para moverlas en el tiempo se **arrastra la forma de onda** (pasos de 10 ms) o se usan los botones ±10/±100 ms. Al borrar una pista aparece **Deshacer** durante unos segundos.
- **Tono**: de −24 a +24 semitonos sin cambiar la duración (phase vocoder). El preset *Octava abajo con graves* (−12 + filtro pasa bajos) convierte una guitarra en algo parecido a un bajo. Se calcula en un **Web Worker** (`tono.worker.ts`), así la pantalla no se traba y se puede cancelar; el resultado se guarda por pista y tono.
- **Batería** sintetizada (bombo, caja, aro, hi-hat cerrado/abierto, tom, platillo) con estilos (rock, pop, balada, funk, disco, reggaetón, bossa, cumbia, vals, metrónomo) y grilla editable de semicorcheas (golpe / suave / apagado).
- **Exportar** la mezcla (pistas audibles + batería) en MP3 192 kbps o WAV 16 bits, renderizada con `OfflineAudioContext` y normalizada si satura. En el navegador se descarga; en Android/iOS se guarda en la caché de la app (`@capacitor/filesystem`) y se abre el menú de compartir (`@capacitor/share`).
- **Almacenamiento**: la app pide almacenamiento persistente para que el sistema no borre las grabaciones si falta espacio, muestra cuánto ocupa cada proyecto y al volver a la lista borra las versiones de tono que ya no se usan.

## Progreso (fase 6)

- Período semana / mes / 12 semanas con navegación hacia atrás; tiempo total y diferencia con el período anterior, barra del objetivo semanal del perfil.
- Racha actual y mejor, sesiones, promedio por sesión y pomodoros.
- Gráficos (Chart.js, una serie con el color de acento): minutos por día/semana con línea de objetivo y vista de tabla, tiempo por actividad, evolución del tempo por bloque.
- Mapa de constancia de 18 semanas y progreso del repertorio hacia el tempo objetivo de cada pieza.

## Detalles de uso

- **Pantalla encendida** mientras suena el metrónomo, corre una sesión o el estudio reproduce/graba (Screen Wake Lock); al detenerse vuelve a apagarse normalmente.
- **Vibración** corta al tocar play, grabar, tap tempo y pausar la sesión (solo en el celular, `@capacitor/haptics`).
- **Sin conexión**: Firestore usa caché local persistente; lo ya visto carga al instante y los cambios se sincronizan al volver internet.
- **Deshacer** al borrar una pieza, una rutina o una pista del estudio (en lugar de pedir confirmación).
- Esqueletos de carga con la forma del contenido en Progreso y Biblioteca.

## Diseño

- Tokens en `src/theme/variables.scss`. El color de acento lo elige cada usuario; de él salen el degradé de marca (`--app-brand-gradient`, acento → magenta), el brillo de fondo (`--app-ambient`) y el halo de los botones (`--app-glow`), así todo sigue al color elegido en claro y oscuro.
- `btn-primary` lleva el degradé; `.icon-tile` es el mosaico de ícono con degradé; `.section-title` lleva una marca de color.
- Login, registro y onboarding: fondo "aurora" animado, ecualizador, frase de valor e indicador de pasos (`.steps`).
- Desde 992px de ancho (PC) las pestañas pasan a ser un menú lateral, el contenido se ensancha a 960px y el login se arma en dos columnas.
- Sin emojis en la interfaz: íconos de Ionicons más dos propios con el mismo trazo (`src/assets/icon/pomodoro.svg` y `bateria.svg`, usados con `<ion-icon src="…">`).
- Animaciones cortas de entrada (`.page-wrap > *` escalonado) que se apagan con `prefers-reduced-motion`.

## Idiomas

Español (base), inglés, portugués (Brasil) y francés. Se elige en **Perfil → Apariencia → Idioma** y cambia al instante, sin recargar. La primera vez se usa el idioma del dispositivo si está disponible; si no, español.

- Los textos se escriben en español y ese texto es la clave: `{{ 'Guardar' | t }}` en plantillas y `t('Guardar')` en código. Si falta una traducción, se muestra el español.
- Datos variables con parámetros: `t('Pista {n}', { n: 3 })`. Los plurales se eligen antes de traducir: `(n === 1 ? '{n} pieza' : '{n} piezas') | t: { n }`.
- Fechas y números salen de `Intl` con el formato de cada idioma (pipe `fecha`, funciones `fecha()`, `meses()`, `diasCortos()`).
- Diccionarios en `src/app/i18n/en.ts`, `pt.ts` y `fr.ts`; se cargan solo cuando se elige ese idioma.
- En `ion-button`, las etiquetas accesibles traducidas van con `[appAria]` en lugar de `[attr.aria-label]` (Ionic falla si ese atributo cambia antes de que el botón cargue).
- `npm test` revisa que cada texto de la app tenga traducción en los tres idiomas y que respete los `{parámetros}`.

Para sumar un idioma: crear `src/app/i18n/xx.ts` con las mismas claves, agregarlo a `IDIOMAS` y a `cargadores` en `i18n.ts`, y sumarlo al test.

## Tests

```bash
npm test
```

Prueban las partes con cálculos, sin navegador: estadísticas (rachas, promedios, actividades), patrones de batería, codificación WAV, cambio de tono y la detección de latencia, más la cobertura de traducciones. Se compilan con esbuild y corren con el test runner de Node (`tests/*.test.ts`).

## Android

```bash
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Para el afinador y el estudio de grabación, agregá en `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<!-- Foto de perfil -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<!-- Avisos del pomodoro -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
```

