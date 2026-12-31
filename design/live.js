// The real app: signing in, real answers, voices, photos, and chats that stay. Runs only inside the app (or a test with window.FAKE).
if (real) {
  const ask = (cmd, args) => shell.invoke(cmd, args), wait = s => new Promise(f => setTimeout(f, s * 1000)), here = r => hero.r === r && screen === 'chat';
  const me = { user: null }, newId = () => crypto.randomUUID().slice(0, 8), solo = () => rocks.filter(r => !r.team), wear = r => Object.fromEntries(Object.keys(GEAR).map(k => [k, !!r.gear[k]]));

  // ---- saving: a moment after anything changes, and right away when the app goes to the back
  let due = null; const KEEP = 4000, trim = r => { if (r.chat.length > KEEP + 500) { r.chat = r.chat.slice(-KEEP); r.skip = Math.max(0, (r.skip || 0) - 500); } return r.chat; };   // cut in big steps: the brain reads what stayed the same almost for free
  const pack = r => ({ id: r.id, name: r.name, last: r.last, at: r.at, fresh: !!r.fresh, always: !!r.always, chat: trim(r).map((m, i, L) => { m = m.slice(0, 9); if (m[6]?.length > 9 && i < L.length - 300) m[6] = 'was'; return m; }), ...(r.team ? { crew: r.m.map(q => q.of.id) } : { colour: r.body, wear: wear(r), voice: voiceOf(r), soul: r.soul || [], due: r.due || [] }) });
  const saveNow = () => { if (!due) return; clearTimeout(due); due = null; ask('save', { all: { v: 1, notes: know.notes, skills: know.skills, web: web.lately, rocks: rocks.map(pack) } }).catch(() => {}); letters(); }, save = () => { clearTimeout(due); due = setTimeout(saveNow, 300); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { saveNow(); hush2(); } });
  const unpack = d => {
    const made = (d.rocks || []).filter(q => !q.crew).map(q => { const r = new Rock(q.name, q.colour, { id: q.id, last: q.last, at: undefined, fresh: q.fresh, always: q.always, voice: q.voice, soul: q.soul || (q.aim ? [[q.aim, 'me', 0]] : []), chat: q.chat || [], due: q.due || [] }); r.at = q.at; Object.assign(r.gear, q.wear); return r; }), by = id => made.find(r => r.id === id);
    rocks.length = 0; for (const q of d.rocks || []) { if (!q.crew) { rocks.push(by(q.id)); continue; } const m = q.crew.map(by).filter(Boolean); if (m.length) rocks.push(new Team(q.name, m, { id: q.id, last: q.last, at: q.at, fresh: q.fresh, always: q.always, chat: q.chat || [] })); }
  };
  hooks.times = () => { const now = Date.now(); rocks.forEach(r => { const a = r.at || now, s = (now - a) / 1000; r.when = s < 60 ? T('now') : new Date(a).toDateString() === new Date().toDateString() ? new Date(a).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit' }) : s < 6 * 86400 ? new Date(a).toLocaleDateString(LOC(), { weekday: 'short' }) : new Date(a).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }); }); rocks.sort((a, b) => (b.at || 0) - (a.at || 0)); };
  const touch = r => { r.at = Date.now(); save(); }; hooks.saved = save; hooks.changed = r => { rocks.filter(t => t.team).forEach(t => { const i = t.m.findIndex(q => q.of === r); if (i >= 0) { const m = t.m.map(q => q.of); t.m = []; m.forEach(q => t.add(q)); } }); save(); };

  // ---- signing in
  const gate = $('#in').classList; let trying = 0;
  const hold = t => { $('#hold p').textContent = t; gate.add('hold'); }, signIn = async (how, email = '') => {
    const n = ++trying; hold(how === 'email' ? T('Check your email.\nOpen the link on this phone.') : T('Finish in your browser.')); $('#hold p').style.whiteSpace = 'pre-line'; pebble.look = [.2, -.4]; $('#hold button').textContent = T('Cancel');
    try { me.user = await ask('sign_in', { how, email }); if (n !== trying) return; pebble.look = null; gate.remove('hold', 'mail'); welcome(); }
    catch (e) { if (n !== trying || e === 'stopped') return; pebble.look = null; pebble.feel('confused'); hold(e === 'offline' ? T("No wifi. Try again when it's back.") : T(String(e))); $('#hold button').textContent = 'OK'; }
  };
  hooks.signIn = how => { if (how !== 'email') return signIn(how); gate.add('mail'); $('#addr').focus(); };
  $('#mail').onsubmit = e => { e.preventDefault(); const v = $('#addr').value.trim(); if (!/^\S+@\S+\.\S+$/.test(v)) { pebble.feel('confused'); return $('#addr').focus(); } $('#addr').blur(); signIn('email', v); };
  $('#hold button').onclick = () => { trying++; ask('never_mind'); gate.remove('hold', 'mail'); pebble.look = null; };
  const initial = () => { $('#me').textContent = (me.user?.name || me.user?.email || 'R')[0].toUpperCase(); };
  /** The first time in, there are a few questions first. Somebody who answered them on another phone goes straight on. */
  const welcome = async () => { initial(); if (rocks[0] === pebble && !pebble.chat.length) { const u = await ask('usage').catch(() => null); if (!u?.started) return hello(); } begin(); };
  const begin = () => { const first = rocks[0] === pebble && !pebble.chat.length; if (first) { pebble.id ||= newId(); pebble.at = Date.now(); pebble.last = T("Hey. I'm Pebble."); pebble.fresh = true; pebble.chat = [['day', Date.now()], ['his', T("Hey. I'm Pebble. What are we making?"), null, null, null, 0, null, 'happy']]; save(); } rocks[0] === pebble ? enter() : home(); };
  const home = () => { gate.remove('on', 'up', 'ready'); list(true); go('home'); hero.hide = true; };
  const leaveAll = () => { Bell?.tell('{}'); location.reload(); };

  // ---- where you are and the weather there. Only if you said yes, and only roughly
  const SKY = [[0, 'clear'], [2, 'some clouds'], [3, 'cloudy'], [48, 'fog'], [57, 'drizzle'], [67, 'rain'], [77, 'snow'], [82, 'showers'], [86, 'snow showers'], [99, 'thunderstorm']], sky2 = n => SKY.find(([to]) => n <= to)?.[1] || 'unclear';
  const spot2 = (() => { try { return JSON.parse(localStorage.getItem('where')) || {}; } catch { return {}; } })(), keepSpot = () => localStorage.setItem('where', JSON.stringify({ on: spot2.on, no: spot2.no, city: spot2.city, lat: spot2.lat, lon: spot2.lon, at: spot2.at, sky: spot2.sky }));
  let ticket2 = 0; const asked3 = new Map(); window.PlaceSays = (id, ok, what) => { const f = asked3.get(id); asked3.delete(id); f?.[ok ? 0 : 1](what); };
  /** ask: whether the phone may ask you. True when he knows where you are afterwards. */
  const locate = async ask3 => {
    if (!window.PlaceDoor) return false;
    try { const p = await new Promise((f, no) => { asked3.set(++ticket2, [f, no]); PlaceDoor.ask(ticket2, ask3); }); if (!ask3 && !spot2.on) return false; Object.assign(spot2, p, { city: p.city || `around ${p.lat}, ${p.lon}`, on: true, no: false, at: Date.now() }); try { spot2.sky = await ask('sky', { lat: p.lat, lon: p.lon }); } catch { spot2.sky = null; } keepSpot(); return true; }
    catch (e) { spot2.why = e; if (e === 'no') { Object.assign(spot2, { on: false, no: true, city: '', sky: null }); keepSpot(); } return false; }
  };
  const freshen = () => { if (spot2.on && Date.now() - (spot2.at || 0) > 18e5 && !freshen.busy) { freshen.busy = true; locate(false).finally(() => freshen.busy = false); } };
  const weather2 = () => { if (!spot2.on || !spot2.city) return ''; const old = Date.now() - spot2.at, n = spot2.sky?.current, d = spot2.sky?.daily, day = i => `${sky2(d.weather_code[i])}, ${Math.round(d.temperature_2m_min[i])} to ${Math.round(d.temperature_2m_max[i])}, ${d.precipitation_probability_max[i] ?? 0}% chance of rain`; return `. They are in ${spot2.city}.` + (n && d && old < 108e5 ? ` Weather there in Celsius: ${Math.round(n.temperature_2m)} now, feels like ${Math.round(n.apparent_temperature)}, ${sky2(n.weather_code)}, wind ${Math.round(n.wind_speed_10m)} km/h. Today ${day(0)}. Tomorrow ${day(1)}` : ''); };

  // ---- talking
  const said2 = m => m[0] === 'ask' ? m[1] + ' (' + m[2].join(' / ') + ')' : (m[6] ? '[a picture] ' : '') + (m[7] && m[0] === 'his' ? `[[>>${m[7]}]] ` : '') + (m[8]?.replace(/\[(\w+)\]/g, (a, k) => SOUNDS.includes(k) ? `[${a}]` : a) || m[1]);
  const lines = (r, own) => r.chat.flatMap(m => m[0] === 'mine' && (m[1] || m[6]) ? [{ who: 'Them', text: said2(m) + (m[7] ? ` (you reacted: ${m[7]})` : '') }] : m[0] === 'did' && m[2] ? [{ who: 'Rocky Browser', text: m[2] }] : m[1] && ['his', 'ask'].includes(m[0]) ? [{ who: m[4] || own, text: said2(m) }, ...(m[3] ? [{ who: 'Them', text: m[3] }] : [])] : []);
  /** The whole chat. When it gets huge the oldest part goes, in big steps, so most of it stays the same and costs almost nothing to read again. */
  const record = (r, own) => { const L = lines(r, own), all = L.reduce((n, m) => n + m.text.length, 0); let drop3 = all > 4e5 ? Math.ceil((all - 4e5) / 1e5) * 1e5 : 0, i = 0; while (drop3 > 0) drop3 -= L[i++].text.length; return L.slice(i); };
  const marked = (q, v) => rocks.flatMap(r => r.chat.filter(m => m[0] === 'his' && m[5] === v && (r === q || m[4] === q.name)).map(m => m[1].slice(0, 300))).slice(-8);
  const other = (r, q) => r.team ? null : q !== r ? r : here(r) && guest && !guest.off ? guest.r : null;      // who else is in this chat
  const wish = (r, q, more) => ({ rock: q.name, with: other(r, q)?.name, visiting: !r.team && q !== r, soul: (q.soul || []).map(l => l[0]), team: (r.team ? r.m.map(m => m.of) : q !== r ? [r] : solo()).filter(m => m !== q).map(m => m.name).slice(0, 30), notes: know.notes, skills: know.skills.map(({ name, how }) => ({ name, how })), good: marked(q, 1), bad: marked(q, -1), chat: record(r, q.name), can: ['sounds', ...(window.WebDoor && (r.team || q === r) ? ['browse'] : []), ...(window.PlaceDoor && !spot2.city && !spot2.no ? ['where'] : []), ...(other(r, q) ? ['stay', 'pass'] : []), 'later'], plans: (q.due || []).filter(x => x.on && (x.days || x.at > Date.now())).map(x => `${x.days === EVERY ? 'every day' : x.days ? WEEK().filter(i => x.days >> i & 1).map(i => 'sun mon tue wed thu fri sat'.split(' ')[i]).join(' ') : new Date(x.at).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })} ${String(Math.floor((x.days ? x.t : minsOf(x.at)) / 60)).padStart(2, '0')}:${String((x.days ? x.t : minsOf(x.at)) % 60).padStart(2, '0')}, ${x.what}`), lang: localStorage.getItem('lang') || undefined, now: new Date().toLocaleString('en', { dateStyle: 'full', timeStyle: 'short' }) + weather2(), place: r.team ? `This is the team chat "${r.name}" with ${r.m.map(m => m.name).join(', ')}. Say your part, and bring in the one who knows better.` : '', ...more });
  /** What goes to your own brain: everything he knows, written down right here. Nothing of it passes through our server. */
  let own = { on: 'rocks' }; const forMine = (w, what) => { if (own.on === 'rocks' || w.read) return w; if (own.on === 'computer') { let n = 0; w = { ...w, chat: w.chat.slice().reverse().filter(m => (n += m.text.length) < 24e3).reverse() }; } return { ...w, messages: MIND.chat({ ...w, text: what.voice?.length ? '{{heard}}' : what.text || '', picture: what.picture }) }; };
  const line = (r, q) => r.team ? r.id + '-' + q.id : q.id;
  const put = (r, m) => { r.chat.push(m); if (here(r)) bubble(m); touch(r); return m; }; hooks.put = put; hooks.seek = seeking;
  /** What you typed yourself, the newest first: a skill can only be made of this. Never a file, a page, or another Rock. */
  const mySaid = (r, mine) => [mine, ...r.chat.filter(m => m[0] === 'mine' && m !== mine && !m[6] && !m[4]).slice(-12).reverse()].map(m => m[1].replace(/^@/, '').trim()).filter(Boolean);
  /** One go at the brain: q answers in r's chat. Gives back what he said. */
  const turn = async (r, q, what, more, again = 0) => {
    const face = r.team ? r.m.find(m => m.of === q) : q, by = r.team || q !== r ? q.name : undefined, token = r.token = {}, out = [], calls = [], trips = []; let first = true, lost = false;
    r.now = face; r.liveId = line(r, q); busy(r, true); face.look = null; if (face.actor.name !== 'think') face.actor.play('think'); const list3 = other(r, q); if (list3 && guest) { if (q !== r) guest.quiet = 0; list3.look = q === r ? [-.75, 0] : [.75, 0]; }
    const calm = () => { seeking(r); if (first) { first = false; if (['think', 'search', 'worried'].includes(face.actor.name)) face.actor.play('idle'); } }, on = a => {
      if (r.token !== token) return;
      if (a.heard && what.mine) { what.mine[1] = a.heard; r.last = a.heard; if (what.mine.d) { what.mine.d.replaceChildren(); words(what.mine.d, a.heard); } save(); }
      else if (a.remember) { if (note(a.remember)) put(r, ['did', T('Remembered'), null, 'memory']); }
      else if (a.soul) { if (soulLine(q, a.soul)) put(r, ['did', r.team || q !== r ? T('{0} added to his soul', q.name) : T('He added to his soul'), null, 'soul']); }
      else if (a.later) { const x = plan(q, a); if (x) put(r, ['did', r.team || q !== r ? T('{0} will write {1}', q.name, x) : T('He will write {0}', x), null, 'due']); }
      else if (a.skill) { const s = what.mine && w.can.includes('learn') && learn(a.skill, a.how, mySaid(r, what.mine)); if (s) { put(r, ['did', s.id ? T('Learned: {0}', s.name) : T(s === 'long' ? 'Too long to learn. Write it here yourself.' : 'No room left. Tidy up here.'), null, 'skill', null, 0, null, null, s.name || a.skill]); if (s.id) { save(); if (here(r) && what.mine.d?.isConnected && !guest) swallow(what.mine.d, null, true); } } }
      else if (a.use) { const s = skillOf(a.use); const say = s && T('Your way: {0}', s.name); if (s && !r.chat.slice(-9).some(m => m[0] === 'did' && m[1] === say)) put(r, ['did', say, null, 'skill', null, 0, null, null, s.name]); }
      else if (a.react) { calm(); const m = r.chat.findLast(m => m[0] === 'mine'); if (m && REACTS.includes(a.react)) { m[7] = a.react; reacted(r, m); if (!a.also) { out.push(''); face.feel(a.react); } touch(r); } }
      else if (a.reply) { calm(); reply(r, a.reply, null, by); out.push(bareText(a.reply)); touch(r); }
      else if (a.choose) { calm(); const f = moods(a.choose); r.last = bareText(a.choose); put(r, ['ask', r.last, (a.options || []).map(String).slice(0, 4), null, by || null]); if (!here(r)) r.fresh = true; f[0] ? face.feel(f[0]) : face.actor.play('nod'); out.push(r.last); }
      else if (a.bye) { if (guest?.r === q) bye(r, q); } else if (a.where) lost = true; else if (a.call) calls.push(a); else if (a.browse) trips.push(String(a.browse));
    };
    const w = { ...(what.wish || wish(r, q)), ...more }, tell = new shell.Channel(); let mute = false; tell.onmessage = a => { if (a.raw === undefined) return on(a); const did = MIND.acts(a.raw, w); mute = !did.length; did.forEach(on); };
    try { if (what.came) what.came.forEach(on); else await ask('turn', { id: line(r, q), wish: forMine(w, what), text: what.text || '', voice: what.voice || [], picture: what.picture || '', tell }); await wait(.03); if (mute && r.token === token) throw T('Your model said nothing I can use. Try another one in settings.'); }
    finally { if (list3) list3.look = null; if (r.token === token) { calm(); busy(r, false); } }
    if (r.token === token) for (const c of calls.slice(0, 2)) if (r.token) await called(r, q, c, (what.deep || 0) + 1);
    if (lost && window.PlaceDoor && r.token === token) {
      busy(r, true); const ok = await locate(true); if (r.token !== token) return out.join('\n');
      return out.concat(await turn(r, q, { text: ok ? '(Their phone just said where they are. It is in the brackets. Now answer what they asked.)' : '(Their phone did not say where they are. If you still need it, ask them for the city.)' }, undefined, again + 1)).join('\n');
    }
    if (trips[0] && window.WebDoor && r.token === token) {
      busy(r, true); let how = ''; try { const b = await browse(r, q, face, trips[0], ask); how = b.end; put(r, ['did', b.seen.length ? T('Looked at {0}', b.seen.slice(0, 2).join(T(' and '))) : T('Back from Rocky Browser'), `The job was: ${trips[0]}\nWhat it says: ${b.end || 'nothing'}`]); }
      catch (e) { if (e === 'stopped' || e === 'signed out' || r.token !== token) { if (r.token === token) busy(r, false); throw e; } put(r, ['did', T('Rocky Browser got stuck'), `The job was: ${trips[0]}\nIt did not work: ${e}`]); }
      if (r.token === token) out.push(await turn(r, q, { text: '(Rocky Browser is back. Its answer is the last thing above. Now tell them, the way you talk. They cannot see what it said.)' }, again > 1 ? { can: ['sounds'] } : undefined, again + 1));
    }
    return out.join('\n');
  };
  /** Somebody else rolls in and stays for a bit. They can answer each other, and you. */
  const visit2 = async (r, g) => { if (g === r || !here(r) || (guest?.r === g && !guest.off)) return wait(.6); if (guest) { if (!guest.off) leave(r); await wait(1.7); } come(r, g, () => {}); await wait(1.6); };
  const YAP = 4, called = async (r, q, c, deep = 1) => {   // they can answer each other, this many times at most
    const name = String(c.call || '').replace(/^@/, '').toLowerCase(), g = (r.team ? r.m.map(m => m.of) : solo()).find(x => x !== q && x.name.toLowerCase() === name); if (!g) return;
    const token = r.token; busy(r, true); r.team ? await wait(.5) : await visit2(r, g); if (r.token !== token) return;      // you pressed stop
    await turn(r, g, { text: `(${q.name} asks you) ${c.message}`, wish: wish(r, g, { called: q.name, can: ['sounds', deep < YAP ? 'pass' : 'last', ...(r.team ? [] : ['stay'])] }), deep });
  };
  const lead = (r, t) => { if (!r.team) return r; const own = r.m.map(m => m.of), low = t.toLowerCase(), last = r.chat.findLast(m => m[4])?.[4]; return own.find(q => low.includes(q.name.toLowerCase())) || own.find(q => q.name === last) || own[0]; };
  const run = async (r, what) => {
    r.pending = what; try {
      if (what.to && !r.team) { busy(r, true); await visit2(r, what.to); if (r.pending === what) await turn(r, what.to, what); }
      else { await turn(r, what.to || lead(r, what.text || ''), what); if (guest && !r.team && here(r) && (guest.quiet = (guest.quiet || 0) + 1) > 3) bye(r, guest.r); }      // nobody talked to him for a while
      r.pending = null; touch(r);
    } catch (e) {
      if (e === 'stopped') { r.pending = null; return; } if (e === 'offline' && what.back) { r.pending = null; return what.back(); } if (e === 'signed out') { ask('sign_out').finally(leaveAll); return; }
      if (e === 'offline') { if (here(r)) offline(r); return lookout(); }
      const full = /^That is all for today/.test(String(e)); if (full) e = T("That's all for today. Full again at {0}. With your own key, in Settings, there is no limit.", hour(Math.ceil(Date.now() / 864e5) * 864e5));
      (r.now || r).feel(full ? 'sleepy' : 'awkward'); const m = ['oops', T(String(e)).slice(0, 220)]; if (here(r)) bubble(m); r.last = m[1];
    }
  };
  hooks.hand = (r, q) => run(r, { text: `(They handed Rocky Browser to you. It is open on ${web.title ? web.title + ', ' : ''}${web.url}. Take it with browse right now and go on with the last job from there. The page is already open.)`, to: r.team ? q : undefined });
  hooks.again = d => { d.remove(); const r = hero.r; if (r.pending && !r.busy) run(r, r.pending); };
  hooks.chose = (r, o) => { if (toldWeb(r, o)) return touch(r); const by = r.chat.findLast(m => m[0] === 'ask')?.[4], q = r.team ? r.m.map(m => m.of).find(x => x.name === by) : guest?.r.name === by ? guest.r : null; r.last = o; touch(r); after(.5, () => run(r, { text: o, to: q || undefined })); };
  hooks.said = r => touch(r); hooks.marked = r => { save(); };
  hooks.born = r => { r.id = newId(); r.chat = [['day', Date.now()]]; touch(r); talk(r); after(.7, async () => { let ok = false; const count = r.chat.length; try { await turn(r, r, { text: '(You were just made, this very second. In one short line, say hi the way only you would.)' }); ok = r.chat.length > count; } catch {} if (!ok) reply(r, `[[>>happy]] Hey. I'm ${r.name}. What are we making?`); }); };
  hooks.send = () => {
    const r = hero.r; if (r.busy) { r.token = null; ask('stop', { id: r.liveId }); if (web.by?.r === r) web.by.stop(); busy(r, false); r.now?.actor.play('no'); r.pending = null; return; }
    if (rec) return stopMic(true); const typed = $('#text').value.trim(), q = to, t = q ? '@' + q.name + ' ' + typed : typed, f = held; if (!typed && !f && !q) return;
    $('#text').value = ''; clearTo(); hold2(null); $('#say').classList.remove('can'); push(r, { t, typed, q, f });
  };
  /** With two of them in the chat: the one you name, or else the one who talked last. */
  const spoken = (r, t) => { const g = other(r, r); if (!g) return; const low = t.toLowerCase(), has = q => low.includes(q.name.toLowerCase()); return has(g) || (!has(r) && r.chat.findLast(m => m[0] === 'his' || m[0] === 'ask')?.[4] === g.name) ? g : undefined; };
  const push = (r, { t, typed, q, f, voice, len }) => {
    if (!r.chat.length || Date.now() - (r.at || 0) > 36e5) put(r, ['day', Date.now()]);
    const named2 = q || (!r.team && solo().find(x => x !== r && t?.includes('@' + x.name))) || spoken(r, t || '') || undefined, w = wish(r, named2 || lead(r, t || ''));                  // before the new message goes in: the record is only what came before
    if (!f) w.can.push('learn');      // only your own words can teach him, so not when a file or a picture came with them
    const mine = put(r, ['mine', voice ? 'Voice, ' + len : f?.text !== undefined ? f.name + (t ? '\n' + t : '') : t || '', null, null, null, 0, f?.small || null]); r.last = mine[1] || 'Photo'; r.look = [.5, -.15]; after(.5, () => r.look = null);
    run(r, { mine, voice, wish: w, to: r.team ? (q ? (q.of || q) : undefined) : named2, text: voice ? '' : f?.text !== undefined ? `The file "${f.name}":\n\`\`\`\n${f.text}\n\`\`\`\n${typed || 'Take a look.'}` : typed || t || 'Look at this picture.', picture: f?.big || '' });
  };
  hooks.warm = () => { if (hero.r.busy) return; ask('warm').catch(() => {}); };

  // ---- routines: he writes first. The phone rings (Due.kt), and while this page lives it does the work here. When it does not, a letter left with the phone does
  const Bell = window.DueDoor, LAST = 24e3, short3 = chat => { let n = 0; return chat.slice().reverse().filter(m => (n += m.text.length) < LAST).reverse(); };      // only the last part of the chat: nobody is here to wait for a long one, and it costs less
  const nudge2 = what => `(Nobody wrote to you. It is time for something you do by yourself, and this is it: "${what}". Write to them now, the way you talk. If the chat shows it is already settled, just say something small that fits. Do not explain that it was planned.)`;
  /** He plans something himself. Gives back when, for the line in the chat. */
  const plan = (q, a) => {
    const L = q.due ||= [], [y, m, d] = (a.date || '').split('-').map(Number), at = a.days ? 0 : new Date(y, m - 1, d, Math.floor(a.t / 60), a.t % 60).getTime(), now = Date.now(), same = x => x.on && x.days === a.days && (a.days ? x.t === a.t : x.at === at);
    if (L.length >= MOST || L.some(same) || (!a.days && !(at > now && at < now + 400 * DAY)) || (!a.days && L.filter(x => x.by === 'his' && !x.days && x.at > now).length >= 5)) return '';
    L.push({ id: newId(), by: 'his', what: a.later, days: a.days, t: a.t, at, on: true, from: now }); Bell?.may(); save(); return a.days ? `${daysOf({ days: a.days }).toLowerCase()} ${hourOf(a.t)}` : whenOf(at);
  };
  const looks = new Map(), portrait = r => {      // his face for the notification
    const key = 'f' + [...JSON.stringify([Object.keys(GEAR).map(k => !!r.gear[k]), r.gear.dye, r.gear.shape, r.body])].reduce((h, c) => (h * 33 ^ c.charCodeAt(0)) >>> 0, 5381).toString(36); if (looks.has(key) || !Wd) return key; looks.set(key, 1); if (Wd.knows(key)) return key;
    const cv = document.createElement('canvas'), t = r.tint; r.tint = rgbOf(r.body); r.paint(cv, 96, 96, 48, r.gear.hat ? 54 : 48, r.wide ? 26 : 34, { ...r.gear, pop: {} }, sample('happy', ANIMS.happy.dur * .4)); r.tint = t; Wd.wear(key, cv.toDataURL().split(',')[1]); return key;
  };
  /** What the phone needs to do them without this page. {{what}}, {{now}} and the weather are filled in when it is time. */
  let posted = ''; const letters = () => {
    if (!Bell || !me.user) return; const L = rocks.filter(r => !r.team && r.due?.length);
    const all = JSON.stringify({ all: L.flatMap(r => r.due.map(({ id, what, days, t, at, on, from }) => ({ id, what, days, t, at, on, from, rock: r.id }))), place: spot2.on && spot2.city ? { city: spot2.city, lat: spot2.lat, lon: spot2.lon } : undefined, rocks: Object.fromEntries(L.map(r => { const w = wish(r, r), text = nudge2('{{what}}'); return [r.id, { name: r.name, face: portrait(r), letter: JSON.stringify({ text, wish: forMine({ ...w, with: undefined, chat: short3(w.chat), now: '{{now}}', can: ['sounds', ...(window.WebDoor ? ['browse', 'look'] : [])] }, { text }) }) }]; })) });
    if (all !== posted) Bell.tell(posted = all);
  };
  hooks.dued = (r, fresh) => { save(); saveNow(); if (fresh) Bell?.may(); };
  window.DueSays = ok => { due2(ok ? '' : T('Your phone keeps me quiet. Allow notifications in its settings.')); }; const due2 = t => { App.due.say = t; if (screen === 'due' && !dueSet()) dues(); };
  const lines3 = new Map(), doDue = o => { const r = rocks.find(q => q.id === o.rock), x = r?.due?.find(x => x.id === o.id); if (!r || !x?.on) return; const go3 = (lines3.get(r) || Promise.resolve()).then(() => did3(r, x, o)).catch(() => {}); lines3.set(r, go3); };
  const did3 = async (r, x, o) => {
    while (r.busy) await wait(1); if (!rocks.includes(r) || !r.due.includes(x)) return; if (!r.chat.length || Date.now() - (r.at || 0) > 36e5) put(r, ['day', Date.now()]);
    let later3 = false; const had = r.pending, n = r.chat.length, w = wish(r, r); await run(r, { text: nudge2(x.what), wish: { ...w, chat: short3(w.chat), can: w.can.filter(c => c !== 'later' && c !== 'where') }, back: () => { later3 = true; if (Bell) Bell.back(JSON.stringify(o)); else x.did = 0; } }); r.pending ||= had; if (later3) return;
    if (!x.days) r.due = r.due.filter(q => q !== x); save(); const say = r.chat.slice(n).filter(m => m[0] === 'his' || m[0] === 'ask').map(m => m[1]).join('\n');
    if (document.hidden) { if (say) Bell?.knock(JSON.stringify({ chat: r.id, name: r.name, face: portrait(r), say })); } else if (screen === 'home' && !$('#home').classList.contains('find')) list(); if (screen === 'due' && hero.r === r && !dueSet()) dues();
  };
  /** The phone rings. True: this page does it. */
  window.Due = () => { if (!me.user || ['in', 'hello'].includes(screen)) return false; JSON.parse(Bell.take()).forEach(doDue); return true; };
  /** What they did while the app was closed. It goes through the same door as any answer, so what he wants to remember or look up still happens. */
  const caught = () => {
    if (!Bell || !me.user) return; const L = JSON.parse(Bell.came()); if (!L.length) return; Bell.got();
    for (const o of L) { const r = rocks.find(q => q.id === o.rock), x = r?.due?.find(x => x.id === o.id); if (!r) continue; if (x && !x.days) r.due = r.due.filter(q => q !== x); const w = wish(r, r, { can: ['sounds', ...(window.WebDoor ? ['browse'] : [])] });
      if (!r.chat.length || o.at - (r.at || 0) > 36e5) put(r, ['day', o.at]); if ('oops' in o) { if (o.full) put(r, ['did', T('No messages left, so he skipped this.')]); } else turn(r, r, { wish: w, came: o.raw === undefined ? o.acts : MIND.acts(o.raw, w) }).catch(() => {}); r.at = o.at; }
    save();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) letters(); else { caught(); if (screen === 'home' && !$('#home').classList.contains('find')) list(); } });
  // without a phone to ring, this page looks at the clock itself, as long as it is open
  if (!Bell) setInterval(() => { if (!me.user || ['in', 'hello'].includes(screen)) return; const now = Date.now(); for (const r of rocks) for (const x of r.due || []) { const at = x.on && lastDue(x, now); if (!at || at <= (x.did || 0)) continue; x.did = at; save(); if (now - at < (x.days ? 6 : 24) * 36e5) doDue({ id: x.id, rock: r.id, at }); } }, 5000);

  // ---- a photo or a file, waiting above the message
  let held = null; hooks.holding = () => held;
  const hold2 = f => { held = f; const s = $('#shot'); s.classList.toggle('on', !!f); s.replaceChildren(); $('#say').classList.toggle('can', !!f || !!$('#text').value.trim() || !!to); if (!f) return; if (f.small) { const i = new Image(); i.src = f.small; i.alt = ''; s.append(i); } else { const n = document.createElement('span'); n.textContent = f.name; s.append(n); } const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', T('Take it away')); x.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></i>'; x.onclick = () => hold2(null); s.append(x); s.animate([{ opacity: 0, transform: 'scale(.8) translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: ease }); hero.r.feel('curious'); $('#text').focus(); };
  const shrink = async (file, side, q) => { const b = await createImageBitmap(file), k = Math.min(1, side / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
  const grumble = t => bubble(['did', t]);
  $('#pic').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const [big, small] = await Promise.all([shrink(f, 1280, .84), shrink(f, 460, .74)]); hold2({ big: big.split(',')[1], small }); } catch { grumble(T("I can't open that picture.")); } };
  $('#doc').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const t = await f.text(); if (t.includes('\0')) return grumble(T('I can only read text files for now.')); if (t.length > 60000) grumble(T('That one is long. I read the first part.')); hold2({ name: f.name, text: t.slice(0, 60000) }); };

  // ---- a voice note: 16 kHz, in small pieces
  let rec = null; const b64 = a => { let s = ''; const u = new Uint8Array(a); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  hooks.mic = async () => {
    if (rec) return stopMic(false); const r = hero.r; rec = { bits: [] }; const my = rec;
    try {
      my.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (rec !== my) return my.stream.getTracks().forEach(t => t.stop()); hooks.warm();
      const c = my.ctx = new AudioContext(), url = URL.createObjectURL(new Blob(['registerProcessor("ear",class extends AudioWorkletProcessor{process(i){if(i[0][0])this.port.postMessage(i[0][0].slice());return true}})'], { type: 'text/javascript' })); await c.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      const n = new AudioWorkletNode(c, 'ear'); n.port.onmessage = e => { my.bits.push(e.data); let m = 0; for (const v of e.data) m = Math.max(m, Math.abs(v)); my.loud = m; }; c.createMediaStreamSource(my.stream).connect(n); n.connect(c.destination); my.rate = c.sampleRate;
      hear = clock; $('#mic').textContent = '0:00'; $('#say').classList.add('hear', 'can'); r.look = [.3, .3]; r.ears = true;
    } catch { rec = null; my.stream?.getTracks().forEach(t => t.stop()); hush(); r.feel('confused'); grumble(T("I can't hear you. Let Rocks use the microphone.")); }
  };
  const stopMic = keep => {
    const my = rec, r = hero.r; rec = null; if (!my) return; const len = since(hear ?? clock), long = hear === null ? 0 : clock - hear; hush(); r.look = null; my.stream?.getTracks().forEach(t => t.stop()); my.ctx?.close(); if (!keep) return; if (long < .5) return r.feel('hmm');
    const all = new Float32Array(my.bits.reduce((a, b) => a + b.length, 0)); let o = 0; for (const b of my.bits) { all.set(b, o); o += b.length; }
    const k = my.rate / 16000, out = new Int16Array(Math.floor(all.length / k)); for (let i = 0; i < out.length; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let s = 0; for (let j = a; j < b; j++) s += all[j] || 0; out[i] = clamp(s / (b - a), -1, 1) * 32767; }
    const voice = []; for (let i = 0; i < out.length; i += 3200) voice.push(b64(out.slice(i, i + 3200).buffer)); push(r, { voice, len });
  };

  // ---- his voice
  const tapes = new WeakMap(); let deck = null;
  const player = () => { const c = new AudioContext({ sampleRate: 24000 }), a = c.createAnalyser(); a.fftSize = 512; a.connect(c.destination); return { c, a, at: 0, bin: new Float32Array(512) }; };
  const playBit = (d, s) => { const raw = atob(s), n = raw.length >> 1, b = d.c.createBuffer(1, Math.max(1, n), 24000), f = b.getChannelData(0); for (let i = 0; i < n; i++) { let v = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8; f[i] = (v > 32767 ? v - 65536 : v) / 32768; } const q = d.c.createBufferSource(); q.buffer = b; q.connect(d.a); d.at = Math.max(d.at, d.c.currentTime + .06); q.start(d.at); d.at += b.duration; };
  hooks.speak = async (m, r) => {
    const d = deck = player(), mine = () => deck === d, words2 = (m[8] || m[1]).replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' ').trim().slice(0, 1500); d.c.resume(); if (!words2) return hush2();
    const go2 = s => { if (!mine()) return; if (!speech.on) { speech.on = true; lit(m); } playBit(d, s); }, kept = tapes.get(m), v = voiceOf(r.of || r), end = () => { if (mine()) d.done = true; };
    if (kept?.v === v) { kept.t.forEach(go2); return end(); }
    const tape = [], tell = new shell.Channel(); tell.onmessage = a => { if (a.sound) { tape.push(a.sound); go2(a.sound); } if (a.end) tapes.set(m, { v, t: tape }); };
    try { await ask('turn', { id: 'voice', wish: { read: true, rock: r.name, voice: v }, text: (m[7] ? `[${m[7]}] ` : '') + words2, voice: [], picture: '', tell }); await wait(.05); end(); } catch (e) { if (mine()) { hush2(); if (e !== 'stopped' && here(hero.r)) grumble(e === 'offline' ? T('No wifi, no voice.') : T('My voice is gone for a minute.')); } }
  };
  hooks.quiet = () => { const d = deck; deck = null; if (d) { d.c.close(); if (!d.done) ask('stop', { id: 'voice' }); } };
  hooks.tick = () => {
    const d = deck; if (d && speech.on) { d.a.getFloatTimeDomainData(d.bin); let s = 0; for (const v of d.bin) s += v * v; speech.r.level = clamp(Math.sqrt(s / 512) * 5); if (d.done && d.c.currentTime > d.at + .08) hush2(true); }
    if (rec && hear !== null) $('#mic').style.boxShadow = `0 0 0 ${clamp((rec.loud || 0) * 14, 0, 7)}px #ff5f5722`; else if ($('#mic').style.boxShadow) $('#mic').style.boxShadow = '';
  };

  // ---- no wifi: play, and the message goes out by itself when it's back
  let looking = false; const lookout = async () => { if (looking) return; looking = true; for (;;) { await wait(4); if (!rocks.some(r => r.pending)) break; try { await ask('warm'); } catch (e) { if (e === 'offline') continue; } break; } looking = false; if (screen === 'off') online(); for (const r of rocks) if (r.pending) run(r, r.pending); };
  addEventListener('online', () => screen === 'off' && ask('warm').catch(() => {}));

  // ---- you
  const X = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>', you = () => {
    $('#you h2 span').textContent = me.user?.name ? T('Hey, {0}.', me.user.name) : T('Hey.'); $('#you h2 small').textContent = me.user?.email || ''; const k = $('#know'); k.hidden = !know.notes.length;
    k.replaceChildren(...know.notes.slice().reverse().map(n => { const p = document.createElement('p'), t = document.createElement('span'), b = document.createElement('button'); t.textContent = n; b.innerHTML = X; b.setAttribute('aria-label', T('Forget this')); b.onclick = () => { know.notes = know.notes.filter(x => x !== n); save(); hero.r.feel('hmm'); you(); seat(); }; p.append(t, b); return p; }));
  };
  const grow = r => { const [x, y] = r.cv?.isConnected ? rowSpot(r) : [W() / 2, H() * .4]; hero.r = r; Object.assign(hero, { x, y, R: rowR(r), vx: 0, vy: 0, vR: 0, hide: false }); }, shrink2 = r => { list(); go('home'); if (rocks.includes(r)) { const [x, y] = rowSpot(r); Object.assign(hero, { tx: x, ty: y, tR: rowR(r) }); } else hero.tR = 0; after(.8, () => { if (screen === 'home') hero.hide = true; }); };
  hooks.me = () => { const r = solo()[0]; grow(r); you(); go('you'); r.feel('happy'); }; $('#home2').onclick = () => shrink2(hero.r); $('#playnow').onclick = () => { offline(hero.r); body.classList.remove('nowifi'); $('#off h2').firstChild.data = T('Ready?'); $('#off h2 small').textContent = T('Tap to hop'); };
  let sure = 0; $('#signout').onclick = e => { if (clock - sure > 4) { sure = clock; e.target.textContent = T('Really?'); hero.r.feel('worried'); return after(4, () => e.target.textContent = T('Sign out')); } save(); saveNow(); door2('forget').catch(() => {}); ask('sign_out').finally(leaveAll); };
  const calmOff = offline; hooks.went = to => { if (to === 'off' && rocks.some(r => r.pending)) { $('#off h2').firstChild.data = T('No wifi.'); $('#off h2 small').textContent = T("He's bored."); } if (to !== 'chat') { hush2(); if (rec) stopMic(false); } if (to !== 'home' && to !== 'in' && !history.state?.deep) history.pushState({ deep: 1 }, ''); };
  $('#bye').onclick = e => { const r = hero.r; if (e.target.textContent !== T('Really?')) { e.target.textContent = T('Really?'); return r.feel('cry'); } r.token = null; ask('stop', { id: r.id }); if (web.by?.q === r) web.by.stop(); rocks.splice(rocks.indexOf(r), 1); rocks.filter(t => t.team).forEach(t => { t.m = t.m.filter(m => m.of !== r); }); for (let i = rocks.length; i--;) if (rocks[i].team && !rocks[i].m.length) rocks.splice(i, 1); if (!solo().length) { const p = bare(new Rock('Pebble', '#ffffff', { id: newId() })); p.last = T('Just us now.'); p.at = Date.now(); rocks.push(p); } save(); hero.r = r; shrink2(r); };

  // ---- a team chat: pick up to four
  const crewUp = t => { let live = t; if (!t) { live = new Team('', [], {}); live.live = true; hero.r = live; Object.assign(hero, { x: W() / 2, y: H() * .35, R: 0, vx: 0, vy: 0, vR: 0, hide: false }); } live.live = true; $('#crewname').value = t?.name || ''; $('#gather').textContent = t ? T('Done') : T('Start');
    const press = () => { all('#join button').forEach(b => b.setAttribute('aria-pressed', live.m.some(m => m.of === b.r))); $('#gather').disabled = live.m.length < 2; };
    $('#join').replaceChildren(...solo().map(r => { const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('span'); b.type = 'button'; n.textContent = r.name; b.append(c, n); b.r = r; r.jc = c; b.onclick = () => { const i = live.m.findIndex(m => m.of === r); if (i >= 0) live.m.splice(i, 1); else if (live.m.length < 4) { live.add(r); live.m.at(-1).actor.play('nod'); } else live.actor.play('no'); press(); }; return b; })); press(); go('team'); };
  $('#crewup').onclick = () => { $('#name').blur(); crewUp(); }; hooks.team = t => crewUp(t); $('#crewname').onfocus = () => type(true); $('#crewname').onblur = () => type(false);
  const quitCrew = () => { const t = hero.r; $('#crewname').blur(); if (rocks.includes(t)) { talk(t); go('chat'); save(); } else shrink2(t); }; $('#alone').onclick = () => { if (rocks.includes(hero.r) && hero.r.m.length < 2) return hero.r.actor.play('no'); quitCrew(); };
  $('#team form').onsubmit = e => { e.preventDefault(); const t = hero.r; if (t.m.length < 2) return; t.name = $('#crewname').value.trim() || t.m.map(m => m.name.split(' ')[0]).join(', ').slice(0, 40); if (rocks.includes(t)) return quitCrew(); Object.assign(t, { id: newId(), chat: [['day', Date.now()]], last: T('We are here.') }); rocks.unshift(t); touch(t); $('#crewname').blur(); talk(t); go('chat'); t.actor.play('nod'); after(.8, () => { put(t, ['did', t.m.map(m => m.name).join(', ') + ' rolled in']); }); };
  const oldTick = hooks.tick; hooks.tick = dt => { oldTick(dt); if (screen === 'team') all('#join button').forEach(b => { const r = b.r; r.step(dt); r.paint(r.jc, 70, 62, 35 + nudge(r) * .6, 33, (r.wide ? 15 : 19) * lerp(1, r.scale, .6)); }); };

  // ---- the vault. The phone keeps it and opens it (Vault.kt). The page only gets what it shows
  let ticket = 0; const asked2 = new Map(); window.VaultSays = (id, ok, what) => { const f = asked2.get(id); asked2.delete(id); f?.[ok ? 0 : 1](what); };
  const vault = (what, data = {}) => new Promise((f, no) => { if (!window.VaultDoor) return no('no lock'); asked2.set(++ticket, [f, no]); VaultDoor.ask(ticket, what, JSON.stringify(data)); });
  const WHY = { get 'no lock'() { return T('Set a screen lock on your phone first.'); }, get broken() { return T("I can't open it on this phone."); }, get locked() { return T('It locked itself. Open it again.'); } }, V = $('#vault small'), tell2 = (t, mood) => { V.textContent = t || T("Locked on this phone. Rocks can't peek."); if (mood) hero.r.feel(mood); };
  const safe = L => { const box = $('#safe'); box.hidden = !L.length; box.replaceChildren(...L.map(x => {
    const p = document.createElement('p'), one = document.createElement('button'), b = document.createElement('b'), s = document.createElement('small'), i = document.createElement('span'), code = document.createElement('code'), copy = document.createElement('button'), drop2 = document.createElement('button');
    [one, copy, drop2].forEach(q => q.type = 'button'); one.className = 'one'; i.className = 'in'; b.textContent = x.site; s.textContent = x.user; copy.textContent = T('Copy'); drop2.textContent = T('Delete'); one.append(b, s); i.append(code, copy, drop2); p.append(one, i);
    const shut3 = () => { p.classList.remove('on'); code.textContent = ''; drop2.textContent = T('Delete'); seat(); };
    one.onclick = async () => { if (p.classList.contains('on')) return shut3(); all('#safe p.on').forEach(q => q.firstChild.click()); try { code.textContent = await vault('show', { id: x.id }); p.classList.add('on'); hero.r.actor.play('away'); seat(); after(20, shut3); } catch (e) { out2(e); } };
    copy.onclick = async () => { try { await vault('copy', { id: x.id }); copy.textContent = T('Copied'); after(1.4, () => copy.textContent = T('Copy')); } catch (e) { out2(e); } };
    drop2.onclick = async () => { if (drop2.textContent !== T('Really?')) return drop2.textContent = T('Really?'); try { safe(await vault('drop', { id: x.id })); hero.r.actor.play('nod'); } catch (e) { out2(e); } }; return p; })); seat(); };
  const adding = on => { $('#lock').hidden = !on; $('#safe').hidden = on || !$('#safe').children.length; $('#vadd').textContent = on ? T('Save it') : T('Add a login'); all('#lock input').forEach(i => i.value = ''); ready2(); if (!on) all('#lock input').forEach(i => i.blur()); seat(); }, ready2 = () => $('#vadd').disabled = !$('#lock').hidden && !($('#vsite').value.trim() && $('#vpass').value);
  const leaveVault = () => { vault('lock').catch(() => {}); $('#safe').replaceChildren(); adding(false); tell2(); if (hero.r.actor.name === 'away') hero.r.actor.play('idle'); you(); go('you'); }, out2 = e => { if (screen === 'vault') leaveVault(); $('#you h2 small').textContent = WHY[e] || me.user?.email || ''; if (WHY[e]) hero.r.feel('sorry'); };
  $('#tovault').onclick = async () => { try { const L = await vault('unlock'); adding(false); safe(L); tell2(); go('vault'); hero.r.feel('proud'); } catch (e) { out2(e); } };
  $('#unvault').onclick = () => $('#lock').hidden ? leaveVault() : adding(false);
  all('#lock input').forEach((i, n, L) => { i.oninput = ready2; i.onfocus = () => { type(true); hero.r.actor.play(n === 2 ? 'away' : 'idle'); }; i.onblur = () => { type(false); if (hero.r.actor.name === 'away') hero.r.actor.play('idle'); }; i.onkeydown = e => { if (e.key === 'Enter' && n < 2) { e.preventDefault(); L[n + 1].focus(); } }; });
  $('#vault form').onsubmit = async e => { e.preventDefault(); if ($('#lock').hidden) { adding(true); return $('#vsite').focus(); } const d = { site: $('#vsite').value.trim(), user: $('#vuser').value.trim(), secret: $('#vpass').value }; try { const L = await vault('add', d); adding(false); safe(L); hero.r.actor.play('nod'); } catch (e) { out2(e); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'vault') leaveVault(); });

  // ---- settings: how much is left today, who does the thinking, and with whose key. One question per page. A key goes in, and never comes back out
  let at = 'top', mine3 = null, found = null, used = null; const NAME = { 'openrouter.ai': 'OpenRouter', 'api.openai.com': 'OpenAI', 'api.anthropic.com': 'Anthropic', 'generativelanguage.googleapis.com': 'Google', 'api.x.ai': 'xAI', 'api.groq.com': 'Groq' }, GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/openai', whose2 = u => NAME[hostOf(u)] || hostOf(u) || 'them';
  const say3 = (t, mood) => { $('#setsay').textContent = t; if (mood) hero.r.feel(mood); seat(); }, hour = t => new Date(t).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit' });
  // The bar. What your own key pays for never counts
  const bar = () => {
    const chat = own.on !== 'rocks', all2 = chat && own.google, n = used ? used.limit - used.used : null, b = $('#left'), t = $('#tube'); b.classList.toggle('words', all2); b.textContent = all2 ? T('No limit') : n ?? ''; t.left = all2 ? 1 : used ? clamp(n / used.limit) : t.left ?? 1; t.setAttribute('aria-valuemax', used?.limit || 1); t.setAttribute('aria-valuenow', all2 ? used?.limit || 1 : n ?? 0);
    $('#lefts').textContent = all2 ? T('It all runs on your own.') : n === null ? T('Counting') : chat ? T('for voice and browser today') : n === 1 ? T('message left today') : T('messages left today'); $('#again').textContent = [!all2 && used && T('Full again at {0}.', hour(used.again)), !all2 && used?.times > 1 && (used.party ? T('{0}x for New Year.', used.times) : used.double && T('{0}x until {1}.', used.times, short(used.double))), !all2 && (chat ? T('Chatting has no limit.') : own.google ? T('Voice and browser have no limit.') : '')].filter(Boolean).join(' ');
    if (screen === 'set' && at === 'top') { seat(); if (n === 0 && !all2) hero.r.feel('sleepy'); }
  };
  const count2 = () => ask('usage').then(u => { if (u?.limit) { used = u; bar(); } }).catch(() => { if (!used) { $('#lefts').textContent = T("No wifi, so I can't count."); } });
  const wasTick = hooks.tick; hooks.tick = dt => { wasTick(dt); if (screen === 'set' && at === 'top') { const t = $('#tube'), x = Math.round((hero.x - t.getBoundingClientRect().left + app.getBoundingClientRect().left + 28) * 2) / 2; if (t.x !== x) { t.x = x; t.firstChild.style.width = clamp(x, 56, t.clientWidth) + 'px'; } } };

  // ---- new versions of the app itself. It gets one when there is wifi, and putting it on works without internet
  const up2 = { ready: '', waits: '', busy: '', say: '' }, asked4 = new Map(); let ticket3 = 0; window.UpdateSays = (id, ok, what) => { const f = asked4.get(id); asked4.delete(id); f?.[ok ? 0 : 1](what); };
  const door3 = (what, ...a) => new Promise((f, no) => { asked4.set(++ticket3, [f, no]); UpdateDoor[what](ticket3, ...a); });
  const show2 = () => { const b = $('#tonew'); b.hidden = !window.UpdateDoor; if (b.hidden) return; b.querySelector('span').textContent = `Rocks ${UpdateDoor.version()}`; b.querySelector('em').textContent = up2.busy ? T(up2.busy) : up2.say ? T(up2.say) : up2.ready ? T('Update to {0}', up2.ready) : up2.waits ? T('Get {0}', up2.waits) : T('Newest'); };
  const row2 = () => { const li = $('#list .newer'); if (!up2.ready) return li?.remove(); if (!li) { const l = hooks.newer(); $('#list').prepend(l); if (screen === 'home') l.animate([{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: ease }); return; } li.classList.toggle('busy', !!up2.busy); li.querySelector('span').textContent = up2.busy || up2.say ? T(up2.busy || up2.say) : T('Ready, even offline'); };
  hooks.newer = () => { if (!up2.ready) return null; const li = document.createElement('li'); li.className = 'newer'; li.innerHTML = '<button><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16"/><ellipse cx="11.200" cy="15" rx="2.900" ry="3.900"/><ellipse cx="20.800" cy="15" rx="2.900" ry="3.900"/></svg><div><p><b></b></p><span></span></div><i></i></button>'; li.querySelector('b').textContent = `Rocks ${up2.ready}`; li.querySelector('span').textContent = T('Ready, even offline'); li.querySelector('i').textContent = T('Update'); li.firstChild.onclick = put2; return li; };
  const both2 = () => { show2(); row2(); };
  const put2 = async () => { if (up2.busy) return; await saveNow(); Object.assign(up2, { busy: 'It closes now. Open it again.', say: '' }); both2(); try { await new Promise(f => setTimeout(f, 1800)); await door3('install'); } catch (e) { up2.say = e === 'no' ? '' : e === 'full' ? 'Your phone is full' : 'That did not work. Try again.'; if (e === 'gone') up2.ready = ''; } up2.busy = ''; both2(); };
  /** any: you asked for it, so mobile data is fine too. */
  const newest2 = async any => { if (!window.UpdateDoor || up2.busy) return; Object.assign(up2, { busy: any ? up2.waits ? 'Getting it' : 'Looking' : '', say: '', at: Date.now() }); show2(); try { const o = await door3('look', !!any); up2.ready = o.ready || ''; up2.waits = o.waits || ''; up2.say = ''; } catch (e) { if (any) up2.say = e === 'busy' ? 'Getting it' : 'No internet'; } up2.busy = ''; both2(); };
  { const f = $('#set form'); let y = 0; f.addEventListener('scroll', () => { const d = f.scrollTop - y; y = f.scrollTop; if (screen === 'set' && at === 'top') { hero.y -= d; hero.ty -= d; } }); }   // on a small phone the page scrolls, and he goes along in his tube
  $('#tonew').onclick = () => up2.ready ? put2() : newest2(true);
  if (window.UpdateDoor) { up2.ready = UpdateDoor.ready(); after(6, () => newest2()); const later2 = () => !document.hidden && Date.now() - (up2.at || 0) > 36e5 && newest2(); document.addEventListener('visibilitychange', later2); addEventListener('online', () => setTimeout(later2, 4000)); }

  const models = () => { const v = $('#omodel').value.trim().toLowerCase(), hit = (found?.models || []).filter(m => m.toLowerCase().includes(v)).slice(0, 60); $('#models').hidden = !hit.length; $('#models').replaceChildren(...hit.map(m => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = m; b.setAttribute('aria-selected', own.url === found.url && own.model === m); b.onclick = () => keep2({ on: mine3, url: found.url, model: m, key: $('#okey').value.trim() }); return b; })); seat(); };
  const ready3 = () => { $('#keepset').disabled = !(at === 'key' ? $('#okey').value.trim() || (own.on === 'key' && own.key) : at === 'computer' ? $('#ourl').value.trim() : $('#ogoogle').value.trim()); };
  const PAGE = {
    top: () => [T('Settings'), '', '', own.on === 'rocks' ? T('Your chats are saved on this device. To answer, your Rocks send them to OpenRouter and Meta.') : own.on === 'key' ? T('Your chats go straight from this device to whoever your key is from.') : T('Your chats go straight to your computer and nowhere else.')].map((x, i) => i === 3 && spot2.on ? x + ' ' + T('Weather by Open‑Meteo.com.') : x),
    think: () => [T('Thinking'), T('Who does it?'), '', ''],
    key: () => [T('Your key'), T('From OpenRouter, OpenAI, Anthropic, Google and more.'), own.on === 'key' && own.key && !$('#okey').value ? T('Change the model') : T('Next'), T('Your key stays on this device. Chatting with it never counts.')],
    computer: () => [T('Your computer'), T('With Ollama or LM Studio, on the same wifi.'), T('Find it'), T('Your chats go there and nowhere else. It never counts.')],
    models: () => [T('Pick a model'), mine3 === 'computer' ? T('On your computer') : T('From {0}', whose2(found.url)), '', ''],
    lang: () => [T('Language'), '', '', ''],
    widgets: () => [T('Widgets'), T('For your home screen. Awake means working.'), '', ''],
    voice: () => [T('Voice'), T("Google's Gemini talks, listens and drives Rocky Browser."), own.google ? T('Save the new key') : T('Save'), T('With your own Google key it never counts. Google may learn from what you say.')],
  };
  const turnTo = to => {
    at = to; $('#set').dataset.at = to; const [name, say, white, hint] = PAGE[to](); $('#setname').textContent = name; $('#setsay').textContent = say; $('#keepset').textContent = white; $('#keepset').hidden = !white; $('#where3').textContent = hint; $('#where3').hidden = !hint; all('#set [data-in]').forEach(d => d.hidden = d.dataset.in !== to); $('#ourvoice').hidden = to !== 'voice' || !own.google;
    all('#set input').forEach(i => i.blur()); $('#okey').placeholder = own.on === 'key' && own.key ? T('Your key is saved') : T('Paste it here'); $('#ogoogle').placeholder = own.google ? T('Your key is saved') : T('Your Google key'); $('#ourl').placeholder = to === 'key' ? T('Its address, https://') : T('Its address, like 192.168.1.20');
    if (to === 'top') { $('#tothink em').textContent = own.on === 'rocks' ? 'Rocks' : own.model.split('/').pop(); $('#tovoice em').textContent = own.google ? T('My key') : 'Rocks'; $('#tolang em').textContent = TONGUE[LANG]; show2(); $('#tocity').hidden = !window.PlaceDoor; $('#towidgets').hidden = !Wd; $('#tocity em').textContent = spot2.on && spot2.city ? (spot2.city.startsWith('around ') ? T('On') : spot2.city.split(',')[0]) : T('Off'); bar(); }
    if (to === 'lang') ticks();
    if (to === 'think') all('#who2 button').forEach(b => { const k = b.dataset.on, on = own.on === k; b.setAttribute('aria-checked', on); b.querySelector('small').textContent = on && k !== 'rocks' ? own.model : { rocks: used ? T('Free, {0} messages a day', used.limit) : T('Free'), key: T('You pay, no limit'), computer: T('Free and private, no limit') }[k]; });
    if (to === 'models') { $('#omodel').value = ''; $('#seek2').hidden = found.models.length < 8; models(); }
    const f = $('#set form'); f.classList.remove('new'); void f.offsetWidth; f.classList.add('new'); if (['search', 'away'].includes(hero.r.actor.name)) hero.r.actor.play('idle'); ready3(); seat();
  };
  const clean3 = () => { all('#set input').forEach(i => i.value = ''); found = null; mine3 = null; };
  const keep2 = async what => { try { own = await ask('choose', { own: what }); letters(); clean3(); turnTo('top'); hero.r.feel('nod'); } catch (e) { say3(T(String(e)), 'confused'); } };
  $('#toset').onclick = async () => { try { own = await ask('mine') || own; } catch {} clean3(); go('set'); turnTo('top'); count2(); };
  $('#unset').onclick = () => { if (at === 'top') { you(); return go('you'); } if (at === 'models') return turnTo(mine3); if (['think', 'voice', 'lang', 'widgets'].includes(at)) { clean3(); return turnTo('top'); } clean3(); turnTo('think'); };
  $('#tothink').onclick = () => turnTo('think'); $('#tovoice').onclick = () => turnTo('voice'); $('#tocity').onclick = async () => { if (spot2.on) { Object.assign(spot2, { on: false, no: true, city: '', sky: null }); keepSpot(); return turnTo('top'); } const e = $('#tocity em'); e.textContent = T('Looking'); const ok = await locate(true); if (screen !== 'set' || at !== 'top') return; turnTo('top'); if (ok) hero.r.feel('nod'); else { $('#where3').textContent = spot2.why === 'no' ? T("Your phone keeps your city to itself. You can allow it in the phone's settings.") : T("I can't find where you are. Is location on?"); hero.r.feel('confused'); seat(); } }; $('#tolang').onclick = () => turnTo('lang'); $('#towidgets').onclick = () => turnTo('widgets'); all('#set [data-widget]').forEach(b => { b.onclick = () => { widgets(); if (Wd.place(b.dataset.widget)) hero.r.feel('nod'); else say3(T('Hold your home screen, then tap Widgets.'), 'confused'); }; }); $('#toinvite').onclick = () => { code ||= used?.code || ''; sent2 = false; hello('invite', true); }; $('#ourvoice').onclick = () => keep2({ google: '' });
  all('#who2 button').forEach(b => { b.onclick = () => { const k = b.dataset.on; if (k === 'rocks') return own.on === 'rocks' ? turnTo('top') : keep2({ on: 'rocks' }); mine3 = k; $('#ourl').value = k === 'computer' && own.on === k ? own.url : ''; turnTo(k); }; });
  all('#okey,#ourl,#ogoogle').forEach(i => { i.oninput = () => { if (at === 'key') $('#keepset').textContent = PAGE.key()[2]; ready3(); }; i.onfocus = () => { type(true); hero.r.actor.play(i.type === 'password' ? 'away' : 'idle'); }; i.onblur = () => { type(false); if (hero.r.actor.name === 'away') hero.r.actor.play('idle'); }; });
  $('#omodel').oninput = models; $('#omodel').onfocus = () => type(true); $('#omodel').onblur = () => type(false);
  $('#set form').onsubmit = async e => {
    e.preventDefault(); const b = $('#keepset'); if (b.hidden || b.disabled) return; const page = at, key = $('#okey').value.trim(), google = $('#ogoogle').value.trim(), url = $('#ourl').value.trim(), was = b.textContent; b.disabled = true; b.textContent = T('Looking'); all('#set input').forEach(i => i.blur()); hero.r.actor.play('search');
    try {
      const back = await ask('find', page === 'voice' ? { at: GOOGLE, key: google } : { at: url || (page === 'key' && !key ? own.url : ''), key }); if (at !== page || screen !== 'set') return;
      if (page === 'voice') return keep2({ google }); found = back; if (found.models.length === 1) return keep2({ on: mine3, url: found.url, model: found.models[0], key }); turnTo('models'); hero.r.feel('happy');
    } catch (e) { if (at !== page || screen !== 'set') return; hero.r.actor.play('idle'); if (page === 'key' && /address/.test(String(e))) $('#where4').hidden = false; b.textContent = was; ready3(); say3(e === 'offline' ? T('No wifi, or nobody at that address.') : T(String(e)), 'confused'); }
  };

  // ---- the first time in: your language, your birthday, and a friend. Settings opens the last one too
  const TONGUE = { en: 'English', pt: 'Português', fr: 'Français' }, short = t => new Date(t).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }).replace(/\.$/, ''), ticks = () => all('[data-lang]').forEach(b => b.setAttribute('aria-checked', b.dataset.lang === LANG));
  let step = '', later2 = false, code = '', sent2 = false; const born = all('#born input'), HE = $('#hello');
  const HELLO = {
    lang: () => [T('Which language?'), '', ''], born: () => [T("When's your birthday?"), T('It stays on this phone.'), T('Next')],
    young: () => [T('Not yet.'), T('Rocks is for people of 18 and older. See you on {0}.', new Date(+localStorage.getItem('adult')).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' })), ''],
    invite: () => [T('Invite someone to Rocks and get 2x usage!'), T('For 5 weeks, when they join with your code.') + (code ? '\n' + T('Your code is {0}.', code) : ''), T('Invite someone')], code: () => [T("Your friend's code"), '', T('Use it')],
  };
  /** One question. fromSet: only the invite, opened from settings. */
  const hello = (to = 'lang', fromSet = false) => {
    if (to === 'born' && +localStorage.getItem('adult') > Date.now()) to = 'young'; step = to; later2 = fromSet; const [name, say, white] = HELLO[to](), lit = to === 'invite' || to === 'code', f = $('#hello .form');
    $('#hname').textContent = name; $('#hsay').textContent = say; $('#onward').textContent = white; $('#onward').hidden = !white; all('#hello [data-in]').forEach(d => d.hidden = d.dataset.in !== to); $('#aside').hidden = !['invite', 'young'].includes(to); $('#havecode').hidden = to !== 'invite'; $('#later').textContent = to === 'young' ? T('Sign out') : fromSet || sent2 ? T('Done') : T('Later'); $('#unhello').hidden = !(to === 'born' || to === 'code' || fromSet);
    if (lit && !HE.classList.contains('lit')) camp.reset(); HE.classList.toggle('lit', lit); hero.hide = lit; if (!fromSet) { hero.r = pebble; pebble.look = null; } if (to === 'lang') ticks(); if (screen !== 'hello') { if (!lit) Object.assign(hero, { x: W() / 2, y: H() * .3, R: 0, vx: 0, vy: 0, vR: 0 }); go('hello'); } f.classList.remove('new'); void f.offsetWidth; f.classList.add('new'); ready4(); seat(); if (to === 'young') pebble.feel('sorry');
  };
  const birth = () => { const [d, m, y] = born.map(i => +i.value), t = new Date(y, m - 1, d); return y > 1900 && t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d && t < Date.now() ? t : null; }, full2 = () => born.every((i, n) => i.value.length >= (n < 2 ? 1 : 4));
  const ready4 = () => { $('#onward').disabled = step === 'born' ? !birth() : step === 'code' ? $('#friend').value.trim().length < 6 : false; };
  born.forEach((i, n) => {
    i.oninput = () => { i.value = i.value.replace(/\D/g, ''); if (n < 2 && (i.value.length === 2 || +i.value > (n ? 1 : 3))) born[n + 1].focus(); const t = birth(); if (t) { const now2 = new Date(), age = now2.getFullYear() - t.getFullYear() - (now2 < new Date(now2.getFullYear(), t.getMonth(), t.getDate())); $('#hsay').textContent = T("So you're {0}.", age); } else $('#hsay').textContent = full2() ? T("That day doesn't exist.") : T('It stays on this phone.'); ready4(); };
    i.onfocus = () => { type(true); pebble.look = [(n - 1) * .4, .4]; seat(); }; i.onblur = () => { type(false); pebble.look = null; }; i.onkeydown = e => { if (e.key === 'Backspace' && !i.value && n) born[n - 1].focus(); if (e.key === 'Enter' && n < 2) { e.preventDefault(); born[n + 1].focus(); } };
  });
  $('#friend').oninput = () => { $('#hsay').textContent = ''; ready4(); }; $('#friend').onfocus = () => type(true); $('#friend').onblur = () => type(false);
  const speak2 = k => { localStorage.setItem('lang', k); speakIn(k); ticks(); $('#wear').replaceChildren(); all('.hues button').forEach(b => b.setAttribute('aria-label', T(Object.keys(DYES).find(n => DYES[n] === b.dataset.h) || 'Pick for me'))); };
  all('#hello [data-lang]').forEach(b => b.onclick = () => { speak2(b.dataset.lang); pebble.feel('happy'); after(.35, () => step === 'lang' && hello('born')); }); all('#set [data-lang]').forEach(b => b.onclick = () => { speak2(b.dataset.lang); ask('join', { lang: LANG, friend: '' }).catch(() => {}); hero.r.feel('nod'); after(.3, () => turnTo('top')); });
  const done2 = () => { if (later2) { hero.hide = false; go('set'); turnTo('top'); return count2(); } begin(); };
  const send3 = async () => { const t = T('Come meet my Rock: {0}\nMy code is {1}, put it in when you start.', 'https://dotmoon.vercel.app/rocks', code); if (window.ShareDoor) ShareDoor.send(t); else { await navigator.clipboard.writeText(t); $('#hsay').textContent = T('Copied. Now send it.'); } sent2 = true; $('#later').textContent = T('Done'); };
  $('#hello form').onsubmit = async e => {
    e.preventDefault(); const b = $('#onward'); if (b.hidden || b.disabled) return; all('#hello input').forEach(i => i.blur());
    if (step === 'born') { const t = birth(), at18 = new Date(t.getFullYear() + 18, t.getMonth(), t.getDate()); localStorage.setItem('adult', +at18); if (at18 > Date.now()) return hello('young'); b.disabled = true; try { code = (await ask('join', { lang: LANG, friend: '' })).code || ''; } catch {} return code ? hello('invite') : begin(); }      // no wifi: the invite waits in settings
    if (step === 'invite') { if (!code) try { code = (await ask('join', { lang: LANG, friend: '' })).code || ''; hello('invite', later2); } catch { return $('#hsay').textContent = T("No wifi. Try again when it's back."); } return send3(); }
    b.disabled = true; try { const { thanked } = await ask('join', { lang: LANG, friend: $('#friend').value.trim() }); if (!thanked) throw T("That code doesn't work."); $('#friend').value = ''; const own2 = later2; hello('invite', own2); $('#hsay').textContent = T('Your friend has 2x now.'); $('#havecode').hidden = true; } catch (e) { $('#hsay').textContent = e === 'offline' ? T("No wifi. Try again when it's back.") : T(String(e)); ready4(); }
  };
  $('#havecode').onclick = () => { hello('code', later2); after(.4, () => $('#friend').focus()); }; $('#later').onclick = () => step === 'young' ? ask('sign_out').finally(leaveAll) : done2(); $('#unhello').onclick = () => step === 'code' ? hello('invite', later2) : step === 'born' ? hello('lang') : done2();

  // ---- New Year's screen: once, the first time home is open on January 1 or 2. Whoever is here at midnight sees it right then
  const newYear = () => { const d = new Date(), y = d.getFullYear(); if (screen !== 'home' || document.hidden || d.getMonth() || d.getDate() > 2 || !solo().length || localStorage.getItem('year') === String(y)) return; localStorage.setItem('year', y); hero.hide = true; year.open(solo(), y); go('year'); };
  { const wasWent = hooks.went; hooks.went = to => { wasWent?.(to); if (to === 'home') after(.6, newYear); }; document.addEventListener('visibilitychange', () => after(.3, newYear)); const d = new Date(), left = new Date(d.getFullYear() + 1, 0, 1) - d; if (left < 2e9) setTimeout(newYear, left + 200); }

  // ---- the home screen widgets: who works, on what, and since when. Never what was said
  const began = new Map(), dressed = new Map(), Wd = window.WidgetDoor; let told5 = '';
  const coat = r => {   // what he wears, drawn once without him. The phone draws the rest of him itself
    const on = Object.keys(GEAR).filter(k => r.gear[k]); if (!on.length) return ''; const look = JSON.stringify([on, r.gear.dye, r.gear.shape, r.body]), had = dressed.get(look); if (had) return had;
    let h = 5381; for (const c of look) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; const key = 'w' + h.toString(36); if (!Wd.knows(key)) { const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; if (!Stage3D?.render(REST, { ...r.gear, time: 0, pop: {} }, S, S, S / 3.2, 0, 1, 1, { body: r.body, eye: eyeOn(r.body) })) return ''; cv.getContext('2d').drawImage(Stage3D.cv, 0, 0, S, S, 0, 0, S, S); Wd.wear(key, cv.toDataURL().split(',')[1]); }
    dressed.set(look, key); return key;
  };
  const crew5 = () => {
    const jobs = new Map(); for (const r of rocks) if (r.busy) { const q = r.now?.of || r.now || r, by = web.by?.r === r ? web.by.q : null; jobs.set(by || q, { chat: r.id, ...(by ? web.need || web.held ? { act: 'need', doing: T('Needs you') } : { act: 'look', doing: web.doing.replace(/\s*[“"«].*$/, '') } : { act: 'work', doing: T('Thinking') }) }); }
    const argb = h => (0xff000000 | parseInt(h.slice(1), 16)) | 0, all = solo().map(r => { const j = jobs.get(r); if (!j) began.delete(r); else if (!began.has(r)) began.set(r, Date.now()); return { id: r.id, chat: r.id, name: r.name, body: argb(r.body), eyes: argb(eyeOn(r.body)), gear: coat(r), when: r.when, since: began.get(r) || 0, act: r.fresh ? 'new' : 'rest', doing: r.fresh ? T('New message') : T('Asleep'), ...j }; });
    const rank = { need: 0, look: 1, work: 1, new: 2, rest: 3 }; const needs = all.filter(r => r.act === 'need').length; return { n: needs || jobs.size, word: all.some(r => r.act === 'need') ? T('needs you') : all.some(r => r.since) ? T('working') : T('All asleep'), all: all.sort((a, b) => rank[a.act] - rank[b.act] || a.since - b.since).slice(0, 40) };
  };
  const widgets = () => { if (!Wd || !me.user || !rocks[0]?.id) return; hooks.times && solo().some(r => !r.when) && hooks.times(); const now = JSON.stringify(crew5()); if (now !== told5) Wd.tell(told5 = now); };
  if (Wd) { setInterval(widgets, 600); hooks.work = () => queueMicrotask(widgets); }   // at once when somebody starts or stops: you may be leaving right now
  /** You tapped somebody on the home screen. */
  window.Visit = () => { if (!me.user || ['in', 'hello'].includes(screen)) return; const id = Wd?.tapped(), r = id && rocks.find(q => q.id === id); if (!r || (screen === 'chat' && hero.r === r)) return; shutPops(); if (screen === 'web') return offWeb(r); if (screen !== 'home') home(); open(r); };
  // out of sight the page is not drawn, but time still passes for whoever works
  { let was = 0; const late = () => { const now = performance.now(); if (document.hidden && !App.manual && rocks.some(r => r.busy)) beat(Math.min(1.2, (now - was) / 1000)); was = now; }; setInterval(late, 200); window.Beat = () => { late(); widgets(); }; }   // Android knocks too (Awake.kt), in case it slows our own clock down

  // ---- the back button and the edges of the screen. The Android side calls these
  const back = () => { if (document.querySelector('.pop.on')) return shutPops(); if (screen === 'home') return $('#home').classList.contains('find') && seek(false); ({ make: () => $('#undo').click(), team: () => $('#alone').click(), chat: () => $('#leave').click(), page: () => $('#shut').click(), soul: () => $('#unsoul').click(), due: () => $('#undue').click(), skill: () => $('#unskill').click(), web: webBack, you: () => $('#home2').click(), set: () => $('#unset').click(), vault: () => $('#unvault').click(), off: () => $('#flee').click(), year: () => $('#cheers').click(), hello: () => $('#unhello').hidden || $('#unhello').click() })[screen]?.(); };
  window.Back = () => { const can = !!document.querySelector('.pop.on') || $('#home').classList.contains('find') || !['home', 'in'].includes(screen) && !(screen === 'hello' && $('#unhello').hidden); if (can) back(); return can; };      // the phone's back button. False: nowhere to go
  addEventListener('popstate', () => { back(); if (screen !== 'home' && screen !== 'in') history.pushState({ deep: 1 }, ''); });
  window.Edges = (t, b, keys) => { edge.top = t; edge.bot = keys ? 0 : b; document.documentElement.style.setProperty('--top', t + 'px'); document.documentElement.style.setProperty('--bot', edge.bot + 'px'); if (!keys && body.classList.contains('typing')) document.activeElement?.blur(); seat(); if (screen === 'chat') log.scrollTop = 1e6; };
  if (window.EDGES) Edges(...window.EDGES);

  freshen(); { const warm = hooks.warm; hooks.warm = () => { warm?.(); freshen(); }; }
  ask('mine').then(o => { if (o) own = o; }).catch(() => {});
  ask('start').then(({ me: user, all }) => {
    me.user = user; if (all?.rocks?.length) { know.notes = all.notes || []; know.skills = all.skills || []; web.lately = all.web || []; unpack(all); }
    rocks.forEach(r => r.id ||= newId()); initial(); if (user && rocks[0]?.at) { caught(); $('#app').animate([{ opacity: 0 }, { opacity: 1 }], 200); home(); after(1, () => { letters(); if (Bell) window.Due(); }); return window.Visit(); } if (user) { pebble.at = 0; } go('in'); intro(); if (user) after(7.1, welcome);
  });
  App.live = { me, wish, pack, save: saveNow };
}
