# Cómo reproducir el paquete (para quien revisa)

No hay paso de compilación propio: todo el código de `extension/` es el fuente, sin minificar, salvo los archivos de terceros de `extension/voz/` (ver `NOTICES.md`), que son los originales de estos paquetes npm:

| Archivo en `extension/voz/` | Paquete npm (versión fija) |
|---|---|
| `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | `onnxruntime-web@1.31.1` (`dist/`) |
| `piper_phonemize.wasm`, `piper_phonemize.data` | `@diffusionstudio/piper-wasm@1.0.0` (`build/`) |
| `piper-phonemize.mjs` | `@diffusionstudio/vits-web@1.0.3` (`dist/piper-DeOu3H9E.js`, copiado sin cambios) |

**Verificarlo** (necesita Node.js y internet; usa una carpeta temporal y compara las huellas SHA-256):

```bash
node scripts/verificar-terceros.mjs
```

**Construir el paquete:**

```bash
npm install
npm test
npm run empaquetar          # Firefox: dist/*.zip
npm run empaquetar-chrome   # Chrome: dist/panozin-voice-chrome.zip
```

Código fuente de espeak-ng (GPL-3.0), compilado a WebAssembly dentro de `piper_phonemize.wasm`: https://github.com/espeak-ng/espeak-ng · del envoltorio: https://github.com/rhasspy/piper-phonemize
