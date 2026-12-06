# Licencias y componentes de terceros

**panozin_voice** se distribuye bajo la **GNU GPL v3 o posterior** (ver `LICENSE`). Incluye estos componentes, ya compilados en `extension/voz/`:

| Componente | Archivos | Licencia | Origen |
|---|---|---|---|
| espeak-ng (fonemas), compilado a WebAssembly con el envoltorio de piper-phonemize | `piper_phonemize.wasm`, `piper_phonemize.data`, `piper-phonemize.mjs` | GPL-3.0 | paquetes npm `@diffusionstudio/piper-wasm` 1.0.0 y `@diffusionstudio/vits-web` 1.0.3 (MIT, el envoltorio); espeak-ng: https://github.com/espeak-ng/espeak-ng |
| ONNX Runtime Web 1.31.1 | `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | MIT | https://github.com/microsoft/onnxruntime |
| Configuración de las voces Piper | `voz/config/*.json` | la de cada voz | https://huggingface.co/rhasspy/piper-voices |

**Voces** (no vienen en el paquete: se descargan una sola vez, a petición del usuario, de https://huggingface.co/rhasspy/piper-voices y se comprueba su huella SHA-256):

| Voz | Datos de entrenamiento | Licencia |
|---|---|---|
| es_MX-ald-medium | Ald Mexican Spanish speech dataset | Unlicense |
| es_MX-claude-high | HirCoir / Piper-TTS-Spanish | Apache-2.0 |
| es_ES-davefx-medium | OHF-Voice/voice-datasets | CC0 |

Los textos de licencia están en la ficha (`MODEL_CARD`) de cada voz en Hugging Face. El modo avanzado (`voz-avanzada/`) usa además `piper-tts` (GPL-3.0) y Kokoro (Apache-2.0), que cada usuario instala por su cuenta.

Para actualizar los componentes: `npm install` en una carpeta aparte con las versiones indicadas y copiar los archivos a `extension/voz/`.
