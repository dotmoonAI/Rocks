"""Puts the real engine from ../index.html into app.html and writes out/index.html, one file that runs anywhere."""
import base64, io, pathlib, re, sys
here = pathlib.Path(__file__).parent; root = here.parent; out = here / 'out'; out.mkdir(exist_ok=True)
engine = re.search(r'<script id="engine">(.*?)</script>', (root / 'index.html').read_text(), re.S).group(1)
page = (here / 'app.html').read_text()
page = page.replace('/*ENGINE*/', engine).replace('/*NAMES*/', (root / 'names.js').read_text()).replace('/*MODELS*/', (root / 'models.js').read_text())
(out / 'index.html').write_text(page); print(len(page) // 1024, 'KB')
