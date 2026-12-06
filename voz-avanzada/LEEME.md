# Voz local (modo avanzado, opcional)

La extensión funciona sin esto, con la voz de tu navegador. Esto es solo para quien quiera una voz neuronal más natural, gratis y sin internet (Kokoro y Piper). Ocupa unos 800 MB.

- Instalar (Linux y Mac, necesita `python3` y `curl`): `./instalar-voz.sh`
- Encender: `./iniciar-voz.sh` · Apagar: `./apagar-voz.sh` · Probar: `venv/bin/python prueba_servidor.py`
- Luego, en el menú de la extensión: «Voz local si está encendida» y «Permitir la voz local».
- Solo escucha en `127.0.0.1` y rechaza páginas web y peticiones con otro `Host`.
- **Licencias:** `piper-tts` es GPL-3.0 y se descarga con `pip` en tu computadora (no se incluye aquí). Revisa la licencia de cada voz en su ficha de Hugging Face antes de reutilizarla.
- Windows: aún no tiene guía.
