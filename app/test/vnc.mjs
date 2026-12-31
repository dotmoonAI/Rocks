// A person at the mouse and keyboard, for the desktop test. Comes in through the screen's own VNC door, so to every app it is a real hand.
import net from 'node:net';
export const person = port => new Promise((ok, no) => {
  const s = net.connect(port, '127.0.0.1'), wait = t => new Promise(f => setTimeout(f, t * 1000)); let step = 0, x = 700, y = 450; s.on('error', no);
  s.on('data', d => { if (step === 0) { s.write('RFB 003.008\n'); step = 1; } else if (step === 1) { s.write(Buffer.from([1])); step = 2; } else if (step === 2) { s.write(Buffer.from([1])); step = 3; } else if (step === 3) { step = 4; ok(me); } });
  const point = (b = 0) => { const m = Buffer.alloc(6); m[0] = 5; m[1] = b; m.writeUInt16BE(Math.round(x), 2); m.writeUInt16BE(Math.round(y), 4); s.write(m); }, press = (k, on) => { const m = Buffer.alloc(8); m[0] = 4; m[1] = on ? 1 : 0; m.writeUInt32BE(k, 4); s.write(m); }, NAMES = { Escape: 0xff1b, Enter: 0xff0d, Control: 0xffe3, Super: 0xffeb, space: 0x20 };
  const me = { wait, get at() { return [x, y]; },
    async move(a, b, t = .4) { const [p, q] = [x, y], n = Math.max(2, Math.round(t * 60)); for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); x = p + (a - p) * e; y = q + (b - q) * e; point(); await wait(1 / 60); } },
    async click(a, b, t) { await me.move(a, b, t); await wait(.08); point(1); await wait(.07); point(0); await wait(.1); },
    async key(...k) { const c = k.map(n => NAMES[n] || n.charCodeAt(0)); for (const n of c) { press(n, true); await wait(.03); } for (const n of c.reverse()) { press(n, false); await wait(.02); } }, async type(t) { for (const c of t) { await me.key(c); await wait(.02); } }, end: () => s.end() };
});
