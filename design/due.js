// ---- Routines: what he does by himself, and when. Each belongs to one Rock: { id, what, days, t, at, on, by, from }
// days: one bit per weekday, Sunday first, and t: minutes after midnight. Without days it happens once, at the moment `at`.
// Awake.kt has the same clock for when the app is closed. Setting the time: he is the hand of the clock, and you roll him through the day.
const due = { id: null, t: 480, days: 127, at: 0, held: false, turn: 0, lid: 1, night: false, by: 'me' }, DAY = 864e5, EVERY = 127, WORK = 62, REST2 = 65, MOST = 12;
const midnight = (t, plus = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime(); }, atTime = (day, t) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60).getTime(); };
/** The next time after `now`, or 0. */
const nextDue = (x, now = Date.now()) => { if (!x.days) return x.at > now ? x.at : 0; for (let i = 0; i < 8; i++) { const day = midnight(now, i), at = atTime(day, x.t); if (at > now && x.days >> new Date(day).getDay() & 1) return at; } return 0; };
/** The last time it should have happened, not before it was made. */
const lastDue = (x, now = Date.now()) => { if (!x.days) return x.at <= now ? x.at : 0; for (let i = 0; i > -8; i--) { const day = midnight(now, i), at = atTime(day, x.t); if (at <= now && x.days >> new Date(day).getDay() & 1) return at > (x.from || 0) ? at : 0; } return 0; };
const hourOf = t => new Date(2026, 0, 5, Math.floor(t / 60), t % 60).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit' }).replace(/\s/, '\u00a0'), dayName = (i, how) => new Date(2026, 0, 4 + i).toLocaleDateString(LOC(), { weekday: how }), WEEK = () => LANG === 'fr' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
/** 8:00, and a small AM when they read it like that. */
const clockOf = t => { const p = new Intl.DateTimeFormat(LOC(), { hour: 'numeric', minute: '2-digit' }).formatToParts(new Date(2026, 0, 5, Math.floor(t / 60), t % 60)), k = p.findIndex(q => q.type === 'dayPeriod'); return [p.filter((q, i) => i !== k).map(q => q.value).join('').trim(), ...(k < 0 ? [] : [Object.assign(document.createElement('small'), { textContent: p[k].value })])]; }, minsOf = at => new Date(at).getHours() * 60 + new Date(at).getMinutes();
const onDay = at => { const n = Math.round((midnight(at) - midnight(Date.now())) / DAY); return n === 0 ? T('today') : n === 1 ? T('tomorrow') : n > 1 && n < 7 ? dayName(new Date(at).getDay(), 'long') : new Date(at).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }).replace(/\.$/, ''); };
const daysOf = x => !x.days ? T('Once, {0}', onDay(x.at)) : x.days === EVERY ? T('Every day') : x.days === WORK ? T('Weekdays') : x.days === REST2 ? T('Weekends') : WEEK().filter(i => x.days >> i & 1).map(i => dayName(i, 'short').replace('.', '')).join(', ');
const whenOf = at => `${onDay(at)} ${hourOf(minsOf(at))}`, soonest = r => (r.due || []).filter(x => x.on).map(x => nextDue(x)).filter(Boolean).sort((a, b) => a - b)[0] || 0;

const cap = t => t[0].toUpperCase() + t.slice(1);
const dues = () => {      // everything he has, the next one first
  const r = hero.r, L = (r.due || []).slice().sort((a, b) => (a.on && nextDue(a) || 9e15) - (b.on && nextDue(b) || 9e15) || a.t - b.t), next = soonest(r), box = $('#dues'); box.hidden = !L.length; box.style.setProperty('--wide', clockOf(0).length > 1 ? '66px' : '54px');
  $('#duesay').textContent = due.say || (next ? T('Next: {0}', whenOf(next)) : L.length ? T('All paused.') : T('Tell him what to do, and when.')); $('#duego').textContent = T('New routine'); $('#duego').disabled = L.length >= MOST; $('#duedrop').hidden = true;
  box.replaceChildren(...L.map((x, i) => {
    const p = document.createElement('p'), b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'), d = document.createElement('small'), f = document.createElement('button'); [b, f].forEach(q => q.type = 'button');
    t.append(...clockOf(x.days ? x.t : minsOf(x.at))); d.textContent = daysOf(x); s.append(Object.assign(document.createElement('i'), { textContent: x.what }), d); b.append(t, s); b.onclick = () => setDue(x); p.classList.toggle('off', !x.on);
    f.className = 'flip'; f.setAttribute('role', 'switch'); f.setAttribute('aria-checked', !!x.on); f.setAttribute('aria-label', x.what); f.onclick = () => { x.on = !x.on; x.from = Date.now(); if (x.on && !x.days && x.at < Date.now()) x.at = nextDue({ days: EVERY, t: x.t }); r.actor.play(x.on ? 'nod' : 'sleepy'); hooks.dued?.(r); f.setAttribute('aria-checked', x.on); after(.3, () => screen === 'due' && !dueSet() && dues()); };
    p.append(b, f); p.style.setProperty('--i', i); return p; })); seat();
};
const dueSet = () => $('#due').classList.contains('set'), rolls = () => dueSet() && !body.classList.contains('typing'), dueText = () => {
  $('#duetime').replaceChildren(...clockOf(due.t)); if (!due.days) due.at = atTime(due.at > Date.now() ? due.at : Date.now(), due.t); if (!due.days && due.at <= Date.now()) due.at = nextDue({ days: EVERY, t: due.t });
  $('#duewhen').textContent = daysOf(due); $('#dueday').setAttribute('aria-valuenow', due.t); $('#dueday').setAttribute('aria-valuetext', hourOf(due.t)); all('#duedays button').forEach(b => b.setAttribute('aria-pressed', !!(due.days >> b.i & 1))); $('#duego').disabled = !$('#duewhat').value.trim();
  const night = due.t < 330 || due.t >= 1380; if (night !== due.night) due.night = night;
};
/** One of them, or a new one. */
const setDue = x => {
  const r = hero.r, now = new Date(); Object.assign(due, x ? { id: x.id, t: x.days ? x.t : minsOf(x.at), days: x.days, at: x.at || 0, by: x.by } : { id: '', t: Math.min(1425, (now.getHours() + 1) * 60) % 1440, days: EVERY, at: 0, by: 'me' }, { turn: 0, say: '' });
  $('#duewhat').value = x?.what || ''; $('#duedays').replaceChildren(...WEEK().map(i => { const b = document.createElement('button'); b.type = 'button'; b.i = i; b.append(Object.assign(document.createElement('i'), { textContent: dayName(i, 'narrow') })); b.setAttribute('aria-label', dayName(i, 'long')); b.onclick = () => { due.days ^= 1 << i; dueText(); r.look = [(all('#duedays button').indexOf(b) - 3) * .16, .4]; drop(r.lk); r.lk = after(.7, () => r.look = null); }; return b; }));
  $('#duego').textContent = T('Save'); $('#duedrop').hidden = !x; $('#duedrop').textContent = T('Delete'); fadeDue(true); dueText(); seat(); r.actor.play('idle');
}, fadeDue = on => { $('#due').classList.toggle('set', on); const f = $('#due form'); f.classList.remove('new'); void f.offsetWidth; f.classList.add('new'); }, unsetDue = () => { due.held = false; $('#duewhat').blur(); fadeDue(false); dues(); };
const keepDue = () => {
  const r = hero.r, what = $('#duewhat').value.trim().slice(0, 300); if (!what) return; dueText(); const L = r.due ||= [], was = L.find(x => x.id === due.id), now = { what, days: due.days, t: due.t, at: due.days ? 0 : due.at, on: true, from: Date.now() };
  if (was) Object.assign(was, now); else L.push({ id: Math.random().toString(36).slice(2, 10), by: 'me', ...now }); unsetDue(); r.actor.play('nod'); hooks.dued?.(r, true);
};
const toDue = x => { due.say = ''; $('#text').blur(); go('due'); $('#due').classList.remove('set'); if (x) setDue(x); else { dues(); hero.r.feel(hero.r.due?.length ? 'happy' : 'curious'); } };
$('#todue').onclick = () => toDue(); $('#due form').onsubmit = e => { e.preventDefault(); dueSet() ? keepDue() : setDue(); }; $('#undue').onclick = () => { if (dueSet()) return unsetDue(); fill(); go('page'); };
$('#duewhat').onfocus = () => { type(true); after(.45, seat); }; $('#duewhat').onblur = () => { type(false); after(.45, seat); }; $('#duewhat').oninput = () => dueText();
$('#duedrop').onclick = e => { const r = hero.r; if (e.target.textContent !== T('Really?')) { e.target.textContent = T('Really?'); return; } r.due = r.due.filter(x => x.id !== due.id); unsetDue(); r.feel('hmm'); hooks.dued?.(r); };
$('#dueclock').oninput = e => { const [h, m] = e.target.value.split(':').map(Number); if (h >= 0) { due.t = h * 60 + m; dueText(); seat(); } }; $('#duetime').onclick = () => { const i = $('#dueclock'); i.value = `${String(Math.floor(due.t / 60)).padStart(2, '0')}:${String(due.t % 60).padStart(2, '0')}`; try { i.showPicker(); } catch { i.focus(); } };
{ const d = $('#dueday'), to = e => { const b = d.getBoundingClientRect(), t = Math.round(clamp((e.clientX - b.left - 28) / (b.width - 56)) * 95) * 15; if (t !== due.t) { due.t = t; dueText(); seat(); } };
  d.onpointerdown = e => { d.setPointerCapture(e.pointerId); due.held = true; hero.w = 16; $('#duewhat').blur(); to(e); }; d.onpointermove = e => due.held && to(e); d.onpointerup = d.onpointercancel = () => { due.held = false; };
  d.onkeydown = e => { const k = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15 }[e.key]; if (k) { e.preventDefault(); due.t = (due.t + k + 1440) % 1440; dueText(); seat(); } }; }
/** Every frame while he is the hand of the clock: he rolls with the time, stands up when you let go, and sleeps at night. */
const rollDue = (dt, p) => {
  const t = $('#dueday'), b = t.getBoundingClientRect(), x = Math.round((hero.x - b.left + app.getBoundingClientRect().left + 28) * 2) / 2, dx = hero.x - (due.x ?? hero.x); due.x = hero.x; if (t.x !== x) { t.x = x; t.firstChild.style.width = clamp(x, 56, t.clientWidth) + 'px'; }
  if (Math.abs(hero.y - hero.ty) < 12) due.turn += dx / Math.max(12, hero.R); if (!due.held) glide(due, 'turn', Math.round(due.turn / TAU) * TAU, 7, dt); else due.vturn = 0; glide(due, 'lid', due.night ? .04 : 1, 7, dt); const lid = clamp(due.lid);
  return { ...p, x: 0, y: 0, size: 1, roll: p.roll * .4 + due.turn, lidL: Math.min(p.lidL, lid), lidR: Math.min(p.lidR, lid) };
};
if (!real) rocks[1].due = [{ id: 'a', what: 'Send me one color to draw with', days: EVERY, t: 540, on: true, by: 'me' }, { id: 'b', what: 'Ask how the art test went', days: 0, at: atTime(midnight(Date.now(), 2), 960), t: 960, on: true, by: 'his' }, { id: 'c', what: 'Remind me to back up my drawings', days: 1, t: 1200, on: false, by: 'me' }];
