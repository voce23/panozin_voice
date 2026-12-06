// Comprueba que los archivos de terceros de extension/voz/ son idénticos a los de los paquetes npm originales (versiones fijas).
// Uso: node scripts/verificar-terceros.mjs   (necesita internet y npm; trabaja en una carpeta temporal)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAQUETES = ['onnxruntime-web@1.31.1', '@diffusionstudio/piper-wasm@1.0.0', '@diffusionstudio/vits-web@1.0.3'];
// archivo en extension/voz/  →  archivo dentro de node_modules
const ARCHIVOS = {
  'ort.wasm.min.mjs': 'onnxruntime-web/dist/ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs': 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm': 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
  'piper_phonemize.wasm': '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm',
  'piper_phonemize.data': '@diffusionstudio/piper-wasm/build/piper_phonemize.data',
  'piper-phonemize.mjs': '@diffusionstudio/vits-web/dist/piper-DeOu3H9E.js',
};
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const tmp = mkdtempSync(join(tmpdir(), 'terceros-'));
let mal = 0;
try {
  execFileSync('npm', ['init', '-y'], { cwd: tmp, stdio: 'ignore' });
  execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', ...PAQUETES], { cwd: tmp, stdio: 'inherit' });
  for (const [aqui, original] of Object.entries(ARCHIVOS)) {
    const a = sha(join(RAIZ, 'extension', 'voz', aqui)), b = sha(join(tmp, 'node_modules', original));
    console.log((a === b ? '✔ ' : '✗ ') + aqui.padEnd(30) + a.slice(0, 16) + (a === b ? '' : '  ≠  ' + b.slice(0, 16)));
    if (a !== b) mal++;
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
console.log(mal ? '\n' + mal + ' archivo(s) distinto(s) del original.' : '\nTodos los archivos de terceros son idénticos a los originales de npm.');
process.exit(mal ? 1 : 0);
