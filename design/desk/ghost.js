// A Rock out on your screen. He is the pointer: he looks where he is going before he goes, leans a tip onto the exact
// spot, and lives in the isle at the bottom of the screen when he has nothing to touch. All flat colour, all springs.
// Needs the engine from ../../index.html. The film and the real app draw with this same file.
const ghostGlide = (o, k, to, w, dt) => { const v = 'v' + k, x = o[k] - to, a = (o[v] || 0) + w * x, e = Math.exp(-w * dt); o[k] = to + (x + a * dt) * e; o[v] = ((o[v] || 0) - w * a * dt) * e; };
const ghostEye = h => light(h) < .42 ? '#f4f4f4' : '#1d1d1d';

/** The bodies a Rock can have on a computer. Each one is how far the edge is from his middle, all the way round. */
const FORMS = (() => {
  const N = 96, ring = (x, y, r) => Array.from({ length: 180 }, (_, i) => [x + r * Math.cos(i / 180 * TAU), y + r * Math.sin(i / 180 * TAU)]);
  const pow = (a, b, c, n, m = n) => Array.from({ length: 360 }, (_, i) => { const t = i / 360 * TAU, u = Math.cos(t), s = Math.sin(t), q = s > 0 ? m : n; return [a * Math.sign(u) * Math.abs(u) ** (2 / q), (s > 0 ? c : b) * Math.sign(s) * Math.abs(s) ** (2 / q)]; });
  /** Straight out from the middle until the edge. Only for shapes where that hits it once. */
  const far = pts => Array.from({ length: N }, (_, i) => { const ux = Math.cos(i / N * TAU), uy = Math.sin(i / N * TAU); let best = 0; for (let j = 0; j < pts.length; j++) { const [ax, ay] = pts[j], [bx, by] = pts[(j + 1) % pts.length], dx = bx - ax, dy = by - ay, det = dx * uy - dy * ux; if (Math.abs(det) < 1e-9) continue; const t = (dx * ay - dy * ax) / det, u = (ux * ay - uy * ax) / det; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t); } return best || 1; });
  const polar = f => Array.from({ length: N }, (_, i) => f(i / N * TAU));
  return {
    Round: polar(() => 1), Pebble: polar(a => 1 + .085 * Math.cos(2 * a + .55) + .035 * Math.sin(3 * a + .4)), Block: far(pow(.94, .94, .94, 4)), Dome: far(pow(1.02, 1.06, .8, 2, 4.2)),
    Egg: far(Array.from({ length: 360 }, (_, i) => { const t = i / 360 * TAU; return [.97 * Math.cos(t) * (1 + .11 * Math.sin(t)), Math.sin(t) * 1.08]; })),
    Drop: far(hull([...ring(0, .14, .95), ...ring(0, -1.02, .2)])), Gem: far(hull([0, 1, 2, 3, 4, 5].flatMap(k => ring(.72 * Math.cos(k * TAU / 6), .72 * Math.sin(k * TAU / 6), .34)))),
    Peak: far(hull([...ring(0, -.57, .5), ...ring(.57, .38, .54), ...ring(-.57, .38, .54)])),
    Clover: polar(a => Math.max(...[1, 3, 5, 7].map(k => { const d = .62, r = .55, c = Math.cos(a - k * TAU / 8), q = r * r - d * d * (1 - c * c); return q > 0 ? d * c + Math.sqrt(q) : 0; })))
  };
})();
function hull(p) { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = q => { const h = []; for (const v of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; }; return half(p).concat(half(p.slice().reverse())); }

/** Draws him with his own body. tip is where he points, in his own size, and reach how far he is leaning there. */
function drawGhost(c, p, col, form, x, y, R, tip, reach = 0) {
  const { shapes, r0 } = outlines(p), melt = clamp(p.split), show = 1 - mj(melt / .5), own = 1 - mj(melt / .3), F = FORMS[form] || FORMS.Round, co = Math.cos(p.roll * show), si = Math.sin(p.roll * show);
  c.save(); c.translate(x + p.x * R, y + p.y * R); c.scale(R, R); c.fillStyle = col;
  const body = shapes.map(s => s.map(([X, Y], i) => { if (shapes.length === 1 && own > .001) { const a = ((Math.atan2(Y, X) / TAU + 1) % 1) * 96, j = Math.floor(a), f = lerp(F[j % 96], F[(j + 1) % 96], a - j), k = lerp(1, f, own); X *= k; Y *= k; } return [X * co - Y * si, X * si + Y * co]; }));
  const fill = q => { c.beginPath(); q.forEach(v => c.lineTo(v[0], v[1])); c.closePath(); c.fill(); };
  body.forEach(fill);
  if (tip && reach > .02 && show > .5) {                                                    // he leans: his body runs out into one soft tip
    const d = Math.hypot(tip[0], tip[1]) || 1, far = lerp(.8, Math.min(d - .1, 2.3), clamp(reach, 0, 1.2)), ux = tip[0] / d, uy = tip[1] / d, dot = Array.from({ length: 24 }, (_, i) => [ux * far + .1 * Math.cos(i / 24 * TAU), uy * far + .1 * Math.sin(i / 24 * TAU)]);
    fill(form === 'Clover' ? hull([...Array.from({ length: 48 }, (_, i) => [.78 * Math.cos(i / 48 * TAU), .78 * Math.sin(i / 48 * TAU)]), ...dot]) : hull([...body[0], ...dot]));
  }
  if (show > .02) {
    c.rotate(p.roll); c.beginPath(); c.arc(0, 0, r0, 0, TAU); c.clip(); c.fillStyle = ghostEye(col);
    for (const side of [-1, 1]) { const mid = wrap(p.yaw + side * .38); if (Math.abs(mid) > HALF + .3) continue; c.beginPath(); for (const [X, Y] of eye(side < 0 ? p.lidL : p.lidR, p.size * show, p.happy, { ...p, side })) { const lon = clamp(mid + X, -HALF, HALF), lat = p.pitch - .06 + Y; c.lineTo(r0 * Math.sin(lon) * Math.cos(lat), r0 * Math.sin(lat)); } c.closePath(); c.fill(); }
  }
  c.restore();
}

const pill = (c, x, y, w, h, r = h / 2) => { c.beginPath(); c.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, h / 2, w / 2))); };

class Ghost {
  constructor({ colour = '#3d5bff', form = 'Pebble', R = 26, w = 1920, h = 1080 } = {}) {
    Object.assign(this, { colour, form, R, w, h, home: { x: w / 2, y: h - 60, R: 20 }, x: w / 2, y: h - 60, r: 20, tx: w / 2, ty: h - 60, tr: 20, spot: null, tipx: 0, tipy: 0, reach: 0, yaw: 0, pitch: 0, look: null, state: 'home', out: false, t: 0, past: [], mark: null, marks: [], frame: 0, rings: [], words: '', wordsOld: '', wordsAt: 9, lw: 0, la: 0, dip: 0, actor: new Actor('idle') });
  }
  /** What he is doing. The state shows in his eyes and in how he holds himself, the words are only for who wants to know. */
  be(state, words = '') {
    this.mute = !words; if (words && words !== this.words) { this.wordsOld = this.words; this.words = words; this.wordsAt = 0; }
    if (state === this.state) return; this.state = state; const play = { think: 'think', ask: 'curious', done: 'done', nod: 'nod', no: 'no' }[state] || 'idle'; if (this.actor.name !== play || play !== 'idle') this.actor.play(play);
  }
  /** Back into the isle, at once. */
  goHome(R = this.home.R) { this.out = false; this.spot = null; this.mark = null; this.marks = []; this.tx = this.home.x; this.ty = this.home.y; this.tr = this.home.R = R; }
  /** To a spot he is going to touch. box is the thing itself, so you see what he means before he does it. */
  aim(x, y, box = null) {
    this.out = true; this.tr = this.R; this.marks = []; const far = this.R * 1.95, sx = x > this.w - far * 1.6 ? -1 : 1, sy = y > this.h - far * 1.7 ? -1 : 1;
    this.spot = { x, y }; this.tx = x + sx * far * .66; this.ty = y + sy * far * .75; this.look = { x, y }; this.setMark(box);
  }
  setMark(b) { if (!b) { this.mark = null; return; } this.mark = b; if (!this.box) this.box = { x: b.x - 14, y: b.y - 14, w: b.w + 28, h: b.h + 28, a: 0 }; }
  /** Reads: his eyes go from thing to thing, and you see which. */
  read(list) { this.marks = list; this.markAt = 0; this.spot = null; }
  hover(x, y) { this.out = true; this.tr = this.R; this.spot = null; this.tx = x; this.ty = y; }
  tap(n = 1) { for (let i = 0; i < n; i++) this.rings.push({ x: this.spot?.x ?? this.x, y: this.spot?.y ?? this.y, t: -i * .16 }); this.dip = 1; this.wink = 0; }
  get there() { return Math.hypot(this.x - this.tx, this.y - this.ty) < 6; }

  step(dt) {
    this.t += dt; this.wordsAt += dt; const W = this.state === 'type' ? 14 : this.out ? 8.5 : 10, home = !this.out;
    if (home && !this.nested && Math.hypot(this.x - this.home.x, this.y - this.home.y) < 2) this.nested = true; if (!home) this.nested = false;
    if (this.nested) { this.x = this.home.x; this.y = this.home.y; this.vx = this.vy = 0; } else { ghostGlide(this, 'x', this.tx, W, dt); ghostGlide(this, 'y', this.ty, W * .86, dt); } ghostGlide(this, 'r', this.tr, 9, dt);
    const left = Math.hypot(this.x - this.tx, this.y - this.ty), near = this.spot && left < this.R * 1.6; this.dip = Math.max(0, this.dip - dt / .22);
    if (this.spot) { const w = near ? 16 : 40; ghostGlide(this, 'tipx', this.spot.x - this.x, w, dt); ghostGlide(this, 'tipy', this.spot.y - this.y, w, dt); }
    ghostGlide(this, 'reach', near ? 1 - .34 * Math.sin(this.dip * Math.PI) : 0, 15, dt);
    if (this.marks.length) { const i = Math.floor((this.markAt += dt) / .34); const m = this.marks[i % this.marks.length]; this.setMark(m); this.look = { x: m.x + m.w * (.2 + .6 * ((this.markAt / .34) % 1)), y: m.y + m.h / 2 }; }
    if (this.box) { const b = this.box, m = this.mark; if (m) { const pad = 5; for (const [k, v] of [['x', m.x - pad], ['y', m.y - pad], ['w', m.w + pad * 2], ['h', m.h + pad * 2]]) ghostGlide(b, k, v, 17, dt); } ghostGlide(b, 'a', m ? 1 : 0, m ? 14 : 18, dt); if (!m && b.a < .02) this.box = null; }
    const see = this.look, dx = see ? see.x - this.x : 0, dy = see ? see.y - this.y : 0, d = Math.hypot(dx, dy) || 1, k = clamp(d / 90);
    ghostGlide(this, 'yaw', see ? .62 * k * dx / d : 0, 13, dt); ghostGlide(this, 'pitch', see ? .5 * k * dy / d : 0, 13, dt);
    ghostGlide(this, 'frame', this.out ? 1 : 0, this.out ? 3.4 : 9, dt); ghostGlide(this, 'la', this.out && !this.mute ? 1 : 0, 12, dt); if (this.wide) { this.lw ||= this.wide; ghostGlide(this, 'lw', this.wide, 15, dt); ghostGlide(this, 'side', this.sideTo ?? 1, 13, dt); } this.rings = this.rings.filter(q => (q.t += dt) < .55);
    this.past.unshift([this.x, this.y, this.t]); while (this.past.length > 2 && this.t - this.past[this.past.length - 1][2] > .1) this.past.pop();
    const p = this.actor.step(dt), busy = ['move', 'tap', 'type', 'look'].includes(this.state), calm = this.state === 'think' ? 0 : 1; this.pose = { ...p, yaw: p.yaw * (see ? .35 : 1) + this.yaw * calm, pitch: p.pitch * (see ? .35 : 1) + this.pitch * calm, roll: p.roll * (busy ? .4 : 1) + clamp((this.vx || 0) / 5200, -.22, .22), x: p.x * .6, y: p.y * .6 };
    ghostGlide(this, 'squint', this.state === 'look' ? .2 : this.state === 'type' ? .16 : 0, 9, dt); if (this.wink < .24) { this.wink += dt; const o = blink(this.wink, [0], .24); this.pose.lidL = Math.min(this.pose.lidL, o); this.pose.lidR = Math.min(this.pose.lidR, o); } this.pose.low = clamp(p.low + this.squint); this.pose.top = clamp(p.top + this.squint * .8);
    return home;
  }

  /** The line round the screen. It starts at the isle, runs both ways and closes at the top. There: he is driving. Gone: you are. */
  paintFrame(c) {
    const k = this.frame; if (k < .004) return; const { w, h } = this, i = 3, r = 16, half = w / 2 + h + w / 2; c.save(); c.strokeStyle = this.colour; c.lineWidth = 6; c.lineCap = 'round'; c.setLineDash([half * k, half * 3]);
    for (const s of [1, -1]) { const X = v => s > 0 ? v : w - v; c.beginPath(); c.moveTo(w / 2, h - i); c.lineTo(X(w - i - r), h - i); c.quadraticCurveTo(X(w - i), h - i, X(w - i), h - i - r); c.lineTo(X(w - i), i + r); c.quadraticCurveTo(X(w - i), i, X(w - i - r), i); c.lineTo(w / 2, i); c.stroke(); }
    c.restore();
  }
  paint(c) {
    const { colour, box } = this; this.paintFrame(c);
    if (box && box.a > .02) { c.save(); c.globalAlpha = clamp(box.a); c.strokeStyle = colour; c.lineWidth = 3; pill(c, box.x, box.y, box.w, box.h, 12); c.stroke(); c.restore(); }
    for (const q of this.rings) if (q.t > 0) { const k = spring(q.t / .5), R = this.R; c.save(); c.globalAlpha = 1 - mj(q.t / .55); c.strokeStyle = colour; c.lineWidth = lerp(R * .42, 1, k); c.beginPath(); c.arc(q.x, q.y, lerp(R * .2, R * 1.35, k), 0, TAU); c.stroke(); c.restore(); }
    this.paintWords(c);
    // his tail: only there while he is fast, and it is still him, not something behind him
    const v = Math.hypot(this.vx || 0, this.vy || 0), n = this.past.length; if (v > 260 && n > 3 && this.state !== 'think') { const grow = clamp((v - 260) / 700); c.fillStyle = colour; for (let i = n - 1; i > 0; i--) { const [ax, ay] = this.past[i], [bx, by] = this.past[i - 1], S = 6; for (let s = 0; s < S; s++) { const u = (i - s / S) / (n - 1), q = this.r * lerp(.9, .16, Math.pow(u, .7)) * grow; if (q < 1.5) continue; c.beginPath(); c.arc(lerp(ax, bx, s / S), lerp(ay, by, s / S), q, 0, TAU); c.fill(); } } }
    if (this.pose) drawGhost(c, this.pose, colour, this.form, this.x, this.y, this.r, [this.tipx / this.r, this.tipy / this.r], this.reach);
  }
  paintWords(c) {
    if (this.la < .02 && !this.out) return; const size = Math.round(this.R * .6), H = size * 2.05; c.save(); c.font = `500 ${size}px Inter`; c.textBaseline = 'middle'; const right = this.tx + this.R * 1.35 + (this.wide || 0) < this.w - 12; this.wide = c.measureText(this.words).width + size * 1.8; this.lw ||= this.wide;
    this.side ??= right ? 1 : 0; if (this.la < .1) this.side = right ? 1 : 0; this.sideTo = right ? 1 : 0; const x = lerp(this.x - this.r * 1.32 - this.lw, this.x + this.r * 1.32, clamp(this.side)), y = Math.min(this.h - H - 12, this.y - H / 2 + this.r * .1), k = clamp(this.la);
    c.globalAlpha = k; c.fillStyle = '#17171a'; pill(c, x + (right ? -1 : 1) * (1 - k) * 14, y, this.lw, H); c.fill(); c.clip(); const swap = clamp(this.wordsAt / .16), t = swap < 1 && this.wordsOld ? 1 - swap : 0;
    c.fillStyle = '#ffffff'; if (t > 0) { c.globalAlpha = k * t; c.fillText(this.wordsOld, x + size * .9, y + H / 2 + 1 - size * .5 * (1 - t)); } c.globalAlpha = k * clamp((this.wordsAt - (this.wordsOld ? .08 : 0)) / .16); c.fillText(this.words, x + size * .9, y + H / 2 + 1); c.restore();
  }
}
