// A pretend server and a pretend brain, for the phone in the test. No packages: a web socket is simple enough by hand.
import http from 'node:http'; import { createHash } from 'node:crypto';
export const asked = [];
const frame = o => { const d = Buffer.from(JSON.stringify(o)), h = d.length < 126 ? Buffer.from([129, d.length]) : d.length < 65536 ? Buffer.from([129, 126, d.length >> 8, d.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 129; b[1] = 127; b.writeBigUInt64BE(BigInt(d.length), 2); return b; })(); return Buffer.concat([h, d]); };
const beep = () => { const a = new Int16Array(12000); for (let i = 0; i < a.length; i++) a[i] = Math.sin(i / 9) * 9000 * Math.abs(Math.sin(i / 1500)); return Buffer.from(a.buffer).toString('base64'); };
export const brain = port => { const s = http.createServer((q, r) => {
  let b = ''; q.on('data', d => b += d).on('end', () => { const out = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.includes('/auth/v1/token')) return out(200, { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { email: 'pat@stone.dev', user_metadata: { full_name: 'Pat Stone' } } }); if (q.url.includes('/auth/')) return out(200, {});
    if (q.url.includes('/functions/v1/rocks')) { const w = JSON.parse(b); asked.push(w); return out(200, { url: `ws://10.0.2.2:${port}/`, hello: { setup: { read: !!w.read } }, model: 'gemini-3.8-live' }); } out(404, {}); }); });
  s.on('upgrade', (q, k) => { k.on('error', () => {}); k.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); let left = Buffer.alloc(0), read = false, mic = 0;
    const hear = m => { const say = o => k.write(frame(o)), call = (name, args) => say({ toolCall: { functionCalls: [{ id: name + Date.now(), name, args }] } });
      if (m.setup) { read = m.setup.read; return say({ setupComplete: {} }); } const i = m.realtimeInput; if (!i) return; asked.push(i.audio ? { audio: ++mic } : i);
      if (i.activityEnd) { say({ serverContent: { inputTranscription: { text: 'What is for dinner?' } } }); return call('reply', { text: `[[>>wink]] I heard ${mic} pieces.` }); } if (!i.text) return;
      if (read) { for (let n = 0; n < 4; n++) say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: beep() } }] } } }); return say({ serverContent: { turnComplete: true } }); }
      setTimeout(() => call('reply', { text: `[[>>happy]] You said ${i.text}.` }), 300); };
    k.on('data', d => { left = Buffer.concat([left, d]); for (;;) { if (left.length < 6) return; let n = left[1] & 127, o = 2; if (n === 126) { n = left.readUInt16BE(2); o = 4; } else if (n === 127) { if (left.length < 14) return; n = Number(left.readBigUInt64BE(2)); o = 10; } if (left.length < o + 4 + n) return; const mask = left.subarray(o, o + 4), body = Buffer.from(left.subarray(o + 4, o + 4 + n)), op = left[0] & 15; for (let j = 0; j < n; j++) body[j] ^= mask[j & 3]; left = left.subarray(o + 4 + n); if (op === 8) return k.end(); if (op === 9) { k.write(Buffer.concat([Buffer.from([138, body.length]), body])); continue; } if (op === 1) hear(JSON.parse(body)); } }); });
  return new Promise(f => s.listen(port, () => f(s))); };
