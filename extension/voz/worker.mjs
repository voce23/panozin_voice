// Voz neuronal dentro del navegador: Piper (modelo ONNX) con onnxruntime-web y espeak-ng en WebAssembly. Todo corre en tu computadora.
import * as ort from './ort.wasm.min.mjs';
import { createPiperPhonemize } from './piper-phonemize.mjs';
import { BASE, VOCES, POR_DEFECTO, siguienteEscala, aWav } from './catalogo.mjs';

const CACHE = 'doblaje-voces-v1';
const aqui = (r) => new URL(r, import.meta.url).href;
const urlModelo = (v) => BASE + v.ruta;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
let sesion = null, sesionDe = null, cfg = null, fon = null, ids = null, cola = Promise.resolve();
const memoria = new Map();                 // frases ya fabricadas: «voz|texto|max» → {wav, dur}

ort.env.wasm.wasmPaths = aqui('./');
ort.env.wasm.numThreads = 1;               // sin SharedArrayBuffer en las extensiones; con un hilo ya va unas 4 veces más rápido que el tiempo real

async function cuales() {
  const c = await caches.open(CACHE), r = {};
  for (const [k, v] of Object.entries(VOCES)) r[k] = !!(await c.match(urlModelo(v)));
  return r;
}

async function descargar(clave, progreso) {
  const v = VOCES[clave]; if (!v) throw new Error('voz desconocida: ' + clave);
  const c = await caches.open(CACHE); if (await c.match(urlModelo(v))) return true;
  const r = await fetch(urlModelo(v)); if (!r.ok) throw new Error('Hugging Face respondió ' + r.status);
  const total = Number(r.headers.get('Content-Length')) || v.bytes, lector = r.body.getReader(), trozos = []; let cargado = 0, ultimo = 0;
  for (;;) {
    const { done, value } = await lector.read(); if (done) break;
    trozos.push(value); cargado += value.length;
    if (Date.now() - ultimo > 250) { ultimo = Date.now(); progreso({ clave, cargado, total }); }
  }
  const blob = new Blob(trozos);
  if (blob.size !== v.bytes) throw new Error('la descarga llegó incompleta (' + blob.size + ' de ' + v.bytes + ' bytes)');
  if (hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) !== v.sha256) throw new Error('la huella de la voz no coincide: no se guarda');
  await c.put(urlModelo(v), new Response(blob, { headers: { 'Content-Type': 'application/octet-stream' } }));
  progreso({ clave, cargado: total, total });
  return true;
}

async function borrar(clave) { const v = VOCES[clave]; if (!v) return false; const c = await caches.open(CACHE); if (sesionDe === clave) { sesion = null; sesionDe = null; } for (const k of [...memoria.keys()]) if (k.startsWith(clave + '|')) memoria.delete(k); return c.delete(urlModelo(v)); }

async function cargar(clave) {
  if (sesion && sesionDe === clave) return;
  const v = VOCES[clave]; if (!v) throw new Error('voz desconocida: ' + clave);
  const guardado = await (await caches.open(CACHE)).match(urlModelo(v)); if (!guardado) throw new Error('la voz no está descargada');
  cfg = await (await fetch(aqui('./config/' + v.id + '.onnx.json'))).json();
  sesion = await ort.InferenceSession.create(await guardado.arrayBuffer(), { executionProviders: ['wasm'] }); sesionDe = clave;
  if (!fon) fon = await createPiperPhonemize({
    print: (l) => { try { if (ids) ids(JSON.parse(l).phoneme_ids); } catch (_) {} },
    printErr: () => {},
    locateFile: (n) => aqui('./' + n),
  });
}

function fonemas(texto) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('espeak no respondió')), 10000);
    ids = (x) => { clearTimeout(t); res(x); };
    try { fon.callMain(['-l', cfg.espeak.voice, '--input', JSON.stringify([{ text: texto }]), '--espeak_data', '/espeak-ng-data']); } catch (e) { clearTimeout(t); rej(e); }
  });
}

async function sintetizar(idsFon, escala) {
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(idsFon, BigInt), [1, idsFon.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(idsFon.length)])),
    scales: new ort.Tensor('float32', [cfg.inference.noise_scale, escala, cfg.inference.noise_w]),
  };
  if (Object.keys(cfg.speaker_id_map || {}).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]));
  const pcm = (await sesion.run(feeds)).output.data;
  return { pcm, dur: pcm.length / cfg.audio.sample_rate };
}

async function decir(clave, texto, max) {
  clave = VOCES[clave] ? clave : POR_DEFECTO;
  const k = clave + '|' + texto + '|' + (max ? max.toFixed(1) : ''); if (memoria.has(k)) { const m = memoria.get(k); memoria.delete(k); memoria.set(k, m); return { wav: m.wav.slice(0), dur: m.dur }; }
  await cargar(clave);
  const f = await fonemas(texto), base = cfg.inference.length_scale; let escala = base, r = await sintetizar(f, escala);
  for (let i = 0; i < 3; i++) { const e = siguienteEscala({ escala, base, dur: r.dur, max }); if (e == null) break; escala = e; r = await sintetizar(f, escala); }
  const m = { wav: aWav(r.pcm, cfg.audio.sample_rate), dur: r.dur }; memoria.set(k, m); while (memoria.size > 300) memoria.delete(memoria.keys().next().value);
  return { wav: m.wav.slice(0), dur: m.dur };
}

self.onmessage = (e) => {
  const { id, tipo } = e.data, resp = (o, t) => self.postMessage({ id, ...o }, t || []);
  if (tipo === 'descargar') { descargar(e.data.clave, (p) => self.postMessage({ id, progreso: p })).then(() => resp({ ok: true }), (err) => resp({ ok: false, error: String((err && err.message) || err) })); return; }
  cola = cola.then(async () => {
    try {
      if (tipo === 'estado') resp({ ok: true, voces: await cuales() });
      else if (tipo === 'borrar') resp({ ok: true, borrada: await borrar(e.data.clave) });
      else if (tipo === 'decir') { const r = await decir(e.data.clave, e.data.texto, e.data.max); resp({ ok: true, wav: r.wav, dur: r.dur }, [r.wav]); }
      else resp({ ok: false, error: 'mensaje desconocido' });
    } catch (err) { resp({ ok: false, error: String((err && err.message) || err) }); }
  });
};
