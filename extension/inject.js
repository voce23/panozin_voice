// Corre DENTRO de la página de YouTube (mundo «MAIN»): copia los subtítulos que baja el reproductor, entrega las pistas
// del video y, si se lo piden, le dice al reproductor que encienda los subtítulos traducidos.
(() => {
  'use strict';
  if (window.__doblajeInject) return; window.__doblajeInject = true;
  const SRC = 'doblaje-yt';
  const avisa = (m) => window.postMessage({ src: SRC, dir: 'main->content', ...m }, '*');
  const esTT = (u) => /\/api\/timedtext/.test(u);
  const abs = (u) => { try { return new URL(String(u), location.href).href; } catch (_) { return ''; } };
  const vistas = new Set();
  const entrega = (url, texto) => { if (!texto) return; const k = url + '#' + texto.length; if (vistas.has(k)) return; vistas.add(k); avisa({ type: 'timedtext', url, texto }); };

  // 1) copia lo que baja el reproductor (las peticiones llevan las claves que YouTube exige)
  const f = window.fetch;
  window.fetch = function (...a) {
    const p = f.apply(this, a);
    try { const u = abs(a[0] && a[0].url ? a[0].url : a[0]); if (esTT(u)) p.then((r) => r.clone().text()).then((t) => entrega(u, t)).catch(() => {}); } catch (_) {}
    return p;
  };
  const o = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...r) {
    try {
      const url = abs(u);
      if (esTT(url)) this.addEventListener('load', () => {
        try { let t = ''; const rt = this.responseType; if (!rt || rt === 'text') t = this.responseText; else if (rt === 'json') t = JSON.stringify(this.response); else if (rt === 'arraybuffer') t = new TextDecoder().decode(this.response); entrega(url, t); } catch (_) {}
      });
    } catch (_) {}
    return o.call(this, m, u, ...r);
  };

  // 2) los reproductores de la página (en Shorts hay varios) y el del video pedido
  function jugadores() {
    const l = [];
    for (const id of ['movie_player', 'shorts-player']) { const el = document.getElementById(id); if (el) l.push(el); }
    for (const el of document.querySelectorAll('.html5-video-player')) if (!l.includes(el)) l.push(el);
    return l.filter((el) => typeof el.getPlayerResponse === 'function' || typeof el.setOption === 'function');
  }
  const idDe = (p) => {
    try { const d = p.getVideoData && p.getVideoData(); if (d && d.video_id) return d.video_id; } catch (_) {}
    try { const r = p.getPlayerResponse && p.getPlayerResponse(); return r && r.videoDetails && r.videoDetails.videoId; } catch (_) { return null; }
  };
  const jugadorDe = (videoId) => jugadores().find((p) => idDe(p) === videoId) || null;
  function respuestaDe(videoId) {
    const p = jugadorDe(videoId);
    try { const r = p && p.getPlayerResponse && p.getPlayerResponse(); if (r && r.videoDetails && r.videoDetails.videoId === videoId) return r; } catch (_) {}
    const w = window.ytInitialPlayerResponse; return w && w.videoDetails && w.videoDetails.videoId === videoId ? w : null;
  }
  const pistasDe = (r) => (((r || {}).captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks || [];
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  // 3) le pide al reproductor que encienda los subtítulos (traducidos al destino, si se puede)
  async function encenderSubs(videoId, destino) {
    const p = jugadorDe(videoId);
    if (!p || typeof p.setOption !== 'function') return { ok: false, motivo: 'no encuentro el reproductor de este video' };
    try { p.loadModule && p.loadModule('captions'); } catch (_) {}
    let lista = [];
    for (let i = 0; i < 10 && !lista.length; i++) { try { lista = p.getOption('captions', 'tracklist', { includeAsr: true }) || []; } catch (_) {} if (!lista.length) await espera(300); }
    if (!lista.length) {
      const pt = pistasDe(respuestaDe(videoId));
      if (!pt.length) return { ok: false, motivo: 'el video no tiene subtítulos en YouTube' };
      lista = pt.map((t) => ({ languageCode: t.languageCode, kind: t.kind || '', vss_id: t.vssId }));
    }
    const base = (c) => String(c || '').split('-')[0];
    const ya = lista.find((t) => base(t.languageCode) === destino);
    const en = ya || lista.find((t) => base(t.languageCode) === 'en' && t.kind !== 'asr') || lista.find((t) => base(t.languageCode) === 'en') || lista[0];
    const pista = ya ? en : { ...en, translationLanguage: { languageCode: destino, languageName: 'Español' } };
    try { p.setOption('captions', 'track', pista); }
    catch (_) { try { p.setOption('captions', 'track', en); } catch (e2) { return { ok: false, motivo: 'el reproductor no aceptó encender los subtítulos' }; } }
    return { ok: true, pista: en.languageCode + (en.kind ? '/' + en.kind : ''), traducida: !ya };
  }

  window.addEventListener('message', async (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.src !== SRC || d.dir !== 'content->main') return;
    if (d.type === 'pistas') {
      let pistas = [];
      try { pistas = pistasDe(respuestaDe(d.videoId)).map((t) => ({ baseUrl: t.baseUrl, languageCode: t.languageCode, kind: t.kind || '', name: (t.name && (t.name.simpleText || (t.name.runs && t.name.runs[0].text))) || '' })); } catch (_) {}
      avisa({ type: 'pistas', id: d.id, pistas });
    } else if (d.type === 'subs') {
      let r; try { r = await encenderSubs(d.videoId, d.destino); } catch (err) { r = { ok: false, motivo: 'error del reproductor: ' + (err && err.message) }; }
      avisa({ type: 'subs', id: d.id, ...r });
    } else if (d.type === 'subsOff') {
      try { const p = jugadorDe(d.videoId); p && p.unloadModule && p.unloadModule('captions'); } catch (_) {}
    }
  });
})();
