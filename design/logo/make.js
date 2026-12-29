// Draws the logo from the real Rock (same eye math as index.html): node design/logo/make.js. DotMoon picked this exact drawing.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const src = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const eyeSrc = src.slice(src.indexOf('function eye('), src.indexOf('const HALF'));
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eye = new Function('lerp', 'clamp', eyeSrc + 'return eye')(lerp, clamp), H = Math.PI / 2;

function rock(cx, cy, r, body, ink, { yaw = 0, pitch = 0, roll = 0, size = 1, happy = 0 } = {}) {
  const f = n => +n.toFixed(1), eyes = [-1, 1].map(s => 'M' + eye(1, size, happy).map(([x, y]) => {
    const lon = clamp(yaw + s * .38 + x, -H, H), lat = pitch - .06 + y;
    return f(r * Math.sin(lon) * Math.cos(lat)) + ' ' + f(r * Math.sin(lat));
  }).join('L') + 'Z').join('');
  return `<g transform="translate(${cx} ${cy}) rotate(${roll})"><circle r="${r}" fill="${body}"/><path d="${eyes}" fill="${ink}"/></g>`;
}
// Round black glasses, wrapped around the same ball: rims, bridge and arms are points on the sphere, a little above it.
function glasses(cx, cy, r, ink, { yaw = 0, pitch = 0, roll = 0 } = {}, S = .395, L = .315, T = 46, lift = 1.035) {
  const at = (lon, lat) => { // turn the head: first up or down, then to the side
    let x = Math.sin(lon) * Math.cos(lat), y = Math.sin(lat), z = Math.cos(lon) * Math.cos(lat); const p = pitch - .06;
    [y, z] = [y * Math.cos(p) + z * Math.sin(p), z * Math.cos(p) - y * Math.sin(p)]; [x, z] = [x * Math.cos(yaw) + z * Math.sin(yaw), z * Math.cos(yaw) - x * Math.sin(yaw)];
    return [x * r * lift, y * r * lift, z];
  };
  const line = (pts, shut) => 'M' + pts.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + (shut ? 'Z' : '');
  const rim = s => line([...Array(72)].map((_, i) => at(s * S + L * Math.cos(i * Math.PI / 36), L * Math.sin(i * Math.PI / 36))), 1);
  const bridge = line([...Array(13)].map((_, i) => { const t = i / 6 - 1; return at(t * (S - L * .93), -.1 - .05 * (1 - t * t)); }));
  const arm = s => line([...Array(24)].map((_, i) => at(s * (S + L * .97 + i * .06), -.06 + i * .002)).filter(q => q[2] > -.02));
  return `<g transform="translate(${cx} ${cy}) rotate(${roll})" fill="none" stroke="${ink}" stroke-width="${T}" stroke-linecap="round" stroke-linejoin="round"><path d="${rim(-1)}${rim(1)}${bridge}${arm(-1)}${arm(1)}"/></g>`;
}
const N = '#17171a', W = '#ffffff', pose = { yaw: .24, pitch: -.6, roll: 5 }, art = rock(512, 806, 500, W, N, { ...pose, size: 1.02 }) + glasses(512, 806, 500, N, pose);
const svg = (inner, bg = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg}${inner}</svg>`, icon = svg(art, `<rect width="1024" height="1024" fill="${N}"/>`);
(async () => {
  const out = (n, v) => fs.writeFileSync(path.join(__dirname, n), v);
  out('icon.svg', icon); out('front.svg', svg(`<g transform="translate(512 512) scale(.6667) translate(-512 -512)">${art}</g>`));   // front: Android cuts the icon into its own shape, so the middle two thirds are the logo
  const b = await chromium.launch(), shot = async (html, w, h, file, clear) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<style>*{box-sizing:border-box}body{margin:0}svg{display:block;width:100%;height:100%}</style>` + html); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(__dirname, file), omitBackground: !!clear }); await p.close(); };
  await shot(`<div style="width:1024px;height:1024px">${icon}</div>`, 1024, 1024, 'icon.png');
  await shot(`<div style="width:1024px;height:1024px">${fs.readFileSync(path.join(__dirname, 'front.svg'), 'utf8')}</div>`, 1024, 1024, 'front.png', true);
  const i = (s, r) => `<i style="display:block;flex:none;overflow:hidden;width:${s}px;height:${s}px;border-radius:${r}">${icon}</i>`;
  await shot(`<div style="background:#3f4654;height:560px;display:flex;align-items:center;justify-content:center;gap:44px">${i(420, '99px')}${i(200, '50%')}<div style="display:grid;gap:26px;justify-items:center">${i(96, '23px')}${i(56, '14px')}${i(28, '7px')}</div></div>`, 1000, 560, '../out/logo.png');
  await b.close();
})();
