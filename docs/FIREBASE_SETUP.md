# Configurar Firebase para TempoStudio

TempoStudio usa dos servicios de Firebase (ambos gratis en el plan Spark):

| Servicio | Para qué |
|---|---|
| **Authentication** (email + contraseña) | Login, registro y recuperar contraseña |
| **Cloud Firestore** | Perfil del usuario (`users/{uid}`) y, en próximas fases, rutinas, sesiones, canciones y módulos |

> Necesitás una cuenta de Google. Los nombres de los menús pueden variar un poco según el idioma de la consola.

---

## 1. Crear el proyecto

1. Entrá a <https://console.firebase.google.com>.
2. **Crear un proyecto** (o "Agregar proyecto").
3. Nombre: `TempoStudio` (el ID se genera solo, por ejemplo `tempostudio-1a2b3`).
4. Google Analytics: podés **desactivarlo** (no se usa por ahora).
5. **Crear proyecto** y esperá a que termine.

## 2. Registrar la app web y obtener la configuración

Esta es la "llave" que conecta la app con Firebase.

1. En la pantalla principal del proyecto tocá el ícono **`</>`** (Web) — "Agregar una app".
2. Apodo: `tempostudio-web`. **No** marques Firebase Hosting.
3. **Registrar app**. Firebase muestra un bloque como este:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "tempostudio-1a2b3.firebaseapp.com",
     projectId: "tempostudio-1a2b3",
     storageBucket: "tempostudio-1a2b3.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
   ```

4. Copiá **solo los valores** y pegalos en los dos archivos de entorno:
   - `src/environments/environment.ts`
   - `src/environments/environment.prod.ts`

   ```ts
   firebaseConfig: {
     apiKey: 'AIza...',
     authDomain: 'tempostudio-1a2b3.firebaseapp.com',
     projectId: 'tempostudio-1a2b3',
     storageBucket: 'tempostudio-1a2b3.firebasestorage.app',
     messagingSenderId: '1234567890',
     appId: '1:1234567890:web:abc123'
   }
   ```

   (No hace falta ejecutar `npm install firebase`: ya está en el proyecto.)

> Si después perdés estos datos: ⚙️ **Configuración del proyecto → General → Tus apps → SDK setup and configuration → Config**.

## 3. Activar Authentication (email y contraseña)

1. Menú izquierdo: **Compilación (Build) → Authentication → Comenzar**.
2. Pestaña **Método de acceso (Sign-in method)**.
3. Elegí **Correo electrónico/contraseña** → activá el **primer** interruptor ("Correo electrónico/contraseña").
   El segundo ("Vínculo de correo electrónico / acceso sin contraseña") dejalo apagado.
4. **Guardar**.

Ajustes recomendados dentro de Authentication:

- **Configuración → Dominios autorizados**: `localhost` ya viene incluido, así que `npm start` funciona sin tocar nada. Si más adelante publicás la app en un dominio, agregalo acá.
- **Plantillas (Templates)** → ícono de lápiz o "Idioma de la plantilla" → **Español**, para que el email de "recuperar contraseña" llegue en castellano.

## 4. Crear la base de datos Firestore

1. **Compilación → Firestore Database → Crear base de datos**.
2. Edición/ID: dejá **(default)** y la edición estándar.
3. **Ubicación**: `southamerica-east1 (São Paulo)` es la más cercana a Argentina. ⚠️ **No se puede cambiar después.**
4. Modo: elegí **producción** (todo cerrado por defecto) → **Crear**.

## 5. Publicar las reglas de seguridad

1. En Firestore, pestaña **Reglas (Rules)**.
2. Borrá lo que haya y pegá el contenido del archivo [`firestore.rules`](../firestore.rules) de este proyecto.
3. **Publicar**.

Estas reglas hacen que cada usuario solo pueda leer y escribir **sus propios datos** (`users/{uid}` y sus subcolecciones). Sin ellas, la app no puede guardar el perfil (verías "Firestore rechazó la operación").

## 6. Probar que todo funciona

```bash
npm start
```

Abrí <http://localhost:4200> y:

1. El aviso amarillo "Firebase todavía no está configurado" **ya no debe aparecer** en el login.
2. **Crear cuenta** → completá nombre, email y contraseña → **Continuar**.
3. Completá el perfil musical → **Empezar a practicar**.
4. En la consola de Firebase verificá:
   - **Authentication → Users**: aparece tu email.
   - **Firestore → Datos**: colección `users` con un documento cuyo ID es tu UID y `perfilCompleto: true`.
5. En **Perfil**, cambiá el modo o el color de acento: el campo `preferencias` del documento se actualiza.

## 7. Problemas frecuentes

| Mensaje / síntoma | Causa | Solución |
|---|---|---|
| "Falta configurar Firebase" | `environment.ts` sigue con `TU_API_KEY` | Paso 2 |
| "El acceso con email no está habilitado" | Proveedor no activado | Paso 3 |
| "Firestore rechazó la operación" | Reglas sin publicar o modo producción sin reglas | Paso 5 |
| Después de registrarte vuelve siempre al perfil musical | No se pudo leer/escribir `users/{uid}` | Revisá pasos 4 y 5 y la consola del navegador (F12) |
| `auth/unauthorized-domain` | Abriste la app desde un dominio no autorizado | Agregalo en Authentication → Configuración → Dominios autorizados |
| "Demasiados intentos" | Firebase bloquea temporalmente por muchos logins fallidos | Esperá unos minutos |

## 8. Notas

- **¿La `apiKey` es secreta?** No. En apps web/móviles de Firebase la `apiKey` solo identifica al proyecto; la seguridad la dan las **reglas de Firestore** y Authentication. Igual, si el repositorio es público, podés restringir la clave en Google Cloud Console → APIs y servicios → Credenciales.
- **Android (Capacitor)**: como usamos el SDK web de Firebase, **no hace falta** `google-services.json` para email/contraseña. Solo si más adelante sumamos login con Google nativo habrá que registrar la app Android y su huella SHA-1.
- **Firebase Storage** (para subir PDFs y grabaciones a la nube) hoy requiere el plan Blaze. En las fases 4 y 5 vamos a guardar esos archivos en el dispositivo y dejar la nube como opcional.
- **Opcional — publicar reglas desde la terminal**: `npm i -g firebase-tools`, `firebase login`, `firebase init firestore` (elegí tu proyecto y apuntá a `firestore.rules`), y luego `firebase deploy --only firestore:rules`.
