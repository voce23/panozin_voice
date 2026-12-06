// Prueba la extensión entera dentro de un «YouTube de mentira» (jsdom): no se conecta al YouTube real.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const EXT = path.join(__dirname, '..', 'extension');
const CODIGO = fs.readFileSync(path.join(EXT, 'lib.js'), 'utf8') + '\n' + fs.readFileSync(path.join(EXT, 'content.js'), 'utf8');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const VENTANAS = []; test.after(() => VENTANAS.forEach((w) => w.close()));

const JSON3_ES = JSON.stringify({ events: [
  { tStartMs: 500, dDurationMs: 2000, segs: [{ utf8: 'Hola a todos.' }] },
  { tStartMs: 3000, dDurationMs: 2000, segs: [{ utf8: 'Este mapa es enorme.' }] },
  { tStartMs: 20000, dDurationMs: 2000, segs: [{ utf8: 'Llegamos al final.' }] },
] });

function montar({ pistas = [{ baseUrl: 'https://www.youtube.com/api/timedtext?v=abc123&lang=en&kind=asr', languageCode: 'en', kind: 'asr' }], ping = false, neuronal = null, conCC = false, ajustes = {}, json3 = JSON3_ES, url = 'https://www.youtube.com/watch?v=abc123', exigePot = false, jugador = null } = {}) {
  const dom = new JSDOM(`<!doctype html><body><div id="movie_player"><video></video><div class="ytp-right-controls"></div>${conCC ? '<button class="ytp-subtitles-button" aria-pressed="false"></button>' : ''}</div></body>`, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  VENTANAS.push(dom.window);
  const w = dom.window, R = { habladas: [], cancelados: 0, pausas: 0, buscados: [], audios: [], logs: [], tts: [], aMain: [] };
  // postMessage con «source» (jsdom no lo pone)
  w.postMessage = (data) => setTimeout(() => w.dispatchEvent(new w.MessageEvent('message', { data, source: w })), 0);
  // lo que haría inject.js
  const aContent = (m) => w.postMessage({ src: 'doblaje-yt', dir: 'main->content', ...m });
  w.addEventListener('message', (e) => {
    const d = e.data; if (!d || d.dir !== 'content->main') return; R.aMain.push(d.type);
    if (d.type === 'pistas') aContent({ type: 'pistas', id: d.id, pistas });
    if (d.type === 'subs') {
      if (!jugador) { aContent({ type: 'subs', id: d.id, ok: false, motivo: 'sin reproductor (simulado)' }); return; }
      aContent({ type: 'subs', id: d.id, ok: true, pista: 'en/asr', traducida: true });
      setTimeout(() => {
        if (jugador === 'es') aContent({ type: 'timedtext', url: 'https://www.youtube.com/api/timedtext?v=abc123&lang=en&kind=asr&tlang=es&pot=TOKEN&fmt=json3', texto: json3 });
        if (jugador === 'en') aContent({ type: 'timedtext', url: 'https://www.youtube.com/api/timedtext?v=abc123&lang=en&kind=asr&pot=TOKEN&fmt=json3', texto: JSON.stringify({ events: [{ tStartMs: 500, dDurationMs: 1000, segs: [{ utf8: 'Hello everyone.' }] }] }) });
      }, 300);
    }
  });
  if (conCC) w.document.querySelector('.ytp-subtitles-button').addEventListener('click', (e) => {
    const b = e.currentTarget, on = b.getAttribute('aria-pressed') === 'true'; b.setAttribute('aria-pressed', on ? 'false' : 'true');
    if (!on) w.postMessage({ src: 'doblaje-yt', dir: 'main->content', type: 'timedtext', url: 'https://www.youtube.com/api/timedtext?v=abc123&lang=en&kind=asr&pot=TOKEN&fmt=srv3', texto: '<timedtext><body><p t="500" d="1000">Hello everyone.</p></body></timedtext>' });
  });
  w.fetch = async (u) => { u = String(u); R.buscados.push(u); if (u.includes('/api/timedtext')) return { ok: true, text: async () => ((exigePot ? u.includes('pot=') : (pistas.length || u.includes('pot='))) ? json3 : '') }; return { ok: true, text: async () => '<html>sin datos</html>' }; };
  const v = w.document.querySelector('video');
  for (const [k, val] of Object.entries({ currentTime: 0, paused: true, volume: 1, playbackRate: 1 })) Object.defineProperty(v, k, { value: val, writable: true, configurable: true });
  v.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400, left: 0, right: 700, width: 700 });
  w.speechSynthesis = { speaking: false, speak(u) { R.habladas.push({ texto: u.text, rate: u.rate, voz: u.voice && u.voice.name }); setTimeout(() => u.onend && u.onend(), 20); }, cancel() { R.cancelados++; }, pause() { R.pausas++; }, resume() {}, getVoices: () => [{ name: 'Google español de Estados Unidos', lang: 'es-US', voiceURI: 'g-es-us', localService: false }, { name: 'espeak', lang: 'es', voiceURI: 'esp', localService: true }] };
  w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  w.AudioContext = class { constructor() { this.destination = {}; } resume() {} suspend() {} close() {} createGain() { return { connect() {} }; } decodeAudioData() { return Promise.resolve({ duration: R.durAudio || 1 }); }
    createBufferSource() { return { connect() {}, start() { R.audios.push(Date.now()); this._t = setTimeout(() => this.onended && this.onended(), ((this.buffer && this.buffer.duration) || 0.03) * 1000); }, stop() { clearTimeout(this._t); setTimeout(() => this.onended && this.onended(), 0); } }; } };   // como un navegador: stop() también avisa que terminó
  const oyentes = [];
  w.chrome = { storage: { local: { get: async () => ({ ajustes }) }, onChanged: { addListener() {} } },
    runtime: { onMessage: { addListener: (f) => oyentes.push(f) }, sendMessage: async (m) => { if (m.type === 'ping') return { ok: ping }; if (m.type === 'estado-voz') return { neuronal: { disponible: !!neuronal, voces: neuronal || {} }, servidor: ping, permiso: true }; if (m.type === 'tts') { R.tts.push(m); return { ok: true, b64: 'UklGRg==', dur: 1 }; } return null; } } };
  w.console.log = (...a) => R.logs.push(a.join(' '));
  w.eval(CODIGO);
  return { w, v, R, dom, boton: () => w.document.getElementById('doblaje-btn'), estado: () => (w.document.getElementById('doblaje-estado') || {}).textContent || '' };
}
async function encender(M) { await espera(1200); M.boton().click(); for (let i = 0; i < 300 && !M.boton().classList.contains('on') && !M.boton().classList.contains('error'); i++) await espera(50); }

test('pone el botón ES en el reproductor', async () => {
  const M = montar(); await espera(1200);
  assert.ok(M.boton(), 'no hay botón'); assert.ok(M.w.document.querySelector('.ytp-right-controls').contains(M.boton()));
  M.dom.window.close();
});

test('pide los subtítulos traducidos al español y dice cada frase a su tiempo', async () => {
  const M = montar(); await encender(M);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió: ' + M.estado());
  const sub = M.R.buscados.find((u) => u.includes('/api/timedtext')); assert.ok(sub.includes('fmt=json3') && sub.includes('tlang=es'), sub);
  M.v.paused = false; M.v.currentTime = 0.2; await espera(250);
  assert.equal(M.R.habladas.length, 0, 'habló antes de tiempo');
  M.v.currentTime = 0.6; await espera(250);
  assert.deepEqual(M.R.habladas.map((h) => h.texto), ['Hola a todos.']);
  assert.equal(M.R.habladas[0].voz, 'Google español de Estados Unidos', 'eligió una voz peor');
  M.v.currentTime = 3.1; await espera(250);
  assert.deepEqual(M.R.habladas.map((h) => h.texto), ['Hola a todos.', 'Este mapa es enorme.']);
  assert.equal(M.v.volume, 0.25, 'no bajó el volumen del original');
  M.boton().click(); await espera(100);
  assert.equal(M.v.volume, 1, 'no devolvió el volumen'); assert.ok(!M.boton().classList.contains('on'));
  M.dom.window.close();
});

test('al pausar, pausa la voz; al saltar, corta y sigue desde ahí', async () => {
  const M = montar(); await encender(M);
  M.v.paused = false; M.v.currentTime = 0.6; await espera(200);
  M.v.paused = true; await espera(200); assert.ok(M.R.pausas >= 1, 'no pausó la voz');
  M.v.paused = false; const antes = M.R.cancelados; M.v.currentTime = 19.9; await espera(200);
  assert.ok(M.R.cancelados > antes, 'no cortó al saltar');
  M.v.currentTime = 20.05; await espera(250);
  assert.deepEqual(M.R.habladas.map((h) => h.texto), ['Hola a todos.', 'Llegamos al final.'], 'no siguió desde el salto (o dijo una frase vieja)');
  M.dom.window.close();
});

test('con la voz local encendida usa Piper, precarga y respeta el tiempo libre', async () => {
  const M = montar({ ajustes: { motor: 'auto' }, ping: true }); await encender(M);
  assert.match(M.estado(), /voz natural/);
  M.v.paused = false; M.v.currentTime = 0.55; await espera(400);
  assert.equal(M.R.audios.length, 1, 'no sonó la voz local');
  assert.equal(M.R.habladas.length, 0, 'usó la voz del navegador');
  const t0 = M.R.tts.find((m) => m.texto === 'Hola a todos.'); assert.ok(t0 && t0.max === 2.38, 'tiempo libre mal (2,5 s al 95 %): ' + JSON.stringify(t0));
  assert.ok(M.R.tts.some((m) => m.texto === 'Este mapa es enorme.'), 'no precargó la siguiente frase');
  M.dom.window.close();
});

test('plan B: si YouTube no da los subtítulos, enciende los subtítulos del reproductor y copia su petición', async () => {
  const M = montar({ pistas: [], conCC: true }); await encender(M);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió: ' + M.estado());
  const u = M.R.buscados.filter((x) => x.includes('/api/timedtext')).pop();
  assert.ok(u.includes('pot=TOKEN') && u.includes('tlang=es') && u.includes('fmt=json3'), u);
  assert.equal(M.w.document.querySelector('.ytp-subtitles-button').getAttribute('aria-pressed'), 'false', 'dejó encendidos los subtítulos');
  M.dom.window.close();
});

test('sin subtítulos avisa en español, con el motivo, y no se queda encendido', async () => {
  const M = montar({ pistas: [] }); await encender(M);
  assert.match(M.estado(), /No pude sacar subtítulos/); assert.match(M.estado(), /YouTube no muestra subtítulos/); assert.match(M.estado(), /sin reproductor/);
  assert.ok(!M.boton().classList.contains('on'));
  M.dom.window.close();
});

test('en Shorts pone un botón flotante', async () => {
  const M = montar({ url: 'https://www.youtube.com/shorts/abc123' }); await espera(1200);
  const f = M.w.document.getElementById('doblaje-flotante'); assert.ok(f && f.classList.contains('visible'));
  f.click(); for (let i = 0; i < 60 && !f.classList.contains('on'); i++) await espera(50);
  assert.ok(f.classList.contains('on'), 'no dobló el Short: ' + M.estado());
  M.dom.window.close();
});

test('si YouTube exige clave: el reproductor enciende los subtítulos traducidos y se usan tal cual', async () => {
  const M = montar({ exigePot: true, jugador: 'es' }); await encender(M);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió: ' + M.estado());
  assert.ok(M.R.aMain.includes('subs'), 'no se lo pidió al reproductor');
  M.v.paused = false; M.v.currentTime = 0.6; await espera(250);
  assert.deepEqual(M.R.habladas.map((h) => h.texto), ['Hola a todos.']);
  M.boton().click(); await espera(100);
  assert.ok(M.R.aMain.includes('subsOff'), 'no apagó los subtítulos que encendió');
  M.dom.window.close();
});

test('si el reproductor baja los subtítulos en inglés, los vuelve a pedir traducidos con su clave', async () => {
  const M = montar({ exigePot: true, jugador: 'en' }); await encender(M);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió: ' + M.estado());
  const u = M.R.buscados.filter((x) => x.includes('pot=')).pop();
  assert.ok(u && u.includes('tlang=es') && u.includes('fmt=json3'), String(u));
  M.dom.window.close();
});

test('si la voz se atrasa, el video va más lento y después vuelve a su velocidad', async () => {
  const M = montar({ ajustes: { motor: 'auto' }, ping: true }); M.R.durAudio = 3; await encender(M);
  M.v.paused = false; M.v.currentTime = 0.55; await espera(400);
  assert.equal(M.R.audios.length, 1, 'no empezó a hablar');
  for (let x = 0.8; x <= 2.81; x += 0.25) { M.v.currentTime = x; await espera(90); }   // el video avanza poco a poco
  await espera(150);
  assert.equal(M.v.playbackRate, 0.5, 'no frenó el video aunque la voz va atrasada');
  await espera(3200);
  assert.equal(M.v.playbackRate, 1, 'no devolvió la velocidad');
  M.dom.window.close();
});

test('con la voz local, si el video ya sonaba, espera a tener listas las primeras frases y luego sigue', async () => {
  const M = montar({ ajustes: { motor: 'auto' }, ping: true }); let pausas = 0, plays = 0;
  M.v.pause = () => { pausas++; M.v.paused = true; }; M.v.play = () => { plays++; M.v.paused = false; return Promise.resolve(); };
  M.v.paused = false; M.v.currentTime = 0.1;
  await encender(M);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió: ' + M.estado());
  assert.equal(pausas, 1, 'no pausó para preparar la voz'); assert.equal(plays, 1, 'no volvió a reproducir');
  assert.ok(M.R.tts.length >= 2, 'no preparó las dos primeras frases');
  M.dom.window.close();
});

test('en un Short prepara todas las frases antes de empezar y, al volver a empezar (bucle), no las vuelve a pedir ni se salta ninguna', async () => {
  const M = montar({ ajustes: { motor: 'auto' }, ping: true, url: 'https://www.youtube.com/shorts/abc123' }); await espera(1200);
  M.w.document.getElementById('doblaje-flotante').click();
  for (let i = 0; i < 300 && !M.w.document.getElementById('doblaje-flotante').classList.contains('on'); i++) await espera(50);
  assert.ok(M.w.document.getElementById('doblaje-flotante').classList.contains('on'), 'no se encendió: ' + M.estado());
  const pedidas = M.R.tts.length; assert.equal(pedidas, 3, 'debía preparar las 3 frases antes de empezar');
  M.v.paused = false; M.v.currentTime = 0.6; await espera(250); M.v.currentTime = 3.1; await espera(250); M.v.currentTime = 20.1; await espera(300);
  M.v.currentTime = 0.1; await espera(250); M.v.currentTime = 0.6; await espera(300);   // el Short vuelve a empezar
  assert.equal(M.R.tts.length, pedidas, 'volvió a pedir voces que ya tenía');
  assert.ok(M.R.audios.length >= 4, 'faltó alguna frase: ' + M.R.audios.length);
  M.dom.window.close();
});

test('modo automático: dobla solo al abrir un video en inglés, pero no uno que ya habla en español', async () => {
  const M = montar({ ajustes: { auto: true }, pistas: [{ baseUrl: 'https://www.youtube.com/api/timedtext?v=abc123&lang=en&kind=asr', languageCode: 'en', kind: 'asr' }] });
  for (let i = 0; i < 120 && !M.boton()?.classList.contains('on'); i++) await espera(50);
  assert.ok(M.boton().classList.contains('on'), 'no se encendió solo: ' + M.estado());
  M.dom.window.close();
  const E = montar({ ajustes: { auto: true }, pistas: [{ baseUrl: 'https://www.youtube.com/api/timedtext?v=abc123&lang=es&kind=asr', languageCode: 'es', kind: 'asr' }] });
  await espera(3600);
  assert.ok(!E.boton().classList.contains('on'), 'dobló un video que ya está en español');
  assert.match(E.estado(), /ya está en español/);
  E.dom.window.close();
});

test('modo automático: tampoco dobla un video cuyas pistas (manuales) ya están todas en español', async () => {
  const M = montar({ ajustes: { auto: true }, pistas: [{ baseUrl: 'https://www.youtube.com/api/timedtext?v=abc123&lang=es', languageCode: 'es', kind: '' }] });
  await espera(3600);
  assert.ok(!M.boton().classList.contains('on'), 'dobló un video que ya está en español');
  assert.match(M.estado(), /ya está en español/);
  M.dom.window.close();
});

test('por defecto no dobla solo: el modo automático hay que encenderlo', async () => {
  const M = montar();
  await espera(3600);
  assert.ok(!M.boton().classList.contains('on'), 'se encendió sin que nadie lo pidiera');
  M.dom.window.close();
});

test('voz natural descargada: pide el audio con via «neuronal» y la voz elegida', async () => {
  const M = montar({ neuronal: { 'n-hombre': true, 'n-mujer': true }, ajustes: { vozNeuronal: 'n-mujer' } }); await encender(M);
  assert.match(M.estado(), /voz natural/);
  M.v.paused = false; M.v.currentTime = 0.55; await espera(400);
  assert.ok(M.R.tts.length >= 1, 'no pidió audio');
  assert.ok(M.R.tts.every((m) => m.via === 'neuronal' && m.voz === 'n-mujer'), JSON.stringify(M.R.tts[0]));
  assert.ok(M.R.audios.length >= 1, 'no sonó'); assert.equal(M.R.habladas.length, 0);
  M.dom.window.close();
});

test('voz natural disponible pero sin descargar: dobla con la del navegador y avisa cómo descargarla', async () => {
  const M = montar({ neuronal: {} }); await encender(M);
  assert.match(M.estado(), /Descargar la voz natural/);
  M.v.paused = false; M.v.currentTime = 0.55; await espera(400);
  assert.equal(M.R.tts.length, 0); assert.ok(M.R.habladas.length >= 1, 'no habló el navegador');
  M.dom.window.close();
});

test('si la voz natural falla 3 veces, sigue con la del navegador y lo dice', async () => {
  const M = montar({ neuronal: { 'n-hombre': true } });
  const orig = M.w.chrome.runtime.sendMessage; M.w.chrome.runtime.sendMessage = async (m) => (m.type === 'tts' ? { ok: false, error: 'se cayó' } : orig(m));
  await encender(M); M.v.paused = false;
  for (const t of [0.55, 3.05, 20.05]) { M.v.currentTime = t; await espera(1000); }
  for (let i = 0; i < 60 && !/no responde/.test(M.estado()); i++) await espera(100);
  assert.match(M.estado(), /no responde: sigo con la del navegador/);
  M.dom.window.close();
});

test('con la voz natural manda un latido al fondo mientras dobla (para que no la apaguen por inactividad) y lo para al apagar', async () => {
  const M = montar({ neuronal: { 'n-hombre': true } });
  M.w.setInterval = ((orig) => (f, ms, ...a) => orig(f, ms === 20000 ? 50 : ms, ...a))(M.w.setInterval.bind(M.w));
  const vistos = []; const orig = M.w.chrome.runtime.sendMessage; M.w.chrome.runtime.sendMessage = async (m) => { vistos.push(m.type); return orig(m); };
  await encender(M); await espera(300);
  assert.ok(vistos.includes('vivo'), 'no mandó el latido: ' + vistos.join(','));
  M.boton().click(); await espera(150); const n = vistos.filter((t) => t === 'vivo').length; await espera(300);
  assert.equal(vistos.filter((t) => t === 'vivo').length, n, 'siguió mandando el latido después de apagar');
  M.dom.window.close();
});
