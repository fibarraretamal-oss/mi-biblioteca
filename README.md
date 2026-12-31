# Mi Biblioteca

App para Android, iOS y Windows que registra tus libros, tu avance de lectura y tus reseñas. Funciona sin internet y guarda todo en tu equipo. Si entras con una cuenta, sincroniza los libros entre tus equipos y los compara con los de otra persona. Está hecha con React Native, Expo SDK 58 y TypeScript.

## Cuentas y sincronización

Los datos compartidos viven en un proyecto de Supabase. Para prepararlo:

1. Ejecuta `supabase/esquema.sql` completo en **SQL Editor**. Se puede repetir sin perder datos.
2. En **Authentication > Sign In / Providers > Email**, deja apagado **Confirm email**.
3. Cuando existan las dos cuentas, apaga **Allow new users to sign up**.

La dirección y la clave publicable están en `src/sync/client.ts`, y la dirección se repite en `windows/main.js`. La clave es pública por diseño. Quién ve qué lo deciden las reglas de `esquema.sql`.

- Cada cambio se guarda primero en el equipo y se sube al recuperar la conexión.
- Sincroniza al abrir la app, después de cada cambio y cada minuto mientras está abierta.
- Si un libro cambió en dos equipos, queda la versión más reciente completa.
- Cada cuenta se vincula con una sola más. El vínculo permite ver, no modificar.

## Compilar e instalar

Necesitas Node 22.18 o superior. Primero, dentro de la carpeta del proyecto:

```bash
npm ci
```

### Android

Elige una sola opción y úsala siempre. Cada una firma el APK con una clave distinta, y Android no deja actualizar una app instalada con otra firma. Si cambias de opción, exporta antes un respaldo.

**A. GitHub, sin instalar nada**

1. Sube el proyecto a un repositorio de GitHub, con la rama `main`.
2. Abre la pestaña **Actions** y espera a que termine **APK de Android**.
3. Descarga `MiBiblioteca-apk`, descomprímelo e instala el `.apk` en el teléfono.

**B. Nube de Expo** (requiere una cuenta gratuita)

```bash
npx eas-cli@latest build --platform android --profile preview
```

Al terminar entrega un enlace para descargar el APK.

**C. En tu computador** (requiere Android Studio y JDK 17)

```bash
npm run apk          # macOS y Linux
```

En Windows:

```bat
npx expo prebuild --platform android --no-install
cd android
gradlew assembleRelease
```

El archivo queda en `android/app/build/outputs/apk/release/app-release.apk`.

### iOS

El iPhone solo instala apps firmadas con una cuenta de Apple. Hay tres caminos.

**A. GitHub, sin Mac**

1. En la pestaña **Actions**, abre **IPA de iPhone (sin firmar)** y presiona **Run workflow**.
2. Descarga y descomprime `MiBiblioteca-ipa-sin-firmar`.
3. Firma e instala el `.ipa` desde un computador con Sideloadly o AltStore, usando tu cuenta de Apple.

**B. Mac con Xcode**, o **C. nube de Expo** con una cuenta de Apple Developer de pago

```bash
npx expo run:ios --device --configuration Release   # Mac con Xcode y el iPhone conectado
npx eas-cli@latest build --platform ios             # nube de Expo
```

Con una cuenta de Apple gratuita, la app instalada vence a los 7 días y hay que reinstalarla.

### Windows

Usa el mismo código dentro de Electron. Los datos quedan en `%APPDATA%\Mi Biblioteca` y desinstalar no los borra. Para generar el instalador necesitas [NSIS](https://nsis.sourceforge.io) en el PATH.

```bash
npm ci
cd windows
npm ci
npm run instalador      # deja windows/salida/MiBiblioteca-Instalador.exe
```

Los archivos `*.web.ts` son las versiones para Windows de cámara, archivos, avisos y base de datos. Los respaldos .zip sirven entre teléfono y computador.

## Estructura

```
App.tsx                      Navegación y carga inicial
app.json                     Nombre, íconos, permisos e identificadores
eas.json                     Perfiles para la nube de Expo
.github/workflows/           Compila el APK y el IPA en GitHub
src/
  theme.ts                   Colores, tipografía y medidas
  navigation.ts              Pantallas y sus parámetros
  domain/                    Reglas de la app, sin dependencias del teléfono
    types.ts                 Libro y movimiento
    books.ts                 Estados, progreso, fechas, validación, búsqueda
    crop.ts                  Cálculo del recorte 2:3
    works.ts                 Reconoce títulos repetidos o parecidos
    joint.ts                 Inventario de los dos y conteos
    compare.ts               Estadísticas entre las dos personas
    backup.ts                Formato y validación del .zip
  data/
    database.ts              SQLite
    covers.ts                Cámara, galería, recorte y archivos de portada
    backupFiles.ts           Guardar, compartir y abrir respaldos
  sync/                      Cuenta, cola de cambios y sincronización con Supabase
  state/Library.tsx          Estado compartido y operaciones
  components/                Tarjeta, estrellas, progreso, encuadre, barra inferior
  screens/                   Biblioteca, detalle, formulario, reseña, ajustes
  platform/                  Avisos y funciones propias de cada sistema
windows/                     Ventana, datos e instalador de Windows
supabase/esquema.sql         Tablas, permisos y vínculo entre cuentas
tests/domain.test.ts         Pruebas de las reglas
```

## Reglas que conviene conocer

- **En inventario** cuenta los libros de Mis libros, Leyendo y Leídos. Solo quedan fuera los de Libros que quiero.
- **Mis libros** muestra todo el inventario, con una etiqueta que dice en qué va cada libro.
- Un libro **ajeno** se cuenta como leído, pero no suma al inventario. Uno **de ambos** suma a cada persona y una sola vez en el total conjunto.
- **Título, sin repetir** junta títulos iguales o casi iguales del mismo autor. Ignora artículos, finales como "y otros cuentos" y datos de la edición. Los tomos y números distintos quedan separados.
- La **meta anual** cuenta los libros con fecha de término en ese año.
- **Páginas leídas** suma los libros terminados y el avance de los que estás leyendo.
- Si devuelves a Mis libros un libro a medio leer, conserva la página y la fecha de inicio.
- Si vuelves a leer un libro terminado, parte de la página 0 con una fecha de inicio nueva.
- Cada cambio de sección queda en la ficha de movimientos del libro.

## Datos

- Base de datos: `biblioteca.db` (SQLite), en el almacenamiento interno de la app.
- Portadas: carpeta `portadas`, en JPEG de 600 x 900.
- Desinstalar la app borra los datos. Exporta un respaldo antes desde Ajustes.

## Comprobaciones

```bash
npm run typecheck
npm test
```
