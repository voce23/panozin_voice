#!/usr/bin/env bash
pkill -f "[s]ervidor.py --voz" && echo "Voz local apagada." || echo "No estaba encendida."
