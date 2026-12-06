# Fichas para las tiendas (copiar y pegar)

## Nombre
- ES: `panozin_voice: doblaje al español`
- EN: `panozin_voice: Spanish dubbing`

## Descripción corta (≤132)
- ES: Escucha en español los videos de YouTube: toma los subtítulos, YouTube los traduce y se dicen en voz alta. Gratis, sin límite y en Shorts.
- EN: Hear YouTube videos in Spanish: it reads the captions, YouTube translates them and they are spoken aloud. Free, unlimited, works on Shorts.

## Descripción larga (ES)
Escucha en español cualquier video de YouTube que tenga subtítulos.

• Un botón **ES** en el reproductor (o Alt + D). En Shorts, un botón redondo a la derecha.
• Usa los subtítulos del video y la traducción de YouTube; la voz la pone tu navegador. Gratis, sin cuentas y sin límite de minutos.
• Baja el volumen del video original mientras habla la voz en español, y frena el video si la voz se atrasa.
• Elige la voz, la velocidad y el volumen del original. Puede doblar solo cada video que abras (viene apagado).
• Tu privacidad: no recopila ni envía datos. No tiene servidores propios.
• Voz natural opcional: con un clic descargas una voz neuronal gratis (63 MB, una sola vez) que corre dentro de tu navegador, sin servidores. Sin internet después.
• Para expertos: servidor local Kokoro.

Limitaciones: si el video no tiene subtítulos no se puede doblar. La calidad de la voz depende del navegador y del sistema. La traducción es la automática de YouTube. YouTube cambia su sitio con frecuencia: si algo deja de funcionar, avísanos.

*panozin_voice es independiente y no está afiliado a YouTube ni a Google.*

## Long description (EN)
Hear any YouTube video with captions in Spanish. An **ES** button in the player (or Alt + D); on Shorts, a round button on the right. It uses the video's captions and YouTube's own translation; your browser speaks them. Free, no account, no minute limits. Lowers the original volume while the Spanish voice speaks. Auto-dub is off by default. No data is collected or sent anywhere. Limitations: no captions, no dubbing; voice quality depends on your browser/OS. *Independent; not affiliated with YouTube or Google.*

## Justificación de permisos (Chrome Web Store / AMO)
- `storage`: guardar tus ajustes (voz, velocidad, volumen) en tu navegador.
- `https://www.youtube.com/*`: único sitio donde funciona; lee los subtítulos del video y pone el botón «ES» en el reproductor.
- `http://127.0.0.1:5959/*` (opcional, solo si el usuario lo acepta): hablar con un servidor de voz que el propio usuario instaló en su computadora.
- Script en el mundo de la página (`inject.js`, `world: MAIN`): necesario para copiar las peticiones de subtítulos del reproductor (llevan claves que YouTube exige) y encender los subtítulos traducidos. No envía nada fuera de la página.
- `wasm-unsafe-eval` (política de seguridad de las páginas de la extensión): necesario para ejecutar WebAssembly (espeak-ng y ONNX Runtime) que sintetiza la voz. Todo el WebAssembly viene dentro del paquete; no se ejecuta código descargado. Lo único que se baja es el archivo de datos de la voz (opt-in), desde huggingface.co, verificado con SHA-256.
- Sin código remoto, sin analíticas, sin cookies propias.

## Propósito único
Doblar al español, con voz sintetizada, los videos de YouTube que el usuario está viendo.

## Notas para quien revisa (AMO)
Sin paso de compilación: el código fuente es el que hay en el paquete. Los componentes de terceros ya compilados (WebAssembly de espeak-ng y de ONNX Runtime, y sus envoltorios JS) están en `extension/voz/`; su origen exacto y versiones están en `NOTICES.md`. Pruebas: `npm install && npm test`.

Aviso conocido del lint de Mozilla (`UNSAFE_VAR_ASSIGNMENT`): viene de `voz/ort-wasm-simd-threaded.mjs`/`ort.wasm.min.mjs` de ONNX Runtime Web, que hace `import()` del módulo de WebAssembly empaquetado en la propia extensión (`voz/`). No se importa nada externo.
