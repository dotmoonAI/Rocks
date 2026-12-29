// Uses the real app page like a person would, with a pretend brain. Pictures land in tools/out/app-*.png.
// Run: python3 design/build.py && NODE_PATH=$(npm root -g) node tools/app.mjs [new|old]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });
const FAKE = all => { // stands in for the Rust engine
  const log = window.LOG = []; class Channel { onmessage() {} }
  const beep = n => { const a = new Int16Array(2400 * n); for (let i = 0; i < a.length; i++) a[i] = Math.sin(i / 9) * 9000 * Math.abs(Math.sin(i / 1500)); return btoa(String.fromCharCode(...new Uint8Array(a.buffer))); }, stops = {};
  window.OFF = false; window.EDGES = [28, 20, false]; navigator.clipboard.writeText = async t => { window.COPIED = t; };
  window.FAKE = { Channel, invoke: async (cmd, a = {}) => {
    log.push([cmd, JSON.parse(JSON.stringify({ ...a, tell: undefined }))]); const later = s => new Promise(f => setTimeout(f, s));
    if (cmd === 'start') return { me: all ? { name: 'Pat', email: 'pat@stone.dev' } : null, all }; if (cmd === 'sign_in') { await later(700); return { name: 'Pat', email: 'pat@stone.dev' }; } if (cmd === 'save') { window.SAVED = a.all; return; }
    if (cmd === 'stop') return stops[a.id]?.(); if (cmd === 'warm') { if (window.OFF) throw 'offline'; return; } if (cmd !== 'turn') return;
    if (window.OFF) { await later(150); throw 'offline'; } const t = a.tell, say = o => t.onmessage(o), w = a.wish;
    if (w.read) { await later(250); say({ sound: beep(4) }); say({ sound: beep(4) }); say({ end: true }); return; }
    await Promise.race([later(a.text.includes('long think') ? 9e3 : 500), new Promise((_, no) => { stops[a.id] = () => no('stopped'); })]);
    if (a.voice.length) say({ heard: 'What should I cook tonight?' });
    if (a.text.includes('explode')) throw 'Everyone is asleep. Try again in a minute.';
    if (w.called) return say({ reply: `[[>>proud]] Eggs, ${w.called}. Always eggs.` }); if (a.text.includes('just made')) return say({ reply: `[[>>smug]] ${w.rock}. Obviously. What do you want?` });
    if (a.text.includes('sister')) { say({ remember: 'Has a sister called Ana' }); return say({ reply: '[[>>love]] Ana. Cute name. When do I meet her?' }); }
    if (a.text.includes('dinner')) { say({ reply: '[[>>wink]] I know a guy.' }); return say({ call: 'Tiny Chef', message: 'What is for dinner?', id: 'c1' }); }
    if (a.text.includes('pick')) return say({ choose: '[[>>curious]] Which one?', options: ['The red one', 'The blue one', 'Neither'] });
    if (a.text.includes('code')) return say({ reply: '[[>>focused]] Here you go.\n```js\nconst moon = rocks.filter(r => r.isRound && !r.isCheese);\n```\nThat is it.' });
    say({ reply: `[[>>happy]] You said ${a.picture ? 'a picture' : a.voice.length ? 'something out loud' : a.text.slice(0, 40)}.` });
  } };
};
const T = Date.now(), OLD = { v: 1, notes: ['Has a sister called Ana', 'Hates mushrooms'], rocks: [
  { id: 'p', name: 'Pebble', colour: '#ffffff', wear: { glasses: false, hat: false, laptop: false, brush: false }, at: T - 4e4, last: 'Three things today.', chat: [['day', T - 5e4], ['mine', 'what is up today'], ['his', 'Three things today.', null, null, null, 1]] },
  { id: 'c', name: 'Tiny Chef', colour: '#ff9a3c', wear: { ...{ glasses: false, laptop: false, brush: false }, hat: true }, at: T - 3e6, last: 'Rice, eggs, broccoli.', fresh: true, chat: [['day', T - 3e6], ['his', 'Rice, eggs, broccoli.']] },
  { id: 'b', name: 'Bug Hunter', colour: '#5fd068', wear: { hat: false, brush: false, laptop: true, glasses: true }, at: T - 9e7, last: 'Fixed.', chat: [['his', 'Fixed.']] } ] };
const run = async (name, all, play) => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 360, height: 802 }, deviceScaleFactor: 1 }), bad = [];
  p.on('pageerror', e => bad.push('page: ' + e.message + (e.stack || '').split('\n')[1])); p.on('console', m => m.type() === 'error' && bad.push('console: ' + m.text())); await p.addInitScript(FAKE, all);
  await p.route('http://localhost/**', r => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(here, '../app/ui/index.html')) }));
  const is = (ok, what) => { if (!ok) bad.push('NOT: ' + what); }, shot = n => p.screenshot({ path: path.join(out, `app-${n}.png`) }), text = s => p.locator(s).allInnerTexts(), until = (f, a, what) => p.waitForFunction(f, a, { timeout: 9000 }).catch(() => bad.push('never: ' + what)), send = async t => { await p.fill('#text', t); await p.click('#send'); }, sent = c => p.evaluate(c => LOG.filter(l => l[0] === c).map(l => l[1]), c), on = s => until(s => App.screen === s, s, 'screen ' + s), quiet = () => until(() => !document.querySelector('#say.busy'), 0, 'done thinking');
  try { await p.goto('http://localhost/'); await play({ p, is, shot, text, until, send, sent, on, quiet, wait: s => p.waitForTimeout(s * 1000) }); } catch (e) { bad.push('stopped: ' + e.message.split('\n')[0]); await shot(name + '-stuck'); }
  const fit = await p.evaluate(() => document.documentElement.scrollWidth); if (fit > 360) bad.push('too wide: ' + fit); await b.close(); console.log(name, bad.length ? 'PROBLEMS\n  ' + bad.join('\n  ') : 'all good'); return bad.length;
};
const plays = {
  new: [null, async ({ p, is, shot, text, until, send, sent, on, quiet, wait }) => {
    await p.waitForSelector('#in.ready', { timeout: 15000 }); await wait(.5); await p.click('#signin'); await wait(.6); await p.click('#email'); await wait(.6); await p.fill('#addr', 'nope'); await p.click('#mail button'); is(!(await sent('sign_in')).length, 'a wrong email is stopped'); await shot('1-email'); await p.fill('#addr', 'pat@stone.dev'); await p.click('#mail button'); await wait(.5); await shot('2-wait'); await on('home'); await wait(1.4);
    await p.click('#list button'); await on('chat'); await wait(.8); is((await text('.m.his'))[0].includes("I'm Pebble"), 'Pebble says hi'); await send('my sister is Ana'); await until(() => document.querySelectorAll('.m.his').length > 1, 0, 'an answer'); await wait(1); await shot('3-chat');
    is(!(await text('#log')).join().includes('[['), 'moods stay hidden'); is((await text('.did')).includes('Remembered'), 'he remembers'); is(await p.evaluate(() => App.live.me.notes[0]) === 'Has a sister called Ana', 'note kept');
    await p.click('[data-k=up]'); await wait(.4); is(await p.getAttribute('[data-k=up]', 'aria-pressed') === 'true', 'liked'); await p.click('[data-k=copy]'); is(await p.evaluate(() => COPIED) === 'Ana. Cute name. When do I meet her?', 'copied clean'); await shot('4-liked');
    await p.click('[data-k=speak]'); await until(() => App.speech.on, 0, 'speaking'); await until(() => App.speech.r?.loud > .1, 0, 'he moves with his voice'); await shot('5-speak'); await until(() => !App.speech.m, 0, 'stops at the end'); is((await sent('turn')).at(-1).text.startsWith('[love]'), 'voice gets the mood');
    await send('show me some code'); await quiet(); await wait(.6); const t = (await sent('turn')).at(-1); is(t.wish.good[0] === 'Ana. Cute name. When do I meet her?', 'he learns from likes'); is(t.wish.notes.length === 1, 'he gets his notes'); await shot('6-code');
    await send('pick one'); await until(() => document.querySelector('.ask button'), 0, 'a question'); await wait(.6); await p.click('.ask button'); await wait(1.8); await quiet(); is((await sent('turn')).at(-1).text === 'The red one', 'choice is sent');
    await send('please explode'); await p.waitForSelector('.oops'); await wait(.4); await shot('7-oops'); await send('long think'); await wait(.8); await p.click('#send'); await wait(.4); is(!(await p.$('#say.busy')), 'stop stops');
    await p.goBack(); await on('home'); await wait(1); await shot('8-home'); is((await p.evaluate(() => SAVED.rocks[0].chat.length)) > 8, 'saved');
  }],
  old: [OLD, async ({ p, is, shot, text, until, send, sent, on, quiet, wait }) => {
    await on('home'); await wait(1.2); await shot('9-old-home'); await p.click('#new'); await on('make'); await wait(.9); await p.fill('#name', 'Grumpy Cat'); await wait(1.6); await p.click('#keep'); await until(() => document.querySelector('.m.his'), 0, 'a first line'); is((await text('.m.his'))[0].includes('Obviously'), 'his own first line'); await wait(.6);
    await send('@Tiny Chef what is for dinner'); await until(() => document.querySelector('#guest'), 0, 'a guest rolls in'); await wait(2.6); await shot('a-guest'); await wait(3); is((await text('.m.his')).at(-1).includes('Eggs, Grumpy Cat'), 'guest answers'); await until(() => !document.querySelector('#guest'), 0, 'guest leaves');
    await send('ok dinner?'); await until(() => LOG.some(l => l[0] === 'called'), 0, 'he calls somebody himself'); is((await sent('called'))[0].said.includes('Eggs'), 'he hears the answer'); await wait(3.6); await p.click('#leave'); await on('home'); await wait(.6);
    await p.locator('#list button', { hasText: 'Pebble' }).click(); await on('chat'); await wait(.5); await p.setInputFiles('#pic', path.join(here, '../design/logo/icon.png')); await p.waitForSelector('#shot.on img'); await wait(.5); await shot('b-photo'); await send('what is this'); await quiet(); is((await sent('turn')).at(-1).picture.length > 999, 'picture is sent');
    await p.click('#mic'); await until(() => document.querySelector('#say.hear'), 0, 'listening'); await wait(1); await shot('c-mic'); await p.click('#send'); await quiet(); await wait(.4); is((await sent('turn')).at(-1).voice.length > 5, 'voice is sent'); is((await text('.mine')).at(-1) === 'What should I cook tonight?', 'voice turns into words');
    await p.click('#who'); await on('page'); await wait(1); await shot('d-page'); await p.click('#always'); is(await p.getAttribute('#always', 'aria-checked') === 'true', 'always speak'); await p.click('#hum'); await until(() => App.speech.on, 0, 'new voice says hi'); await p.click('#shut'); await on('chat'); await wait(.4); await send('hello'); await until(() => App.speech.on, 0, 'speaks by himself'); await p.click('#leave'); await on('home'); is(!(await p.evaluate(() => App.speech.m)), 'quiet when you leave'); await wait(.9);
    await p.click('#new'); await on('make'); await wait(.7); await p.click('#crewup'); await on('team'); await wait(.3); for (const n of ['Tiny Chef', 'Bug Hunter', 'Grumpy Cat']) { await p.locator('#join button', { hasText: n }).click(); await wait(.25); } await p.fill('#crewname', 'Launch crew'); await p.locator('#crewname').blur(); await wait(.9); await shot('e-team'); await p.click('#gather'); await on('chat'); await wait(1.4); await send('Bug Hunter, how is it going'); await quiet(); await wait(.6); is((await text('.by')).at(-1) === 'Bug Hunter', 'the right one answers'); await shot('f-crew'); await p.click('#leave'); await on('home'); await wait(.9);
    await p.click('#me'); await on('you'); await wait(1); await shot('g-you'); await p.locator('#know button').first().click(); await wait(.2); is(await p.evaluate(() => App.live.me.notes.length) === 1, 'forgets'); await p.click('#home2'); await on('home'); await wait(.9);
    await p.locator('#list button', { hasText: 'Bug Hunter' }).last().click(); await on('chat'); await wait(.5); await p.evaluate(() => { OFF = true; }); await send('are you there'); await on('off'); await wait(1); await shot('h-off'); await p.evaluate(() => { OFF = false; }); await until(() => document.querySelector('#roll').textContent === 'Back to chat', 0, 'wifi is back'); await p.click('#roll'); await on('chat'); await quiet(); await wait(.4); is((await text('.m.his')).at(-1).includes('are you there'), 'the message went out by itself');
    await p.click('#who'); await on('page'); await p.click('#bye'); await wait(.9); await shot('i-bye'); await p.click('#bye'); await on('home'); await wait(1); is(!(await p.evaluate(() => App.rocks.some(r => r.name === 'Bug Hunter'))), 'goodbye'); const n = await p.evaluate(() => App.rocks.find(r => r.team).m.length); is(n === 2, 'he left the team too'); await shot('j-end');
  }]
};
const only = process.argv[2], codes = await Promise.all(Object.entries(plays).filter(([k]) => !only || k === only).map(([k, v]) => run(k, ...v))); process.exit(codes.some(Boolean) ? 1 : 0);
