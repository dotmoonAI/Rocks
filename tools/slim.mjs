// Makes models.js light: node tools/slim.mjs (needs: npm i meshoptimizer). Everything is one flat color, so only the outlines have to stay exact.
// Run it once, right after tools/models.py. LIMIT is how far an outline may move, compared to the size of the thing.
import fs from 'node:fs'; import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready;
const file = new URL('../models.js', import.meta.url), LIMIT = +(process.argv[2] || .0012); globalThis.window = {}; const text = fs.readFileSync(file, 'utf8'); (0, eval)(text); const M = window.MODELS, head = text.slice(0, text.indexOf('window.MODELS'));
const raw = s => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'); let before = 0, after = 0;
for (const k in M) for (const q of M[k]) {
  const v = new Int16Array(raw(q.v)), i = new Uint16Array(raw(q.i)), seen = new Map(), pos = [], idx = []; before += i.length / 3;   // the same corner is often in there many times
  for (const n of i) { const key = v[n * 3] + ',' + v[n * 3 + 1] + ',' + v[n * 3 + 2]; if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(v[n * 3] / 32767, v[n * 3 + 1] / 32767, v[n * 3 + 2] / 32767); } idx.push(seen.get(key)); }
  const P = new Float32Array(pos), [out] = S.simplify(new Uint32Array(idx), P, 3, 0, LIMIT / S.getScale(P, 3)), use = new Map(), V = [], I = []; for (const n of out) { if (!use.has(n)) { use.set(n, V.length / 3); V.push(...[0, 1, 2].map(d => Math.round(P[n * 3 + d] * 32767))); } I.push(use.get(n)); }
  q.v = b64(new Int16Array(V)); q.i = b64(new Uint16Array(I)); after += I.length / 3;
}
fs.writeFileSync(file, head + 'window.MODELS = ' + JSON.stringify(M) + ';\n'); console.log('triangles', before, '->', after, ' file', fs.statSync(file).size >> 10, 'KB');
