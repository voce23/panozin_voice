// Doblaje de YouTube al español: toma los subtítulos del video, los pide traducidos a YouTube y los dice en voz alta, a tiempo.
(() => {
  'use strict';
  if (window.__doblajeContenido) return; window.__doblajeContenido = true;
  const api = globalThis.browser ?? globalThis.chrome;
  const L = globalThis.DobLib, SRC = 'doblaje-yt';
  const REG = [];
  const LOG = (...a) => { console.log('[Doblaje]', ...a); REG.push(new Date().toISOString().slice(11, 19) + ' ' + a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); if (REG.length > 400) REG.shift(); };

  // ───────── ajustes (los cambia el menú de la extensión)
  const POR_DEFECTO = { motor: 'neuronal', vozNeuronal: 'n-hombre', esperarVoz: true, vozLocal: 'kk-hombre', vozNavegador: '', velocidad: 1, volOriginal: 25, mostrarSubs: true, auto: false, destino: 'es' };
  let aj = { ...POR_DEFECTO };
  const cargarAjustes = async () => { try { const r = await api.storage.local.get('ajustes'); aj = { ...POR_DEFECTO, ...(r.ajustes || {}) }; } catch (_) {} };
  api.storage.onChanged.addListener((c) => { if (c.ajustes) { aj = { ...POR_DEFECTO, ...(c.ajustes.newValue || {}) }; if (S.activo) aplicarAjustesVivos(); } });

  const mensaje = (m) => new Promise((res) => { try { const p = api.runtime.sendMessage(m); if (p && p.then) p.then(res, () => res(null)); else res(null); } catch (_) { res(null); } });

  // ───────── hablar con inject.js (lo que solo ve la página)
  const pendientes = new Map(); const respuestas = []; let contId = 0;
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.src !== SRC || d.dir !== 'main->content') return;
    if (d.type === 'pistas' || d.type === 'subs') { const r = pendientes.get(d.id); if (r) { pendientes.delete(d.id); r(d); } }
    else if (d.type === 'timedtext') { respuestas.push({ url: d.url, texto: d.texto || '' }); if (respuestas.length > 40) respuestas.shift(); }
  });
  const pedir = (type, datos, ms = 1500) => new Promise((res) => {
    const id = ++contId; pendientes.set(id, res);
    window.postMessage({ src: SRC, dir: 'content->main', type, id, ...datos }, '*');
    setTimeout(() => { if (pendientes.delete(id)) res(null); }, ms);
  });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  // ───────── el video y sus subtítulos
  const idDelVideo = () => { const u = new URL(location.href); if (u.pathname === '/watch') return u.searchParams.get('v'); const m = u.pathname.match(/^\/shorts\/([\w-]{6,})/); return m ? m[1] : null; };
  const esShorts = () => location.pathname.startsWith('/shorts/');
  function videoActivo() {
    const vs = [...document.querySelectorAll('video')].filter((v) => v.getBoundingClientRect().height > 0);
    if (vs.length <= 1) return vs[0] || null;
    const cy = innerHeight / 2, dist = (v) => { const r = v.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - cy); };
    return vs.sort((a, b) => dist(a) - dist(b))[0];
  }
  const param = (u, k) => { try { return new URL(u).searchParams.get(k); } catch (_) { return null; } };
  const base = (c) => String(c || '').split('-')[0];
  async function bajarFrases(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error('YouTube respondió ' + r.status);
    return L.preparar(L.leerSubtitulos(await r.text()));
  }
  async function pistasDesdeHtml(id) {
    const r = await fetch('https://www.youtube.com/watch?v=' + id, { credentials: 'include' }); const html = await r.text();
    const marca = 'ytInitialPlayerResponse = '; const i = html.indexOf(marca); if (i < 0) return [];
    const j = L.extraerObjeto(html, i + marca.length); if (!j) return [];
    return L.pistasDe(JSON.parse(j)).map((t) => ({ baseUrl: t.baseUrl, languageCode: t.languageCode, kind: t.kind || '', name: '' }));
  }
  // lo que ya bajó el reproductor para este video: si está en el idioma destino se usa tal cual;
  // si está en otro idioma, se vuelve a pedir la misma dirección (con sus claves) traducida
  const yaIntentadas = new Set();
  async function deRespuestas(id) {
    const delVideo = respuestas.filter((x) => param(x.url, 'v') === id);
    for (const x of delVideo.slice().reverse()) {
      const enDestino = param(x.url, 'tlang') === aj.destino || (!param(x.url, 'tlang') && base(param(x.url, 'lang')) === aj.destino);
      if (enDestino) { const f = L.preparar(L.leerSubtitulos(x.texto)); if (f.length) return f; }
    }
    for (const x of delVideo.slice().reverse()) {
      if (yaIntentadas.has(x.url)) continue; yaIntentadas.add(x.url);
      try { const f = await bajarFrases(L.urlSubtitulos(x.url, aj.destino)); if (f.length) return f; } catch (e) { LOG('traducción de la copia falló', e); }
    }
    return [];
  }
  async function esperarRespuesta(id, ms) {
    for (let t = 0; t < ms; t += 250) { const f = await deRespuestas(id); if (f.length) return f; await espera(250); }
    return [];
  }
  // último recurso: pulsar el botón de subtítulos del reproductor
  async function porBotonCC(id) {
    const boton = document.querySelector('.ytp-subtitles-button'); if (!boton) return [];
    const estabaOn = boton.getAttribute('aria-pressed') === 'true';
    if (estabaOn) { boton.click(); setTimeout(() => boton.click(), 300); } else boton.click();
    const f = await esperarRespuesta(id, 7000);
    if (!estabaOn && boton.getAttribute('aria-pressed') === 'true') boton.click();
    return f;
  }
  async function obtenerFrases(id) {
    const motivos = [];
    let f = await deRespuestas(id); if (f.length) return { frases: f };
    // 1) las pistas del video y la descarga directa
    let pistas = ((await pedir('pistas', { videoId: id })) || {}).pistas || [];
    if (!pistas.length) { try { pistas = await pistasDesdeHtml(id); } catch (e) { LOG('no pude leer la página del video', e); } }
    LOG('pistas de subtítulos:', pistas.map((p) => p.languageCode + (p.kind ? '/' + p.kind : '')).join(', ') || 'ninguna');
    if (!pistas.length) motivos.push('YouTube no muestra subtítulos para este video');
    const el = pistas.length ? L.elegirPista(pistas, aj.destino) : null;
    if (el && el.pista.baseUrl) {
      try { f = await bajarFrases(L.urlSubtitulos(el.pista.baseUrl, el.traducir ? aj.destino : null)); if (f.length) return { frases: f }; motivos.push('YouTube no entregó el texto directamente'); }
      catch (e) { motivos.push('error al bajar: ' + e.message); }
    }
    // 2) pedirle al reproductor que encienda los subtítulos traducidos y copiar lo que baja
    const r = await pedir('subs', { videoId: id, destino: aj.destino }, 5000);
    LOG('reproductor:', r);
    if (r && r.ok) { S.subsEncendidos = id; f = await esperarRespuesta(id, 8000); if (f.length) return { frases: f }; motivos.push('el reproductor encendió los subtítulos (' + r.pista + ') pero no llegaron'); }
    else motivos.push(r ? r.motivo : 'el reproductor no respondió');
    // 3) el botón de subtítulos
    f = await porBotonCC(id); if (f.length) return { frases: f };
    return { frases: [], motivos };
  }

  // ───────── la voz
  const S = { finAudio: 0, frenado: false, rateOrig: 1, subsEncendidos: null, activo: false, motor: 'navegador', cues: [], idx: 0, video: null, timer: null, ctx: null, ganancia: null, fuentes: new Set(), cola: Promise.resolve(), nCola: 0, enCola: 0, pre: new Map(), pausado: false, fallos: 0, volOrig: null, ultimoT: 0 };

  function elegirVozNavegador() {
    let vs = []; try { vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang)); } catch (_) {}
    if (!vs.length) return null;
    if (aj.vozNavegador) { const v = vs.find((x) => x.voiceURI === aj.vozNavegador); if (v) return v; }
    const punt = (v) => (/es[-_](MX|US|419)/i.test(v.lang) ? 3 : 0) + (/google|natural|online|neural/i.test(v.name) ? 4 : 0) + (v.localService ? 0 : 1);
    return vs.sort((a, b) => punt(b) - punt(a))[0];
  }
  function hablarNavegador(c, libre) {
    const u = new SpeechSynthesisUtterance(L.pronunciar(c.text)); const v = elegirVozNavegador();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-MX';
    u.rate = Math.max(0.5, Math.min(2.5, Math.max(1, L.estimarSegundos(c.text) / libre) * aj.velocidad));
    if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); S.enCola = 0; } // nunca dos frases a la vez (eso suena a eco)
    S.enCola++; u.onend = u.onerror = () => { S.enCola = Math.max(0, S.enCola - 1); }; LOG('digo #' + c.i + ' (navegador, ritmo ' + u.rate.toFixed(2) + ')');
    speechSynthesis.speak(u);
  }

  async function pedirAudio(c, libre) {
    const r = await mensaje({ type: 'tts', via: S.via, texto: L.pronunciar(c.text), max: Number((libre * L.HUECO_VOZ).toFixed(2)), voz: S.via === 'neuronal' ? aj.vozNeuronal : aj.vozLocal });   // la voz debe caber con holgura: si se pasa del hueco, el retraso se acumula
    if (!r || !r.ok) throw new Error((r && r.error) || 'sin respuesta de la voz local');
    const bin = atob(r.b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return await S.ctx.decodeAudioData(bytes.buffer);
  }
  // el tiempo libre se mide a la velocidad normal del video (si lo frenamos, no le damos más tiempo a la voz: eso la atrasaba más)
  const libreDe = (c) => Math.max(1, c.libre / (S.frenado ? S.rateOrig : ((S.video && S.video.playbackRate) || 1)));
  function audioDe(c) {
    if (!S.pre.has(c.i)) { const p = pedirAudio(c, libreDe(c)); p.catch(() => S.pre.delete(c.i)); S.pre.set(c.i, p); }
    return S.pre.get(c.i);
  }
  function precargar() { for (let j = S.idx; j < Math.min(S.idx + 5, S.cues.length); j++) audioDe(S.cues[j]).catch(() => {}); }
  const ahora = () => (S.ctx && typeof S.ctx.currentTime === 'number' && S.ctx.currentTime > 0 ? S.ctx.currentTime : Date.now() / 1000);
  function reproducir(buffer) {
    return new Promise((res) => {
      const s = S.ctx.createBufferSource(); s.buffer = buffer; s.connect(S.ganancia); S.fuentes.add(s);
      S.finAudio = ahora() + (buffer.duration || 0);
      s.onended = () => { S.fuentes.delete(s); if (!S.fuentes.size) S.finAudio = 0; res(); }; s.start();
    });
  }
  // si la voz va atrasada y ya toca la siguiente frase, el video va más lento hasta que la voz lo alcance
  function acomodarVideo(v, t) {
    if (!aj.esperarVoz) { if (S.frenado) soltarVideo(v); return; }
    const ocupada = S.motor === 'local' ? (S.finAudio - ahora() > 0.25 || S.nCola > 1) : (speechSynthesis.speaking || speechSynthesis.pending);
    const sig = S.cues[S.idx];
    const esperandoAudio = S.esperando != null && t - S.esperando > 0.15;     // la frase ya tocaba y su audio aún no está listo
    const atrasada = (ocupada && sig && sig.start - t < 0.35) || esperandoAudio;
    if (atrasada && !S.frenado) { S.rateOrig = v.playbackRate || 1; v.playbackRate = Math.max(0.25, S.rateOrig * 0.5); S.frenado = true; LOG('freno el video en ' + t.toFixed(1) + 's (la voz va atrasada)'); }
    else if (!atrasada && S.frenado) soltarVideo(v);
  }
  function soltarVideo(v) { if (v && S.frenado) v.playbackRate = S.rateOrig; S.frenado = false; }
  function fallaLocal(e) {
    LOG('voz local:', e && e.message || e); S.fallos++;
    if (S.fallos >= 3 && aj.motor !== 'local' && S.motor === 'local') { S.motor = 'navegador'; mostrar('cargando', 'La voz natural no responde: sigo con la del navegador.', 5000); }
  }
  function decir(c) {
    const v = S.video; if (!v) return;
    if (S.motor === 'local') {
      if (c.sinVoz) { hablarNavegador(c, libreDe(c)); return; }
      if (S.nCola >= 3 && !S.todoListo) return;      // muy atrasado: se salta (no en un Short, que ya tiene todas sus voces)
      S.nCola++;
      S.cola = S.cola.then(async () => {
        try { if (!S.activo) return; S.esperando = c.start; const buf = await audioDe(c); S.esperando = null; if (!S.activo) return; const tarde = v.currentTime - c.start; if (tarde > 3 && !S.todoListo) { LOG('no digo #' + c.i + ': llegó ' + tarde.toFixed(1) + 's tarde'); return; } LOG('digo #' + c.i + ' en ' + v.currentTime.toFixed(1) + 's (audio ' + buf.duration.toFixed(1) + 's, libre ' + libreDe(c).toFixed(1) + 's, ' + tarde.toFixed(1) + 's tarde)'); await reproducir(buf); S.fallos = 0; }
        catch (e) { fallaLocal(e); } finally { S.esperando = null; S.nCola = Math.max(0, S.nCola - 1); }
      });
    } else hablarNavegador(c, libreDe(c));
  }
  const pausarVoz = () => { if (S.pausado) return; S.pausado = true; try { S.ctx && S.ctx.suspend(); } catch (_) {} try { speechSynthesis.pause(); } catch (_) {} };
  const reanudarVoz = () => { if (!S.pausado) return; S.pausado = false; try { S.ctx && S.ctx.resume(); } catch (_) {} try { speechSynthesis.resume(); } catch (_) {} };
  function cancelarVoz() { try { speechSynthesis.cancel(); } catch (_) {} S.enCola = 0; S.finAudio = 0; S.esperando = null; for (const s of [...S.fuentes]) { try { s.stop(); } catch (_) {} } S.fuentes.clear(); }

  function bajarVolumen() { const v = S.video; if (!v) return; S.volOrig = v.volume; if (aj.volOriginal < 100) v.volume = Math.max(0, Math.min(1, S.volOrig * aj.volOriginal / 100)); }
  function subirVolumen() { if (S.video && S.volOrig != null) { S.video.volume = S.volOrig; } }
  function aplicarAjustesVivos() { S.pre.clear(); subirVolumen(); bajarVolumen(); document.documentElement.classList.toggle('doblaje-sin-subs', !aj.mostrarSubs); }

  // cada 80 ms: ¿empieza alguna frase?
  function tick() {
    const v = S.video;
    if (!v || !document.contains(v)) { detener(); return; }
    if (v.paused) { pausarVoz(); return; } else reanudarVoz();
    const t = v.currentTime;
    if (Math.abs(t - S.ultimoT) > 1.5) { LOG('salto en el video: ' + S.ultimoT.toFixed(1) + 's → ' + t.toFixed(1) + 's'); cancelarVoz(); S.idx = L.primerIndice(S.cues, t - 0.3); }   // las voces ya hechas se guardan: al volver a empezar un Short suenan al instante
    S.ultimoT = t;
    acomodarVideo(v, t);
    while (S.idx < S.cues.length && S.cues[S.idx].start <= t + 0.05) { const c = S.cues[S.idx++]; if (t - c.start < 2.5) decir(c); else LOG('salto la frase #' + c.i + ' (llegué ' + (t - c.start).toFixed(1) + 's tarde)'); }
    if (S.motor === 'local') precargar();
  }
  function alSaltar() { cancelarVoz(); S.idx = L.primerIndice(S.cues, (S.video ? S.video.currentTime : 0) - 0.3); }

  // ───────── encender y apagar
  async function elegirMotor() {
    S.via = null; S.avisoDescarga = false;
    if (aj.motor === 'navegador') return 'navegador';
    if (aj.motor !== 'local') {                   // «neuronal» (de serie) o «auto»: primero la voz natural ya descargada
      const e = await mensaje({ type: 'estado-voz' });
      if (e && e.neuronal && e.neuronal.voces && e.neuronal.voces[aj.vozNeuronal]) { S.via = 'neuronal'; return 'local'; }
      if (aj.motor === 'auto' && e && e.servidor) { S.via = 'servidor'; return 'local'; }
      if (e && e.neuronal && e.neuronal.disponible) S.avisoDescarga = true;
      return 'navegador';
    }
    const r = await mensaje({ type: 'ping' });
    if (r && r.ok) { S.via = 'servidor'; return 'local'; }
    if (r && r.permiso === false) S.avisoPermiso = true;
    return 'local-caido';
  }
  async function iniciar(solo = false) {
    if (S.activo) return;
    const id = idDelVideo(); if (!id) { if (!solo) mostrar('error', 'Abre un video para doblarlo.'); return; }
    if (solo) {                                   // (también se salta si todas las pistas ya están en español) el modo automático no dobla un video que ya habla en español (los subtítulos automáticos están en el idioma que se habla)
      const pistas = ((await pedir('pistas', { videoId: id })) || {}).pistas || [];
      if (pistas.some((p) => p.kind === 'asr' && base(p.languageCode) === aj.destino) || (pistas.length && pistas.every((p) => base(p.languageCode) === aj.destino))) { LOG('el video ya está en español: no lo doblo'); mostrar('', 'Este video ya está en español.', 2500); return; }
      if (S.activo || idDelVideo() !== id) return;
    }
    S.activo = true; S.fallos = 0; ponerClase('cargando'); mostrar('cargando', 'Buscando los subtítulos…', 0);
    try { S.ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); S.ctx.resume(); S.ganancia = S.ctx.createGain(); S.ganancia.connect(S.ctx.destination); } catch (_) { S.ctx = null; }
    try { const v = speechSynthesis; v.getVoices(); } catch (_) {}
    const video = videoActivo();
    let frases = [], motivos = []; try { ({ frases, motivos = [] } = await obtenerFrases(id)); } catch (e) { LOG('error', e); motivos = ['error: ' + e.message]; }
    if (!S.activo || idDelVideo() !== id) return;       // el usuario apagó o cambió de video
    if (!video) { detener(); mostrar('error', 'No encuentro el video.', 5000); return; }
    if (!frases.length) { LOG('sin subtítulos:', motivos); detener(); mostrar('error', 'No pude sacar subtítulos de este video, así que no puedo doblarlo. Motivo: ' + (motivos.join(' · ') || 'desconocido') + '.', 12000); return; }
    S.motor = await elegirMotor();
    if (!S.activo || idDelVideo() !== id) return;
    if (S.motor === 'local-caido') { detener(); mostrar('error', 'La voz local está apagada. Enciéndela, o elige «Voz del navegador» en el menú de la extensión.', 8000); return; }
    S.cues = frases; S.video = video; S.pre.clear(); S.cola = Promise.resolve(); S.nCola = 0; S.pausado = false; S.esperando = null;
    S.todoListo = false;
    if (S.motor === 'local' && S.ctx) {           // antes de empezar: en un Short, TODAS las frases (una por una, en orden); en un video largo, las dos primeras
      const ib = L.primerIndice(frases, video.currentTime - 0.3), sonaba = !video.paused, todas = esShorts();
      if (sonaba) { try { video.pause(); } catch (_) {} }
      if (todas) {
        const t0 = Date.now(); let mal = 0;
        for (let n = 0; n < frases.length; n++) {
          if (!S.activo || idDelVideo() !== id) return;
          mostrar('cargando', 'Preparando la voz en español… ' + (n + 1) + ' de ' + frases.length, 0);
          const c = frases[n]; let ok = await audioDe(c).then(() => true, () => false);
          if (!ok) ok = await audioDe(c).then(() => true, (e) => { LOG('la voz local falló en la frase #' + c.i + ': ' + ((e && e.message) || e)); return false; });
          c.sinVoz = !ok; if (!ok) mal++;
        }
        S.todoListo = true; LOG('voz lista: ' + (frases.length - mal) + ' de ' + frases.length + ' frases en ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
      } else {
        mostrar('cargando', 'Preparando la voz…', 0);
        await Promise.race([Promise.all(frases.slice(ib, ib + 2).map((c) => audioDe(c).catch(() => {}))), espera(12000)]);
      }
      if (!S.activo || idDelVideo() !== id) return;
      if (sonaba) { try { const p = video.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
    }
    S.idx = L.primerIndice(frases, video.currentTime - 0.3); S.ultimoT = video.currentTime;
    bajarVolumen(); document.documentElement.classList.toggle('doblaje-sin-subs', !aj.mostrarSubs);
    video.addEventListener('seeking', alSaltar);
    S.timer = setInterval(tick, 80);
    if (S.motor === 'local' && S.via === 'neuronal') S.latido = setInterval(() => mensaje({ type: 'vivo' }), 20000);
    ponerClase('on');
    if (S.motor !== 'local' && S.avisoDescarga) mostrar('on', 'Doblando con la voz del navegador. Para una voz natural: menú de la extensión → «Descargar la voz natural».', 9000);
    else mostrar('on', 'Doblando al español (' + (S.motor === 'local' ? 'voz natural' : 'voz del navegador') + ')', 3500);
    LOG('listo:', frases.length, 'frases · motor', S.motor, S.via || '', '· voz', S.via === 'neuronal' ? aj.vozNeuronal : aj.vozLocal, '· video', id);
    frases.slice(0, 80).forEach((f) => LOG('  frase #' + f.i, f.start.toFixed(1) + 's', '(libre ' + f.libre.toFixed(1) + 's):', f.text));
  }
  function detener() {
    clearInterval(S.timer); S.timer = null; clearInterval(S.latido); S.latido = null; S.activo = false;
    cancelarVoz(); pausarVoz(); S.pausado = false; soltarVideo(S.video); S.finAudio = 0;
    if (S.video) S.video.removeEventListener('seeking', alSaltar);
    subirVolumen(); S.volOrig = null; S.video = null; S.cues = []; S.pre.clear();
    try { S.ctx && S.ctx.close(); } catch (_) {} S.ctx = null; S.ganancia = null;
    document.documentElement.classList.remove('doblaje-sin-subs');
    if (S.subsEncendidos) { window.postMessage({ src: SRC, dir: 'content->main', type: 'subsOff', videoId: S.subsEncendidos }, '*'); S.subsEncendidos = null; }
    ponerClase('');
  }
  const alternar = () => (S.activo ? (detener(), mostrar('', 'Doblaje apagado.', 1800)) : iniciar());

  // ───────── el botón y el aviso
  let tAviso = null;
  function ponerClase(c) { for (const el of document.querySelectorAll('#doblaje-btn,#doblaje-flotante')) { el.classList.remove('on', 'cargando', 'error'); if (c) el.classList.add(c); } }
  function mostrar(clase, texto, ms = 4000) {
    let el = document.getElementById('doblaje-estado');
    if (!el) { el = document.createElement('div'); el.id = 'doblaje-estado'; (document.getElementById('movie_player') && !esShorts() ? document.getElementById('movie_player') : document.body).appendChild(el); if (esShorts()) el.classList.add('fijo'); }
    el.textContent = texto; el.classList.add('visible'); if (clase === 'error') ponerClase('error');
    clearTimeout(tAviso); if (ms) tAviso = setTimeout(() => el.classList.remove('visible'), ms);
  }
  function crearBoton(id, flotante) {
    const b = document.createElement('button'); b.id = id; b.className = flotante ? '' : 'ytp-button doblaje-btn';
    b.title = 'Doblar al español (Alt+D)'; b.setAttribute('aria-label', 'Doblar al español');
    b.innerHTML = '<span class="dob-icono">ES</span>'; b.addEventListener('click', (e) => { e.stopPropagation(); alternar(); });
    return b;
  }
  function asegurarUI() {
    if (esShorts()) {
      let f = document.getElementById('doblaje-flotante');
      if (!f) { f = crearBoton('doblaje-flotante', true); document.body.appendChild(f); f.querySelector('.dob-icono').style.cssText = 'font:800 15px Roboto,Arial;color:#fff;padding:5px 6px;border:2px solid #fff;border-radius:7px'; }
      f.classList.add('visible'); document.getElementById('doblaje-btn')?.remove();
    } else {
      document.getElementById('doblaje-flotante')?.classList.remove('visible');
      const ctrl = document.querySelector('.ytp-right-controls'), b = document.getElementById('doblaje-btn');
      if (ctrl && (!b || !ctrl.contains(b))) { b?.remove(); ctrl.prepend(crearBoton('doblaje-btn', false)); if (S.activo) ponerClase('on'); }
    }
  }
  function alCambiarPagina() {
    if (S.activo) detener();
    if (aj.auto && idDelVideo()) setTimeout(() => { if (!S.activo) iniciar(true); }, 2000);
  }

  // ───────── arranque
  cargarAjustes().then(() => {
    setInterval(asegurarUI, 1000); asegurarUI();
    let ultima = location.href; setInterval(() => { if (location.href !== ultima) { ultima = location.href; alCambiarPagina(); } }, 700);
    const diagnostico = () => 'panozin_voice ' + api.runtime.getManifest().version + '\n' + location.href + '\najustes: ' + JSON.stringify(aj) + '\n' + REG.join('\n');
    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault(); e.stopPropagation();
        navigator.clipboard.writeText(diagnostico()).then(() => mostrar('', 'Diagnóstico copiado ✔ Pégalo con Ctrl+V al reportar el error.', 6000), () => mostrar('error', 'No pude copiar el diagnóstico.', 5000));
      }
    }, true);
    document.addEventListener('keydown', (e) => { if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd' && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '') && !(document.activeElement || {}).isContentEditable) { e.preventDefault(); alternar(); } });
    api.runtime.onMessage.addListener((m, _s, responder) => { if (m && m.type === 'diagnostico') { responder({ texto: diagnostico() }); return; } if (m && m.type === 'alternar') { alternar(); responder({ activo: S.activo }); } else if (m && m.type === 'estado') responder({ activo: S.activo, motor: S.motor }); });
    if (aj.auto && idDelVideo()) setTimeout(() => { if (!S.activo) iniciar(true); }, 2500);
    // si el navegador dejó la voz en pausa (aún no se había tocado la página), arranca con el primer clic o tecla
    for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { try { if (S.ctx && S.ctx.state === 'suspended' && !S.pausado) S.ctx.resume(); } catch (_) {} }, true);
    LOG('lista. Botón «ES» en el reproductor, o Alt+D.');
  });
})();
