"""Opens the page in headless Chromium, clicks through it, and saves pictures to tools/out/.
   pip install playwright && playwright install chromium     then:  python tools/check.py"""
import base64, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'out'); os.makedirs(out, exist_ok=True)
page_url = 'file:///' + os.path.join(here, '..', 'index.html').replace(os.sep, '/').lstrip('/')
SHEET = """()=>{const col={body:'#f4f4f4',eye:'#1d1d1d'},S=260,A=Object.keys(ANIMS),N=8,v=document.createElement('canvas');v.width=S*N;v.height=S*A.length;const c=v.getContext('2d');c.fillStyle='#3b3b3b';c.fillRect(0,0,v.width,v.height);
const g={glasses:1,shape:'round',shine:1,hat:1,laptop:1,brush:1,logo:'wink'},box=[9,9,-9,-9],n=document.createElement('canvas');n.width=n.height=240;const m=n.getContext('2d',{willReadFrequently:true});
A.forEach((a,j)=>{const d=Math.min(ANIMS[a].dur,4);for(let i=0;i<N;i++){const o=document.createElement('canvas');o.width=o.height=S;draw(o.getContext('2d'),sample(a,d*i/(N-1)),col,j%2?g:{},{w:S,h:S,k:S*.27,drop:S*.05});c.drawImage(o,S*i,S*j)}
for(let t=0;t<d;t+=.15){m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,240,240);draw(m,sample(a,t),col,{...g,time:t*3},{w:240,h:240,k:60,drop:0});const D=m.getImageData(0,0,240,240).data;for(let y=0;y<240;y++)for(let x=0;x<240;x++)if(D[(y*240+x)*4+3]>20){box[0]=Math.min(box[0],(x-120)/60);box[1]=Math.min(box[1],(y-120)/60);box[2]=Math.max(box[2],(x-120)/60);box[3]=Math.max(box[3],(y-120)/60)}}});
return [v.toDataURL(),box.map(q=>+q.toFixed(2))]}"""
errors = []
with sync_playwright() as p:
    exe = os.environ.get('CHROMIUM')
    b = p.chromium.launch(executable_path=exe, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    m = b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True).new_page(); m.on('pageerror', lambda e: errors.append(str(e)))
    m.goto(page_url, wait_until='domcontentloaded'); m.wait_for_timeout(1500); m.screenshot(path=os.path.join(out, 'home.png'), full_page=True)
    for a in ['think', 'spin', 'nod', 'no', 'done', 'idle']: m.click('#a-' + a); m.wait_for_timeout(250)
    for w in ['hat', 'laptop', 'brush']: m.click('#w-' + w)
    m.wait_for_timeout(1200); m.screenshot(path=os.path.join(out, 'all-gear.png'), full_page=True)
    m.click('#make'); m.wait_for_timeout(1200)
    for i, n in enumerate(['Moon Painter', 'H4cker Frog', 'Tiny Chef']):
        m.fill('#name', n); m.wait_for_timeout(4000); m.screenshot(path=os.path.join(out, f'make-{i}.png'))
    m.click('[data-hue="#7b61ff"]'); m.click('#keep'); m.wait_for_timeout(1500); m.screenshot(path=os.path.join(out, 'kept.png'), full_page=True)
    wide = m.evaluate('document.documentElement.scrollWidth'); sheet, box = m.evaluate(SHEET)
    open(os.path.join(out, 'sheet.png'), 'wb').write(base64.b64decode(sheet.split(',')[1]))
print('page errors  ', errors or 'none'); print('page width   ', wide, 'of 390'); print('drawing box  ', box, 'in ball radii; keep x inside +-1.9')
raise SystemExit(bool(errors) or wide > 390)
