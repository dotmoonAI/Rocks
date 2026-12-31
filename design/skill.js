// ---- Skills: how you like something done. You say it once, in your own words, and all your Rocks do it that way: { id, name, how, at }
// He picks the right one by himself (mind.js). It says how, never what he may do. Only you write them: here, or in the chat, and then it is your own message that is kept.
// One spring moves everything here, him too, so nothing jumps and nobody slides over anything. Save rolls your words into a ball, and it goes into his head.
const skill = { on: false, id: '', h: 0, th: 0, low: 0, lh: 0, ball: null, fresh: '' }, SKILLS = 24, HOW = 1000, same2 = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase(), skillOf = n => know.skills.find(s => same2(s.name, String(n || '')));
/** Only letters and numbers, and where each one was, so his quote finds your words even when he changed a comma. */
const bones = t => { let s = '', at = []; for (let i = 0; i < t.length; i++) if (/[\p{L}\p{N}]/u.test(t[i])) { s += t[i].toLowerCase()[0]; at.push(i); } return { s, at }; };
/** The part of your words he quoted, the way you wrote it. Not in there: nothing, whoever wrote it. */
const yours = (quote, said) => { const q = bones(quote).s; if (q.length < 3) return ''; for (const t of said) { const b = bones(t), i = b.s.indexOf(q); if (i >= 0) { let e = b.at[i + q.length - 1] + 1; while (/[.!?)"”]/.test(t[e] || '')) e++; return t.slice(b.at[i], e); } } return ''; };
/** He may say it a bit differently, and then your whole message is kept. When most of his words are not in it, they came from somewhere else. */
const near = (quote, t) => { const w = quote.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], has = new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu)); return w.filter(x => has.has(x)).length * 2 >= w.length; };
/** Learned in the chat. said: what you wrote, the newest first. Gives back the skill, 'long', 'full' or nothing. */
const learn = (name, quote, said) => {
  name = cutName(name); if (!name || !said[0]) return null; const how = yours(quote || '', said) || (near(quote || '', said[0]) ? said[0].trim() : ''), was = skillOf(name); if (!how) return null; if (how.length > HOW) return 'long';
  if (was) { if (bones(was.how).s.includes(bones(how).s)) return null; if (was.how.length + how.length >= HOW) return 'full'; was.how += '\n' + how; was.at = Date.now(); return was; }
  if (know.skills.length >= SKILLS) return 'full'; const s = { id: Math.random().toString(36).slice(2, 10), name, how, at: Date.now() }; know.skills.push(s); return s;
}, cutName = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 40);

const FIRST = [['My emails', 'Short. No hello.\nSign with my first name.'], ['Recipes', 'One pan. For two.\nTell me the time first.'], ['Explaining things', 'Like I am ten.\nStart with an example.']];
const skillRows = () => {
  const L = know.skills.slice().sort((a, b) => b.at - a.at), box = $('#skills'); $('#skillsay').textContent = L.length ? T('All your Rocks know them.') : T('Show him once how you like it.'); box.classList.toggle('none', !L.length);
  box.replaceChildren(...(L.length ? L : FIRST).map(s => { const b = document.createElement('button'), n = document.createElement('b'); b.type = 'button';
    if (!L.length) { n.textContent = T(s[0]); b.append(n); b.onclick = () => setSkill(null, b, T(s[0]), T(s[1])); return b; }
    const h = document.createElement('small'); n.textContent = s.name; h.textContent = s.how.replace(/\s*\n\s*/g, ' '); b.append(n, h); if (s.id === skill.fresh && !still) n.animate([{ color: getComputedStyle(app).getPropertyValue('--his-ink') }, { color: getComputedStyle(app).getPropertyValue('--his-ink'), offset: .3 }, { color: '#fff' }], { duration: 1900, easing: 'ease-out' }); b.onclick = () => setSkill(s, b); return b; }));
};
/** Where everything has to be. tick moves it there with the same spring that moves him. */
const skillFit = (now) => {
  const typing = body.classList.contains('typing') || !!hooks.kb?.(), room = H() - kb() - top() - (mock ? 0 : edge.bot), k = kb(), hh = H() - k; if (skill.lh && skill.lh !== hh) skill.low += hh < skill.lh ? skill.lh - hh : 0, skill.low -= hh > skill.lh ? hh - skill.lh : 0; skill.lh = hh;
  skill.th = skill.on ? Math.round(clamp((room - 330) / 260) * 130 + 96) : Math.min($('#skills').scrollHeight || 0, Math.max(96, room - 340), 396); skill.tight = typing;
  if (now || still) { skill.h = skill.th; skill.low = 0; skill.vh = skill.vlow = 0; skillPut(); }
}, skillPut = () => { $('#skillbox').style.height = skill.h + 'px'; $('#skill .form').style.transform = Math.abs(skill.low) > .2 ? `translateY(${skill.low}px)` : ''; };
/** His place: over the title, for where things will be, not for where they are right now. */
const skillSeat = put => { skillFit(); const y = skill.lh - edge.bot - 172 - skill.th, free = y - top() - 14, R = Math.max(0, Math.min(W() / 4.2, free / 2.9, 78)); put(W() / 2, top() + 8 + free / 2, R < 18 ? 0 : R); };
const skillText = () => { $('#skillgo').disabled = skill.on && !($('#skillname').value.trim() && $('#skillhow').value.trim()); }, skillMode = on => { skill.on = on; $('#skill').classList.toggle('set', on); $('#skillgo').textContent = on ? T('Save') : T('New skill'); $('#skilldrop').classList.toggle('on', on && !!skill.id); $('#skilldrop').textContent = T('Delete'); $('#skilldrop').tabIndex = on && skill.id ? 0 : -1; if (!on && know.skills.length >= SKILLS) $('#skillgo').disabled = true; else skillText(); };
/** Open one of them, or a new one. Its name travels from the row to the title. */
const setSkill = (s, from2, name = '', hint) => {
  const n = $('#skillname'), h = $('#skillhow'); skill.id = s?.id || ''; n.value = s?.name || name; h.value = s?.how || ''; h.scrollTop = 0; h.placeholder = hint || T('How do you like it?\nSay it your way.'); skill.fresh = ''; const b = from2?.querySelector('b').getBoundingClientRect(); skillMode(true); seat();
  if (b && !still) { const a = n.getBoundingClientRect(), g = document.createElement('canvas').getContext('2d'); g.font = '500 34px Inter'; const w = Math.min(a.width, g.measureText(n.value).width * .96), k = 17 / 34; n.animate([{ transform: `translate(${b.left + w * k / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${k})` }, { transform: 'none' }], { duration: 460, easing: ease }); }
  hero.r.actor.play('idle'); if (!s) after(.4, () => skill.on && screen === 'skill' && (name ? h : n).focus());
};
const unsetSkill = () => { all('#skill input,#skill textarea').forEach(i => i.blur()); skillMode(false); skillRows(); seat(); };
/** Your words roll up and go in. */
const swallow = (box, done, small) => {      // small: in the chat, where he sits under the last message
  if (still || !hero.R) return done?.(); const a = app.getBoundingClientRect(), b = box.getBoundingClientRect(), d = document.createElement('div'); $('#gist')?.remove(); d.id = 'gist'; if (!small) d.append(Object.assign(document.createElement('span'), { textContent: box.value })); $('#hero').before(d);
  skill.ball = { d, done, small, t: 0, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height, r: small ? 20 : 30, mix: small ? 1 : 0, from: '#26262b', ...(small && { x: b.left - a.left + 28, y: b.bottom - a.top - 10, w: 18, h: 18 }) }; ballPut(skill.ball);
}, ballPut = o => { const s = o.d.style; s.width = o.w + 'px'; s.height = o.h + 'px'; s.borderRadius = lerp(o.r, Math.min(o.w, o.h) / 2, clamp(o.t * 6)) + 'px'; s.transform = `translate(${o.x - o.w / 2}px,${o.y - o.h / 2}px)`; s.background = `color-mix(in srgb,${hex(hero.r.tint)} ${Math.round(o.mix * 100)}%,${o.from})`; if (o.d.firstChild) o.d.firstChild.style.opacity = clamp(1 - o.t * 7); };
const keepSkill = () => {
  const name = cutName($('#skillname').value), how = $('#skillhow').value.trim().slice(0, HOW); if (!name || !how) return; const L = know.skills, was = L.find(s => s.id === skill.id) || skillOf(name), changed = !was || was.how !== how || was.name !== name;
  if (was) Object.assign(was, { name, how }, changed && { at: Date.now() }); else { if (L.length >= SKILLS) return; L.push({ id: Math.random().toString(36).slice(2, 10), name, how, at: Date.now() }); }
  if (!changed) return unsetSkill(); skill.fresh = was?.id || L.at(-1).id; const r = hero.r; swallow($('#skillhow'), () => { hero.vR += 130; if (r === hero.r) r.actor.play('done'); }); if (skill.ball) { $('#skill').classList.add('gulp'); after(.3, () => $('#skill').classList.remove('gulp')); } unsetSkill(); skill.fresh = ''; hooks.saved?.();
};
const toSkill = id => { $('#text').blur(); skill.fresh = ''; go('skill'); skill.lh = 0; skillMode(false); skillRows(); const s = know.skills.find(s => s.id === id); if (s) setSkill(s); skillFit(true); seat(); if (!s) hero.r.feel(know.skills.length ? 'happy' : 'curious'); };
$('#toskill').onclick = () => toSkill(); $('#unskill').onclick = () => { if (skill.on) return unsetSkill(); fill(); go('page'); };
$('#skill form').onsubmit = e => { e.preventDefault(); if (!skill.on) return setSkill(); keepSkill(); }; $('#skillname').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#skillhow').focus(); } };
$('#skilldrop').onclick = e => { if (e.target.textContent !== T('Really?')) { e.target.textContent = T('Really?'); return; } know.skills = know.skills.filter(s => s.id !== skill.id); unsetSkill(); hero.r.feel('hmm'); hooks.saved?.(); };
// he reads along: his eyes follow the line you are on
{ const reads = e => { skillText(); const r = hero.r, i = e.target, t = i.value.slice(0, i.selectionStart ?? 1e6), n = i.id === 'skillname', line = t.split('\n'), c = n ? .5 + t.length / 44 : (line.at(-1).length % 36) / 36; r.look = [clamp((c - .5) * 1.1, -.5, .5), clamp(.34 + line.length * .03, 0, .5)]; drop(r.lk); r.lk = after(1.1, () => r.look = null); };
  for (const i of [$('#skillname'), $('#skillhow')]) { i.oninput = reads; i.onfocus = () => type(true); i.onblur = () => type(false); } }
const skillTick = dt => {
  if (screen === 'skill' && !still) { const was = skill.h + skill.low; glide(skill, 'h', skill.th, hero.w, dt); glide(skill, 'low', 0, hero.w, dt); if (Math.abs(skill.h + skill.low - was) > .01 || skill.moved) { skill.moved = Math.abs(skill.h - skill.th) + Math.abs(skill.low) > .02; if (!skill.moved) { skill.h = skill.th; skill.low = 0; } skillPut(); } }
  const o = skill.ball; if (!o) return; o.t += dt; const up = o.small || o.t > .24, size = o.small ? 18 : up ? Math.min(30, hero.R * .8) : 54, a = o.small && app.getBoundingClientRect(), b = a && mini.getBoundingClientRect(), to = b ? { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height * .58, R: 16 } : hero; if (b && !b.width) { o.d.remove(); skill.ball = null; hero.r.look = null; return; } glide(o, 'w', size, 19, dt); glide(o, 'h', size, 17, dt); glide(o, 'mix', 1, 15, dt); if (up) { glide(o, 'x', to.x, 9.5, dt); glide(o, 'y', to.y, 9.5, dt); } ballPut(o);
  const far = Math.hypot(o.x - to.x, o.y - to.y); hero.r.look = [clamp((o.x - to.x) / 160, -.5, .5), clamp((o.y - to.y) / 260, -.5, .55)];
  if (o.t > 2 || (up && far < Math.max(3, to.R * .45))) { o.d.remove(); skill.ball = null; hero.r.look = null; o.done?.(); }
};
if (!real) know.skills = [{ id: 'a', name: 'My emails', how: 'Short. No hello, no "hope you are well".\nSign with M.', at: 3 }, { id: 'b', name: 'Recipes', how: 'One pan, for two. Tell me the time first.', at: 2 }, { id: 'c', name: 'Bad news', how: 'Straight away. No sandwich.', at: 1 }];
