"""Puts the real engine from ../index.html into app.html. Writes out/index.html, one file that runs anywhere, and ../app/ui/index.html, the same page for the apps."""
import base64, json, pathlib, re
here = pathlib.Path(__file__).parent; root = here.parent
engine = re.search(r'<script id="engine">(.*?)</script>', (root / 'index.html').read_text(), re.S).group(1)
page = (here / 'app.html').read_text()
for f in ('app.html', 'live.js', 'web.js', 'camp.js', 'year.js', 'desk/page.js', 'desk/side.js'):
    bad = re.findall(r'<[^<>]* style=.{0,30}', re.sub(r'/\*.*?\*/', '', (here / f).read_text(), flags=re.S)); assert not bad, f'{f}: inline styles do not work in the phone app: {bad}'
font = lambda n: 'data:font/woff2;base64,' + base64.b64encode((here / 'fonts' / n).read_bytes()).decode()
faces = ''.join(f"@font-face{{font-family:Inter;font-weight:500;font-display:block;src:url({font(n)}) format('woff2');unicode-range:{r}}}" for n, r in [
    ('inter-latin-ext-500-normal.woff2', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'),
    ('inter-latin-500-normal.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')])
page = re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>', lambda _: f"<style>{faces}{(here / 'desk' / 'side.css').read_text()}</style>", page)
for mark, file in {'ENGINE': engine, 'NAMES': (root / 'names.js').read_text(), 'MODELS': (root / 'models.js').read_text(), 'MIND': re.sub(r'^export ', '', (root / 'supabase' / 'functions' / 'rocks' / 'mind.js').read_text(), flags=re.M), 'WORDS': (here / 'words.js').read_text(), 'CAMP': (here / 'camp.js').read_text(), 'YEAR': (here / 'year.js').read_text(), 'WEB': (here / 'web.js').read_text().replace("/*HANDS*/''", json.dumps((here / 'hands.js').read_text().strip().rstrip(';'))) + ''.join('\n' + (here / 'desk' / f).read_text() for f in ('ghost.js', 'lines.js', 'page.js', 'side.js')), 'LIVE': (here / 'live.js').read_text()}.items(): page = page.replace(f'/*{mark}*/', file)
for out in (here / 'out', root / 'app' / 'ui'): out.mkdir(exist_ok=True); (out / 'index.html').write_text(page)
desk = here / 'desk'; part = lambda n: (desk / n).read_text()   # the windows on top of a computer screen
for name, stage in (('ghost.html', 'stage.js'), ('dock.html', 'dock.js')):
    small = (desk / 'ghost.html').read_text()
    for mark, text in {'FACES': faces + (part('dock.css') if name == 'dock.html' else ''), 'ENGINE': engine, 'GHOST': part('ghost.js'), 'ISLE': part('isle.js') if name == 'ghost.html' else '', 'STAGE': part(stage)}.items(): small = small.replace(f'/*{mark}*/', text)
    for out in (here / 'out', root / 'app' / 'ui'): (out / name).write_text(small)
print(len(page) // 1024, 'KB')
