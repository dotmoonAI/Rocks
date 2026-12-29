"""Builds the Rocks page into DotMoon's site: python site/build.py ../moonwalk/docs"""
import pathlib, re, shutil, sys
here = pathlib.Path(__file__).parent; root = here.parent; docs = pathlib.Path(sys.argv[1]); out = docs / 'rocks'; out.mkdir(exist_ok=True)
engine = re.search(r'<script id="engine">(.*?)</script>', (root / 'index.html').read_text(), re.S).group(1); app = (root / 'design/app.html').read_text(); cast = app[app.index('const DYES = {'):app.index('// ---- three of them, huddled')]
core = '\n'.join([(root / 'models.js').read_text(), (root / 'names.js').read_text(), engine]); (out / 'core.js').write_text(core); (out / 'cast.js').write_text("const still = matchMedia('(prefers-reduced-motion:reduce)').matches;\n" + cast)
logo = re.search(r'<a class="home" href="\./"[^>]*>(<svg.*?</svg>)', (docs / 'index.html').read_text(), re.S).group(1)
(docs / 'rocks.html').write_text((here / 'page.html').read_text().replace('<!--LOGO-->', logo)); shutil.copy(here / 'page.js', out / 'page.js')
# The app to try. Same page as in the phone, with rehearsed answers. It must not promise what a Rock can't do yet.
demo = re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>', "<style>@font-face{font-family:Inter;font-weight:500;font-display:block;src:url(/rocks/inter.woff2) format('woff2')}</style>", app)
old = "['mine', 'rocks.bot'], ['his', \"Yours for $80 a year.\"], ['ask', 'Want me to buy it?', ['Buy it for $80', 'Find a cheaper one', 'Not now']]"; assert old in demo and 'Want me to buy it?' in demo
demo = demo.replace(old, "['mine', 'Rocks'], ['his', 'Good name. Round.'], ['ask', 'Which color first?', ['Night', 'Orange', 'Surprise me']]").replace('Want me to buy it?', 'Which color first?')
demo = demo.replace('<script>/*MODELS*/</script><script>/*NAMES*/</script><script>/*ENGINE*/</script>', '<script src="/rocks/core.js"></script>').replace('/*LIVE*/', '').replace('<head>', '<head><meta name="robots" content="noindex">'); (out / 'app.html').write_text(demo)
shutil.copy(root / 'design/fonts/inter-latin-500-normal.woff2', out / 'inter.woff2'); shutil.copy(root / 'design/logo/icon.svg', out / 'icon.svg')
print(*(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted(out.iterdir())), sep='\n')
