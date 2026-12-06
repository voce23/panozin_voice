// La parte pura de la voz neuronal (voz/catalogo.mjs): cuándo acelerar una frase y cómo se arma el WAV.
const test = require('node:test'), assert = require('node:assert/strict');
const ruta = require('node:path').join(__dirname, '..', 'extension', 'voz', 'catalogo.mjs');
const cargar = () => import(require('node:url').pathToFileURL(ruta).href);

test('siguienteEscala: si cabe, no toca; si no cabe, acelera lo justo y nunca más de 1,85×', async () => {
  const { siguienteEscala, MAX_ACELERA } = await cargar();
  assert.equal(siguienteEscala({ escala: 1, base: 1, dur: 3, max: 3 }), null);
  assert.equal(siguienteEscala({ escala: 1, base: 1, dur: 3, max: 0 }), null);
  const e = siguienteEscala({ escala: 1, base: 1, dur: 4, max: 3 });
  assert.ok(e < 1 && Math.abs(e - 0.735) < 0.001, String(e));
  assert.equal(siguienteEscala({ escala: 1, base: 1, dur: 10, max: 2 }), 1 / MAX_ACELERA);
  assert.equal(siguienteEscala({ escala: 1 / MAX_ACELERA, base: 1, dur: 10, max: 2 }), null, 'ya está al máximo');
});

test('catálogo: cada voz tiene su ruta, su tamaño y su huella SHA-256', async () => {
  const { VOCES, POR_DEFECTO } = await cargar();
  assert.ok(VOCES[POR_DEFECTO]);
  for (const [k, v] of Object.entries(VOCES)) {
    assert.match(v.sha256, /^[0-9a-f]{64}$/, k); assert.ok(v.bytes > 1e7, k); assert.ok(v.ruta.endsWith(v.id + '.onnx'), k); assert.ok(v.licencia, k);
    assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'extension', 'voz', 'config', v.id + '.onnx.json')), 'falta la configuración de ' + k);
  }
});

test('aWav: cabecera WAV correcta, 16 bits y recorta lo que pasa de ±1', async () => {
  const { aWav } = await cargar();
  const b = Buffer.from(aWav(new Float32Array([0, 0.5, -0.5, 2, -2]), 22050));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WAVE');
  assert.equal(b.readUInt32LE(24), 22050); assert.equal(b.readUInt16LE(34), 16); assert.equal(b.readUInt32LE(40), 10);
  assert.equal(b.readInt16LE(44 + 3 * 2), 32767); assert.equal(b.readInt16LE(44 + 4 * 2), -32767);
});
