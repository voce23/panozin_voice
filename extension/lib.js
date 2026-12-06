// Funciones puras (sin navegador): leer los subtítulos de YouTube y prepararlos para doblar. Se prueban con `npm test`.
(function (raiz) {
  'use strict';
  const decodificar = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

  // quita [Música], (aplausos), ♪ y espacios de más
  function limpiar(t) {
    return decodificar(String(t)).replace(/\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪|♪/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // quita muletillas («uh», «oh», «eh», «um»…) y palabras repetidas seguidas («a a a» → «a»)
  const MULETILLA = /^(?:e+h+|a+h+|o+h+|u+h+|u+m+|e+m+|m+|h+m+|h+u+h+|o+h+ +o+h+)$/i;
  function sinTartamudeo(t) {
    let x = String(t).replace(/(^|[^\p{L}])(\p{L}+)(?:[\s,]+\2(?![\p{L}]))+/giu, '$1$2');
    x = x.split(/\s+/).filter((w) => !MULETILLA.test(w.replace(/[¡!¿?.,;:…"«»]/g, ''))).join(' ');
    x = x.replace(/\s+([,.!?…;:])/g, '$1').replace(/^[\s,.;:…]+/, '').replace(/,\s*,/g, ',').trim();
    return x;
  }
  const casiNada = (t) => t.replace(/[^\p{L}\p{N}]/gu, '').length < 3;

  // el formato json3 de YouTube → [{ start, end, text }] en segundos
  function leerJson3(datos) {
    const eventos = (datos && datos.events) || [];
    const out = [];
    for (const e of eventos) {
      if (!e.segs) continue;
      const texto = sinTartamudeo(limpiar(e.segs.map((s) => s.utf8 || '').join('')));
      if (!texto || casiNada(texto)) continue;
      const start = (e.tStartMs || 0) / 1000, dur = (e.dDurationMs || 0) / 1000;
      const prev = out[out.length - 1];
      if (prev && prev.text === texto && Math.abs(prev.start - start) < 0.5) continue;
      out.push({ start, end: start + (dur || 2.5), text: texto });
    }
    out.sort((a, b) => a.start - b.start);
    return out;
  }

  // formato XML: srv3 (<p t="ms" d="ms">) o el antiguo (<text start="s" dur="s">)
  function leerXml(xml) {
    const out = []; let m;
    const reP = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
    while ((m = reP.exec(xml))) {
      const t = /\bt="(\d+)"/.exec(m[1]), d = /\bd="(\d+)"/.exec(m[1]); if (!t) continue;
      const texto = sinTartamudeo(limpiar(m[2].replace(/<[^>]+>/g, ''))); if (!texto || casiNada(texto)) continue;
      const start = +t[1] / 1000; out.push({ start, end: start + (d ? +d[1] / 1000 : 2.5), text: texto });
    }
    if (!out.length) {
      const reT = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
      while ((m = reT.exec(xml))) {
        const st = /\bstart="([\d.]+)"/.exec(m[1]), du = /\bdur="([\d.]+)"/.exec(m[1]); if (!st) continue;
        const texto = sinTartamudeo(limpiar(m[2].replace(/<[^>]+>/g, ''))); if (!texto || casiNada(texto)) continue;
        out.push({ start: +st[1], end: +st[1] + (du ? +du[1] : 2.5), text: texto });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  // cualquier formato que entregue YouTube (json3 o XML) → frases
  function leerSubtitulos(texto) {
    const t = String(texto || '').trim(); if (!t) return [];
    if (t[0] === '{') { try { return leerJson3(JSON.parse(t)); } catch (_) { return []; } }
    if (t[0] === '<') return leerXml(t);
    return [];
  }

  // si el principio de `texto` repite el final de `antes` (subtítulos en cascada), lo quita: «el mundo de» + «mundo de GTA» → «GTA»
  function quitarSolape(antes, texto) {
    const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const a = String(antes).split(/\s+/).filter(Boolean), b = String(texto).split(/\s+/).filter(Boolean);
    for (let k = Math.min(8, a.length, b.length); k >= 1; k--) {
      let igual = true;
      for (let i = 0; i < k; i++) if (norm(a[a.length - k + i]) !== norm(b[i]) || !norm(b[i])) { igual = false; break; }
      if (igual && (k >= 2 || norm(b[0]).length > 2)) return b.slice(k).join(' ');
    }
    return String(texto);
  }

  // une trozos cortos hasta formar frases (los subtítulos automáticos no traen puntos)
  function unir(cues, { maxHueco = 0.6, maxLetras = 150, maxDur = 9 } = {}) {
    const out = []; let cur = null;
    for (let c of cues) {
      if (cur && c.start - cur.start < 4 && c.text.toLowerCase().startsWith(cur.text.toLowerCase())) { cur.text = c.text; cur.end = Math.max(cur.end, c.end); continue; }
      if (cur && c.start - cur.start < 4 && cur.text.toLowerCase().endsWith(c.text.toLowerCase())) { cur.end = Math.max(cur.end, c.end); continue; }
      if (cur && c.start - cur.end < 1.5) { const resto = quitarSolape(cur.text, c.text); if (!resto) { cur.end = Math.max(cur.end, c.end); continue; } if (resto !== c.text) c = { ...c, text: resto }; }
      if (cur && !/[.!?…»"”]$/.test(cur.text) && c.start - cur.end <= maxHueco && cur.text.length + 1 + c.text.length <= maxLetras && c.end - cur.start <= maxDur) {
        cur.text += ' ' + c.text; cur.end = Math.max(cur.end, c.end);
      } else { if (cur) out.push(cur); cur = { ...c }; }
    }
    if (cur) out.push(cur);
    return out.map((c) => ({ ...c, text: sinTartamudeo(c.text) })).filter((c) => !casiNada(c.text));
  }

  // rearma el texto en frases completas: reparte el tiempo de cada trozo entre sus palabras y corta en . ? ! …
  // (los subtítulos traducidos llegan en trozos de ~5 s que parten las frases a la mitad, y así suena entrecortado)
  function resegmentar(cues, { maxLetras = 170, pausa = 1.2 } = {}) {
    const pal = [];
    cues.forEach((c, i) => {
      const sig = cues[i + 1], fin = Math.max(c.start + 0.3, sig ? Math.min(Math.max(c.end, c.start + 0.3), sig.start) : c.end);
      const ws = c.text.split(/\s+/).filter(Boolean), total = ws.reduce((a, w) => a + w.length + 1, 0) || 1; let acc = 0;
      ws.forEach((w, k) => { const t = c.start + (acc / total) * (fin - c.start); acc += w.length + 1; pal.push({ w, t, hasta: c.start + (acc / total) * (fin - c.start), fin: k === ws.length - 1 ? fin : null }); });
    });
    const out = []; let cur = null;
    for (const p of pal) {
      if (cur && p.t - cur.ult > pausa) { out.push(cur); cur = null; }      // una pausa larga entre palabras corta la frase
      if (!cur) cur = { start: p.t, end: p.fin || p.hasta, text: p.w, ult: p.hasta };
      else { cur.text += ' ' + p.w; cur.ult = p.hasta; cur.end = p.fin || Math.max(cur.end, p.hasta); }
      if (/[.!?…]["»”)]?$/.test(p.w) || cur.text.length >= maxLetras) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out.map((c) => ({ start: c.start, end: c.end, text: c.text.replace(/\s+([,.!?…;:])/g, '$1').replace(/([¡¿])\s+/g, '$1').trim() })).filter((c) => !casiNada(c.text));
  }

  // Las frases muy cortas con poco hueco («No, es Michigan.», «Sobrevivió.») obligan a la voz a correr: se juntan con la
  // siguiente mientras el hueco sea menor de 2,2 s o lo que se dice no quepa (unas 18 letras por segundo más 0,3 s de
  // silencios), sin pasar de 170 letras.
  const segundosNaturales = (t) => 0.3 + t.length / 18;
  function juntarCortas(u, { minHueco = 2.2, holgura = 1.12, maxLetras = 170 } = {}) {
    const out = [];
    for (const c of u) {
      const g = out[out.length - 1];
      if (g) { const hueco = c.start - g.start;
        if ((hueco < minHueco || segundosNaturales(g.text) > hueco * holgura) && g.text.length + 1 + c.text.length <= maxLetras) { g.text += ' ' + c.text; g.end = Math.max(g.end, c.end); continue; } }
      out.push({ ...c });
    }
    return out;
  }

  // cuánto tiempo hay para decir cada frase: hasta que empieza la siguiente (entre 1 y 14 s)
  function preparar(cues) {
    // unir solo limpia repeticiones y cascadas (sin juntar trozos: así cada trozo conserva su tiempo); resegmentar arma las
    // frases y juntarCortas une las que no tendrían tiempo de decirse sin correr
    const u = juntarCortas(resegmentar(unir(cues, { maxHueco: -1 })));
    return u.map((c, i) => {
      const sig = u[i + 1];
      const libre = Math.min(14, Math.max(1, (sig ? sig.start : c.end + 4) - c.start));
      return { i, start: c.start, end: c.end, text: c.text, libre };
    });
  }

  // un archivo .srt (el de tus propios videos) → las mismas frases que `preparar`: { i, start, end, text, libre }
  function leerSrt(texto) {
    const out = [];
    for (const bloque of String(texto).replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/)) {
      const lineas = bloque.split('\n'), k = lineas.findIndex((l) => l.includes('-->'));
      if (k < 0) continue;
      const m = lineas[k].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
      if (!m) continue;
      const seg = (h, mi, s, ms) => +h * 3600 + +mi * 60 + +s + +ms / 1000;
      const text = decodificar(lineas.slice(k + 1).join(' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      if (!text || casiNada(text)) continue;
      out.push({ start: seg(m[1], m[2], m[3], m[4]), end: seg(m[5], m[6], m[7], m[8]), text });
    }
    out.sort((a, b) => a.start - b.start);
    return out.map((c, i) => ({ i, start: c.start, end: c.end, text: c.text, libre: Math.min(14, Math.max(1, (out[i + 1] ? out[i + 1].start : c.end + 4) - c.start)) }));
  }

  const CARACTERES_POR_SEGUNDO = 14;
  const estimarSegundos = (texto) => texto.length / CARACTERES_POR_SEGUNDO;

  // índice de la primera frase que empieza en t o después (búsqueda binaria)
  function primerIndice(cues, t) {
    let a = 0, b = cues.length;
    while (a < b) { const m = (a + b) >> 1; if (cues[m].start < t) a = m + 1; else b = m; }
    return a;
  }

  // qué pista de subtítulos usar y si hay que pedirle a YouTube que la traduzca
  function elegirPista(pistas, destino) {
    const idioma = (p) => String(p.languageCode || '').split('-')[0].toLowerCase();
    const manual = (p) => p.kind !== 'asr';
    // en español, primero la de Latinoamérica (es-419: la que sube el creador con su traducción), luego cualquier otra en español
    const exacta = destino === 'es' ? pistas.find((x) => String(x.languageCode || '').toLowerCase() === 'es-419' && manual(x)) : null;
    let p = exacta || pistas.find((x) => idioma(x) === destino && manual(x)) || pistas.find((x) => idioma(x) === destino);
    if (p) return { pista: p, traducir: false };
    p = pistas.find((x) => idioma(x) === 'en' && manual(x)) || pistas.find(manual) || pistas.find((x) => idioma(x) === 'en') || pistas[0];
    return p ? { pista: p, traducir: true } : null;
  }

  function urlSubtitulos(base, destino) {
    const u = new URL(base, 'https://www.youtube.com');
    u.searchParams.set('fmt', 'json3');
    if (destino) u.searchParams.set('tlang', destino); else u.searchParams.delete('tlang');
    return u.href;
  }

  // saca el objeto { ... } que empieza en `desde` (respeta comillas y llaves anidadas)
  function extraerObjeto(texto, desde) {
    let i = texto.indexOf('{', desde); if (i < 0) return null;
    let prof = 0, enCad = false, esc = false; const ini = i;
    for (; i < texto.length; i++) {
      const ch = texto[i];
      if (enCad) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') enCad = false; continue; }
      if (ch === '"') enCad = true; else if (ch === '{') prof++; else if (ch === '}') { prof--; if (prof === 0) return texto.slice(ini, i + 1); }
    }
    return null;
  }

  // las pistas de subtítulos dentro de la respuesta del reproductor
  const pistasDe = (resp) => (((resp || {}).captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks || [];

  // ───────── pronunciación: cómo decir en español nombres en inglés y siglas (solo para la voz; el texto no cambia)
  const PRONUNCIA = {
    'michigan': 'Míchigan', 'wisconsin': 'Uiscónsin', 'keweenaw': 'Kiuinó', 'massachusetts': 'Masachúsets', 'connecticut': 'Conétikat', 'delaware': 'Délauer', 'rhode island': 'Ród Áilan', 'missouri': 'Misúri', 'pocketknife': 'navaja',
    'manhattan': 'Manjátan', 'brooklyn': 'Brúklin', 'new york': 'Niu York', 'new jersey': 'Niu Yérsi', 'hollywood': 'Jólibud',
    'washington': 'Guáshinton', 'houston': 'Jiúston', 'seattle': 'Siátel', 'phoenix': 'Fínix', 'hawaii': 'Jawái', 'utah': 'Iúta', 'ohio': 'Ojáio',
    'las vegas': 'Las Végas', 'san francisco': 'San Francisco', 'silicon valley': 'Sílicon Váli', 'times square': 'Táims Skuer',
    'central park': 'Séntral Park', 'vice city': 'Vais Síti', 'rockstar': 'Rókstar', 'leonida': 'Leonída',
    'youtube': 'Yutub', 'youtuber': 'Yutúber', 'google': 'Gúgol', 'facebook': 'Féisbuk', 'instagram': 'Ínstagram', 'twitter': 'Tuíter',
    'tiktok': 'Tíktok', 'netflix': 'Nétflix', 'spotify': 'Spótifai', 'microsoft': 'Máicrosoft', 'iphone': 'Áifon', 'apple': 'Ápel',
    'playstation': 'Pléisteishon', 'xbox': 'Équis box', 'minecraft': 'Máincraft', 'fortnite': 'Fórtnait', 'roblox': 'Róblox',
    'disney': 'Dísni', 'disneyland': 'Dísnilan', 'walmart': 'Guólmart', 'starbucks': 'Stárbaks', 'halloween': 'Jálouin',
    'batman': 'Bátman', 'superman': 'Súperman', 'spiderman': 'Spáiderman', 'harry potter': 'Jari Póter', 'michael': 'Máikol', 'jackson': 'Yákson',
    'shorts': 'Shorts', 'online': 'Onláin', 'gamer': 'Guéimer', 'streamer': 'Strímer', 'like': 'láik', 'okay': 'oquéi', 'ok': 'oquéi',
  };
  const LETRAS = { A: 'a', B: 'be', C: 'ce', D: 'de', E: 'e', F: 'efe', G: 'ge', H: 'hache', I: 'i', J: 'jota', K: 'ka', L: 'ele', M: 'eme', N: 'ene', O: 'o', P: 'pe', Q: 'cu', R: 'erre', S: 'ese', T: 'te', U: 'u', V: 've', W: 'doble ve', X: 'equis', Y: 'ye', Z: 'zeta' };
  const SIGLAS_PALABRA = new Set(['NASA', 'FIFA', 'UNESCO', 'ONU', 'OTAN', 'OVNI', 'SIDA', 'COVID', 'UNICEF', 'OPEP', 'MERCOSUR', 'IKEA', 'LEGO']);
  const escapa = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const RE_PRONUNCIA = new RegExp('(^|[^\\p{L}])(' + Object.keys(PRONUNCIA).sort((a, b) => b.length - a.length).map(escapa).join('|') + ')(?=$|[^\\p{L}])', 'giu');
  function pronunciar(texto) {
    // la traducción automática de YouTube dice «Suscribir.» donde va «Suscríbete»: se corrige al empezar una frase
    texto = String(texto).replace(/(^|[.!?¡¿]\s*)Suscribir(se)?(?=\s*[.:!]|\s*$)/g, '$1Suscríbete');
    let t = String(texto).replace(/\bEE\.?\s?UU\.?/g, 'Estados Unidos').replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (n) => n.replace(/\./g, '')).replace(/(\d+)\s*(?:½|1\/2)/g, '$1 y medio').replace(/½|\b1\/2\b/g, 'medio').replace(RE_PRONUNCIA, (_, antes, pal) => antes + PRONUNCIA[pal.toLowerCase()]);
    // siglas en mayúsculas (2 a 5 letras): letra por letra, salvo las que se leen como palabra
    t = t.replace(/(^|[^\p{L}])([A-Z]{2,5})(?=$|[^\p{L}])/gu, (m, antes, sig) => antes + (SIGLAS_PALABRA.has(sig) ? sig.charAt(0) + sig.slice(1).toLowerCase() : sig.split('').map((l) => LETRAS[l]).join(' ')));
    return t;
  }

  // La voz debe durar menos que el hueco de su frase. Con 1,08 (un margen «para que no suene apurada») cada frase se pasaba un poco, el retraso se
  // acumulaba (en un video real: 8 s a los 40 frases) y se saltaban frases. Con 0,95 la voz queda al ~94 % del hueco y el retraso no se acumula.
  const HUECO_VOZ = 0.95;
  const API = { HUECO_VOZ, juntarCortas, resegmentar, pronunciar, sinTartamudeo, quitarSolape, limpiar, leerJson3, leerXml, leerSubtitulos, unir, preparar, leerSrt, estimarSegundos, primerIndice, elegirPista, urlSubtitulos, extraerObjeto, pistasDe, CARACTERES_POR_SEGUNDO };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.DobLib = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
