// The isle: the dark pill at the bottom of the screen. He lives in it, he comes back to it to ask you something, and the
// button that stops him is always there. Drawn here for the film and the app alike. In the app real buttons lie on top.
class Isle {
  constructor({ x, y, name = 'Pebble' }) { Object.assign(this, { x, y, name, mode: 'rest', title: name, line: '', w: 0, h: 0, a: 1, at: 9, old: null, press: {}, hit: {} }); }
  /** rest, work, ask, yours, done */
  to(mode, title, line = '', yes = 'Yes', no = 'No') { if (mode === this.mode && title === this.title && line === this.line) return; if (mode !== this.mode) this.old = { mode: this.mode, title: this.title, line: this.line, yes: this.yes, no: this.no }, this.at = 0; Object.assign(this, { mode, title, line, yes, no }); }
  size(c) {
    c.font = '500 16px Inter'; const t = c.measureText(this.title).width; c.font = '500 14px Inter'; const l = c.measureText(this.line).width, words = Math.max(t, l); this.bw = {};
    c.font = '500 16px Inter'; const b = s => c.measureText(s).width + 40;
    if (this.mode === 'ask') { this.bw = { yes: b(this.yes), no: b(this.no) }; return [Math.max(96 + words + 34, this.bw.yes + this.bw.no + 40), 164]; }
    if (this.mode === 'yours') { this.bw = { yes: b(this.yes) }; return [66 + words + 24 + this.bw.yes + 62, 64]; }
    return [66 + words + (this.mode === 'work' ? 18 + 48 + 54 : 30), 64];
  }
  /** Where he sits, for the ghost. */
  get seat() { const big = this.mode === 'ask', w = this.tw || 200, h = this.th || 64; return { x: this.x - w / 2 + (big ? 52 : 33), y: this.y - h + (big ? 52 : 32), R: big ? 32 : 20 }; }
  measure(c) { [this.tw, this.th] = this.size(c); }
  step(dt) { this.at += dt; ghostGlide(this, 'w', this.tw || 200, 12, dt); ghostGlide(this, 'h', this.th || 64, 12, dt); for (const k in this.press) this.press[k] = Math.max(0, this.press[k] - dt / .25); }
  paint(c, colour, away) {
    const { x, y, w, h } = this, X = x - w / 2, Y = y - h; c.save(); c.globalAlpha = this.a; c.fillStyle = '#17171a'; pill(c, X, Y, w, h, 32); c.fill(); c.clip();
    if (this.mode !== 'ask' && away) { c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(X + 33, Y + 32, 17, 0, TAU); c.fill(); }            // his seat, while he is out
    const k = clamp((this.at - .07) / .2); if (k < 1 && this.old) this.inside(c, this.old, X, Y, w, h, colour, 1 - clamp(this.at / .1)); this.inside(c, this, X, Y, w, h, colour, k); c.restore();
  }
  inside(c, s, X, Y, w, h, colour, k) {
    if (k <= 0) return; c.globalAlpha = this.a * k; c.textBaseline = 'middle'; const ask = s.mode === 'ask', tx = X + (ask ? 100 : 66), ty = Y + (ask ? 52 : 32), two = s.line; const mine = s === this; if (mine) this.hit = {};
    c.fillStyle = '#ffffff'; c.font = '500 16px Inter'; c.fillText(s.title, tx, two ? ty - 10 : ty + 1); if (two) { c.fillStyle = '#9b9ba6'; c.font = '500 14px Inter'; c.fillText(two, tx, ty + 12); }
    const button = (id, label, bx, by, bw, bh, white) => { const p = 1 - .06 * Math.sin((this.press[id] || 0) * Math.PI); c.save(); c.translate(bx + bw / 2, by + bh / 2); c.scale(p, p); c.fillStyle = white ? '#ffffff' : '#2b2b30'; pill(c, -bw / 2, -bh / 2, bw, bh); c.fill(); c.fillStyle = white ? '#17171a' : '#ffffff'; if (label) { c.font = '500 16px Inter'; c.textAlign = 'center'; c.fillText(label, 0, 1); } else { pill(c, -6, -6, 12, 12, 3); c.fill(); } c.restore(); if (mine) this.hit[id] = { x: bx, y: by, w: bw, h: bh }; };
    const b = this.bw || {}; if (ask) { const by = Y + h - 60, gap = 8, all = w - 32 - gap; button('no', s.no, X + 16, by, all / 2, 44, false); button('yes', s.yes, X + 16 + all / 2 + gap, by, all / 2, 44, true); return; }
    if (s.mode === 'work' || s.mode === 'yours') { button('stop', '', X + w - 54, Y + 10, 44, 44, false); if (s.mode === 'yours') button('yes', s.yes, X + w - 62 - (b.yes || 100), Y + 10, b.yes || 100, 44, true); else { c.fillStyle = '#6f6f7a'; c.font = '500 13px Inter'; c.textAlign = 'right'; c.fillText('Esc', X + w - 64, Y + 33); c.textAlign = 'left'; } }
  }
}
