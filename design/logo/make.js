// Draws the logo options from the real Rock (same eye math as index.html), so logo and character always match.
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
const icon = (bg, art) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${bg}"/>${art}</svg>`;
const N = '#17171a', W = '#ffffff';
const logos = {
  rise: icon(N, rock(512, 800, 520, '#ffd34d', N, { yaw: .3, pitch: -.62, roll: 6 })),
  ball: icon('#ff6b4a', rock(512, 512, 330, W, N, { yaw: .34, pitch: -.26, roll: 7, size: 1.08 })),
  dots: icon('#3d5bff', `<circle cx="168" cy="512" r="76" fill="#fff"/><circle cx="856" cy="512" r="76" fill="#fff"/>` + rock(512, 512, 220, W, N, { yaw: .2, pitch: -.16, size: 1.1 })),
  moon: icon(N, `<circle cx="512" cy="512" r="336" fill="#3a3a44"/><mask id="m"><rect width="1024" height="1024" fill="#fff"/><circle cx="386" cy="410" r="300" fill="#000"/></mask><g mask="url(#m)"><circle cx="512" cy="512" r="336" fill="#ffd34d"/></g>` + rock(512, 512, 336, 'none', W, { yaw: -.3, pitch: -.22, roll: -6 })),
};
(async () => {
  for (const [k, v] of Object.entries(logos)) fs.writeFileSync(path.join(__dirname, k + '.svg'), v);
  const at = (k, s) => `<i style="width:${s}px;height:${s}px;border-radius:${s * .235}px">${logos[k].replace(/"m"|#m\b/g, m => m.replace('m', 'm' + k + s))}</i>`;
  const O = `<svg viewBox="-1.04 -1.04 2.08 2.08" style="width:.78em;height:.78em;margin:0 .035em;vertical-align:-.115em">${rock(0, 0, 100, W, N, { yaw: .3, pitch: -.22, roll: 6, size: 1.1 }).replace('translate(0 0)', 'scale(.01)')}</svg>`;
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 760, height: 1000 }, deviceScaleFactor: 2 });
  await p.goto('file://' + path.join(__dirname, 'make.js')).catch(() => {});
  await p.setContent(`<style>body{margin:0;background:#0e0e10;color:#fff;font:500 20px Inter,sans-serif;padding:44px;box-sizing:border-box}
    i{display:block;overflow:hidden;flex:none}i svg{display:block;width:100%;height:100%}.g{display:grid;grid-template-columns:1fr 1fr;gap:36px}
    .c{display:flex;align-items:end;gap:16px}.s{display:flex;flex-direction:column;gap:14px;align-items:start}b{font-weight:500;color:#9a9aa5}
    .w{font-size:112px;letter-spacing:-.045em;text-align:center;margin-top:44px;line-height:1}</style>
    <div class="g">${Object.keys(logos).map((k, i) => `<div class="c">${at(k, 224)}<div class="s"><b>${i + 1}</b>${at(k, 56)}${at(k, 28)}</div></div>`).join('')}</div><div class="w">R${O}cks</div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(__dirname, '../out/logos.png'), clip: { x: 0, y: 0, width: 760, height: 740 } });
  await b.close();
})();
