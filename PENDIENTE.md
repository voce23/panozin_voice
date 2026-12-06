# Pendiente antes de publicar

## Hecho
- [x] Repositorio: https://github.com/voce23/panozin_voice
- [x] Voz neuronal dentro del navegador (Piper + ONNX Runtime Web), descarga opcional con SHA-256. Probada en Firefox ESR 153 real, sin ventana: descarga 63 MB en ~7 s, fabrica ~4,5× más rápido que el tiempo real, cabe en el hueco de cada frase (hasta 1,85×), coincide con Piper en Python.
- [x] Licencia GPL-3.0 (por espeak-ng) y `NOTICES.md`.

## Corregido tras la prueba real del creador (7-dic, video del Amazonas de 7:30)
- [x] La voz se atrasaba frase tras frase (hasta 2,5 s, y se saltaron 2 frases): el audio duraba el 106 % de su hueco. Ahora la voz se pide al 95 % del hueco (`HUECO_VOZ`) y el freno del video es más fuerte (0,5×). Reproducidas 25 frases reales en Firefox: antes 7,5–8,8 s de retraso acumulado, ahora 0 s.
- [x] Latido cada 20 s mientras se dobla, para que Firefox no apague la voz por inactividad (recargarla tarda 2,5 s).

## Firefox (primero)
- [ ] **Prueba del creador en YouTube real** (nunca probada con la 1.0 ni con la voz natural): video largo, Short, video en español, modo automático, descarga de la voz desde la bienvenida.
- [ ] Firefox sin la voz descargada: confirmar el aviso «Descargar la voz natural».
- [ ] Capturas y descripción para AMO; cuenta en addons.mozilla.org; subir `npm run empaquetar` y pedir revisión.

## Después: Chrome
- [ ] El service worker de Chrome no puede crear Workers: la voz natural necesita un documento «offscreen» (`chrome.offscreen`). Hoy en Chrome cae a la voz del navegador (Google español, suele sonar bien).
- [ ] Probar en Chrome real; capturas 1280×800 y tile 440×280; cuenta de Chrome Web Store (5 USD).

## Más adelante
- [ ] Textos del menú y mensajes en inglés (hoy solo nombre y descripción están en `_locales`).
- [ ] Recortar `piper_phonemize.data` (18 MB, todos los idiomas) a solo español.
- [ ] Si el video no tiene subtítulos: reconocimiento de voz + traducción dentro del navegador (Whisper; 150–300 MB; pesado).
- [ ] Windows para el modo avanzado (`voz-avanzada/`).
