# panozin_voice · doblaje de YouTube al español

Extensión gratis para **Firefox** y **Chrome**: escucha en español los videos de YouTube que tienen subtítulos, también en Shorts. Sin cuentas, sin límite de minutos, sin enviar datos a nadie ([política de privacidad](PRIVACY.md)).

## Cómo funciona
1. Toma los subtítulos del video y le pide a YouTube su traducción al español.
2. Dice cada frase en voz alta en su segundo y baja el volumen del original mientras habla.
3. Botón **ES** en el reproductor (o **Alt + D**). En el menú de la extensión: voz, velocidad, volumen y «Doblar solo» (apagado de serie).

La voz es la de tu navegador. Opcional: voz neuronal local en [`voz-avanzada/`](voz-avanzada/LEEME.md).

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

*Proyecto independiente, sin relación con YouTube ni Google.* Licencia MIT.
