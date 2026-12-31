// A short film of a Rock at work on a computer. node desk.js out.mp4 | node desk.js look 1,4.5,9 out.png
// Needs @napi-rs/canvas and ffmpeg. The desktop is made up. He, his words and the isle are the real thing, from design/desk/.
const fs = require('fs'), path = require('path'), vm = require('vm'), { spawn } = require('child_process'), { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'); GlobalFonts.registerFromPath(path.join(root, 'design/fonts/inter-latin-500-normal.woff2'), 'Inter');
global.window = global; global.document = { createElement: () => ({ getContext: () => null }) };
vm.runInThisContext(read('index.html').match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + '\n' + read('design/desk/ghost.js') + '\n' + read('design/desk/isle.js') + '\nObject.assign(globalThis,{Ghost,Isle,ghostGlide,pill,clamp,lerp,mj,spring,TAU});');
const W = 1600, H = 900, K = 1.2, FPS = 60, INK = '#1d1d22', SOFT = '#83838e', LINE = '#ececf0', END = 25.4;
const cv = createCanvas(W * K, H * K), c = cv.getContext('2d');
const isle = new Isle({ x: W / 2, y: H - 22, name: 'Pebble' }), g = new Ghost({ colour: '#3d5bff', form: 'Pebble', R: 27, w: W, h: H });
const S = { cal: 0, mailTop: true, typed: '', reply: 0, sent: 0, me: { x: 1240, y: 1000 }, meTo: null, meOn: 0, caret: 0, free: 0, cam: { x: W / 2, y: H / 2, z: 1 }, camTo: { x: W / 2, y: H / 2, z: 1 }, down: 0, dock: 0 };
const text = (s, x, y, size, col = INK, align = 'left') => { c.font = `500 ${size}px Inter`; c.fillStyle = col; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y); c.textAlign = 'left'; return c.measureText(s).width; };
const box = (x, y, w, h, r, col) => { c.fillStyle = col; pill(c, x, y, w, h, r); c.fill(); };

function wall() {
  c.fillStyle = '#ffd9bd'; c.fillRect(-W, -H, W * 3, H * 3); c.fillStyle = '#fff1dc'; c.beginPath(); c.arc(1270, 250, 120, 0, TAU); c.fill();
  const hill = (col, y, a, b, f) => { c.fillStyle = col; c.beginPath(); c.moveTo(-W, H * 2); for (let x = -W; x <= W * 2; x += 20) c.lineTo(x, y + a * Math.sin(x / b + f)); c.lineTo(W * 2, H * 2); c.fill(); };
  hill('#ffbd9a', 560, 60, 330, .6); hill('#f79a83', 670, 50, 260, 2.4); hill('#d9737c', 780, 42, 300, 4.4);
}
const win = (x, y, w, h, title) => { c.fillStyle = 'rgba(70,20,40,.07)'; pill(c, x - 7, y + 5, w + 14, h + 12, 26); c.fill(); box(x, y, w, h, 20, '#ffffff'); for (let i = 0; i < 3; i++) { c.fillStyle = '#e6e6ea'; c.beginPath(); c.arc(x + w - 28 - i * 22, y + 27, 7, 0, TAU); c.fill(); } text(title, x + 26, y + 28, 16, INK); };
const face = (x, y, r, col, l) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); text(l, x, y + 1, r * .95, '#fff', 'center'); };
const M = { x: 150, y: 84, w: 900, h: 640 }, C = { x: 770, y: 150, w: 690, h: 520 };
const REPLY = { x: M.x + 340, y: M.y + 420, w: 104, h: 44 }, SEND = { x: M.x + 758, y: M.y + 572, w: 104, h: 44 }, FIELD = { x: M.x + 340, y: M.y + 404, w: 526, h: 220 };
const DAYS = ['Mon 4', 'Tue 5', 'Wed 6', 'Thu 7', 'Fri 8'], dayBox = i => ({ x: C.x + 24 + i * 130, y: C.y + 76, w: 122, h: 414 }), DOCK = { x: 1522, y: 330, w: 56, h: 56 };
function mail() {
  const { x, y, w, h } = M; win(x, y, w, h, 'Mail'); c.fillStyle = '#f7f7f9'; pill(c, x + 12, y + 56, 292, h - 68, 14); c.fill();
  [['#ff8a5c', 'A', 'Ana', 'Dinner this week?', 1], ['#2fc4b2', 'T', 'Tomás', 'Photos from Sunday', 0], ['#8c94a6', 'L', 'Library', 'Your book is ready', 0], ['#ffc53c', 'M', 'Mum', 'Call me when you can', 0]].forEach((m, i) => { const Y = y + 68 + i * 76; if (m[4]) box(x + 20, Y, 276, 68, 14, '#e9e9ee'); face(x + 52, Y + 34, 18, m[0], m[1]); text(m[2], x + 84, Y + 24, 15.5); text(m[3], x + 84, Y + 46, 14, SOFT); });
  const X = x + 340; text('Dinner this week?', X, y + 94, 25); face(X + 18, y + 148, 18, '#ff8a5c', 'A'); text('Ana', X + 48, y + 139, 15.5); text('to you, 10:12', X + 48, y + 159, 13.5, SOFT);
  text('Hey! It has been way too long.', X, y + 214, 17); text('Which evening works for you this week?', X, y + 244, 17); text('I can book the little place by the river.', X, y + 274, 17); text('Ana', X, y + 318, 17);
  const k = clamp(S.reply), gone = mj(clamp(S.sent));
  if (k < .99) { c.globalAlpha = 1 - k; box(REPLY.x, REPLY.y, REPLY.w, REPLY.h, 22, INK); text('Reply', REPLY.x + 52, REPLY.y + 23, 16, '#fff', 'center'); c.globalAlpha = 1; }
  if (k > .01) {
    c.save(); c.beginPath(); c.rect(x, y + 360, w - 8, h - 370); c.clip(); c.translate(0, (1 - k) * 26 - gone * 300); c.globalAlpha = k * (1 - gone); box(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 18, '#f4f4f7'); text('To Ana', FIELD.x + 22, FIELD.y + 28, 14, SOFT);
    const rows = S.typed.split('\n'); let end = 0; rows.forEach((r, i) => { end = text(r, FIELD.x + 22, FIELD.y + 64 + i * 28, 17); }); S.at = { x: FIELD.x + 23 + end, y: FIELD.y + 64 + (rows.length - 1) * 28 }; if (S.caret) box(S.at.x + 1, S.at.y - 11, 2.5, 21, 1, S.caret > 1 ? INK : g.colour);
    const p = 1 - .06 * Math.sin(S.down * Math.PI); c.save(); c.translate(SEND.x + 52, SEND.y + 22); c.scale(p, p); box(-52, -22, 104, 44, 22, INK); text('Send', 0, 1, 16, '#fff', 'center'); c.restore(); c.restore();
    if (gone > .2) { c.globalAlpha = clamp((gone - .4) * 2); c.fillStyle = '#43bf5a'; c.beginPath(); c.arc(X + 14, y + 420, 13, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(X + 8, y + 420); c.lineTo(X + 12.5, y + 424.5); c.lineTo(X + 20, y + 416); c.stroke(); text('Sent to Ana', X + 38, y + 421, 16); c.globalAlpha = 1; }
  }
}
function calendar() {
  const k = clamp(S.cal); if (k < .01) return; const { x, y, w, h } = C; c.save(); c.globalAlpha = k; c.translate(DOCK.x * (1 - k), DOCK.y * (1 - k)); c.scale(k, k); win(x, y, w, h, 'Calendar');
  DAYS.forEach((d, i) => { const b = dayBox(i); box(b.x, b.y, b.w, b.h, 14, '#f7f7f9'); text(d, b.x + b.w / 2, b.y + 26, 15, INK, 'center'); });
  const ev = (d, a, l, t, col) => { const b = dayBox(d); box(b.x + 8, b.y + 50 + a, b.w - 16, l, 10, col); text(t, b.x + 18, b.y + 50 + a + 17, 13.5, INK); };
  ev(0, 0, 90, 'Studio', '#ffd8c7'); ev(0, 260, 84, 'Climbing', '#ffe7a8'); ev(1, 60, 80, 'Dentist', '#d6eee9'); ev(1, 250, 94, 'Cinema', '#e5dcfb'); ev(2, 20, 120, 'Studio', '#ffd8c7'); ev(2, 270, 74, 'Class', '#d6eee9'); ev(3, 0, 110, 'Studio', '#ffd8c7'); ev(4, 90, 60, 'Lunch', '#ffe7a8'); ev(4, 240, 104, 'Train', '#e5dcfb');
  c.restore();
}
function dock() { box(1508, 246, 84, 300, 26, 'rgba(255,255,255,.55)'); [['#ffffff', 0], ['#ffffff', 1], ['#ffffff', 2], ['#ffffff', 3]].forEach(([col], i) => { const y = 262 + i * 68; box(1522, y, 56, 56, 17, col); c.strokeStyle = c.fillStyle = INK; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round'; const X = 1550, Y = y + 28; c.beginPath(); if (i === 0) { c.roundRect(X - 13, Y - 9, 26, 19, 5); c.moveTo(X - 11, Y - 6); c.lineTo(X, Y + 2); c.lineTo(X + 11, Y - 6); c.stroke(); } else if (i === 1) { c.roundRect(X - 12, Y - 11, 24, 23, 5); c.moveTo(X - 12, Y - 4); c.lineTo(X + 12, Y - 4); c.stroke(); } else if (i === 2) { c.moveTo(X - 13, Y + 9); c.lineTo(X - 13, Y - 9); c.lineTo(X - 4, Y - 9); c.lineTo(X, Y - 5); c.lineTo(X + 13, Y - 5); c.lineTo(X + 13, Y + 9); c.closePath(); c.stroke(); } else { c.moveTo(X - 5, Y + 8); c.lineTo(X - 5, Y - 9); c.lineTo(X + 9, Y - 11); c.lineTo(X + 9, Y + 5); c.stroke(); c.beginPath(); c.arc(X - 8.5, Y + 8, 4, 0, TAU); c.arc(X + 5.5, Y + 5, 4, 0, TAU); c.fill(); } }); }
/** Your own arrow. */
function arrow() { if (S.meOn < .02) return; const { x, y } = S.me; c.save(); c.globalAlpha = clamp(S.meOn); c.translate(x, y); const p = 1 - .14 * Math.sin((S.click || 0) * Math.PI); c.scale(p * 1.25, p * 1.25); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 19); c.lineTo(5, 14.8); c.lineTo(8.4, 22); c.lineTo(11.8, 20.4); c.lineTo(8.5, 13.4); c.lineTo(14.6, 13); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 3.4; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#17171a'; c.fill(); c.restore(); }

// ---- what happens, and when
const plan = [], at = (t, f) => plan.push([t, f]), typing = (t, s, cps, who = 1) => { for (let i = 0; i < s.length; i++) at(t + i / cps, () => { S.typed += s[i]; S.caret = who; }); return t + s.length / cps; }, cam = (x, y, z) => () => { S.camTo = { x, y, z }; };
const mid = b => [b.x + b.w / 2, b.y + b.h / 2], job = 'Finding a free evening';
at(.5, () => isle.to('work', 'Tell Ana which evening I’m free', 'Pebble'));
at(1.15, () => g.be('nod')); at(2, () => { g.be('move', 'On it'); g.hover(620, 470); g.look = { x: 640, y: 300 }; }); at(2.75, cam(660, 420, 1.28));
at(2.65, () => { g.be('look', 'Reading Ana’s mail'); g.read([{ x: M.x + 338, y: M.y + 202, w: 250, h: 24 }, { x: M.x + 338, y: M.y + 232, w: 318, h: 24 }, { x: M.x + 338, y: M.y + 262, w: 320, h: 24 }]); g.hover(890, 400); });
at(4, () => { g.marks = []; g.mark = null; g.look = null; g.be('think', 'Thinking'); });
at(5.95, () => { g.be('move', 'Opening Calendar'); g.look = { x: 1550, y: 380 }; cam(980, 420, 1.12)(); }); at(6.5, () => g.aim(...mid(DOCK), DOCK)); at(7.35, () => { g.tap(); S.calTo = 1; });
at(7.75, () => { g.be('look', 'Looking for a free evening'); g.hover(1130, 610); g.read(DAYS.map((_, i) => { const b = dayBox(i); return { x: b.x + 2, y: b.y + 290, w: b.w - 4, h: 118 }; })); cam(1080, 440, 1.3)(); });
at(9.5, () => { g.marks = []; const b = dayBox(3); const e = { x: b.x + 2, y: b.y + 290, w: b.w - 4, h: 118 }; g.setMark(e); g.look = { x: e.x + 60, y: e.y + 60 }; g.be('done', 'Thursday is free'); });
at(10.5, () => { S.calTo = 0; g.be('move', 'Tapping “Reply”'); g.aim(...mid(REPLY), REPLY); cam(680, 480, 1.35)(); }); at(11.25, () => { g.tap(); S.replyTo = 1; });
at(11.6, () => { g.setMark(null); g.be('type', 'Writing'); S.follow = true; S.caret = 1; }); const t1 = typing(11.8, 'Hey Ana! Thursday evening is', 19);
// you take the mouse
at(t1 - .05, () => { S.meOn2 = 1; S.me = { x: 1110, y: 830 }; S.meTo = [820, 566]; }); at(t1 + .12, () => { S.follow = false; S.caret = 0; g.be('yours'); isle.to('yours', 'Your turn', 'Pebble waits', 'Give back'); g.goHome(); S.watch = true; cam(780, 560, 1.18)(); });
at(t1 + .8, () => { S.click = 1; S.caret = 2; }); const t2 = typing(t1 + 1, ' perfect :)', 13, 2);
at(t2 + .15, () => { S.meTo = [isle.x + 85, isle.y - 26]; S.caret = 0; }); at(t2 + .8, () => { S.click = 1; isle.press.yes = 1; }); at(t2 + .95, () => { isle.to('work', 'Tell Ana which evening I’m free', 'Pebble'); S.watch = false; S.meTo = [1130, 850]; g.be('type', 'Writing'); S.follow = true; S.caret = 1; g.hover(700, 640); cam(720, 520, 1.3)(); });
const t3 = typing(t2 + 1.45, '\nSeven?', 13);
// he comes back to ask
at(t3 + .25, () => { S.follow = false; S.caret = 0; g.be('ask'); g.goHome(32); isle.to('ask', 'Send this to Ana?', '“Thursday evening is perfect :) Seven?”', 'Send it', 'Not yet'); S.watch = false; g.look = null; cam(800, 600, 1.3)(); });
at(t3 + 1.45, () => { S.meTo = [isle.x + 80, isle.y - 34]; }); at(t3 + 2.15, () => { S.click = 1; isle.press.yes = 1; });
at(t3 + 2.32, () => { isle.to('work', 'Tell Ana which evening I’m free', 'Pebble'); g.be('move', 'Sending it'); g.aim(...mid(SEND), SEND); S.meTo = [1180, 760]; S.meOn2 = 0; cam(740, 540, 1.25)(); });
at(t3 + 3.1, () => { g.tap(); S.down = 1; S.sentTo = 1; }); at(t3 + 3.65, () => { g.setMark(null); g.look = null; g.be('nod'); g.goHome(); isle.to('done', 'Done', 'Ana knows it’s Thursday at seven'); cam(W / 2, H / 2, 1)(); });
at(t3 + 6.3, () => isle.to('rest', 'Pebble'));
const t4 = t3 + 7; plan.sort((a, b) => a[0] - b[0]);

isle.measure(c); isle.step(9); Object.assign(g, { x: isle.seat.x, y: isle.seat.y, nested: true }); let t = 0, n = 0;
function step(dt) {
  t += dt; while (n < plan.length && plan[n][0] <= t) plan[n++][1]();
  isle.measure(c); isle.step(dt); const s = isle.seat; Object.assign(g.home, { x: isle.x - isle.w / 2 + (isle.mode === 'ask' ? 52 : 33), y: isle.y - isle.h + (isle.mode === 'ask' ? 52 : 32), R: s.R }); if (!g.out) g.goHome(s.R);
  if (S.follow && S.at) { g.hover(S.at.x + 44, S.at.y + 66); g.spot = { x: S.at.x + 4, y: S.at.y + 15 }; g.look = { x: S.at.x - 20 + 18 * Math.sin(t * 9), y: S.at.y }; }
  if (S.watch) g.look = { ...S.me }; g.step(dt);
  ghostGlide(S, 'cal', S.calTo || 0, S.calTo ? 11 : 15, dt); ghostGlide(S, 'reply', S.replyTo || 0, 11, dt); ghostGlide(S, 'meOn', S.meOn2 || 0, 12, dt); if (S.sentTo) S.sent = clamp(S.sent + dt / .6);
  if (S.meTo) { ghostGlide(S.me, 'x', S.meTo[0], 9, dt); ghostGlide(S.me, 'y', S.meTo[1], 7.6, dt); } S.click = Math.max(0, (S.click || 0) - dt / .22); S.down = Math.max(0, S.down - dt / .25);
  for (const k of ['x', 'y', 'z']) ghostGlide(S.cam, k, S.camTo[k], 3.1, dt);
}
function paint() {
  const { x, y, z } = S.cam, cx = clamp(x, W / 2 / z, W - W / 2 / z), cy = clamp(y, H / 2 / z, H - H / 2 / z); c.setTransform(K * z, 0, 0, K * z, K * (W / 2 - cx * z), K * (H / 2 - cy * z)); c.globalAlpha = 1;
  wall(); dock(); mail(); calendar(); isle.paint(c, g.colour, g.out || Math.hypot(g.x - g.home.x, g.y - g.home.y) > 30); arrow(); g.paint(c); if (S.meOn > .02 && !g.out) arrow();
}
const [what, a, b] = process.argv.slice(2);
if (what === 'look') {
  const times = a.split(',').map(Number), cols = Math.min(3, times.length), sh = createCanvas(cols * 960, Math.ceil(times.length / cols) * 540), s = sh.getContext('2d'); times.forEach((T, i) => { while (t < T - 1e-6) step(1 / FPS); paint(); s.drawImage(cv, (i % cols) * 960, Math.floor(i / cols) * 540, 958, 538); }); fs.writeFileSync(b, sh.toBuffer('image/png')); console.log('end', t4.toFixed(2));
} else {
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cv.width}x${cv.height}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', what], { stdio: ['pipe', 'inherit', 'inherit'] });
  (async () => { while (t < t4) { step(1 / FPS); paint(); if (!ff.stdin.write(Buffer.from(cv.data()))) await new Promise(f => ff.stdin.once('drain', f)); } ff.stdin.end(); })();
}
