// Happy New Year. All your Rocks stand on the moon and watch the fireworks. The first one turns into the year. Touch the sky for more.
// Everything is flat colour. It reads as deep because of what is in front of what, and because the sparks are really on a ball: near ones big and light, far ones small and dark.
const year = (() => {
  const BOOM = 1.55, WRITE = 2.35, DYE2 = [['#ffd23c', '#b98a1c'], ['#ff7eb6', '#a8487a'], ['#5fd068', '#37843f'], ['#4f9bff', '#2d5fa8'], ['#ff6b4a', '#a83f28'], ['#fff0dc', '#a59a8b']];
  const rnd = i => { const v = Math.sin(i * 91.7 + 4.3) * 43758.5453; return v - Math.floor(v); }, soft = p => p <= 0 ? 0 : 1 - (1 + 6 * p) * Math.exp(-6 * p), ball = Array.from({ length: 54 }, (_, i) => { const y = 1 - 2 * (i + .5) / 54, q = Math.sqrt(1 - y * y), a = i * 2.399963; return [q * Math.cos(a), y, q * Math.sin(a)]; });
  const stars = Array.from({ length: 80 }, (_, i) => [rnd(i), rnd(i + 200) * .6, .6 + rnd(i + 400), rnd(i + 600) * 6]);
  let t = 0, c, w = 0, h = 0, crew = [], dots = [], fire = [], next = 0, did = 0, n = 2027, glow = [0, '#ffd23c'];
  /** The year as dots, and where each one flies first. */
  const spell = () => {
    const k = Math.min(w / 360, 1.25), H2 = Math.round(112 * k), cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }); cv.width = Math.round(w); cv.height = H2 * 1.3; g.font = `500 ${H2}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w / 2, cv.height / 2);
    const D = g.getImageData(0, 0, cv.width, cv.height).data, s = 6.1 * k; dots = []; for (let y = s / 2, row = 0; y < cv.height; y += s * .87, row++) for (let x = (row % 2) * s / 2; x < w; x += s) if (D[(Math.floor(y) * cv.width + Math.floor(x)) * 4 + 3] > 130) dots.push([x, y - cv.height / 2]);
    const sky = h * .25; dots = dots.map(([x, y], i) => { const b = ball[(i * 7) % ball.length], r = (.55 + .5 * rnd(i)) * 128 * k; return { x, y: sky + y, bx: w / 2 + b[0] * r, by: sky + b[1] * r, z: b[2], r: 2.55 * k, d: rnd(i + 50) * .5, c: DYE2[Math.floor(rnd(i + 90) * 3.2) % 4], o: rnd(i + 30) * 6 }; }).sort((a, b) => a.z - b.z);
  };
  /** Everybody comes. Up to four in front, the rest on the hill behind. */
  const open = (rocks, y) => {
    n = y; t = 0; did = 0; next = 5.2; fire = []; dots = []; w = h = 0; glow = [0, '#ffd23c'];
    const L = rocks.slice(0, 9), front = L.slice(0, 4), back = L.slice(4), row = (R, k, y0, size) => R.map((q, i) => { const r = new Rock(q.name, q.body, { at: i * 1.7 + 1 }); Object.assign(r.gear, { ...q.gear, laptop: false, brush: false, pop: {}, time: i * 1.3 }); r.scale = 1; r.x2 = .5 + (i - (R.length - 1) / 2) * k + (rnd(i + 5 + size) - .5) * .02; r.y2 = y0 + (i % 2) * .014; r.size = size * (1 - (i % 3) * .07); return r; });
    crew = [row(back, .18, .515, 17), row(front, front.length > 3 ? .235 : .27, .6, front.length > 1 ? 36 : 48)];
  };
  const shoot = (x, y, size = 1) => { if (fire.length < 7) fire.push({ x, y, x0: x + (w / 2 - x) * .3, t: 0, up: .75, R: 74 * size * Math.min(w / 360, 1.3), c: DYE2[Math.floor(rnd(t * 100 + x) * 5.99)] }); };
  const dot = (x, y, r, f) => { if (r <= .15) return; c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }, mix = (a, b, q) => { const A = rgbOf(a), B = rgbOf(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], q))).join()})`; };
  const hill = (base, bumps, f) => { const top = x => base + bumps.reduce((s, [a, b, o]) => s + a * Math.sin(x / w * b + o), 0), draw2 = (up, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 6; x += 6) c.lineTo(x, top(x) + up); c.lineTo(w + 6, h); c.fill(); }; draw2(0, mix(f, glow[1], .5 * glow[0])); draw2(3.5, f); };      // the light of the last one lies along the edge
  const hole = (x, y, a, f) => { c.fillStyle = mix(f[1], glow[1], .12 * glow[0]); c.beginPath(); c.ellipse(x, y + a * .07, a * 1.08, a * .29, 0, 0, TAU); c.fill(); c.fillStyle = f[0]; c.beginPath(); c.ellipse(x, y, a, a * .25, 0, 0, TAU); c.fill(); };

  const paint = (cv, W2, H2, dt) => {
    const d = Math.min(devicePixelRatio || 1, 3), CW = Math.round(W2 * d), CH = Math.round(H2 * d); c = cv.getContext('2d'); if (cv.width !== CW || cv.height !== CH) { cv.width = CW; cv.height = CH; } if (w !== W2 || h !== H2) { w = W2; h = H2; spell(); }
    t = still ? 9 : t + dt; const every = f => crew.flat().forEach(f), cue = (i, at, f) => { if (did < i && t >= at) { did = i; f(); } }, k = w / 360, sky = h * .25;
    cue(1, BOOM, () => { glow = [1, DYE2[0][0]]; if (!still) every((r, i) => after(rnd(i) * .18, () => r.feel(['shocked', 'excited', 'surprised'][i % 3]))); }); cue(2, WRITE + 1.1, () => { if (!still) every((r, i) => after(rnd(i + 3) * .5, () => r.feel(['happy', 'party', 'love'][i % 3]))); });
    if (t > next && !still) { next = t + 1.5 + rnd(Math.floor(t * 10)) * 1.3; const s = rnd(Math.floor(t * 7) + 9); shoot(w * (.14 + .72 * s), h * (rnd(Math.floor(t * 13) + 2) > .45 ? .1 : .4), .55 + .3 * s); }
    glow[0] *= Math.exp(-dt * 1.5);
    c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = '#17171a'; c.fillRect(0, 0, w, h);
    for (const [x, y, r, o] of stars) dot(x * w, y * h, r * (.8 + .3 * Math.sin(t * 1.2 + o)), '#5d5d6b');
    // the Earth, coming up behind the hills
    { const X = w * .8, Y = h * .462, R = 47 * k; dot(X, Y, R, '#2f6fc4'); c.save(); c.beginPath(); c.arc(X, Y, R, 0, TAU); c.clip(); c.fillStyle = '#4fa86a'; for (const [x, y, a, b, q] of [[-.42, -.5, .42, .26, .5], [-.1, -.18, .2, .3, -.4], [.55, -.34, .34, .2, .3], [.62, .1, .2, .34, .1]]) { c.beginPath(); c.ellipse(X + x * R, Y + y * R, a * R, b * R, q, 0, TAU); c.fill(); } c.fillStyle = '#e9f2ff'; c.beginPath(); c.ellipse(X, Y - R, R * .5, R * .16, 0, 0, TAU); c.fill(); c.fillStyle = '#23518f'; c.beginPath(); c.arc(X, Y, R, 0, TAU); c.arc(X - R * .3, Y - R * .22, R * 1.02, 0, TAU, true); c.fill('evenodd'); c.restore(); }

    // the others
    for (const f of fire) { f.t += dt; const y0 = h * .56; if (f.t < f.up) { const p = f.t / f.up, e = 1 - (1 - p) * (1 - p); dot(lerp(f.x0, f.x, e), lerp(y0, f.y, e), 2.6 * k, f.c[0]); continue; }
      if (!f.hot) { f.hot = true; glow = [.9, f.c[0]]; } const s = f.t - f.up, b = soft(s * 1.25), go2 = mj((s - .75) / .95), y1 = f.y + 15 * k * s * s; c.lineCap = 'round';
      for (const near of [0, 1]) { c.strokeStyle = near ? f.c[0] : f.c[1]; for (const [x, y, z] of ball) if ((z > 0) === !!near) { const a = f.R * b, r = (2.5 + 1.3 * z) * k * (1 - go2); if (r < .2) continue; const q = lerp(.72, 1, go2); c.lineWidth = r * 1.6; c.beginPath(); c.moveTo(f.x + x * a * q, y1 + y * a * q); c.lineTo(f.x + x * a, y1 + y * a); c.stroke(); } } f.dead = go2 >= 1; }
    fire = fire.filter(f => !f.dead);
    // the first one goes up, and becomes the year
    if (t < BOOM) { const p = clamp((t - .45) / (BOOM - .45)), e = 1 - (1 - p) * (1 - p), y = lerp(h * .56, sky, e); if (p > 0) { c.strokeStyle = '#ffd23c'; c.lineCap = 'round'; c.lineWidth = 3 * k; c.beginPath(); c.moveTo(w / 2, Math.min(h * .56, y + 34 * k * (1 - p) + 4)); c.lineTo(w / 2, y); c.stroke(); dot(w / 2, y, 3.6 * k, '#fff0dc'); } }
    else for (const q of dots) { const b = soft((t - BOOM) * 1.15), g = mj((t - WRITE - q.d) / 1.1), fall = 16 * k * Math.max(0, t - BOOM) * (1 - g), x = lerp(lerp(w / 2, q.bx, b), q.x, g), y = lerp(lerp(sky, q.by, b) + fall, q.y, g), z = q.z * (1 - g); dot(x, y, q.r * (1 + .5 * z) * (g > .99 ? 1 + .12 * Math.sin(t * 2.4 + q.o) : 1), z < -.15 ? q.c[1] : q.c[0]); }

    // the moon, and everybody on it. They watch whatever is up there
    const eye2 = fire.at(-1), see = t < .5 ? null : t < BOOM ? [w / 2, lerp(h * .5, sky, mj((t - .45) / 1.1))] : eye2 ? [eye2.x, eye2.y] : [w / 2, sky], stand = L => { Rock.together(() => L.forEach(r => { const x = r.x2 * w, y = r.y2 * h; r.look = see && [clamp((see[0] - x) / w * 1.1, -.6, .6), -clamp((y - see[1]) / h * 1.5, .1, .52)]; r.step(dt); r.put(c, d, x, y - r.size * k * .96, r.size * k); })); c.setTransform(d, 0, 0, d, 0, 0); };
    hill(h * .5, [[h * .012, 8, .6], [h * .005, 21, 2]], '#24242d'); [[.16, .535, 15], [.62, .53, 11]].forEach(([x, y, a]) => hole(x * w, y * h, a * k, ['#1d1d25', '#2d2d38'])); stand(crew[0]);
    hill(h * .565, [[h * .014, 5, 2.4], [h * .004, 17, 1]], '#30303b'); [[.1, .635, 22], [.87, .62, 17], [.47, .665, 26]].forEach(([x, y, a]) => hole(x * w, y * h, a * k, ['#272731', '#3b3b48'])); stand(crew[1]);
  };
  return { open, paint, shoot, get at() { return t; }, get crew() { return crew; } };
})();
