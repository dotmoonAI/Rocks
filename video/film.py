"""The launch film. python film.py [--look 1.5,7.2,...] [--mix]. Pictures come from film.js, sounds from sounds/, the result goes to out/."""
import base64, os, pathlib, re, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor
here = pathlib.Path(__file__).parent; root = here.parent; out = here / 'out'; out.mkdir(exist_ok=True); FPS, PARTS = 60, 4
def voice():  # how loud he is, 50 times a second, at the speed the mix plays it
    import array
    raw = array.array('h', subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', '0.11', '-i', str(here / 'sounds/rice.mp3'), '-af', 'atempo=1.2', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], capture_output=True).stdout); e = [(sum(v * v for v in raw[i:i + 160]) / 160) ** .5 for i in range(0, len(raw) - 160, 160)]; m = max(e); return [round(v / m, 2) for v in e]
def page():
    app = (root / 'design/app.html').read_text(); engine = re.search(r'<script id="engine">(.*?)</script>', (root / 'index.html').read_text(), re.S).group(1).replace('Z(-p.roll * .6)', 'Z(-(p.spin || 0) - (p.roll - (p.spin || 0)) * .6)')
    cast = app[app.index('const DYES = {'):app.index('// ---- three of them, huddled')]
    font = base64.b64encode((root / 'design/fonts/inter-latin-500-normal.woff2').read_bytes()).decode()
    html = f"<!doctype html><meta charset=utf-8><style>@font-face{{font-family:Inter;font-weight:500;src:url(data:font/woff2;base64,{font})}}body{{margin:0;background:#000}}</style><canvas id=film></canvas><script>{(root/'models.js').read_text()}</script><script>{(root/'names.js').read_text()}</script><script>{engine}</script><script>const still=false;window.VOICE={voice()};{cast}\n{(here/'film.js').read_text()}</script>"
    (out / 'film.html').write_text(html)
def browser(p):
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM')); g = b.new_page(viewport={'width': 1920, 'height': 1080}); bad = []; g.on('pageerror', lambda e: bad.append(str(e) + str(e.stack)[:300])); g.goto((out / 'film.html').as_uri()); g.evaluate('Film.ready()'); return b, g, bad
GRAB = "()=>document.getElementById('film').toDataURL('image/jpeg',.94).slice(23)"
def part(n):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b, g, bad = browser(p); total = round(g.evaluate('Film.END') * FPS); a, z = total * n // PARTS, total * (n + 1) // PARTS
        g.evaluate(f'()=>{{for(let i=0;i<{a};i++)Film.step(1/{FPS})}}'); ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '15', '-pix_fmt', 'yuv420p', str(out / f'part{n}.mp4')], stdin=subprocess.PIPE)
        for i in range(a, z, 6):
            for q in g.evaluate(f"()=>{{const o=[];for(let i=0;i<{min(6, z - i)};i++)o.push(Film.frame(1/{FPS}));return o}}"): ff.stdin.write(base64.b64decode(q))
        ff.stdin.close(); ff.wait(); b.close(); return bad
def peek(times):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b, g, bad = browser(p); files = []
        for i, t in enumerate(times): g.evaluate(f'()=>{{while(Film.t<{t}-1e-6)Film.step(1/{FPS});Film.paint()}}'); f = out / f'look{i:02d}.jpg'; f.write_bytes(base64.b64decode(g.evaluate(GRAB))); files.append(f)
        b.close(); n = len(files); cols = 5; subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '1', '-i', str(out / 'look%02d.jpg'), '-vf', f'scale=480:-1,tile={cols}x{-(-n // cols)}:padding=6', '-frames:v', '1', '-update', '1', str(out / 'look.png')]); print(n, 'looks; errors:', bad or 'none')
if __name__ == '__main__':
    page(); t0 = time.time()
    if '--look' in sys.argv: [f.unlink() for f in out.glob('look*.jpg')]; peek([float(x) for x in sys.argv[sys.argv.index('--look') + 1].split(',')]); sys.exit()
    with ProcessPoolExecutor(PARTS) as ex: bad = [e for r in ex.map(part, range(PARTS)) for e in r]
    (out / 'parts.txt').write_text(''.join(f"file 'part{n}.mp4'\n" for n in range(PARTS))); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(out / 'parts.txt'), '-c', 'copy', str(out / 'silent.mp4')], check=True); print('silent film in', round(time.time() - t0), 's; errors:', bad or 'none')
