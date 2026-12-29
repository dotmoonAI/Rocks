"""Builds the Rocks page into DotMoon's site: python site/build.py ../moonwalk/docs"""
import pathlib, re, shutil, sys
here = pathlib.Path(__file__).parent; root = here.parent; docs = pathlib.Path(sys.argv[1]); out = docs / 'rocks'; out.mkdir(exist_ok=True)
engine = re.search(r'<script id="engine">(.*?)</script>', (root / 'index.html').read_text(), re.S).group(1); app = (root / 'design/app.html').read_text(); cast = app[app.index('const DYES = {'):app.index('// ---- three of them, huddled')]
core = '\n'.join([(root / 'models.js').read_text(), (root / 'names.js').read_text(), engine]); (out / 'core.js').write_text(core); (out / 'cast.js').write_text("const still = matchMedia('(prefers-reduced-motion:reduce)').matches;\n" + cast)
logo = re.search(r'<a class="home" href="\./"[^>]*>(<svg.*?</svg>)', (docs / 'index.html').read_text(), re.S).group(1)
(docs / 'rocks.html').write_text((here / 'page.html').read_text().replace('<!--LOGO-->', logo)); shutil.copy(here / 'page.js', out / 'page.js')
(out / 'app.html').unlink(missing_ok=True)      # there used to be an app to play with. Now it is a clip: design/shots.py site-en site-pt, then site/clip.sh
shutil.copy(root / 'design/fonts/inter-latin-500-normal.woff2', out / 'inter.woff2'); shutil.copy(root / 'design/logo/icon.svg', out / 'icon.svg')
print(*(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted(out.iterdir())), sep='\n')
