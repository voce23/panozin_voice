const api = globalThis.browser ?? globalThis.chrome;
const POR_DEFECTO = { motor: 'neuronal', vozNeuronal: 'n-hombre', esperarVoz: true, vozLocal: 'kk-hombre', vozNavegador: '', velocidad: 1, volOriginal: 25, mostrarSubs: true, auto: false, destino: 'es' };
const $ = (id) => document.getElementById(id);
let aj = { ...POR_DEFECTO };
const guardar = () => api.storage.local.set({ ajustes: aj });

function llenarVoces() {
  const sel = $('vozNavegador'); const vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
  sel.replaceChildren();
  const op = (valor, texto) => { const o = document.createElement('option'); o.value = valor; o.textContent = texto; sel.appendChild(o); };
  if (!vs.length) { op('', '(este navegador no tiene voces en español)'); return; }
  op('', 'Automática'); for (const v of vs) op(v.voiceURI, v.name + ' (' + v.lang + ')');
  sel.value = aj.vozNavegador || '';
}
function pintar() {
  $('motor').value = aj.motor; $('vozNeuronal').value = aj.vozNeuronal; $('vozLocal').value = aj.vozLocal; $('velocidad').value = aj.velocidad; $('velocidadV').textContent = '×' + Number(aj.velocidad).toFixed(2);
  $('volOriginal').value = aj.volOriginal; $('volOriginalV').textContent = aj.volOriginal + ' %';
  $('mostrarSubs').checked = aj.mostrarSubs; $('esperarVoz').checked = aj.esperarVoz; $('auto').checked = aj.auto; llenarVoces();
}
const ORIGEN_LOCAL = 'http://127.0.0.1:5959/*';
async function estadoLocal() {
  const r = await api.runtime.sendMessage({ type: 'ping' }).catch(() => null); const e = $('local');
  $('permiso').hidden = !(r && r.permiso === false && !r.ok);
  if (r && r.ok) { e.textContent = 'Voz local (modo avanzado): lista ✔'; e.className = 'estado ok'; }
  else if (r && r.permiso === false) { e.textContent = 'Firefox no deja usar la voz local: pulsa el botón de abajo.'; e.className = 'estado mal'; }
  else { e.textContent = 'Voz local: apagada. Es opcional (modo avanzado, ver la ayuda de la extensión).'; e.className = 'estado mal'; }
}
(async () => {
  $('version').textContent = 'Versión ' + api.runtime.getManifest().version;
  const r = await api.storage.local.get('ajustes'); aj = { ...POR_DEFECTO, ...(r.ajustes || {}) }; pintar(); estadoLocal();
  speechSynthesis.onvoiceschanged = llenarVoces;
  let vozUI = null;
  for (const id of ['motor', 'vozNeuronal', 'vozLocal', 'vozNavegador']) $(id).addEventListener('change', () => { aj[id] = $(id).value; guardar(); if (id === 'vozNeuronal' && vozUI) vozUI.pintar(); });
  vozUI = VozUI({ estado: $('neuronal'), boton: $('descargar'), avance: $('avance'), clave: () => aj.vozNeuronal });
  $('velocidad').addEventListener('input', () => { aj.velocidad = Number($('velocidad').value); $('velocidadV').textContent = '×' + aj.velocidad.toFixed(2); guardar(); });
  $('volOriginal').addEventListener('input', () => { aj.volOriginal = Number($('volOriginal').value); $('volOriginalV').textContent = aj.volOriginal + ' %'; guardar(); });
  for (const id of ['mostrarSubs', 'auto', 'esperarVoz']) $(id).addEventListener('change', () => { aj[id] = $(id).checked; guardar(); });
  $('permiso').addEventListener('click', async () => {
    try { await api.permissions.request({ origins: [ORIGEN_LOCAL, 'https://www.youtube.com/*'] }); } catch (_) {}
    estadoLocal();
  });
  $('alternar').addEventListener('click', async () => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    try { await api.tabs.sendMessage(tab.id, { type: 'alternar' }); window.close(); } catch (_) { $('alternar').textContent = 'Abre un video de YouTube primero'; }
  });
  $('diag').addEventListener('click', async () => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    try { const r = await api.tabs.sendMessage(tab.id, { type: 'diagnostico' }); await navigator.clipboard.writeText(r.texto); $('diag').textContent = 'Copiado ✔ — pégalo al reportar el error'; }
    catch (_) { $('diag').textContent = 'Abre el video de YouTube primero'; }
  });
  $('probar').addEventListener('click', async () => {
    const frase = 'Hola. Así suena la voz que doblará tus videos al español.';
    if (aj.motor !== 'navegador') {
      const e = await api.runtime.sendMessage({ type: 'estado-voz' }).catch(() => null);
      const via = aj.motor !== 'local' && e && e.neuronal && e.neuronal.voces[aj.vozNeuronal] ? 'neuronal' : (aj.motor !== 'neuronal' && e && e.servidor ? 'servidor' : null);
      if (via) {
        $('probar').textContent = 'Preparando…';
        const r = await api.runtime.sendMessage({ type: 'tts', via, texto: frase, voz: via === 'neuronal' ? aj.vozNeuronal : aj.vozLocal }).catch(() => null);
        $('probar').textContent = 'Probar la voz';
        if (r && r.ok) { const ctx = new AudioContext(); const bin = atob(r.b64), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); const buf = await ctx.decodeAudioData(b.buffer); const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.start(); return; }
      }
    }
    const u = new SpeechSynthesisUtterance(frase); const vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
    const v = vs.find((x) => x.voiceURI === aj.vozNavegador) || vs[0]; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-MX'; u.rate = aj.velocidad; speechSynthesis.speak(u);
  });
})();
