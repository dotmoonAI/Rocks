// What the two windows on top of your screen do with what the engine tells them. The ghost window draws everything and lets
// every click through. The isle window draws nothing and only has the real buttons, exactly where the ghost shows them.
const tauri = window.__TAURI__, ask = (c, a) => tauri.core.invoke(c, a).catch(() => {}), buttons = location.hash === '#isle';
const cv = document.createElement('canvas'), c = cv.getContext('2d'), say = (k, ...a) => String(S.lines[k] ?? k).replace(/\{(\d)\}/g, (_, i) => a[i] ?? ''), short = (t, n = 46) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
const S = { lines: {}, job: '', name: 'Pebble', isle: null, g: null, live: false, seen: 0, rect: '', later: 0, mode: 'work' };
const px = v => v / devicePixelRatio, box = b => b && { x: px(b[0]), y: px(b[1]), w: px(b[2]), h: px(b[3]) };

/** The isle says the same in both windows, so the buttons always fit. */
function isle(v) {
  const I = S.isle; if (!I) return; const work = () => I.to('work', short(S.job), S.name);
  if (v.yours) I.to('yours', say('yours'), say('waits', S.name), say('back')); else if (v.need) I.to('yours', short(v.need, 60), say('waits', S.name), say('back')); else if (v.back || 'told' in v) work();
  else if (v.ask) I.to('ask', short(say('ask-' + v.ask, short(v.on || '', 34), v.app || say('this')), 58), v.ask === 'run' ? short(v.on, 60) : say('why-' + v.ask), say('yes'), say('no'));
  else if (v.end === 'done') I.to('done', say('done'), short(v.text || '', 60)); else if (v.end) I.to('done', say(v.end), v.end === 'stuck' ? short(v.text || '', 60) : '');
}
function begin(v) {
  clearTimeout(S.later); Object.assign(S, { lines: v.lines || {}, job: v.job, name: v.look?.name || 'Pebble', live: true, from: v.look?.from || null, rect: '', placed: '' }); const up = v.edge === 'top'; S.isle = new Isle({ x: innerWidth / 2, y: up ? 14 + 64 : innerHeight - 18, name: S.name }); S.isle.up = up; S.isle.sink = 0;
  if (!buttons) { const f = v.look?.from, k = Math.max(20, Math.min(30, innerHeight / 34)); S.g = new Ghost({ colour: v.look?.colour, form: v.look?.form, R: k, w: innerWidth, h: innerHeight }); S.isle.to('work', short(S.job), S.name); S.isle.measure(c); S.isle.step(9); const s = S.isle.seat; Object.assign(S.g, f ? { x: px(f[0]), y: px(f[1]) } : { x: s.x, y: innerHeight + 60 }); Object.assign(S.g.home, s); S.g.goHome(s.R); S.g.be('nod'); if (!S.on) { S.on = true; requestAnimationFrame(frame); } }
  else S.isle.to('work', short(S.job), S.name);
}
function hear(v) {
  if (v.start) { if (!S.live || v.start.job !== S.job) begin(v.start); return; } if (!S.isle) return; isle(v); if (buttons) return place(); const g = S.g;
  if (v.be && S.live) {
    const words = say(v.say, short(v.on || '', 28)); clearTimeout(S.mull);
    if (v.read) { g.be('look', words); const L = v.read.map(box); if (L.length) { const m = L[Math.floor(L.length / 2)], x = Math.min(innerWidth - g.R * 9, Math.max(g.R * 2, m.x + Math.min(m.w, 360) + g.R * 2.4)); g.hover(x, Math.min(innerHeight - 120, m.y + g.R * 2.2)); g.read(L); } else g.hover(innerWidth / 2, innerHeight / 2); S.mull = setTimeout(() => { if (g.state === 'look') { g.marks = []; g.mark = null; g.look = null; g.be('think', say('think')); } }, 340 * Math.max(3, L.length)); }
    else if (v.be === 'drag') { g.be('move', words); g.aim(px(v.tip[0]), px(v.tip[1])); } else if (v.tip) { g.be(v.be, words); g.aim(px(v.tip[0]), px(v.tip[1]), box(v.box)); } else { g.marks = []; g.mark = null; if (v.be === 'think') g.look = null; g.be(v.be, words); if (!g.out) g.hover(innerWidth / 2, innerHeight * .45); }
  }
  if (v.tap) g.tap(); if (v.yours || v.need || v.ask) { clearTimeout(S.mull); g.look = null; g.be(v.ask ? 'ask' : 'yours'); g.goHome(); } if (v.you && !g.out) g.look = { x: px(v.you[0]), y: px(v.you[1]) };
  if ('told' in v) { S.isle.press[v.told ? 'yes' : 'no'] = 1; g.be(v.told ? 'nod' : 'no'); } if (v.back) { S.isle.press.yes = 1; g.look = null; g.be('nod'); }
  if (v.end) { S.live = false; clearTimeout(S.mull); g.look = null; g.be(v.end === 'done' ? 'nod' : 'no'); g.goHome(); S.later = setTimeout(() => { S.leave = true; }, v.end === 'done' ? 5200 : 2600); }
}
/** Tells the engine where clicks have to land. */
function where() { const I = S.isle, w = Math.ceil(I.tw), h = Math.ceil(I.th), x = Math.round(I.x - w / 2), y = Math.round(I.y - h), k = [x, y, w, h].join(); if (k === S.rect) return; S.rect = k; ask('desk_isle', { x, y, w, h, on: true }); }
/** And where its buttons are, once they stand still. */
function hits() { const I = S.isle, still = I.at > .25 && Math.abs(I.w - I.tw) < 1 && Math.abs(I.h - I.th) < 1, L = still && I.mode !== 'done' ? Object.entries(I.hit).map(([n, b]) => [n, b.x, b.y, b.w, b.h].map(v => +v ? Math.round(v) : v)) : [], k = JSON.stringify(L); if (k !== S.hits) { S.hits = k; ask('desk_hits', { hits: L }); } }
let was = 0; function frame(now) {
  const dt = Math.min(.05, (now - was) / 1000 || .016), g = S.g, I = S.isle; was = now; const r = devicePixelRatio, W = Math.round(innerWidth * r), H = Math.round(innerHeight * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; }
  g.w = innerWidth; g.h = innerHeight; I.measure(c); if (I.up) I.y = 14 + I.h; if (S.leave) { if (S.from) { if (!I.sink) { g.nested = false; g.out = false; g.spot = null; } g.home = { x: px(S.from[0]), y: px(S.from[1]), R: 19 }; } ghostGlide(I, 'sink', 1, 9, dt); I.y = I.up ? 14 + I.h - 120 * I.sink : innerHeight - 18 + 130 * I.sink; if (I.sink > .97 && (!S.from || Math.hypot(g.x - g.home.x, g.y - g.home.y) < 1.5)) { S.leave = S.on = false; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); ask('desk_isle', { x: 0, y: 0, w: 1, h: 1, on: false }); return; } } else where();
  I.step(dt); const big = I.mode === 'ask'; if (!S.leave || !S.from) Object.assign(g.home, { x: I.x - I.w / 2 + (big ? 52 : 33), y: I.y - I.h + (big ? 52 : 32), R: big ? 32 : 20 }); if (!g.out) g.goHome(g.home.R); g.step(dt);
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); I.paint(c, g.colour, g.out || Math.hypot(g.x - g.home.x, g.y - g.home.y) > 30); g.paint(c); hits(); requestAnimationFrame(frame);
}
/** The real buttons, over the drawn ones. Never swapped while they say the same, or your press would get lost. */
function place() {
  const I = S.isle, k = [I.mode, I.title, I.line, I.yes].join('\n'); if (k === S.placed) return; S.placed = k; I.measure(c); Object.assign(I, { w: I.tw, h: I.th, at: 9, x: I.tw / 2, y: I.th }); I.hit = {}; I.paint(c, '#fff', true); document.querySelectorAll('button').forEach(b => b.remove());
  const add = (label, h, f) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-label', label); Object.assign(b.style, { left: h.x + 'px', top: h.y + 'px', width: h.w + 'px', height: h.h + 'px' }); b.onclick = f; document.body.append(b); };
  if (I.mode === 'done') return add(I.title, { x: 0, y: 0, w: I.tw, h: I.th }, () => ask('desk_home')); const { yes, no, stop } = I.hit;
  if (yes) add(I.yes, yes, () => I.mode === 'ask' ? ask('desk_answer', { yes: true }) : ask('desk_back')); if (no) add(I.no, no, () => ask('desk_answer', { yes: false })); if (stop) add(say('stop'), stop, () => ask('desk_stop'));
}
if (!buttons) document.body.append(cv); document.fonts.load('500 16px Inter', 'Aá').finally(() => tauri.event.listen('desk', e => hear(e.payload), { target: buttons ? 'isle' : 'ghost' }));
