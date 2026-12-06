# panozin_voice · doblaje de YouTube al español

Extensión gratis para **Firefox** y **Chrome**: escucha en español los videos de YouTube que tienen subtítulos, también en Shorts. Sin cuentas, sin límite de minutos, sin enviar datos a nadie ([política de privacidad](PRIVACY.md)).

## Cómo funciona
1. Toma los subtítulos del video y le pide a YouTube su traducción al español.
2. Dice cada frase en voz alta en su segundo y baja el volumen del original mientras habla.
3. Botón **ES** en el reproductor (o **Alt + D**). En el menú de la extensión: voz, velocidad, volumen y «Doblar solo» (apagado de serie).

**Voz:** la del navegador de serie. Con un clic (menú o página de bienvenida) se descarga una **voz neuronal** (Piper, 63 MB, una sola vez) que corre dentro del navegador, sin instalar nada y sin internet después. Opcional, para expertos: servidor local Kokoro en [`voz-avanzada/`](voz-avanzada/LEEME.md).

## Instalar para probar
- Firefox: `about:debugging` → «Este Firefox» → «Cargar complemento temporal…» → `extension/manifest.json`.
- Chrome: `chrome://extensions` → «Modo de desarrollador» → «Cargar descomprimida» → carpeta `extension/`.

## Desarrollar
- `npm install` · `npm test` (YouTube simulado con jsdom) · `npm run revisar` (lint de Mozilla)
- `npm run empaquetar` (Firefox, `dist/*.zip`) · `npm run empaquetar-chrome` (`dist/panozin-voice-chrome.zip`)
- Textos para las tiendas y justificación de permisos: [`STORE.md`](STORE.md)

## Pendiente antes de publicar
Ver [`PENDIENTE.md`](PENDIENTE.md).

Código y reportes de errores: https://github.com/voce23/panozin_voice

*Proyecto independiente, sin relación con YouTube ni Google.* Licencia GPL-3.0 o posterior (ver [`NOTICES.md`](NOTICES.md) para los componentes y las voces).
