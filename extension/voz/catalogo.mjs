// Las voces neuronales (Piper, formato ONNX) que se pueden descargar. Cada una se baja una sola vez de Hugging Face y se comprueba su huella SHA-256.
export const BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
export const VOCES = {
  'n-hombre': { id: 'es_MX-ald-medium', ruta: 'es/es_MX/ald/medium/es_MX-ald-medium.onnx', nombre: 'Hombre · México', licencia: 'Unlicense', bytes: 63221984, sha256: '6ca4b9bc22b3fa19792c212822186fa0f34cb73c1bdced6be83e4038aa946e10' },
  'n-mujer': { id: 'es_MX-claude-high', ruta: 'es/es_MX/claude/high/es_MX-claude-high.onnx', nombre: 'Mujer · México', licencia: 'Apache-2.0', bytes: 63122309, sha256: '3ef40a71ea63852cd8ab7e6fa7d2ecdcfa67a0b47c9c48e3f10e02ee02083ea0' },
  'n-hombre-es': { id: 'es_ES-davefx-medium', ruta: 'es/es_ES/davefx/medium/es_ES-davefx-medium.onnx', nombre: 'Hombre · España', licencia: 'CC0', bytes: 63221984, sha256: 'd2c9224e122321aac3c33343957fff4d0f465226cb74c66b0f520ca3f8c0dd07' },
};
export const POR_DEFECTO = 'n-hombre';
export const MAX_ACELERA = 1.85;

// Si el audio dura más que el hueco (max), devuelve la escala de duración para volver a fabricarlo; si ya cabe, null.
// «escala» es la length_scale de Piper (más alta = más lento). Se acelera como mucho MAX_ACELERA veces respecto a la base.
export function siguienteEscala({ escala, base, dur, max }) {
  if (!max || dur <= max * 1.02) return null;
  const minimo = base / MAX_ACELERA;
  if (escala <= minimo + 1e-6) return null;
  return Math.max(minimo, escala * (max / dur) * 0.98);
}

// WAV de 16 bits y un canal a partir de muestras decimales (-1…1).
export function aWav(pcm, sr) {
  const n = pcm.length, d = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); txt(36, 'data'); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), true);
  return d.buffer;
}
