#!/usr/bin/env bash
# Instala la voz local gratis (Piper) y baja cuatro voces en español: México hombre (ald), España hombre (davefx y carlfm) y México mujer (claude).
set -e
cd "$(dirname "$0")"
[ -d venv ] || python3 -m venv venv
./venv/bin/pip install --quiet --upgrade piper-tts
mkdir -p voces
./venv/bin/python -m piper.download_voices --download-dir voces es_MX-ald-medium es_ES-davefx-medium es_ES-carlfm-x_low es_MX-claude-high
# Kokoro (voz más natural, opcional): unos 350 MB
./venv/bin/pip install --quiet --upgrade kokoro-onnx
mkdir -p voces/kokoro
for f in kokoro-v1.0.onnx voices-v1.0.bin; do [ -f "voces/kokoro/$f" ] || curl -L -o "voces/kokoro/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; done
echo "Voz instalada. Para encenderla: ./iniciar-voz.sh"
