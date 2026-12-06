#!/usr/bin/env bash
# Enciende la voz local en http://127.0.0.1:5959 (si ya está encendida, no hace nada).
cd "$(dirname "$0")"
if curl -s --max-time 1 http://127.0.0.1:5959/salud | grep -q ok; then echo "La voz local ya está encendida."; exit 0; fi
VOZ="${1:-mx-hombre}"   # mx-hombre · es-hombre · es-hombre2 · mx-mujer (la extensión puede pedir cualquiera)
nohup setsid ./venv/bin/python servidor.py --voz "$VOZ" > servidor.log 2>&1 < /dev/null &
for i in $(seq 1 30); do sleep 1; curl -s --max-time 1 http://127.0.0.1:5959/salud | grep -q ok && { echo "Voz local encendida ($VOZ)."; exit 0; }; done
echo "No arrancó. Mira voz-local/servidor.log"; exit 1
