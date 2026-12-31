"""python design/shots.py [--quick] [name ...] plays each screen frame by frame and writes design/out/<name>.gif, plus <name>-strip.png to check."""
import os, pathlib, subprocess, sys, time
from multiprocessing import Pool
out = pathlib.Path(__file__).parent / 'out'; url = (out / 'index.html').as_uri() + '#mock'
FPS = int(os.environ.get("FPS", 25)); DT = 1 / FPS; SIZE = 90
typing = lambda sel, text, t, gap=.085: [(t + i * gap, f'App.key({sel!r},{c!r})') for i, c in enumerate(text)]
tap = lambda t, sel: (t, f'App.tap({sel!r})')
HOME = "App.list();App.go('home')"; CHAT = "App.list();App.go('home');App.tick(.01);App.open(App.rocks[1]);App.snap()"
def site(name, ask, answer, last):  # the clip on the site: name one, meet him, talk, and home again
    said = f"{last!r}.forEach((t,i)=>{{App.rocks[i].last=t}});"; today = [(5.92 + i * .04, "document.querySelectorAll('.did').forEach(d=>{d.textContent=localStorage.lang==='pt'?d.textContent.replace('Today','Hoje'):d.textContent})") for i in range(20)]
    return (said + HOME, 18.4, [tap(.9, '#new')] + typing('#name', name, 2.0, .1) + [tap(4.6, '#make [data-h="#ff7eb6"]'), tap(5.9, '#keep'), tap(8.7, '#text'), (8.8, f"App.rocks.find(r=>r.name==={name!r}).answer={answer!r}")]
        + today + typing('#text', ask, 9.3, .07) + [tap(9.7 + len(ask) * .07, '#send'), tap(16.2, '#leave')], [.5, 1.6, 3.4, 5.2, 6.6, 8.2, 11, 12.6, 14.4, 16.0, 17.0, 18.3])
FILMS = {  # name: (setup, seconds, [(time, js)], stills)
  'login': ("App.intro()", 15.4, [tap(8.8, '#signin'), tap(10.6, '#google')], [.2, 1.6, 3.3, 4.2, 4.9, 5.6, 8.2, 10.2, 11.8, 12.3, 12.9, 15.2]),
  'make': (HOME, 10.6, [tap(.8, '#new')] + typing('#name', 'Space Chef', 2.1, .1) + [tap(5.8, '#make [data-h="#ff7eb6"]'), tap(7.2, '#keep')], [.4, 1.2, 2.0, 2.9, 4.0, 5.2, 6.8, 7.7, 10.4]),
  'home': (HOME, 9.4, [tap(1.5, '#look')] + typing('#q', 'cat', 2.3, .16) + [tap(4.1, '#new'), (5.6, "App.tap('',App.rocks[2].cv.parentNode)"), tap(8.0, '#leave')], [.1, 1.9, 2.5, 3.6, 4.6, 5.9, 6.2, 7.6, 8.4, 9.3]),
  'team': ("App.rocks[1].chat.at(-1)[3]='Buy it for $80';App.rocks[1].chat.push(['his',\"Done. It's yours.\"]);"+CHAT, 14.4, [(0, "App.rocks[1].answer='It is up. rocks.bot'"), tap(.7, '#plus'), tap(1.7, '[data-a=call]'), tap(3.2, '[data-n="Bug Hunter"]')] + typing('#text', 'put the site up', 4.0, .07) + [tap(5.5, '#send')], [.5, 1.4, 2.6, 3.9, 5.3, 6.4, 6.9, 7.7, 9.2, 10.8, 11.8, 12.8, 14.2]),
  'chat': (CHAT, 16.0, [tap(1.3, '[data-o^=Buy]'), tap(8.6, '#text')] + typing('#text', 'now draw me a logo', 9.3, .07) + [(8.8, "App.rocks[1].answer='Sure. Flat and round, like me?'"), tap(10.9, '#send')], [.2, 2.2, 3.2, 4.0, 5.2, 7.8, 10.6, 11.7, 13.4, 15.8]),
  'page': (CHAT, 9.6, [tap(.9, '#who'), tap(3.0, '#page [data-h="#ff5f57"]'), tap(4.3, '[data-w=glasses]'), tap(5.5, '[data-w=brush]'), tap(7.0, '#shut')], [.3, 1.4, 2.8, 4.1, 5.2, 6.8, 7.6, 9.4]),
  'due': (CHAT, 15.6, [tap(.7, '#who'), tap(2.0, '#todue'), tap(4.4, '#duego'), (5.6, "window.D=(x,k)=>{const d=document.querySelector('#dueday'),b=d.getBoundingClientRect();d.setPointerCapture=()=>{};d.dispatchEvent(new PointerEvent('pointer'+k,{clientX:b.left+28+(b.width-56)*x,bubbles:true}));const f=document.querySelector('#finger');f.style.opacity=k==='up'?0:.45;f.style.left=b.left+28+(b.width-56)*x+'px';f.style.top=b.top+40+'px'};window.F=App.due.t/1425;D(F,'down')")] + [(5.7 + i / 25, f"D(F+(.99-F)*{1 - (1 - i / 32) ** 2:.4f},'move')") for i in range(33)] + [(7.4 + i / 25, f"D(.99-(.99-.337)*{1 - (1 - i / 40) ** 3:.4f},'move')") for i in range(41)] + [(9.2, "D(.337,'up')"), tap(9.9, '#duewhat')] + typing('#duewhat', 'Tell me the weather', 10.6, .06) + [(12.1, "document.querySelector('#duewhat').blur()"), tap(12.6, '#duego')], [1.6, 3.6, 5.2, 6.2, 7.2, 8.0, 9.6, 11.9, 12.9, 15.4]),
  'skill': (CHAT, 16.2, [tap(.7, '#who'), tap(1.9, '#toskill'), tap(3.9, '#skillgo')] + typing('#skillname', 'Homework', 5.1, .07) + [tap(5.9, '#skillhow')] + typing('#skillhow', 'Never give me the answer. Ask me questions until I get it.', 6.5, .045) + [tap(9.5, '#skillgo'), (12.2, "App.tap('',document.querySelectorAll('#skills button')[1])"), tap(14.2, '#unskill')], [1.5, 2.6, 3.7, 4.3, 5.0, 6.2, 8.0, 9.6, 9.9, 10.1, 10.3, 10.6, 11.4, 12.5, 14.5]),
  'teach': ("App.know.skills=[];window.DID=(t,n)=>{const m=['did',t,null,'skill',null,0,null,null,n];App.hero.r.chat.push(m);App.bubble(m)};App.rocks[1].chat=[['did','Today 9:36'],['his','Hey. What are we making?']];App.rocks[1].last='Hey.';" + CHAT, 18, [tap(.6, '#text')] + typing('#text', 'when you write my emails, keep them short. no hello', 1.2, .042) + [(3.0, "App.rocks[1].answer='Got it.'"), tap(3.5, '#send'), (6.5, "const m=App.hero.r.chat.findLast(q=>q[0]==='mine'),s=App.learn('My emails','keep them short. no hello',[m[1]]);DID('Learned: My emails',s.name);App.swallow([...document.querySelectorAll('.m.mine')].at(-1),null,true)"), tap(7.8, '#text')] + typing('#text', 'tell Ana I am late', 8.4, .05) + [(9.0, "App.rocks[1].answer='Ana, running 10 min late. Start without me.'"), tap(9.7, '#send'), (12.6, "DID('Your way: My emails','My emails')"), (15.2, "App.tap('',[...document.querySelectorAll('.did')].find(d=>d.textContent.startsWith('Learned')))")], [1.0, 3.3, 5.6, 6.52, 6.6, 6.68, 6.76, 6.84, 6.95, 7.4, 11.5, 12.7, 14.2, 15.9, 17.8]),
  'site-en': site('Space Chef', 'what are we eating tonight', 'Crater soup. Needs salt.', ['Three things today.', 'Purple. Trust me.', 'One bug left. I can hear him.', 'Fixing the build', 'Rice, eggs, broccoli. Easy.', 'nah', 'Found it. It was you.', 'Beach day. Take water.']), 'site-pt': site('Chef Espacial', 'o que tem pra janta', 'Sopa de cratera. Falta sal.', ['Três coisas hoje.', 'Roxo. Confia.', 'Falta um bug. Tô ouvindo ele.', 'Consertando', 'Arroz, ovo, brócolis. Fácil.', 'nem', 'Achei. Foi você.', 'Dia de praia. Leva água.']),
  'offline': ("App.list();App.offline(App.rocks[7]);App.snap()", 14, [tap(3.6, '#roll'), (11.2, 'window.bot=false')], [.4, 1.6, 3.0, 4.4, 6, 7.4, 8.6, 10, 12.3, 13.8]),
}
STEP = """dt=>{App.tick(dt);
 if(window.bot){const g=App.game;if(g.on&&!g.dead)for(const t of g.things){const d=t.x-g.x;if(d>0&&d<g.v*.44&&g.y<1&&d>10){App.hop();const b=document.querySelector('#finger');b.style.left='270px';b.style.top='680px';b.animate([{opacity:0,scale:1.4},{opacity:.7,scale:1,offset:.3},{opacity:0,scale:1.4}],{duration:380});}}}
 const M=window.M||=new Map();for(const a of document.getAnimations()){if(M.get(a)<0)continue;if(!M.has(a)){a.pause();a.currentTime=0;M.set(a,0)}else{const t=M.get(a)+dt*1000,e=a.effect.getComputedTiming().endTime;M.set(a,t);if(t>=e){a.finish();M.set(a,-1)}else a.currentTime=t}}
 App.tick(0)}"""
def film(job):
    from playwright.sync_api import sync_playwright
    name, want = job; setup, secs, acts, stills = FILMS[name]; t0 = time.time(); d = out / name; errs = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 360, 'height': 802}, device_scale_factor=2); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'ERR_' not in m.text and errs.append(m.text))
        pg.add_init_script("let s=7;Math.random=()=>(s=(s*16807)%2147483647)/2147483647"); pg.add_init_script(f"localStorage.setItem('lang','{name[5:] if name[:5] == 'site-' else 'en'}')"); pg.route('**fonts.g*', lambda r: r.abort()); pg.goto(url)
        pg.evaluate('App.manual=true;window.bot=true'); pg.evaluate('()=>{' + setup + '}')
        if name != 'login': [pg.evaluate(STEP, .1) for _ in range(9)]
        acts = sorted(acts, key=lambda a: a[0])
        for i in range(max(want) + 1):
            while acts and acts[0][0] <= i * DT: pg.evaluate('()=>{' + acts.pop(0)[1] + '}')
            pg.evaluate(STEP, DT)
            if i in want: pg.screenshot(path=d / f'{i:04}.png')
        wide = pg.evaluate('document.documentElement.scrollWidth'); b.close()
    return f'{name} {len(want)} frames {time.time() - t0:.0f}s width {wide} errors {errs or "none"}'
if __name__ == '__main__':
    quick = '--quick' in sys.argv; names = [a for a in sys.argv[1:] if a[0] != '-'] or list(FILMS); jobs = []
    for n in names:
        subprocess.run(['rm', '-rf', out / n]); (out / n).mkdir(); N = round(FILMS[n][1] * FPS); pick = [min(N - 1, round(s * FPS)) for s in FILMS[n][3]]
        jobs += [(n, pick)] if quick else [(n, list(range(i, min(N, i + SIZE)))) for i in range(0, N, SIZE)]
    with Pool(4) as p:
        for r in p.imap_unordered(film, jobs): print(r, flush=True)
    for n in names:
        N = round(FILMS[n][1] * FPS); fr = [out / n / f'{min(N - 1, round(s * FPS)):04}.png' for s in FILMS[n][3]]; k = len(fr)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + sum([['-i', str(f)] for f in fr], []) + ['-filter_complex', ''.join(f'[{i}]scale=360:-1[a{i}];' for i in range(k)) + ''.join(f'[a{i}]' for i in range(k)) + f'xstack=inputs={k}:fill=black:layout=' + '|'.join(('+'.join(['w0'] * (i % 5)) or '0') + '_' + ('+'.join(['h0'] * (i // 5)) or '0') for i in range(k)), '-frames:v', '1', str(out / f'{n}-strip.png')])
        if not quick: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', str(out / n / '%04d.png'), '-vf', 'scale=540:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=220[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', str(out / f'{n}.gif')])
