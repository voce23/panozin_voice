#!/usr/bin/env python3
"""Servidor de voz local (Piper): convierte texto en español en audio, gratis y sin internet.
Solo escucha en tu computadora (127.0.0.1) y solo atiende a la extensión del navegador.

  GET /salud                       → «ok» (para saber que está encendido)
  GET /voces                       → las voces instaladas
  GET /tts?texto=...&max=SEG&voz=mx-hombre → audio WAV. Si el audio dura más de SEG segundos, lo acelera lo necesario
                                      (hasta 1,85 veces) para que quepa; el tono no cambia.
"""
import argparse, io, os, sys, wave, threading
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

AQUI = os.path.dirname(os.path.abspath(__file__))
VOCES = {
    "kk-hombre": "kokoro:em_alex",        # Kokoro, hombre (más natural, más lento de fabricar)
    "kk-hombre2": "kokoro:em_santa",      # Kokoro, hombre 2
    "kk-mujer": "kokoro:ef_dora",         # Kokoro, mujer
    "mx-hombre": "es_MX-ald-medium",      # México, hombre (la de serie)
    "es-hombre": "es_ES-davefx-medium",   # España, hombre
    "es-hombre2": "es_ES-carlfm-x_low",   # España, hombre, más grave (calidad más baja)
    "mx-mujer": "es_MX-claude-high",      # México, mujer
}
ALIAS = {"mx": "mx-hombre", "es": "es-hombre"}
MAX_ACELERA = 1.85         # lo más que se acelera una frase (1,85 veces más rápido)
CACHE_MAX = 400

class Motor:
    def __init__(self, voz):
        from piper import PiperVoice
        self.voz = PiperVoice.load(os.path.join(AQUI, "voces", voz + ".onnx"))
        self.lock = threading.Lock()          # Piper no es para varios hilos a la vez
        self.cache = OrderedDict()

    def _sintetiza(self, texto, escala):
        from piper import SynthesisConfig
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            self.voz.synthesize_wav(texto, w, syn_config=SynthesisConfig(length_scale=escala))
        data = buf.getvalue()
        with wave.open(io.BytesIO(data), "rb") as r:
            dur = r.getnframes() / r.getframerate()
        return data, dur

    def hablar(self, texto, max_seg=None):
        clave = (texto, round(max_seg, 1) if max_seg else None)
        with self.lock:
            if clave in self.cache:
                self.cache.move_to_end(clave); return self.cache[clave]
            data, dur = self._sintetiza(texto, 1.0)
            if max_seg and dur > max_seg:
                # Piper no acelera las pausas igual que las palabras: se ajusta en hasta 3 pasos hasta que quepa
                escala, minimo = 1.0, 1.0 / MAX_ACELERA
                for _ in range(3):
                    escala = max(minimo, escala * max_seg / dur * 0.98)
                    data, dur = self._sintetiza(texto, escala)
                    if dur <= max_seg * 1.02 or escala <= minimo + 1e-6: break
            self.cache[clave] = (data, dur)
            while len(self.cache) > CACHE_MAX: self.cache.popitem(last=False)
            return data, dur

KOKORO_DIR = os.path.join(AQUI, "voces", "kokoro")
KOKORO_LETRAS_POR_SEG = 18.0      # a velocidad normal Kokoro dice unas 18 letras por segundo (luego se ajusta solo con lo que mide)

class MotorKokoro:
    """Kokoro (82M, licencia Apache 2.0): suena más natural que Piper; fabrica el audio ~2,4 veces más rápido de lo que dura."""
    _k = None; _lock = threading.Lock()
    def __init__(self, voz):
        with MotorKokoro._lock:
            if MotorKokoro._k is None:
                from kokoro_onnx import Kokoro
                MotorKokoro._k = Kokoro(os.path.join(KOKORO_DIR, "kokoro-v1.0.onnx"), os.path.join(KOKORO_DIR, "voices-v1.0.bin"))
        self.voz = voz; self.cache = OrderedDict(); self.lps = KOKORO_LETRAS_POR_SEG
    def _sintetiza(self, texto, velocidad):
        import numpy as np
        with MotorKokoro._lock:
            x, sr = MotorKokoro._k.create(texto, voice=self.voz, speed=velocidad, lang="es")
        pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm)
        return buf.getvalue(), len(x) / sr
    def hablar(self, texto, max_seg=None):
        clave = (texto, round(max_seg, 1) if max_seg else None)
        if clave in self.cache: self.cache.move_to_end(clave); return self.cache[clave]
        vel = 1.0
        if max_seg:                       # se calcula la velocidad antes, para fabricar el audio una sola vez
            est = 0.3 + len(texto) / self.lps   # 0,3 s de silencios + las letras a la velocidad que ya se midió de esta voz
            if est > max_seg: vel = min(MAX_ACELERA, est / max_seg)
        data, dur = self._sintetiza(texto, vel)
        natural = dur * vel               # lo que habría durado a velocidad normal: así se aprende cuánto habla de verdad esta voz
        if len(texto) >= 15 and natural > 0.6:
            self.lps = min(26.0, max(10.0, 0.75 * self.lps + 0.25 * len(texto) / (natural - 0.3)))
        if max_seg and dur > max_seg * 1.05 and vel < MAX_ACELERA:
            vel = min(MAX_ACELERA, vel * dur / max_seg * 1.02); data, dur = self._sintetiza(texto, vel)
        elif max_seg and vel > 1.03 and dur < max_seg * 0.9:   # se aceleró de más: se vuelve a decir más despacio
            vel = max(1.0, vel * dur / (max_seg * 0.97)); data, dur = self._sintetiza(texto, vel)
        self.cache[clave] = (data, dur)
        while len(self.cache) > CACHE_MAX: self.cache.popitem(last=False)
        return data, dur

def kokoro_instalado():
    if not (os.path.exists(os.path.join(KOKORO_DIR, "kokoro-v1.0.onnx")) and os.path.exists(os.path.join(KOKORO_DIR, "voices-v1.0.bin"))): return False
    try:
        import kokoro_onnx  # noqa
        return True
    except Exception:
        return False

class Motores:
    """Una voz por clave, cargada la primera vez que se pide."""
    def __init__(self, por_defecto):
        self.por_defecto = por_defecto; self.cargados = {}; self.lock = threading.Lock()
    def disponibles(self):
        kk = kokoro_instalado()
        return [k for k, v in VOCES.items() if (kk if v.startswith("kokoro:") else os.path.exists(os.path.join(AQUI, "voces", v + ".onnx")))]
    def de(self, clave):
        clave = ALIAS.get(clave, clave)
        if clave not in self.disponibles(): clave = self.por_defecto
        with self.lock:
            if clave not in self.cargados:
                v = VOCES[clave]
                self.cargados[clave] = MotorKokoro(v.split(":", 1)[1]) if v.startswith("kokoro:") else Motor(v)
            return self.cargados[clave]

def crear_handler(motores):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _origen_ok(self):
            o = self.headers.get("Origin", "")
            host = self.headers.get("Host", "").split(":")[0].lower()
            if host not in ("127.0.0.1", "localhost"): return False   # contra «DNS rebinding»: una página web no puede hacerse pasar por tu computadora
            return not (o.startswith("http://") or o.startswith("https://"))   # las páginas web no pueden usarlo
        def end_headers(self):
            o = self.headers.get("Origin", "")
            if o.startswith("moz-extension://") or o.startswith("chrome-extension://"):
                self.send_header("Access-Control-Allow-Origin", o); self.send_header("Access-Control-Expose-Headers", "X-Duracion")
            super().end_headers()
        def do_GET(self):
            u = urlparse(self.path)
            if not self._origen_ok():
                self.send_response(403); self.end_headers(); return
            if u.path == "/voces":
                import json
                data = json.dumps({"voces": motores.disponibles(), "por_defecto": motores.por_defecto}).encode()
                self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(data); return
            if u.path == "/salud":
                self.send_response(200); self.send_header("Content-Type", "text/plain"); self.end_headers(); self.wfile.write(b"ok"); return
            if u.path == "/tts":
                q = parse_qs(u.query); texto = (q.get("texto", [""])[0] or "").strip()
                if not texto or len(texto) > 600:
                    self.send_response(400); self.end_headers(); return
                try: mx = float(q.get("max", ["0"])[0]) or None
                except ValueError: mx = None
                try:
                    data, dur = motores.de(q.get("voz", [None])[0]).hablar(texto, mx)
                except Exception as e:
                    sys.stderr.write("error: %r\n" % (e,)); self.send_response(500); self.end_headers(); return
                self.send_response(200); self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(data))); self.send_header("X-Duracion", "%.3f" % dur); self.end_headers(); self.wfile.write(data); return
            self.send_response(404); self.end_headers()
    return H

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--puerto", type=int, default=5959)
    ap.add_argument("--voz", default="mx-hombre", choices=list(VOCES) + list(ALIAS))
    a = ap.parse_args()
    print("Cargando la voz…", flush=True)
    motores = Motores(ALIAS.get(a.voz, a.voz))
    motores.de(None).hablar("Listo.")       # calienta el motor
    srv = ThreadingHTTPServer(("127.0.0.1", a.puerto), crear_handler(motores))
    print("Voz lista en http://127.0.0.1:%d  (Ctrl+C para apagar)" % a.puerto, flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
