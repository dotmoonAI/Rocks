"""Draws every mood at its strongest, with and without things on, to tools/out/moods.png, and measures that nothing gets cut off."""
import base64, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'out'); os.makedirs(out, exist_ok=True); errors = []
JS = """()=>{const A=Object.keys(MOODS),K=6,S=150,H=196,n=Math.ceil(A.length/4),v=document.createElement('canvas');v.width=S*K*2;v.height=H*Math.ceil(A.length/2);const c=v.getContext('2d');c.fillStyle='#17171a';c.fillRect(0,0,v.width,v.height);
const C=['#f4f4f4','#ff9a3c','#7b61ff','#5fd068','#ff7eb6','#ffd23c','#3d5bff','#2fc4b2'],g={glasses:1,shape:'round',shine:1,hat:1},bad=[];
A.forEach((a,j)=>{const d=ANIMS[a].dur,x0=(j%2)*S*K,y0=(j>>1)*H,body=C[j%8],col={body,eye:light(body)<.42?'#f4f4f4':'#1d1d1d'};c.fillStyle='#fff';c.font='500 20px Inter,sans-serif';c.fillText(a,x0+18,y0+28);
for(let i=0;i<K;i++){const o=document.createElement('canvas');o.width=o.height=S;draw(o.getContext('2d'),sample(a,d*[.12,.26,.4,.52,.66,.42][i]),col,i==5?g:{},{w:S,h:S,k:S*.29,drop:i==5?14:0});c.drawImage(o,x0+S*i,y0+36)}
for(let t=0;t<=d;t+=.05){const p=sample(a,t);for(const k in p)if(!isFinite(p[k]))bad.push(a+' '+k);if(Math.hypot(p.x,p.y)>.16)bad.push(a+' moves too far')}
const e=sample(a,d);for(const k in REST){let q=Math.abs(e[k]-REST[k]);if(k=='yaw')q=Math.abs(wrap(q));if(k!='tear'&&q>.06)bad.push(a+' does not end at rest: '+k+' '+q.toFixed(2))}});return [v.toDataURL(),A.length,[...new Set(bad)]]}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    m = b.new_page(); m.on('pageerror', lambda e: errors.append(str(e))); m.goto('file://' + os.path.join(here, '..', 'index.html'), wait_until='domcontentloaded'); m.wait_for_timeout(700)
    pic, n, bad = m.evaluate(JS); open(os.path.join(out, 'moods.png'), 'wb').write(base64.b64decode(pic.split(',')[1]))
print(n, 'moods; problems:', bad or 'none', '; page errors:', errors or 'none'); raise SystemExit(bool(bad or errors))
