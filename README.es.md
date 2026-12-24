<div align="center">
  <img src="docs/logo.png" alt="Motion" width="96">
  <h1>Motion</h1>
  <p>Pega un enlace, elige la calidad y descarga. Un descargador de videos diminuto que no necesita configuración.</p>
  <p>
    <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
    <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows-0078D4">
    <img alt="Built with Tauri" src="https://img.shields.io/badge/built%20with-Tauri%202-24C8DB">
    <img alt="Rust" src="https://img.shields.io/badge/Rust-000000?logo=rust">
  </p>
  <p><a href="README.md">English</a> · <b>Español</b> · <a href="README.zh.md">中文</a></p>
  <img src="docs/screenshot-es.png" alt="Motion" width="760">
</div>

### [⬇ Descargar Motion 0.2.0 para Windows](https://github.com/magthx/motion/releases/download/v0.2.0/Motion_0.2.0_x64-setup.exe)

Cerca de 1 MB · Windows 10/11 de 64 bits · [todas las versiones](https://github.com/magthx/motion/releases/latest)

El instalador no está firmado: si SmartScreen avisa, elige **Más información → Ejecutar de todas formas**.

## Características

- **Instalador de ~1 MB**, sin nada más que instalar
- Videos y **listas de reproducción**, hasta 4K
- Descargas en paralelo y cancelación por video
- **Inicio de sesión en YouTube** dentro de la app cuando pide comprobar que no eres un bot
- English, Español, 中文 · modo claro y oscuro

## Instalar

1. Ejecuta el instalador (`Motion_x.y.z_x64-setup.exe`).
2. Abre Motion.

No hay nada más que instalar ni configurar. La primera vez, Motion descarga sus herramientas (hace falta internet y puede tardar unos minutos). El avance aparece abajo en la ventana.

## Usar

La app está en inglés, español y chino simplificado. Se elige según el idioma del sistema (inglés si es otro) y se puede cambiar abajo.

1. Pega uno o varios enlaces en el campo de arriba, con **Ctrl+V** en cualquier parte de la ventana o arrastrándolos. Cada uno se analiza por separado. Si pegas el enlace de una lista (`youtube.com/playlist?list=…`), cada video entra en la cola (hasta 200). El enlace de un video que está dentro de una lista descarga solo ese video.
2. Elige la calidad. Motion recuerda la última que elegiste.
3. Pulsa **Descargar**. Puedes cancelar un video o detener toda la cola. Al terminar, **Reproducir** o **Ver en carpeta**.

Los videos se guardan como `.mp4` en tu carpeta de Descargas, o en la que elijas con **Cambiar**. Si el nombre ya existe, se añade ` (2)`, ` (3)`, etc.

## Cómo descarga

- Hasta **2 videos a la vez**.
- La página se analiza **una sola vez**: la descarga reutiliza ese análisis.
- En los streams por fragmentos (HLS/DASH), **4 fragmentos en paralelo**.
- Primero la resolución que pediste; a igual resolución, H.264 + AAC, que se reproducen en casi cualquier equipo.
- Si cancelas o cierras la app, se detienen todos los procesos de descarga.

## Las herramientas

| Herramienta | Para qué | Tamaño aprox. |
|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Descargar | 24 MB de descarga, 40 MB en disco |
| [QuickJS](https://github.com/quickjs-ng/quickjs) | Ejecutar el JavaScript que exige YouTube | 2 MB |
| [ffmpeg](https://github.com/GyanD/codexffmpeg) | Unir video y audio | 37 MB de descarga, 100 MB o más en disco |

Se guardan en la carpeta de datos de la app (en Windows, `%LOCALAPPDATA%\com.motion.downloader\bin`). Si ya tienes `ffmpeg` en el PATH, se usa ese. yt-dlp se actualiza solo (se comprueba una vez al día), porque YouTube deja sin efecto las versiones viejas con frecuencia.

## Problemas frecuentes

- **“YouTube está limitando esta conexión”**: YouTube pide comprobar que no eres un bot, a menudo tras muchas descargas seguidas. Espera un rato o cambia de red. Si persiste, pulsa **Iniciar sesión en YouTube**: se abre YouTube dentro de Motion, inicias sesión y cierras esa ventana. No hace falta ningún navegador. La sesión se guarda solo en tu equipo (en la carpeta de datos de la app, sin cifrar) y **Cerrar sesión** la borra. Usar tu cuenta para descargar puede hacer que Google la restrinja, así que es mejor una cuenta secundaria.
- **Falla la preparación inicial**: revisa tu conexión y pulsa **Reintentar** en el video, o reinicia Motion.
- **Una herramienta quedó dañada**: borra la carpeta `bin` indicada arriba y abre Motion de nuevo.

## Desarrollo

Requisitos: [Node.js](https://nodejs.org) 20 o superior, [pnpm](https://pnpm.io), [Rust](https://rustup.rs) y los [requisitos de Tauri](https://tauri.app/start/prerequisites/) de tu sistema.

```sh
pnpm install
pnpm tauri dev      # app con recarga en caliente
pnpm tauri build    # instaladores en src-tauri/target/release/bundle/
cd src-tauri && cargo test
```

En Windows, si el enlazador falla con `LNK1104: msvcrt.lib`, a tu instalación de Visual Studio le faltan las librerías x64: añade el componente *Desktop development with C++*, o compila desde la consola *x64 Native Tools* de una instalación completa.

Solo se ha probado en Windows. El código para macOS y Linux existe, pero no está verificado.

### Estructura

```
src/                  interfaz (React + Tailwind)
  hooks/useQueue.ts   cola de descargas
  components/         tarjeta de video e iconos
  lib/i18n.ts         textos en los tres idiomas
src-tauri/src/
  deps.rs             obtiene yt-dlp, QuickJS y ffmpeg
  extractor.rs        lee las calidades, listas y miniaturas
  session.rs          inicio de sesión en YouTube
  downloader.rs       lanza, sigue y cancela descargas
  commands.rs         puente con la interfaz
```

## Uso responsable

Descarga solo contenido propio, con licencia libre o para el que tengas permiso, y respeta los términos de cada sitio.

## Licencia

[MIT](LICENSE). yt-dlp, QuickJS y ffmpeg se descargan de sus propios proyectos y conservan sus licencias.
