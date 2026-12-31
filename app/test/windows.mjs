// The same person as in vnc.mjs, at a Windows computer: person.ps1 has the hands and the eyes, this is the head.
import { spawn } from 'node:child_process'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
export const windows = async names => {
  const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', here + '/person.ps1'], { stdio: ['pipe', 'pipe', 'inherit'] }), due = [], wait = t => new Promise(f => setTimeout(f, t * 1000)), rects = {}; let rest = '', x = 700, y = 450, on = true;
  p.stdout.on('data', d => { rest += d; for (let i; (i = rest.indexOf('\n')) >= 0; rest = rest.slice(i + 1)) due.shift()?.(rest.slice(0, i).trim()); });
  const tell = (...a) => new Promise(f => { due.push(f); p.stdin.write(a.join('\t') + '\n'); }); await tell('move', x, y);
  (async () => { while (on) { for (const n of names) { const r = (await tell('where', n)).split(' ').map(Number); rects[n] = r.length === 4 && r[2] > 0 ? { id: n, x: r[0], y: r[1], w: r[2], h: r[3] } : null; } await wait(.06); } })();
  const me = { wait, tell, get at() { return [x, y]; }, win: n => rects[n], front: n => tell('front', n), small: n => tell('small', n), shot: f => tell('shot', f),
    async move(a, b, t = .4) { const [f, q] = [x, y], n = Math.max(2, Math.round(t * 60)); for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); x = f + (a - f) * e; y = q + (b - q) * e; await Promise.all([tell('move', x, y), wait(1 / 60)]); } },
    async click(a, b, t) { await me.move(a, b, t); await wait(.08); await tell('down'); await wait(.07); await tell('up'); await wait(.1); }, key: (...k) => tell('keys', ...k), async type(t) { for (const c of t) { await tell('keys', c === ' ' ? 'space' : c); await wait(.02); } }, end: () => { on = false; p.stdin.end(); } };
  return me;
};
