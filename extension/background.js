// Pone la voz: la neuronal que corre dentro del navegador (voz/worker.mjs) y, en modo avanzado, el servidor local http://127.0.0.1:5959
const api = globalThis.browser ?? globalThis.chrome;
const SERVIDOR = 'http://127.0.0.1:5959';

function aBase64(buf) {
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function conTiempo(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { signal: c.signal }); } finally { clearTimeout(t); }
}

// ───────── voz neuronal: un «worker» que fabrica el audio (se vuelve a crear solo si el navegador lo apagó)
let trabajador = null, contId = 0; const pendientes = new Map();
function elTrabajador() {
  if (typeof Worker === 'undefined') return null;        // p. ej. el service worker de Chrome (todavía sin soporte)
  if (trabajador) return trabajador;
  try {
    trabajador = new Worker(api.runtime.getURL('voz/worker.mjs'), { type: 'module' });
    trabajador.onmessage = (e) => {
      const d = e.data, p = pendientes.get(d.id); if (!p) return;
      if (d.progreso) { try { api.runtime.sendMessage({ type: 'progreso-voz', ...d.progreso }).catch(() => {}); } catch (_) {} return; }
      pendientes.delete(d.id); p(d);
    };
    trabajador.onerror = (e) => { for (const p of pendientes.values()) p({ ok: false, error: 'el motor de voz falló: ' + (e.message || 'error') }); pendientes.clear(); try { trabajador.terminate(); } catch (_) {} trabajador = null; };
  } catch (_) { trabajador = null; }
  return trabajador;
}
function alTrabajador(msg) {
  const w = elTrabajador(); if (!w) return Promise.resolve({ ok: false, error: 'este navegador no puede usar la voz natural' });
  return new Promise((res) => { const id = ++contId; pendientes.set(id, res); w.postMessage({ id, ...msg }); });
}

async function manejar(msg) {
  if (msg.type === 'ping') {
    let permiso = true; try { permiso = await api.permissions.contains({ origins: [SERVIDOR + '/*'] }); } catch (_) {}
    try { const r = await conTiempo(SERVIDOR + '/salud', 1500); return { ok: r.ok, permiso }; }
    catch (e) { return { ok: false, permiso, error: String((e && e.message) || e) }; }
  }
  if (msg.type === 'vivo') return { ok: true };      // latido: mientras se dobla, evita que el navegador apague la voz por inactividad
  if (msg.type === 'estado-voz') {
    const w = elTrabajador(); let voces = {};
    if (w) { const r = await alTrabajador({ tipo: 'estado' }); if (r.ok) voces = r.voces; }
    const s = await manejar({ type: 'ping' });
    return { neuronal: { disponible: !!w, voces }, servidor: !!s.ok, permiso: s.permiso };
  }
  if (msg.type === 'descargar-voz') return alTrabajador({ tipo: 'descargar', clave: msg.clave });
  if (msg.type === 'borrar-voz') return alTrabajador({ tipo: 'borrar', clave: msg.clave });
  if (msg.type === 'tts') {
    if (msg.via === 'neuronal') {
      const r = await alTrabajador({ tipo: 'decir', clave: msg.voz, texto: msg.texto, max: msg.max || 0 });
      return r.ok ? { ok: true, b64: aBase64(r.wav), dur: r.dur } : { ok: false, error: r.error };
    }
    const q = new URLSearchParams({ texto: msg.texto });
    if (msg.max) q.set('max', String(msg.max));
    if (msg.voz) q.set('voz', msg.voz);
    const r = await conTiempo(SERVIDOR + '/tts?' + q, 90000);
    if (!r.ok) return { ok: false, error: 'servidor ' + r.status };
    return { ok: true, b64: aBase64(await r.arrayBuffer()), dur: Number(r.headers.get('X-Duracion')) || 0 };
  }
  return { ok: false, error: 'mensaje desconocido' };
}
globalThis.__doblajeManejar = manejar;      // para las pruebas en un Firefox real

// Al instalar por primera vez se abre la bienvenida (cómo se usa, qué permisos pide y cómo bajar la voz natural).
api.runtime.onInstalled.addListener((d) => {
  if (d && d.reason === 'install') { try { api.tabs.create({ url: api.runtime.getURL('bienvenida.html') }); } catch (_) {} }
});

api.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (!msg || msg.type === 'progreso-voz') return;
  manejar(msg).then(responder, (e) => responder({ ok: false, error: String((e && e.message) || e) }));
  return true; // la respuesta llega después
});
