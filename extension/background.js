// Modo avanzado (opcional): habla con el servidor de voz local en tu computadora, http://127.0.0.1:5959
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

// Al instalar por primera vez se abre la bienvenida (cómo se usa, qué permisos pide y que es opcional la voz local).
api.runtime.onInstalled.addListener((d) => {
  if (d && d.reason === 'install') { try { api.tabs.create({ url: api.runtime.getURL('bienvenida.html') }); } catch (_) {} }
});

api.runtime.onMessage.addListener((msg, _sender, responder) => {
  (async () => {
    try {
      if (msg.type === 'ping') {
        let permiso = true; try { permiso = await api.permissions.contains({ origins: [SERVIDOR + '/*'] }); } catch (_) {}
        try { const r = await conTiempo(SERVIDOR + '/salud', 1500); responder({ ok: r.ok, permiso }); }
        catch (e) { responder({ ok: false, permiso, error: String((e && e.message) || e) }); }
      } else if (msg.type === 'tts') {
        const q = new URLSearchParams({ texto: msg.texto });
        if (msg.max) q.set('max', String(msg.max));
        if (msg.voz) q.set('voz', msg.voz);
        const r = await conTiempo(SERVIDOR + '/tts?' + q, 90000);
        if (!r.ok) { responder({ ok: false, error: 'servidor ' + r.status }); return; }
        responder({ ok: true, b64: aBase64(await r.arrayBuffer()), dur: Number(r.headers.get('X-Duracion')) || 0 });
      } else responder({ ok: false, error: 'mensaje desconocido' });
    } catch (e) { responder({ ok: false, error: String((e && e.message) || e) }); }
  })();
  return true; // la respuesta llega después
});
