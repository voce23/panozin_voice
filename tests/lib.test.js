const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../extension/lib.js');

test('limpiar quita [Música], (aplausos), ♪ y entidades', () => {
  assert.equal(L.limpiar('[Music] Hello &amp; welcome (applause) ♪ la la ♪ friends'), 'Hello & welcome friends');
  assert.equal(L.limpiar('it&#39;s   fine'), "it's fine");
  assert.equal(L.limpiar('[Música]'), '');
});

test('leerJson3 convierte eventos en frases con segundos y salta vacíos y repetidos', () => {
  const d = { events: [
    { tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: 'Hola' }, { utf8: ' a todos' }] },
    { tStartMs: 1500, dDurationMs: 500, segs: [{ utf8: '\n' }] },
    { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: 'Esto es un mapa.' }] },
    { tStartMs: 2100, dDurationMs: 2000, segs: [{ utf8: 'Esto es un mapa.' }] },
    { tStartMs: 5000 },
  ] };
  const c = L.leerJson3(d);
  assert.deepEqual(c.map((x) => x.text), ['Hola a todos', 'Esto es un mapa.']);
  assert.equal(c[0].start, 0); assert.equal(c[0].end, 1.5); assert.equal(c[1].start, 2);
});

test('unir junta trozos sin punto y corta en el punto', () => {
  const c = [ { start: 0, end: 1, text: 'the whole map' }, { start: 1.1, end: 2, text: 'is about the size' }, { start: 2.1, end: 3, text: 'of Miami.' }, { start: 3.2, end: 4, text: 'Next sentence' } ];
  const u = L.unir(c);
  assert.equal(u.length, 2);
  assert.equal(u[0].text, 'the whole map is about the size of Miami.');
  assert.equal(u[0].end, 3);
});

test('unir no junta si hay un hueco largo o si pasa de 150 letras', () => {
  assert.equal(L.unir([{ start: 0, end: 1, text: 'uno' }, { start: 5, end: 6, text: 'dos' }]).length, 2);
  assert.equal(L.unir([{ start: 0, end: 1, text: 'uno '.repeat(25).trim() }, { start: 1.1, end: 2, text: 'dos '.repeat(25).trim() }]).length, 2);
});

test('preparar calcula el tiempo libre de cada frase', () => {
  const p = L.preparar([{ start: 0, end: 2, text: 'Una frase.' }, { start: 3, end: 5, text: 'Otra frase.' }]);
  assert.equal(p[0].libre, 3); assert.equal(p[1].libre, 6); assert.equal(p[1].i, 1);
  const largo = L.preparar([{ start: 0, end: 1, text: 'Fin.' }, { start: 100, end: 101, text: 'Lejos.' }]);
  assert.equal(largo[0].libre, 14);
});

test('primerIndice encuentra la frase que sigue después de un salto', () => {
  const c = [0, 5, 10, 15].map((s) => ({ start: s }));
  assert.equal(L.primerIndice(c, -1), 0); assert.equal(L.primerIndice(c, 5), 1); assert.equal(L.primerIndice(c, 5.1), 2); assert.equal(L.primerIndice(c, 99), 4);
});

test('elegirPista: manual en inglés primero, luego automática, y no traduce si ya está en español', () => {
  const asrEn = { languageCode: 'en', kind: 'asr' }, manEn = { languageCode: 'en' }, manEs = { languageCode: 'es' }, asrEs = { languageCode: 'es', kind: 'asr' };
  assert.deepEqual(L.elegirPista([asrEn, manEn], 'es'), { pista: manEn, traducir: true });
  assert.deepEqual(L.elegirPista([asrEn], 'es'), { pista: asrEn, traducir: true });
  assert.deepEqual(L.elegirPista([asrEn, manEs], 'es'), { pista: manEs, traducir: false });
  assert.deepEqual(L.elegirPista([asrEs], 'es'), { pista: asrEs, traducir: false });
  assert.deepEqual(L.elegirPista([{ languageCode: 'fr' }], 'es'), { pista: { languageCode: 'fr' }, traducir: true });
  assert.equal(L.elegirPista([], 'es'), null);
});

test('urlSubtitulos pone json3 y la traducción, y conserva el resto de parámetros', () => {
  const u = new URL(L.urlSubtitulos('/api/timedtext?v=abc&lang=en&kind=asr&pot=XYZ&fmt=srv3', 'es'));
  assert.equal(u.searchParams.get('fmt'), 'json3'); assert.equal(u.searchParams.get('tlang'), 'es'); assert.equal(u.searchParams.get('pot'), 'XYZ'); assert.equal(u.searchParams.get('lang'), 'en');
  const v = new URL(L.urlSubtitulos('https://www.youtube.com/api/timedtext?v=abc&tlang=fr', null));
  assert.equal(v.searchParams.get('tlang'), null);
});

test('extraerObjeto saca el JSON aunque tenga llaves dentro de textos', () => {
  const html = 'var x=1; ytInitialPlayerResponse = {"a":{"b":"}{ \\" llave"},"c":[1,2,{"d":3}]}; var y=2;';
  const j = L.extraerObjeto(html, html.indexOf('ytInitialPlayerResponse = ') + 26);
  assert.deepEqual(JSON.parse(j), { a: { b: '}{ " llave' }, c: [1, 2, { d: 3 }] });
  assert.equal(L.extraerObjeto('sin llaves', 0), null);
});

test('pistasDe lee las pistas o devuelve vacío', () => {
  assert.deepEqual(L.pistasDe({ captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: 'en' }] } } }), [{ languageCode: 'en' }]);
  assert.deepEqual(L.pistasDe({}), []); assert.deepEqual(L.pistasDe(null), []);
});

test('estimarSegundos: unas 14 letras por segundo', () => {
  assert.equal(L.estimarSegundos('a'.repeat(28)), 2);
});

test('leerSubtitulos entiende json3, srv3 (XML) y el formato antiguo', () => {
  assert.deepEqual(L.leerSubtitulos('{"events":[{"tStartMs":1000,"dDurationMs":500,"segs":[{"utf8":"Hola"}]}]}').map((c) => [c.start, c.text]), [[1, 'Hola']]);
  const srv3 = '<?xml version="1.0"?><timedtext format="3"><body><p t="1500" d="2000">Este <s t="0">mapa</s> &amp; más</p><p t="4000" d="1000">[Música]</p></body></timedtext>';
  assert.deepEqual(L.leerSubtitulos(srv3).map((c) => [c.start, c.end, c.text]), [[1.5, 3.5, 'Este mapa & más']]);
  assert.deepEqual(L.leerSubtitulos('<transcript><text start="2.5" dur="1.5">it&#39;s here</text></transcript>').map((c) => [c.start, c.end, c.text]), [[2.5, 4, "it's here"]]);
  assert.deepEqual(L.leerSubtitulos(''), []); assert.deepEqual(L.leerSubtitulos('basura'), []);
});

test('pronunciar: nombres en inglés como suenan en español, y siglas letra por letra', () => {
  assert.equal(L.pronunciar('El mapa son dos Manhattan.'), 'El mapa son dos Manjátan.');
  assert.equal(L.pronunciar('¿Manhattan? ¡Más grande que manhattan!'), '¿Manjátan? ¡Más grande que Manjátan!');
  assert.equal(L.pronunciar('GTA 6 sale en Vice City, Central Park y New York'), 'ge te a 6 sale en Vais Síti, Séntral Park y Niu York');
  assert.equal(L.pronunciar('La NASA y la ONU'), 'La Nasa y la Onu');
  assert.equal(L.pronunciar('Míralo en YouTube'), 'Míralo en Yutub');
  assert.equal(L.pronunciar('Manhattanense y Tiktokero'), 'Manhattanense y Tiktokero', 'no debe tocar partes de otras palabras');
  assert.equal(L.pronunciar('Un mapa normal.'), 'Un mapa normal.');
});

test('sinTartamudeo quita muletillas y palabras repetidas', () => {
  assert.equal(L.sinTartamudeo('oh oh a a a este mapa'), 'a este mapa');
  assert.equal(L.sinTartamudeo('Uh, um, the the map is is huge'), 'the map is huge');
  assert.equal(L.sinTartamudeo('Eh, ¿qué es esto?'), '¿qué es esto?');
  assert.equal(L.sinTartamudeo('Oh, Ohio es grande'), 'Ohio es grande', 'no debe tocar palabras que empiezan igual');
  assert.equal(L.sinTartamudeo('la la tierra'), 'la tierra');
});

test('leer subtítulos automáticos: descarta muletillas sueltas y líneas que se repiten al aparecer', () => {
  const d = { events: [
    { tStartMs: 0, dDurationMs: 800, segs: [{ utf8: 'oh oh' }] },
    { tStartMs: 1000, dDurationMs: 800, segs: [{ utf8: 'a a a' }] },
    { tStartMs: 2000, dDurationMs: 800, segs: [{ utf8: 'Hola a' }] },
    { tStartMs: 2400, dDurationMs: 1500, segs: [{ utf8: 'Hola a todos.' }] },
  ] };
  assert.deepEqual(L.preparar(L.leerJson3(d)).map((c) => c.text), ['Hola a todos.']);
});

test('quitarSolape: subtítulos en cascada no repiten el final del anterior', () => {
  assert.equal(L.quitarSolape('todo el mundo de', 'mundo de GTA 6 es enorme'), 'GTA 6 es enorme');
  assert.equal(L.quitarSolape('el mapa', 'el mapa'), '');
  assert.equal(L.quitarSolape('vamos a', 'a Miami'), 'a Miami', 'una palabra corta sola no cuenta como solape');
  assert.equal(L.quitarSolape('hola', 'adiós'), 'adiós');
  const u = L.unir([{ start: 0, end: 1.5, text: 'Todo el mundo de' }, { start: 1.2, end: 3, text: 'mundo de GTA 6 cabe en Miami.' }]);
  assert.deepEqual(u.map((c) => c.text), ['Todo el mundo de GTA 6 cabe en Miami.']);
});

test('resegmentar: los trozos del Short de GTA 6 (diagnóstico real) quedan en frases completas y a tiempo', () => {
  const trozos = [
    [0.1, 3.0, 'El mundo entero de GTA 6 tiene aproximadamente el tamaño de'], [3.0, 7.4, 'una ciudad real: Miami. GTA 6 es un'],
    [7.4, 12.5, 'videojuego gigantesco en el que conduces, corres y exploras una Florida ficticia. Toda esa tierra'],
    [12.5, 17.7, 'es el mapa. Rockstar nunca reveló su tamaño, por lo que los fans calcularon entre 33'], [17.7, 21.4, 'y 68 millas cuadradas. Manhattan,'],
  ].map(([start, end, text]) => ({ start, end, text }));
  const f = L.resegmentar(L.unir(trozos, { maxHueco: -1 }));
  assert.deepEqual(f.map((x) => x.text), [
    'El mundo entero de GTA 6 tiene aproximadamente el tamaño de una ciudad real: Miami.',
    'GTA 6 es un videojuego gigantesco en el que conduces, corres y exploras una Florida ficticia.',
    'Toda esa tierra es el mapa.',
    'Rockstar nunca reveló su tamaño, por lo que los fans calcularon entre 33 y 68 millas cuadradas.',
    'Manhattan,',
  ]);
  assert.ok(Math.abs(f[1].start - 5.9) < 0.4, 'la 2.ª frase debe empezar hacia 5,9 s (en el video, 5,6): ' + f[1].start);
  const p = L.preparar(trozos);
  assert.ok(p[0].libre > 5 && p[1].libre > 5, 'cada frase completa tiene más tiempo');
  assert.ok(p.some((x) => x.text.startsWith('Toda esa tierra es el mapa. Rockstar')), 'la frase corta se junta con la siguiente');
});

test('resegmentar corta en una pausa larga aunque no haya punto, y arregla «¡ Hola»', () => {
  const f = L.resegmentar([{ start: 0, end: 1, text: 'sin punto aquí' }, { start: 5, end: 6, text: '¡ Hola amigos!' }]);
  assert.deepEqual(f.map((x) => x.text), ['sin punto aquí', '¡Hola amigos!']);
});

test('pronunciar: 1½ y 1 1/2 se dicen «uno y medio»', () => {
  assert.equal(L.pronunciar('son 1½ a 2'), 'son 1 y medio a 2');
  assert.equal(L.pronunciar('son 1 1/2 a 2'), 'son 1 y medio a 2');
});

test('leerSrt lee un .srt con su tiempo libre, sin etiquetas ni bloques vacíos', () => {
  const srt = '﻿1\r\n00:00:00,000 --> 00:00:04,460\r\n¿Es eso un sombrero? <i>¡No, es Texas!</i>\r\n\r\n2\r\n00:00:04,480 --> 00:00:07,740\r\n¡Y es más grande!\r\n\r\n3\r\n00:00:07,760 --> 00:00:09,000\r\n…\r\n\r\n4\r\n00:01:02,500 --> 00:01:05,000\r\nFin.\r\n';
  const c = L.leerSrt(srt);
  assert.deepEqual(c.map((x) => x.text), ['¿Es eso un sombrero? ¡No, es Texas!', '¡Y es más grande!', 'Fin.']);
  assert.deepEqual(c.map((x) => x.i), [0, 1, 2]);
  assert.equal(c[1].start, 4.48); assert.equal(c[2].start, 62.5);
  assert.equal(c[0].libre, 4.48, 'libre = hasta que empieza la siguiente'); assert.equal(c[1].libre, 14, 'máximo 14 s');
  assert.equal(c[2].libre, 6.5, 'la última: su duración + 4 s');
});

test('pronunciar: EE. UU. y los miles con punto se dicen bien', () => {
  assert.equal(L.pronunciar('estado de EE. UU.: más de 268.000 millas'), 'estado de Estados Unidos: más de 268000 millas');
  assert.equal(L.pronunciar('en EE.UU. hay 1.234.567 casos y 3,5 millones'), 'en Estados Unidos hay 1234567 casos y 3,5 millones');
});

test('pronunciar: nombres de estados de EE. UU. del Short de Michigan', () => {
  assert.equal(L.pronunciar('Michigan y Wisconsin'), 'Míchigan y Uiscónsin');
  assert.equal(L.pronunciar('la península de Keweenaw'), 'la península de Kiuinó');
  assert.equal(L.pronunciar('Massachusetts, Connecticut, Delaware y Rhode Island'), 'Masachúsets, Conétikat, Délauer y Ród Áilan');
});

test('juntarCortas: con las frases del Short de Michigan (diagnóstico real), ninguna obliga a la voz a correr más de ×1,2', () => {
  const D = [[0.1, '¿Eso que se ve en el mapa es un guante gigante?'], [2.8, 'No, es Michigan.'], [3.8, 'Pero mira hacia el norte.'], [5.2, '¿Por qué la parte que toca Wisconsin pertenece a Michigan?'], [8.7, 'La culpa es de la guerra de Toledo.'], [10.8, 'Ohio y Michigan enviaron milicias a la frontera por una zona de apenas 468 millas cuadradas.'], [15.8, 'La única sangre derramada fue la de un agente apuñalado con una navaja.'], [20.2, 'Sobrevivió.'], [21.0, 'Entonces el Congreso ofreció un acuerdo.'], [23.1, 'Abandonen Toledo.'], [24.0, 'Obtener la condición de estado y la mayor parte de la península superior.'], [27.4, 'Michigan dijo que no.'], [28.4, 'Luego cambió de opinión.'], [29.8, 'Al principio, Michigan no estaba muy entusiasmado.'], [32.7, 'Luego llegó el cobre.']];
  const cues = D.map(([s, t], i) => ({ start: s, end: D[i + 1] ? D[i + 1][0] : s + 4, text: t }));
  const u = L.juntarCortas(cues);
  assert.ok(u.length < cues.length);
  assert.equal(u[1].text, 'No, es Michigan. Pero mira hacia el norte.');
  assert.ok(u.some((c) => c.text === 'Sobrevivió. Entonces el Congreso ofreció un acuerdo.'));
  u.forEach((c, i) => { if (!u[i + 1]) return; const hueco = u[i + 1].start - c.start, nat = 0.3 + c.text.length / 18; assert.ok(nat / hueco <= 1.2, c.text + ' → ×' + (nat / hueco).toFixed(2)); });
});

test('elegirPista: si hay dos pistas en español, usa la de Latinoamérica (es-419, la del creador)', () => {
  const esUS = { languageCode: 'es-US', kind: '' }, es419 = { languageCode: 'es-419', kind: '' }, en = { languageCode: 'en', kind: '' };
  assert.deepEqual(L.elegirPista([en, esUS, es419], 'es'), { pista: es419, traducir: false });
  assert.deepEqual(L.elegirPista([en, esUS], 'es'), { pista: esUS, traducir: false });
});

test('pronunciar: «Suscribir.» de la traducción automática se dice «Suscríbete»', () => {
  assert.equal(L.pronunciar('Suscribir.'), 'Suscríbete.');
  assert.equal(L.pronunciar('Cuéntame en los comentarios. Suscribir.'), 'Cuéntame en los comentarios. Suscríbete.');
  assert.equal(L.pronunciar('Suscribir: cada mapa esconde una historia.'), 'Suscríbete: cada mapa esconde una historia.');
  assert.equal(L.pronunciar('Es fácil suscribir a alguien.'), 'Es fácil suscribir a alguien.', 'no toca el verbo en medio de una frase');
});

test('HUECO_VOZ: la voz debe durar menos que su hueco (con más de 1 el retraso se acumula y se saltan frases)', () => {
  assert.ok(L.HUECO_VOZ > 0.8 && L.HUECO_VOZ <= 0.97, String(L.HUECO_VOZ));
});
