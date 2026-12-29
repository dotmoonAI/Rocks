// ---- Rocky Browser. The website is a view of its own on top of this page (Browser.kt), and this is everything around it.
// You can use it yourself. A Rock can borrow it, one at a time, and then Live is his hands. You can always take it back.
const web = { url: '', title: '', loading: false, by: null, need: null, held: null, last: null, doing: '', lately: [] }, WEB = !real || !!window.WebDoor, HANDS = /*HANDS*/'';
let webTicket = 0; const webAsked = new Map(); window.WebSays = (id, ok, v) => { const f = webAsked.get(id); webAsked.delete(id); f?.[ok ? 0 : 1](v); };
const door2 = (what, data = {}) => new Promise((f, no) => { if (!window.WebDoor) return f(null); webAsked.set(++webTicket, [f, no]); WebDoor.ask(webTicket, what, JSON.stringify(data)); });
const inPage = async (what, a = {}) => { const back = await door2('run', { js: `(${HANDS})(${JSON.stringify(what)},${JSON.stringify(a)})` }); return JSON.parse(JSON.parse(back)); };
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, zz = s => new Promise(f => setTimeout(f, s * 1000));
/** What you type: an address, or words to look for. */
const addressOf = t => { t = t.trim(); if (/^https?:\/\//i.test(t)) return t.replace(/^http:/i, 'https:'); if (!/\s/.test(t) && /^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(t)) return 'https://' + t; return 'https://duckduckgo.com/?q=' + encodeURIComponent(t); };
const closedDoor = u => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)|\.(local|localhost|internal|lan)$/i.test(hostOf(u)) || !hostOf(u).includes('.');       // your own network is nobody's business

const seatWeb = () => { $('#web').style.setProperty('--barh', ($('#webbar').offsetHeight || 52) + 'px'); const on = screen === 'web' && !!web.url, b = $('#site').getBoundingClientRect(); door2('place', on ? { on, x: b.left, y: b.top, w: b.width, h: b.height, r: 26 } : { on: false, keep: !!web.by }).catch(() => {}); };   // while a Rock works it stays awake behind the app
const webHead = () => { const b = $('#hub').getBoundingClientRect(), a = app.getBoundingClientRect(); return [b.left - a.left + 27, b.top - a.top + b.height / 2]; };
/** Everything around the website, for who is driving right now. */
const webBar = () => {
  const { by, need, held } = web, his = !!by && !held && !need, w = $('#web').classList; past = !by && !!web.url && web.last; w.toggle('site', !!web.url || !!by); w.toggle('bare', !web.url); w.toggle('lent', !!by || !!past); w.toggle('load', web.loading && !by);
  const say = need ? need.text : held ? T('Your turn. {0} waits.', by.q.name) : web.doing; $('#webtext').textContent = by ? say : ''; const yes = $('#webyes'), no = $('#webno'), i = $('#webat');
  yes.hidden = !by && !past; yes.disabled = !!past?.going; yes.textContent = past ? (past.going ? T('{0} is coming', past.q.name) : T('Hand it to {0}', past.q.name)) : need?.sure ? T('Yes') : need || held ? T('Give back') : T('Take over'); no.setAttribute('aria-label', need ? T('No') : by ? T('Stop him') : T('Close')); i.hidden = !!by; w.toggle('driven', his); no.classList.toggle('stop', !!by && !need); if (document.activeElement !== i) i.value = hostOf(web.url);
  door2('hold', { on: his || !!need?.sure }).catch(() => {});
  $('#rocky b').textContent = by ? (need ? T('{0} needs you', by.q.name) : by.q.name + (hostOf(web.url) ? ' is on ' + hostOf(web.url) : ' is on it')) : hostOf(web.url) || 'Rocky Browser'; $('#rocky').classList.toggle('busy', !!by); $('#rocky').style.setProperty('--c', by ? by.q.body : '#fff'); $('#rocky').style.setProperty('--e', by ? eyeOn(by.q.body) : '#17171a');
  if (screen === 'web') { seat(); seatWeb(); }
};
window.WebTells = (what, v) => {
  if (what === 'start') { web.loading = true; web.url = v; } else if (what === 'done') { web.loading = false; web.title ||= hostOf(v); lately(); } else if (what === 'url') { if (v !== 'about:blank') web.url = v; } else if (what === 'title') web.title = v;
  else if (what === 'part') return void $('#hub').style.setProperty('--part', web.loading ? Number(v) / 100 : 0); else if (what === 'gone') { web.url = ''; web.loading = false; } else if (what === 'file') { if (!web.by) $('#webat').value = T('No downloads yet'); return; }
  webBar();
};
const lately = () => { const h = hostOf(web.url); if (!h || h === 'duckduckgo.com' || web.by) return; web.lately = [{ host: h, name: web.title.slice(0, 60) || h, url: new URL(web.url).origin }, ...web.lately.filter(x => x.host !== h)].slice(0, 6); hooks.saved?.(); };
const visit = async t => { const u = addressOf(t); web.url = u; web.title = ''; web.loading = true; webBar(); await door2('go', { url: u }).catch(() => { web.loading = false; }); seatWeb(); };
const starts = () => { $('#where2').value = ''; $('#lately').hidden = !web.lately.length; $('#lately').replaceChildren(...web.lately.slice(0, 4).map(x => { const b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span'); b.type = 'button'; i.textContent = x.host[0].toUpperCase(); s.textContent = x.host; b.append(i, s); b.onclick = () => visit(x.url); return b; })); };
/** Rolls in from where he was: the pill at home, or the top of his chat. */
const toWeb = (r, from2) => { if (from2) Object.assign(hero, { ...from2, vx: 0, vy: 0, vR: 0 }); hero.r = r; hero.hide = false; web.from = screen === 'chat' ? 'chat' : 'home'; starts(); go('web'); webBar(); if (!web.url) r.feel('curious'); };
const offWeb = to => {
  const by = to?.chat ? { r: to } : web.by && web.from === 'chat' ? web.by : null; $('#webat').blur(); $('#where2').blur(); if (by) { const r = by.r; hero.r = r; talk(r); go('chat'); return; }
  const r = hero.r; list(); go('home'); if (!r.cv?.isConnected) return hero.hide = true; const [x, y] = rowSpot(r); Object.assign(hero, { tx: x, ty: y, tR: rowR(r) }); after(.8, () => { if (screen === 'home') hero.hide = true; });
};
const shutSite = () => { web.last = null; web.url = web.title = ''; web.loading = false; door2('shut').catch(() => {}); starts(); webBar(); seat(); };
const webBack = async () => { const mine = !web.by || web.held || (web.need && !web.need.sure); if (web.by && mine && web.url) { if (!await door2('back').catch(() => false)) offWeb(); return; } if (web.by || !web.url) return offWeb(); if (!await door2('back').catch(() => false)) shutSite(); };
$('#rocky').onclick = () => { const r = web.by?.q || rocks.filter(q => !q.team)[0]; toWeb(r, { x: W() / 2, y: H() - 60, R: 8 }); };
$('#unweb').onclick = $('#webaway').onclick = () => offWeb(); $('#webback').onclick = webBack;
$('#start').onsubmit = e => { e.preventDefault(); const v = $('#where2').value; if (!v.trim()) return $('#where2').focus(); $('#where2').blur(); visit(v); };
$('#webbar').onsubmit = e => { e.preventDefault(); const v = $('#webat').value; $('#webat').blur(); if (v.trim()) visit(v); };
$('#where2').onfocus = () => type(true); $('#where2').onblur = () => type(false); $('#where2').oninput = e => { const r = hero.r; r.look = [clamp(e.target.value.length / 30 - .3, -.3, .4), .4]; drop(r.lk); r.lk = after(.9, () => r.look = null); };
$('#webat').onfocus = e => { type(true); e.target.value = web.url; setTimeout(() => e.target.select(), 30); }; $('#webat').onblur = () => { type(false); webBar(); };
$('#webno').onclick = () => { if (web.need) return web.need.end(false); if (web.by) return web.by.stop(); shutSite(); };
/** His job is over but the page is still open: he gets it back, and goes on from there. You stay and watch. */
const handOver = async () => { const l = web.last; if (l.going || l.r.busy) return; l.going = true; webBar(); l.q.feel('nod'); await hooks.hand?.(l.r, l.q); if (web.last === l && !web.by) { l.going = false; webBar(); if (screen === 'web') offWeb(l.r); } };
$('#webyes').onclick = () => { if (!web.by && web.last) return handOver(); if (web.need) return web.need.end(true); if (web.held) { const f = web.held.f; web.held = null; webBar(); return f(); } if (web.by) { let f; const p = new Promise(g => { f = g; }); web.held = { p, f }; web.touched = true; web.by.q.actor.play('nod'); webBar(); } };
$('#hub').onclick = e => { if (e.target === $('#hub') && !web.by) $('#webat').focus(); };

// ---- a Rock on the job. Live says the next move, this does it and tells how the page looks now
const RISK = /\b(buy|pay|purchase|place (your |my )?order|order (now|and pay)|check ?out|subscribe|book|reserve|send|post|publish|submit|tweet|reply|share|delete|remove|cancel|confirm|donate|transfer|sign up|register|comprar|pagar|encomendar|finalizar|assinar|reservar|enviar|publicar|apagar|eliminar|excluir|cancelar|confirmar|doar|acheter|payer|commander|envoyer|supprimer|réserver|kaufen|bezahlen|bestellen|senden|löschen|buchen|acquista|paga|invia|elimina)\b/i;
let webLine = Promise.resolve();
/** Something only you can say or do. You can answer here or in the chat. */
const askYou = (text, sure) => new Promise(f => {
  const { r, q } = web.by, m = ['ask', text, sure ? [T('Yes'), T('No'), T('Show me')] : [T('Open Rocky Browser'), T('Skip it')], null, r.team ? q.name : null];
  const need = web.need = { text, sure, m, r, end(ok) { if (web.need !== need) return; web.need = null; m[3] ||= sure ? (ok ? T('Yes') : T('No')) : ok ? T('Open Rocky Browser') : T('Skip it'); hooks.saved?.(); webBar(); f(ok); } };
  r.last = text; hooks.put(r, m); if (screen !== 'chat' || hero.r !== r) r.fresh = true; q.feel('worried'); webBar();
});
/** What you chose in the chat. True when it was about the browser. */
const toldWeb = (r, o) => { const n = web.need; if (!n || n.r !== r || r.chat.findLast(m => m[0] === 'ask') !== n.m) return false; if (o === T('Show me') || o === T('Open Rocky Browser')) { n.m[3] = null; after(.3, () => { toWeb(web.by.q, { x: hero.x, y: hero.y, R: hero.R }); }); } else n.end(o === T('Yes')); return true; };
const settled = async () => { await zz(.35); for (let i = 0; i < 60 && web.loading; i++) await zz(.15); };
const pageNow = async () => { if (!web.url) return 'An empty tab.'; for (let i = 0; i < 4; i++) { try { return (await inPage('look')).text; } catch { await zz(.6); } } return `Address: ${web.url}\nThe page did not load.`; };
/** The page once it stops changing, so he never reads half of it. */
const steady = async () => { let old = await pageNow(); for (let i = 0; i < 6; i++) { await zz(.28); const now = await pageNow(); if (now === old && (now.length > 260 || i > 2)) break; old = now; } return old; };
/** What he sees. Never while you have the browser, and never what is in your own fields. Without `always` only when it looks different. */
const picture = async always => { if (!web.url || web.held || web.need) return ''; try { const { boxes } = await inPage('veil', { all: web.yours }); if (web.held || web.need) return ''; return await door2('see', { always: !!always, veil: boxes }) || ''; } catch { return ''; } };
/** What the last move did, said first. */
const news = (old, now) => { if (!old) return ''; const bare = t => t.split('\n').map(l => l.replace(/^\[\d+\] /, '')), had = new Set(bare(old)), fresh = bare(now).filter(l => l.length > 1 && !had.has(l)); return !fresh.length ? 'The words on the page did not change. Look at the picture to see what happened.\n\n' : fresh.length < 14 ? `New on the page: ${fresh.join(' / ').slice(0, 700)}\n\n` : ''; };
const risky = it => !it.go && !it.search && (RISK.test(it.word || '') || (it.send && it.post)), TAKEN = 'The person used the browser for a moment. Your move was not made. Look at the page again.', NOPE = 'The person said no to that. Do not try it again.';
const move = async (what, a, seen) => {
  const { q } = web.by, doing = t => { web.doing = t; hooks.seek(web.by.r, t); webBar(); };
  if (web.held) { await web.held.p; } if (web.touched) { web.touched = false; web.yours = true; await settled(); return TAKEN; }
  if (what === 'go') { const u = addressOf(String(a.address || '')); if (closedDoor(u)) return 'You may not open that address.'; const word = u.startsWith('https://duckduckgo.com/?q='); doing(word ? T('Looking for {0}', String(a.address).slice(0, 50)) : T('Going to {0}', hostOf(u))); await visit(u); await settled(); if (!word) seen.add(hostOf(web.url)); return ''; }
  if (what === 'back') { doing(T('Going back')); const ok = await door2('back'); await settled(); return ok ? '' : 'There is no page before this one.'; }
  if (what === 'ask') { doing(T('Needs you')); const ok = await askYou(String(a.why || T('I need you for a second.')).slice(0, 160)); web.touched = false; web.yours = true; await settled(); return ok ? 'The person did something and gave the browser back.' : 'The person does not want to do that. Finish without it, or call done.'; }
  if (what === 'scroll') { doing(T('Reading {0}', hostOf(web.url))); const b = await inPage('scroll', a); await zz(.6); return b.no || ''; }
  if (what === 'wait') { doing(T('Watching')); await zz(clamp(Number(a.seconds) || 2, 1, 8)); return ''; }
  // The rule is not only in his head. It is here, for everything he touches.
  const may = async it => {
    if (it.yours) return 'That field belongs to the person. Use ask.';
    if (it.window !== undefined && !web.windows) { if (!await askYou(T('Can I use the window from {0} on this page?', it.window || hostOf(web.url)), true)) return NOPE; web.windows = true; }
    if (risky(it) && !await askYou(T('Tap “{0}” on {1}?', String(it.word || '').slice(0, 40) || T('the button'), hostOf(web.url)), true)) return NOPE;
    if (web.touched) { web.touched = false; web.yours = true; await settled(); return TAKEN; } return '';
  };
  const been = () => { if (hostOf(web.url)) seen.add(hostOf(web.url)); };
  if (what === 'touch' || what === 'drag') {
    const spots = [[a.x, a.y], ...(a.to_x != null && a.to_y != null ? [[a.to_x, a.to_y]] : [])].map(p => p.map(v => clamp(Number(v) || 0, 1, 999)));
    for (const [x, y] of what === 'drag' ? spots.slice(0, 1) : spots) { const it = await inPage('at', { x, y }); if (it.no) return it.no; const no = await may(it); if (no) return no; }
    doing(what === 'drag' ? T('Dragging') : T('Tapping')); if (what === 'drag') await door2('touch', { x: spots[0][0], y: spots[0][1], to: spots[1] }); else for (const [x, y] of spots) { await door2('touch', { x, y }); await zz(.4); }
    await settled(); been(); return '';
  }
  if (what === 'tap') {
    const all = [a.number, a.then].filter(n => n != null), its = []; for (const number of all) { const it = await inPage('what', { number }); if (it.no) return it.no; const no = await may(it); if (no) return no; its.push(it); }
    const word = String(its[0].word || '').slice(0, 40), board = its[0].board; doing(board ? T('Playing') : word ? T('Tapping “{0}”', word) : T('Tapping')); q.look = null;
    for (const number of all) { const s = window.WebDoor ? await inPage('spot', { number }) : { hidden: true }; if (s.no) return s.no; if (s.hidden) { const b = await inPage('tap', { number }); if (b.no) return b.no; } else await door2('touch', { x: s.x, y: s.y }); if (all.length > 1) await zz(.35); }
    await settled(); if (board) await zz(.6); been(); return '';
  }
  const it = await inPage('what', a); if (it.no) return it.no;
  if (a.enter && !it.search && it.post && !await askYou(T('Send “{0}” on {1}?', String(a.text).slice(0, 80), hostOf(web.url)), true)) return NOPE;
  if (web.touched) { web.touched = false; web.yours = true; await settled(); return TAKEN; }
  doing(T('Writing “{0}”', String(a.text || '').slice(0, 40))); q.look = null; const b = await inPage(what, a); await settled(); been(); return b.no || '';
};
/** One job. Gives back what the hands found. */
const browse = (r, q, face, job2, ask) => webLine = webLine.catch(() => {}).then(async () => {
  let off = false; const seen = new Set(), tell = new shell.Channel(), by = web.by = { r, q, face, stop() { off = true; web.need?.end(false); web.held?.f(); ask('stop', { id: 'web' }); } }; let end = '';
  let last = '', at = ''; Object.assign(web, { need: null, held: null, touched: false, yours: false, windows: false, doing: T('On it') }); webBar(); seatWeb(); if (face.actor.name !== 'search') face.actor.play('search'); hooks.seek(r, 'Rocky Browser');
  const owed = new Set();
  tell.onmessage = async a => { if (a.done !== undefined) { end = a.done; return; } if (!a.hand || off) return; if (!['search', 'worried'].includes(face.actor.name)) face.actor.play('search'); let how = ''; try { how = await move(a.hand, a.args || {}, seen); } catch { how = T('That did not work.'); }
    // What he wanted to write and could not, he hears about until it is there. Otherwise he says it is done when it is not.
    if (a.hand === 'write' && a.args?.text) { const t = String(a.args.text).slice(0, 80); owed.delete(t); if (/number/.test(how)) owed.add(t); } if (a.hand === 'go') owed.clear(); const still = [...owed].filter(t => !(a.hand === 'write' && t === String(a.args?.text).slice(0, 80))); if (still.length) how += `${how ? ' ' : ''}Still not written: ${still.map(t => `“${t}”`).join(', ')}.`;
    if (off || web.by !== by) return; const page = await steady(), said = last && at === hostOf(web.url) ? news(last, page) : ''; last = page; at = hostOf(web.url); const pic = await picture(true); if (!off) ask('did', { id: 'web', call: a.id, how, page: said + page, picture: pic }).catch(() => {}); };
  // He watches while he works, like a film: a new picture every second, when something moved.
  const watch = (async () => { while (web.by === by && !off) { await zz(1); const pic = await picture(); if (pic && web.by === by && !off) ask('see', { id: 'web', picture: pic }).catch(() => {}); } })();
  try { await ask('hands', { id: 'web', wish: { hands: true, eyes: true, now: new Date().toLocaleString([], { dateStyle: 'full', timeStyle: 'short' }) }, job: job2, page: last = await pageNow(), picture: await picture(true), tell }); await zz(.05); return { end, seen: [...seen].filter(h => h !== 'duckduckgo.com') }; }
  finally { if (web.by === by) { web.last = web.url && !off ? { r, q } : null; web.need?.end(false); Object.assign(web, { by: null, need: null, held: null, doing: '' }); hooks.seek(r); webBar(); } }
});
let webShown = false; hooks.seated = () => { if (screen === 'web') { webShown = true; requestAnimationFrame(seatWeb); } else if (webShown) { webShown = false; seatWeb(); } };   // gone the moment you leave, or it would lie on top of the chat
if (!real) { web.lately = [{ host: 'moonwalk.dev', url: 'https://moonwalk.dev' }, { host: 'wikipedia.org', url: 'https://wikipedia.org' }]; }
$('#rocky').hidden = !WEB; webBar();
