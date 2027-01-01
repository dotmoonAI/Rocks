// The dock: your Rocks on the edge of the screen, moving the way they feel. Press one and a small chat opens next to him.
// The windows are never bigger than what you see, so they take no clicks from what lies under them. The chat is a window of its own.
const tauri = window.__TAURI__, ask = (c, a) => tauri.core.invoke(c, a).catch(() => {}), cv = document.createElement('canvas'), c = cv.getContext('2d'), SEAT = 58, PAD = 9, WIDE = SEAT + PAD * 2, chatty = location.hash === '#chat', here = { target: chatty ? 'nook' : 'dock' };
const D = { crew: [], edge: 'right', on: 0, to: 0, open: null, over: -1, size: '', drawn: new Map() }, side = () => D.edge === 'left' || D.edge === 'right', long = () => D.crew.length * SEAT + PAD * 2;
const bodyOf = r => D.drawn.get(r.id) || D.drawn.set(r.id, { a: Object.assign(new Actor('idle'), { t: D.drawn.size * 1.27 }), k: 0, x: 0, yaw: 0, pitch: 0 }).get(r.id);
const box = document.createElement('form'), log = document.createElement('div'), text = document.createElement('input'); box.append(log, text); text.maxLength = 2000; text.autocomplete = 'off'; document.body.append(chatty ? box : cv);
/** Where the bar is in the window, for every edge. */
const plan = () => { const L = long(), v = side(), w = v ? WIDE + 6 : L, h = v ? L : WIDE + 6; return { w, h, bar: v ? { x: D.edge === 'left' ? 6 : 0, y: 0, w: WIDE, h: L } : { x: 0, y: D.edge === 'top' ? 6 : 0, w: L, h: WIDE } }; };
const fit = () => { const p = plan(), k = [p.w, p.h, D.edge, ...D.crew.map(r => r.id)].join(); if (k !== D.size) { D.size = k; ask('dock_size', { w: p.w, h: p.h, seats: Object.fromEntries(D.crew.map((r, i) => [r.id, [p.bar.x + WIDE / 2 + (side() ? 0 : i * SEAT), p.bar.y + WIDE / 2 + (side() ? i * SEAT : 0)]])) }); } seats(p); };
/** Real buttons over the drawn Rocks, so the keyboard and a screen reader find them. */
const seats = p => { const k = JSON.stringify([D.edge, D.crew.map(r => [r.id, r.name, r.busy])]); if (k === D.seats) return; D.seats = k; D.over = -1; document.querySelectorAll('body>button').forEach(b => b.remove()); D.crew.forEach((r, i) => { const b = document.createElement('button'), v = side(); b.setAttribute('aria-label', r.name + (r.busy ? ', ' + r.word : '')); b.style.left = p.bar.x + PAD + (v ? 0 : i * SEAT) + 'px'; b.style.top = p.bar.y + PAD + (v ? i * SEAT : 0) + 'px'; b.onpointerenter = () => D.over = i; b.onpointerleave = () => D.over = -1; b.onclick = () => open(D.open === r.id ? null : r.id); document.body.append(b); }); };
const lines = () => { const r = D.crew.find(q => q.id === D.open); if (!r) return; text.placeholder = r.busy ? r.name + '…' : r.name; const k = JSON.stringify(r.lines); if (log.k === k) return; log.k = k; log.replaceChildren(...r.lines.map(([his, t]) => { const p = document.createElement('p'); p.textContent = t; if (!his) p.className = 'me'; return p; })); };
const open = id => { if (id !== D.open) ask('dock_chat', { id }); };
const opened = id => { D.open = id; if (!chatty) { if (id) bodyOf({ id }).a.play('nod'); return; } log.k = ''; lines(); if (id) for (const t of [30, 150]) setTimeout(() => text.focus(), t); };
box.onsubmit = e => { e.preventDefault(); const t = text.value.trim(), r = D.crew.find(q => q.id === D.open); if (!t || !r || r.busy) return; text.value = ''; ask('dock_say', { id: r.id, text: t }); };
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (D.open) open(null); else if (!chatty) D.to = 0; });
const hear = v => {
  if (v.crew) { const was = D.crew; D.crew = v.crew || []; D.edge = v.edge || D.edge; if (chatty) return lines(); if (D.open && !D.crew.some(r => r.id === D.open)) open(null); for (const r of D.crew) { const b = bodyOf(r), old = was.find(q => q.id === r.id), mood = r.away ? 'idle' : r.need ? 'worried' : r.busy ? 'think' : ANIMS[r.feels]?.once ? r.feels : 'idle'; if (b.mood !== mood || (old && !old.fresh && r.fresh)) { b.mood = mood; b.a.play(old?.busy && !r.busy ? 'done' : mood); } } fit(); }
  if ('chat' in v) opened(v.chat); if (chatty) return; if (v.home) D.out = null;
  if ('show' in v) { D.to = v.show ? 1 : 0; if (!D.loop) { D.loop = true; requestAnimationFrame(frame); } }
};
// It comes up by itself once it is there: a message from before that would get lost.
tauri.event.listen('dock', e => hear(e.payload), here).then(() => ask('dock_ready')).then(() => hear({ show: true }));
tauri.event.listen('desk', ({ payload: v }) => { if (v.start) { D.out = v.start.look?.id; if (D.open) open(null); } }, here);
let was = 0; const frame = now => {
  const dt = Math.min(.05, (now - was) / 1000 || .016), r = devicePixelRatio, W = Math.round(innerWidth * r), H = Math.round(innerHeight * r); was = now; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; }
  ghostGlide(D, 'on', D.to, 11, dt); const p = plan(), v = side(), away = (1 - D.on) * (WIDE + 20) * (D.edge === 'left' || D.edge === 'top' ? -1 : 1), X = p.bar.x + (v ? away : 0), Y = p.bar.y + (v ? 0 : away); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); c.fillStyle = '#17171a'; pill(c, X, Y, p.bar.w, p.bar.h, WIDE / 2); c.fill();
  D.crew.forEach((q, i) => {
    const b = bodyOf(q), late = clamp(D.on * 1.5 - i * .06), pose = b.a.step(dt), x = X + WIDE / 2 + (v ? 0 : i * SEAT), y = Y + WIDE / 2 + (v ? i * SEAT : 0), near = D.over >= 0 ? D.over - i : null, on = q.id === D.open || D.over === i; ghostGlide(b, 'k', on ? 1 : 0, 14, dt); ghostGlide(b, 'yaw', near && Math.abs(near) < 3 && !v ? .5 * Math.sign(near) : D.open === q.id && v ? (D.edge === 'left' ? .5 : -.5) : 0, 10, dt); ghostGlide(b, 'pitch', near && Math.abs(near) < 3 && v ? .4 * Math.sign(near) : 0, 10, dt); if (late < .02) return;
    if (q.away || D.out === q.id) { c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(x, y, 17 * late, 0, TAU); c.fill(); return; }                             // out on your screen
    drawGhost(c, { ...pose, yaw: pose.yaw + b.yaw, pitch: pose.pitch + b.pitch, x: pose.x * .6, y: pose.y * .6 }, q.colour, q.form, x, y, (19 + 3.5 * b.k) * late); if (q.fresh || q.need) { c.fillStyle = '#17171a'; c.beginPath(); c.arc(x + 16, y - 16, 8.5, 0, TAU); c.fill(); c.fillStyle = q.need ? '#ffc53c' : '#ffffff'; c.beginPath(); c.arc(x + 16, y - 16, 5, 0, TAU); c.fill(); }
  });
  if (!D.to && D.on < .015) { D.loop = false; D.on = 0; c.clearRect(0, 0, innerWidth, innerHeight); return ask('dock_hide'); } requestAnimationFrame(frame);
};
