// The invite page. He sits alone at a small fire on the moon, next to an empty seat. A friend drops by, hard. Then the fire is twice as big.
const camp = (() => {
  const SEE = 2.7, HIDE = 3.35, OUT = 3.55, HIT = 4.25, WAKE = 5.75, SHAKE = 6.35, CLIMB = 6.6, UP = 7.5, FIRE = 8.1, STARS = 8.5, END = 13, G = 262, FX = 180, HX = 108, PX = 256, R = 33, Q = 30;
  const part = (t, a, b) => clamp((t - a) / (b - a)), soft = p => p <= 0 ? 0 : 1 - (1 + 6 * p) * Math.exp(-6 * p), rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const make = (n, c, at) => { const r = new Rock(n, c, { at }); Object.assign(r.gear, { glasses: false, hat: false, laptop: false, brush: false }); r.scale = 1; return r; }, him = make('Pebble', '#f4f4f4', 2), pal = make('Mint', '#2fc4b2', 1);
  const sky = Array.from({ length: 90 }, (_, i) => [rnd(i) * 440 - 40, rnd(i + 200) * 236 - 40, .5 + rnd(i + 400) * 1.1, rnd(i + 600) * 6]);
  const puffs = Array.from({ length: 40 }, (_, i) => { const a = Math.PI * (1.04 + .92 * rnd(i + 50)), v = 60 + 150 * rnd(i + 90); return { x: Math.cos(a) * v * 1.35, y: Math.sin(a) * v * .62, r: 13 + 24 * rnd(i + 130), d: .15 * rnd(i + 170), l: 1.5 + 1.1 * rnd(i + 210), c: ['#565663', '#666674', '#777786'][i % 3], front: i % 5 > 1 }; });
  const chips = Array.from({ length: 16 }, (_, i) => ({ x: (rnd(i + 300) - .5) * 330, y: -130 - 190 * rnd(i + 330), r: 2 + 3.4 * rnd(i + 360) }));
  // the sparks end up as a 2 and an x
  const LINE = [[[104, 58], [112, 46], [126, 41], [139, 48], [141, 62], [131, 76], [117, 90], [104, 102], [123, 102], [143, 102]], [[172, 66], [184, 78], [196, 90], [208, 102]], [[208, 66], [196, 78], [184, 90], [172, 102]]].map(L => L.map(([x, y]) => [x * 1.18 - 66, y * 1.18 - 16])), marks = LINE.flat();
  let t = 0, did = 0, c, S = null;
  const dot = (x, y, r, f) => { if (r <= 0) return; c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }, oval = (x, y, a, b, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); c.fill(); }, box = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const hills = (base, bumps, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(-160, 900); for (let x = -160; x <= 520; x += 8) c.lineTo(x, base + bumps.reduce((s, [a, w, o]) => s + a * Math.sin(x / w + o), 0)); c.lineTo(520, 900); c.fill(); };
  const crater = (x, y, a, b, dark, lip) => { oval(x, y + b * .28, a * 1.07, b * 1.1, lip); oval(x, y, a, b, dark); };
  const flame = (x, y, s, lean) => { if (s < .03) return; [[1, '#ff6b4a', 0], [.68, '#ff9a3c', 1.3], [.38, '#ffd97a', 2.6]].forEach(([k, f, o]) => { const w = 15 * s * k, h = 46 * s * k * (1 + .07 * Math.sin(t * 11 + o)), tip = lean * h + 4 * s * k * Math.sin(t * 7.3 + o), sway = 2.4 * s * k * Math.sin(t * 9.1 + o * 2); c.fillStyle = f; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x - w * 1.5, y, x - w * 1.25 + sway, y - h * .5, x + tip * .55 - w * .25, y - h * .72); c.quadraticCurveTo(x + tip * .9, y - h * .9, x + tip, y - h); c.quadraticCurveTo(x + tip * .9 + w * .5, y - h * .78, x + tip * .4 + w * .8, y - h * .55); c.bezierCurveTo(x + w * 1.45 + sway, y - h * .3, x + w * 1.35, y, x, y); c.fill(); }); };

  /** One moment of it. w and h is the canvas, top is where the sky may start to matter. */
  const paint = (cv, w, h, dt, top2 = 0) => {
    const d = Math.min(devicePixelRatio || 1, 3), CW = Math.round(w * d), CH = Math.round(h * d); c = cv.getContext('2d'); if (cv.width !== CW || cv.height !== CH) { cv.width = CW; cv.height = CH; }
    if (still) t = 11; else { t += dt; if (t > END) { t -= END; did = 0; } }
    const cue = (n, at, f) => { if (did < n && t >= at) { did = n; f(); } };
    cue(1, .3, () => { him.actor.play('idle'); pal.actor.play('idle'); }); cue(2, 1.0, () => him.feel('bored')); cue(3, SEE + .15, () => him.actor.play('idle')); cue(4, OUT + .12, () => { him.feel('shocked'); pal.feel('scared'); }); cue(5, HIT + .1, () => him.actor.play('idle')); cue(6, WAKE - .1, () => pal.feel('dizzy')); cue(7, UP + .35, () => { him.feel('happy'); pal.feel('happy'); }); cue(8, STARS + 1.3, () => { him.feel('love'); }); cue(9, STARS + 1.6, () => pal.feel('party'));

    // the camera: it comes closer, gets a kick, and backs off to show the sky
    const kick = t > HIT ? Math.exp(-4.2 * (t - HIT)) : 0, zoom = 1.02 + .13 * mj(t / 3.4) - .13 * mj((t - 7.4) / 2.2), camX = -16 * mj(t / 3) + 16 * mj((t - 3.4) / 1.1) + 7 * kick * Math.sin(t * 46), camY = 7 * kick * Math.sin(t * 57) - 5 * mj((t - 7.6) / 2);
    const k = Math.max(w / 360, .1), at = p => { const z = 1 + (zoom - 1) * p; return [k * z, w / 2 - (180 + camX * p) * k * z, top2 + 176 * k - (176 + camY * p) * k * z]; }, layer = p => { const [z, x, y] = at(p); c.setTransform(d * z, 0, 0, d * z, x * d, y * d); S = [z, x, y]; return S; }, rock = (r, x, y, q, p) => { const [z, X, Y] = S; r.put(c, d, X + x * z, Y + y * z, q * z, r.gear, p); layer(1); };
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#17171a'; c.fillRect(0, 0, CW, CH);

    const gone = t > HIT ? 1 - .78 * Math.exp(-1 * Math.max(0, t - HIT - .5)) * 1 : 1, big = soft(part(t, FIRE, FIRE + 1.4)), low = t > HIT && t < FIRE ? .3 + .2 * part(t, HIT + 1.5, FIRE) : 1, fire = (t < HIT ? .82 : t < FIRE ? .82 * low : lerp(.41, 1.72, big)) * (1 + .03 * Math.sin(t * 13)), lit = t < HIT ? 1 : t < FIRE ? .45 : .45 + 1.0 * big, lamps = t < HIT ? 1 : t < FIRE ? (Math.sin(t * 40) > .2 && t < HIT + .7 ? 1 : 0) : clamp((t - FIRE) * 2);

    // far away
    layer(.06); for (const [x, y, r, o] of sky) { c.globalAlpha = .45 + .4 * Math.sin(t * 1.3 + o); dot(x, y, r, '#d8d8e6'); } c.globalAlpha = 1;
    // the friend, still a spark, on the way behind the planet
    if (t > SEE && t < HIDE) { const p = part(t, SEE, HIDE), x = lerp(372, 268, p), y = lerp(6, 62, p); c.strokeStyle = '#ffd97a'; c.lineCap = 'round'; c.lineWidth = 1.6 + p; c.globalAlpha = .8; c.beginPath(); c.moveTo(x + 26, y - 14); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; dot(x, y, 2 + 1.6 * p, '#fff0dc'); }
    layer(.12); { const X = 262, Y = 74; c.strokeStyle = '#5d4f8f'; c.lineWidth = 7; const ring = (a, b) => { c.beginPath(); c.ellipse(X, Y, 72, 17, -.32, a, b); c.stroke(); }; ring(Math.PI, TAU); dot(X, Y, 42, '#40376a'); c.save(); c.beginPath(); c.arc(X, Y, 42, 0, TAU); c.clip(); c.translate(X, Y); c.rotate(-.32); box(-50, -20, 100, 9, 4, '#4b4079'); box(-50, 2, 100, 14, 6, '#4b4079'); box(-50, 25, 100, 6, 3, '#4b4079'); c.restore(); ring(0, Math.PI); }
    layer(.3); hills(196, [[9, 46, .4], [5, 19, 2]], '#22222b'); [[70, 205, 13, 3], [214, 206, 17, 4], [318, 201, 10, 2.6]].forEach(q => crater(...q, '#1c1c24', '#2a2a35'));
    layer(.55); hills(216, [[7, 62, 2.2], [3, 23, 1]], '#2b2b37'); [[196, 226, 19, 4.4], [300, 221, 14, 3.4]].forEach(q => crater(...q, '#23232d', '#363645'));
    // his tent, and a string of lamps
    { const X = 49, Y = 232; c.fillStyle = '#a34a37'; c.beginPath(); c.moveTo(X - 40, Y); c.quadraticCurveTo(X - 10, Y - 26, X - 3, Y - 47); c.quadraticCurveTo(X, Y - 54, X + 3, Y - 47); c.quadraticCurveTo(X + 10, Y - 26, X + 40, Y); c.quadraticCurveTo(X, Y + 7, X - 40, Y); c.fill(); c.fillStyle = '#c25a42'; c.beginPath(); c.moveTo(X, Y - 51); c.quadraticCurveTo(X + 3, Y - 52, X + 4, Y - 46); c.quadraticCurveTo(X + 11, Y - 26, X + 40, Y); c.quadraticCurveTo(X + 22, Y + 4, X + 6, Y + 4); c.quadraticCurveTo(X + 4, Y - 26, X, Y - 51); c.fill();
      c.fillStyle = lamps ? '#ffcf7a' : '#4a2b26'; c.beginPath(); c.moveTo(X - 2, Y - 33); c.quadraticCurveTo(X + 11, Y - 14, X + 14, Y + 3); c.quadraticCurveTo(X, Y + 5, X - 13, Y + 3); c.quadraticCurveTo(X - 9, Y - 14, X - 2, Y - 33); c.fill();
      box(136, 176, 3.4, 54, 1.7, '#4a4a57'); c.strokeStyle = '#4a4a57'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X, Y - 50); c.quadraticCurveTo(94, 209, 137.6, 178); c.stroke(); for (let i = 1; i < 6; i++) { const p = i / 6, x = (1 - p) ** 2 * X + 2 * p * (1 - p) * 94 + p * p * 137.6, y = (1 - p) ** 2 * (Y - 50) + 2 * p * (1 - p) * 209 + p * p * 178; if (lamps) { c.globalAlpha = .22 * lamps; dot(x, y + 4, 9, '#ffcf7a'); c.globalAlpha = 1; } dot(x, y + 4, 3.4, lamps ? ['#ffd97a', '#ff9a8a', '#8fe3d6'][i % 3] : '#4a4a57'); } }

    // the ground they sit on, with the light of the fire on it
    layer(1); hills(240, [[3.4, 74, .6], [1.6, 27, 2]], '#363643');
    [[330, 300, 25, 6], [40, 306, 34, 8], [206, 322, 20, 5], [120, 356, 44, 11], [300, 372, 52, 13]].forEach(q => crater(...q, '#2d2d38', '#42424f'));
    c.save(); c.beginPath(); c.rect(-200, 243, 800, 700); c.clip(); [[150, 40, '#403c45'], [108, 28, '#514546'], [66, 17, '#6b5145']].forEach(([a, b, f], i) => { const s = lit * (1 + .02 * Math.sin(t * 10 + i)); oval(FX, G + 5, a * s, b * s, f); }); c.restore();

    // the hole he makes
    const hole = t > HIT ? soft(part(t, HIT, HIT + .35)) : 0, hy = G + 1; if (hole) { oval(PX, hy + 4, 50 * hole, 14 * hole, '#5a5a69'); oval(PX, hy, 44 * hole, 10.5 * hole, '#22222a'); } else { box(PX - 25, G - 7, 50, 14, 7, '#5a5a69'); box(PX - 25, G - 7, 50, 8, 4, '#6d6d7d'); }

    const air = part(t, OUT, HIT), flying = t > OUT && t < HIT, path = p => { const q = p * p, a = [206, 86], b = [118, 26], e = [PX, G - Q + 8]; return [(1 - q) ** 2 * a[0] + 2 * q * (1 - q) * b[0] + q * q * e[0], (1 - q) ** 2 * a[1] + 2 * q * (1 - q) * b[1] + q * q * e[1]]; };
    // Pebble. Eyes on the seat, then on the thing in the sky, then full of dust
    const [ax, ay] = flying ? path(air) : t < HIDE ? [lerp(372, 268, part(t, SEE, HIDE)), 30] : [206, 86], dirty = t > HIT + .25 && t < SHAKE + .45 ? 1 - part(t, SHAKE, SHAKE + .45) : 0, shove = t > HIT ? -9 * soft(part(t, HIT, HIT + .4)) + 9 * soft(part(t, UP, UP + 1)) : 0;
    him.look = t < .9 ? [.35, .25] : t < 1.7 ? [.72, .06] : t < SEE + .2 ? [.3, .4] : t < HIT ? [clamp((ax - HX) / 190, -.6, .7), clamp((ay - G) / 280, -.7, .3)] : t < SHAKE ? [0, 0] : t < CLIMB ? [.1, 0] : t < STARS + .4 ? [.7, 0] : t < STARS + 2.9 ? [.3, -.62] : [.7, 0];
    him.body = dirty > .02 ? hex(rgbOf('#f4f4f4').map((v, i) => lerp(v, [142, 142, 154][i], dirty))) : '#f4f4f4'; him.tint = rgbOf(him.body);
    const p = him.step(dt); p.x = 0; p.y = 0; const sulk = t > .8 && t < SEE ? .72 : 1, shut = t > HIT + .02 && t < WAKE ? 0 : t < WAKE + .25 && t > HIT ? part(t, WAKE, WAKE + .25) : 1; p.lidL *= sulk * shut; p.lidR *= sulk * (t > HIT && t < WAKE + .75 ? part(t, WAKE + .5, WAKE + .75) : 1); p.size = Math.min(p.size, 1.1); if (t > SHAKE && t < SHAKE + .6) p.roll += .3 * Math.sin((t - SHAKE) * 38) * (1 - part(t, SHAKE, SHAKE + .6)); p.roll += -.16 * kick;
    const hx = HX + shove, hy2 = G - R; rock(him, hx, hy2, R, p);
    if (t > HIT + .3) { const n = p.roll, X = hx + Math.sin(n) * R, Y = hy2 - Math.cos(n) * R; c.save(); c.translate(X, Y); c.rotate(n); c.beginPath(); c.moveTo(-16, 6); c.quadraticCurveTo(-13, -5, -5, -5); c.quadraticCurveTo(1, -11, 7, -4); c.quadraticCurveTo(14, -3, 15, 6); c.quadraticCurveTo(0, -2, -16, 6); c.fillStyle = '#8e8e9a'; c.fill(); c.restore(); }      // one little heap stays on his head

    // the fire, with stones around it
    [[-22, -3], [-8, -7], [9, -7], [23, -3]].forEach(([u, v]) => oval(FX + u, G + v, 7, 5, '#4b4b58')); c.lineCap = 'round'; [[-15, 3, 13, -5, '#6e4630'], [15, 3, -13, -5, '#84543a']].forEach(([a, b, e, f, q]) => { c.strokeStyle = q; c.lineWidth = 7; c.beginPath(); c.moveTo(FX + a, G + b); c.lineTo(FX + e, G + f); c.stroke(); });
    flame(FX, G - 1, fire, t > HIT ? -1.1 * Math.exp(-3 * (t - HIT)) : .05 * Math.sin(t * 2.1)); [[-26, 5], [-10, 9], [8, 9], [25, 5]].forEach(([u, v]) => oval(FX + u, G + v, 8, 5.4, '#5e5e6d'));

    // the friend: out from behind the planet, down, into the ground, and out again
    if (flying) { const [bx, by] = path(Math.max(0, air - .05)), a = Math.atan2(ay - by, ax - bx), q = lerp(4, Q, air * air), L = q * (2.6 + .3 * Math.sin(t * 40)); c.save(); c.translate(ax, ay); c.rotate(a); [[1.18, 1, '#ff6b4a'], [.9, .74, '#ff9a3c'], [.58, .5, '#ffd97a']].forEach(([m, l, f]) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, -q * m); c.quadraticCurveTo(-L * l * .7, -q * m * .8, -L * l, 0); c.quadraticCurveTo(-L * l * .7, q * m * .8, 0, q * m); c.arc(0, 0, q * m, Math.PI / 2, -Math.PI / 2, true); c.fill(); }); c.restore(); const o = pal.step(dt); o.x = o.y = 0; o.size = 1; o.roll += air * 9; rock(pal, ax, ay, q, o); }
    else if (t > HIT) {
      const rise = soft(part(t, WAKE - .5, WAKE + .5)), out = mj((t - CLIMB) / (UP - CLIMB)), y = lerp(lerp(G + 25, G - 8, rise), G - Q + 6, out) - 13 * Math.sin(out * Math.PI), x = PX - 4 * out; pal.look = t < UP ? null : t < STARS + .5 ? [-.7, 0] : t < STARS + 2.9 ? [-.35, -.62] : [-.7, 0];
      const o = pal.step(dt); o.x = o.y = 0; o.size = Math.min(o.size, 1.1); o.roll += out > 0 && out < 1 ? -.5 * Math.sin(out * Math.PI * 2) : 0; c.save(); if (out < .55) { c.beginPath(); c.rect(PX - 120, -300, 240, hy + 300); c.ellipse(PX, hy, 44, 10.5, 0, 0, Math.PI); c.clip(); } const [z, X, Y] = S; if (rise > .02) pal.put(c, d, X + x * z, Y + y * z, Q * z, pal.gear, o); c.restore(); layer(1);
    }

    // dust and bits
    if (t > HIT) { const q0 = t - HIT; for (const u of puffs) { const q = q0 - u.d; if (q < 0 || q > u.l) continue; const e = 1 - Math.exp(-3.4 * q), s = Math.min(1, q * 7) * (1 - mj((q - u.l * .45) / (u.l * .55))); dot(PX + u.x * e - (u.front ? 34 * e : 0), G - 6 + u.y * e - 8 * q, u.r * s * 1.35, u.c); } for (const u of chips) { const y = G - 8 + u.y * q0 + 360 * q0 * q0; if (y < G + 12) dot(PX + u.x * q0, y, u.r, '#777786'); } if (q0 < .09) { c.globalAlpha = .8; dot(PX, G - 14, 96, '#fff0dc'); c.globalAlpha = 1; } }
    if (t > SHAKE && t < SHAKE + 1.1) for (let i = 0; i < 12; i++) { const q = t - SHAKE - .03 * i; if (q < 0) continue; const a = i * .55 + 3; dot(hx + Math.cos(a) * (R + 46 * q), hy2 + Math.sin(a) * (R + 26 * q) + 70 * q * q, 4.6 * (1 - part(q, .25, .8)), '#8e8e9a'); }

    // sparks: a few at first, then all of them, up into the sky
    for (let i = 0; i < 7; i++) { const q = (t * .55 + i / 7) % 1, s = lit > .9 ? 1 : 0; dot(FX + 11 * Math.sin(q * 7 + i * 2), G - 34 * Math.max(1, fire) - 62 * q, 1.7 * (1 - q) * s, '#ffb35c'); }
    if (t > STARS - .2) { const [z, X, Y] = S, fade = 1 - mj((t - END + 1) / .8), sit = marks.map(([x, y], i) => { const q = mj((t - STARS + .2 - i * .045) / 1.25), sw = (1 - q) * 30 * Math.sin(q * 6 + i); return [lerp(FX + (rnd(i) - .5) * 20, x, q) + sw, lerp(G - 52, y, q), q]; }); let n = 0;
      c.globalAlpha = .55 * soft(part(t, STARS + 1.7, STARS + 2.5)) * fade; c.strokeStyle = '#ffd97a'; c.lineWidth = 1.7; c.lineJoin = c.lineCap = 'round'; for (const L of LINE) { c.beginPath(); L.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); } c.globalAlpha = fade; for (const [x, y, q] of sit) { if (q <= 0) { n++; continue; } dot(x, y, 2.5 + .7 * Math.sin(t * 4 + n++), q < 1 ? '#ff9a3c' : '#ffe6ad'); } c.globalAlpha = 1; }

    // close to us, dark
    layer(1.7); [[-6, 300, 52, 30], [38, 316, 40, 20], [372, 306, 56, 34], [322, 322, 36, 18]].forEach(([x, y, a, b]) => oval(x, y + 12, a, b, '#1f1f26'));
    // from black, to black
    const dim = Math.max(1 - mj(t / .5), mj((t - END + .5) / .45)); if (dim > 0 && !still) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = dim; c.fillStyle = '#17171a'; c.fillRect(0, 0, CW, CH); c.globalAlpha = 1; }
  };
  return { paint, him, pal, reset: () => { t = 0; did = 0; }, get at() { return t; } };
})();
