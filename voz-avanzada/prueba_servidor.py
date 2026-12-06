# prueba rápida: arranca el servidor, pide dos frases y mide cuánto duran
import subprocess, time, urllib.request, urllib.parse, wave, io, sys, os
AQUI = os.path.dirname(os.path.abspath(__file__))
p = subprocess.Popen([os.path.join(AQUI, "venv/bin/python"), os.path.join(AQUI, "servidor.py"), "--puerto", "5977"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
try:
    for _ in range(60):
        try:
            if urllib.request.urlopen("http://127.0.0.1:5977/salud", timeout=1).read() == b"ok": break
        except Exception: time.sleep(1)
    else: print("no arrancó"); print(p.stdout.read()); sys.exit(1)
    def tts(t, mx=None):
        url = "http://127.0.0.1:5977/tts?texto=" + urllib.parse.quote(t) + ("&max=%s" % mx if mx else "")
        t0 = time.time(); r = urllib.request.urlopen(url); data = r.read(); dt = time.time() - t0
        w = wave.open(io.BytesIO(data)); dur = w.getnframes() / w.getframerate()
        return dur, float(r.headers["X-Duracion"]), dt
    f = "Todo el mundo de este videojuego cabe dentro de una sola ciudad real."
    d0, h0, t0 = tts(f); print("normal: dura %.2f s (cabecera %.2f) · tardó %.2f s" % (d0, h0, t0))
    d1, h1, t1 = tts(f, 2.5); print("para 2,5 s: dura %.2f s · tardó %.2f s" % (d1, t1))
    d2, h2, t2 = tts(f, 2.5); print("repetida (caché): tardó %.3f s" % t2)
    assert d1 < d0 * 0.8, "no aceleró"
    d3, _, _ = tts("Una frase corta para probar el ajuste fino.", 2.2); print("para 2,2 s: dura %.2f s" % d3); assert d3 <= 2.2 * 1.05 or d3 < 2.6
    # una página web no debe poder usarlo
    req = urllib.request.Request("http://127.0.0.1:5977/tts?texto=hola", headers={"Origin": "https://malo.example"})
    try: urllib.request.urlopen(req); print("FALLO: dejó pasar una página web")
    except urllib.error.HTTPError as e: print("página web bloqueada:", e.code)
    req = urllib.request.Request("http://127.0.0.1:5977/salud", headers={"Origin": "moz-extension://abc-123"})
    r = urllib.request.urlopen(req); assert r.headers.get("Access-Control-Allow-Origin") == "moz-extension://abc-123", "sin CORS para la extensión"
    print("extensión de Firefox: permitida")
    import json
    vs = json.loads(urllib.request.urlopen("http://127.0.0.1:5977/voces").read()); print("voces:", vs)
    assert "mx-hombre" in vs["voces"] and vs["por_defecto"] == "mx-hombre"
    def tts_voz(texto, voz):
        data = urllib.request.urlopen("http://127.0.0.1:5977/tts?texto=" + urllib.parse.quote(texto) + "&voz=" + voz).read()
        w = wave.open(io.BytesIO(data)); return w.getnframes() / w.getframerate()
    import time as _t
    for v in vs["voces"]:
        t0 = _t.time(); d = tts_voz("Hola, esta es mi voz.", v); print("  %-11s %.2f s (tardó %.2f s)" % (v, d, _t.time() - t0))
    if "kk-hombre" in vs["voces"]:
        url = "http://127.0.0.1:5977/tts?voz=kk-hombre&max=3&texto=" + urllib.parse.quote("GTA 6 es un videojuego gigante en el que manejas, corres y exploras una Florida inventada.")
        data = urllib.request.urlopen(url).read(); w = wave.open(io.BytesIO(data)); dk = w.getnframes() / w.getframerate()
        print("Kokoro para 3 s: dura %.2f s" % dk); assert dk <= 3.4
    print("OK")
finally:
    p.terminate()
