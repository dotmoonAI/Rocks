// Runs inside the web page in Rocky Browser: reads it as short text with numbers, and touches what he points at.
// It never reads what is in a password, code or card field, and never writes there. Those are yours.
((what, a) => {
  const W = innerWidth, H = innerHeight, tidy = (s, n = 160) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const TOUCH = 'a[href],button,input,select,textarea,summary,[contenteditable=""],[contenteditable=true],[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],[role=combobox],[role=textbox],[role=searchbox],[onclick],[tabindex="0"]';
  const yours = e => e.type === 'password' || /(^|\s)(cc-|one-time-code|current-password|new-password)/.test(e.autocomplete || '') || /passw|senha|contrase|otp|cvv|cvc|card.?num/i.test(`${e.name} ${e.id}`);
  const seen = e => { const s = getComputedStyle(e); return s.visibility === 'visible' && s.display !== 'none' && +s.opacity > .05; };
  const box = e => { const r = e.getBoundingClientRect(); let x = 0, y = 0, w = e.ownerDocument.defaultView; while (w && w !== window) { const f = w.frameElement?.getBoundingClientRect(); if (!f) break; x += f.left; y += f.top; w = w.parent; } return { x: r.left + x, y: r.top + y, w: r.width, h: r.height }; };
  const deep = (x, y) => { let e = document.elementFromPoint(x, y); for (let i = 0; e?.shadowRoot && i < 9; i++) { const n = e.shadowRoot.elementFromPoint(x, y); if (!n || n === e) break; e = n; } return e; };
  // Something else lies on top of it, like a cookie window.
  const under = (e, b) => { if (e.ownerDocument !== document) return false; const x = Math.min(W - 1, Math.max(0, b.x + b.w / 2)), y = b.y + b.h / 2; if (y < 0 || y >= H) return false; const t = deep(x, y); return !!t && t !== e && !e.contains(t) && !t.contains(e) && !(t.getRootNode() instanceof ShadowRoot) && !t.closest('label')?.contains(e) && ![...(e.labels || [])].some(l => l.contains(t)); };
  const called = l => { const c = l.cloneNode(true); c.querySelectorAll('select,textarea,script,style').forEach(x => x.remove()); return c.textContent; };
  const word = e => tidy(e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(' ').map(i => i && e.ownerDocument.getElementById(i)?.innerText).filter(Boolean).join(' ') || (e.matches('input,select,textarea') ? [...(e.labels || [])].map(called).join(' ') || e.placeholder || (/submit|button|reset/.test(e.type) ? e.value : '') || e.name : e.innerText || e.querySelector('img[alt]')?.alt || e.querySelector('svg title')?.textContent) || e.title, 140);
  /** What a thing without words is, from what the page calls it inside. */
  const hint = (...all) => { const bad = /^(ng|css|sc|jsx|js|mat|mdc|ui|is|has|col|row|flex|grid|absolute|relative|w|h|p|m|size|text|bg|cursor)-|[0-9a-f]{6}|^_|\d{4}|^(piece|square|cell|tile|div|img|svg|active|empty|none|dark\w*|light\w*)$/i, out = []; for (const e of all) for (const t of [e.getAttribute('alt'), e.getAttribute('title'), ...Object.values(e.dataset || {}), ...(e.getAttribute('class') || '').split(/\s+/), (e.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop().replace(/\.\w+$/, '')]) if (t && t.length > 0 && t.length < 24 && !bad.test(t) && !out.includes(t) && !(/^[a-z]?\d{1,2}$/.test(t) && out.some(o => /^[a-z]?\d{1,2}$/.test(o)))) out.push(t); return tidy(out.slice(0, 4).join(' '), 40); };
  const V0 = window.visualViewport, eye = V0 ? { x: V0.offsetLeft, y: V0.offsetTop, w: V0.width, h: V0.height } : { x: 0, y: 0, w: W, h: H }, glass = (x, y) => ({ x: (x - eye.x) / eye.w * 1000, y: (y - eye.y) / eye.h * 1000 });
  const spot = b => { const g = glass(b.x + b.w / 2, b.y + b.h / 2); return `${Math.round(g.x)},${Math.round(g.y)}`; };
  /** Boards: things of one size that lie in even rows and columns, or pieces on a square that is a whole number of them wide. */
  const boards = () => {
    const sizes = new Map(), found = []; let left = 6000;
    for (const e of document.querySelectorAll('body *')) { if (!left--) break; if (/^(SCRIPT|STYLE|PATH|G|USE|BR|OPTION|INPUT|A)$/i.test(e.tagName)) continue; const r = e.getBoundingClientRect(); if (r.width < 13 || r.width > W / 2.5 || Math.abs(r.width - r.height) > r.width * .2 || r.bottom < 0 || r.top > H * 1.4 || (e.innerText || '').trim().length > 6 || !seen(e)) continue; const k = Math.round(r.width) + '/' + Math.round(r.height); (sizes.get(k) || sizes.set(k, []).get(k)).push([e, r.left + r.width / 2, r.top + r.height / 2, r.width]); }
    const steps = v => [...v].sort((a, b) => a - b).reduce((o, x) => { if (!o.length || x - o.at(-1) > 4) o.push(x); return o; }, []);
    for (const g of [...sizes.values()].sort((a, b) => b[0][3] - a[0][3])) {
      if (g.length < 6) continue; const xs = steps(g.map(q => q[1])), ys = steps(g.map(q => q[2])), size = g[0][3], even = v => { const d = v.slice(1).map((x, i) => x - v[i]); return Math.max(...d) - Math.min(...d) < 4 && d[0] < size * 1.35; };
      let cols, rows; if (xs.length > 2 && ys.length > 2 && xs.length < 20 && ys.length < 20 && even(xs) && even(ys)) { const at = new Set(g.map(q => xs.findIndex(x => Math.abs(x - q[1]) < 5) + '/' + ys.findIndex(y => Math.abs(y - q[2]) < 5))); if (at.size >= xs.length * ys.length * .95) { cols = xs; rows = ys; } }
      if (!cols && g.length > 7) for (let p = g[0][0].parentElement, i = 0; p && i < 4 && !cols; p = p.parentElement, i++) { const r = p.getBoundingClientRect(), n = r.width / size; if (Math.abs(r.width - r.height) < 6 && n > 5.5 && n < 19.5 && Math.abs(n - Math.round(n)) < .12) { const N = Math.round(n), c = v => Array.from({ length: N }, (_, k) => v + size * (k + .5)); if (g.every(q => Math.abs((q[1] - r.left) / size - .5 - Math.round((q[1] - r.left) / size - .5)) < .2)) { cols = c(r.left); rows = c(r.top); } } }
      if (!cols || found.some(f => cols[0] < f.cols.at(-1) + 4 && cols.at(-1) > f.cols[0] - 4 && rows[0] < f.rows.at(-1) + 4 && rows.at(-1) > f.rows[0] - 4)) continue;
      found.push({ cols, rows, step: cols[1] - cols[0], g });
    }
    return found.map(f => { const cells = f.rows.map(() => f.cols.map(() => [])), x0 = f.cols[0] - f.step / 2, y0 = f.rows[0] - f.step / 2, W2 = f.cols.length * f.step, H2 = f.rows.length * f.step; let top = f.g[0][0]; while (top && (top.getBoundingClientRect().width < W2 - 6 || top.getBoundingClientRect().height < H2 - 6)) top = top.parentElement; let n = 2500; const all = top?.parentElement?.parentElement || top || document.body;   // the pieces are often a layer of their own, next to the squares
      for (const e of all.querySelectorAll('*')) { if (!n--) break; const r = e.getBoundingClientRect(); if (r.width < f.step * .15 || r.width > f.step * 1.3 || r.height > f.step * 1.3) continue; const c = Math.floor((r.left + r.width / 2 - x0) / f.step), q = Math.floor((r.top + r.height / 2 - y0) / f.step); if (cells[q]?.[c] && seen(e)) cells[q][c].push(e); }
      return { ...f, cells, top }; });
  };
  const name = (e, n) => {
    if (!word(e) && !e.matches('input,select,textarea') && !/checkbox|radio|switch/.test(e.getAttribute('role'))) { const h = hint(e, ...[...e.querySelectorAll('*')].slice(0, 5)); return `[${n}] button without a name${h ? ` (${h})` : ''} at ${spot(box(e))}`; }
    const w = JSON.stringify(word(e)), r = e.getAttribute('role'), off = e.disabled || e.ariaDisabled === 'true' ? ', switched off' : '';
    if (e.matches('select')) return `[${n}] choice ${w} is "${tidy(e.selectedOptions[0]?.text, 60)}", options: ${[...e.options].slice(0, 25).map(o => tidy(o.text, 40)).join(' | ')}${off}`;
    if (/checkbox|radio|switch/.test(e.type + ' ' + r) && !e.matches('button:not([role])')) return `[${n}] ${/radio/.test(e.type + r) ? 'option' : 'tick box'} ${w} is ${(e.checked ?? e.ariaChecked === 'true') ? 'on' : 'off'}${off}`;
    if (e.matches('input:not([type=submit]):not([type=button]):not([type=reset]):not([type=image]),textarea,[role=textbox],[role=searchbox]') || e.isContentEditable) return `[${n}] field ${w}${yours(e) ? (e.value ? ', filled in' : ', empty') + ', belongs to the person' : ` = "${tidy(e.value ?? e.innerText, 80)}"`}${off}`;
    return `[${n}] ${e.matches('a[href],[role=link]') ? 'link' : 'button'} ${w}${e.ariaExpanded ? (e.ariaExpanded === 'true' ? ', open' : ', closed') : ''}${e.ariaSelected === 'true' ? ', chosen' : ''}${off}`;
  };

  if (what === 'look') {
    const things = [], out = []; let size = 0, more = false; const low = -.15 * H, far = 2.6 * H, say = t => { if (size > 9000) return more = true; out.push(t); size += t.length + 1; };
    let run = ''; const flush = () => { const t = tidy(run, 1500); run = ''; if (t.length > 1 && out.at(-1) !== t) say(t); };
    const walk = n => {
      if (n.nodeType === 3) { if (n.data.trim()) run += n.data; return; } if (n.nodeType !== 1 && n.nodeType !== 11) return;
      if (n.nodeType === 1) {
        if (n.matches('script,style,noscript,template,svg,[aria-hidden=true]') || held.has(n)) return; const s = getComputedStyle(n); if (s.display === 'none' || +s.opacity < .05) return;
        if (n.matches('iframe')) { try { if (n.contentDocument?.body) { flush(); walk(n.contentDocument.body); flush(); } } catch {} return; }
        const flat = s.display.startsWith('inline'); if (!flat) flush();
        if (s.display !== 'contents') { const b = box(n); if (b.h > 0 && (b.y > far || (b.y + b.h < low && s.overflow !== 'visible'))) { if (b.y > far) more = true; if (!flat || n.matches(TOUCH)) return; }
          if (n.matches(TOUCH) && n.type !== 'hidden' && b.w > 1 && b.h > 1 && b.y + b.h > low && b.y < far && seen(n)) {
            const inner = n.querySelector(TOUCH); if (!inner || n.matches('a[href],button,select,summary')) { const w = word(n); if ((!w && n.matches('a[href]')) || under(n, b)) return; things.push(n); if (flat && n.matches('a[href]')) run += ` [${things.length}] link ${JSON.stringify(w)} `; else { flush(); say(name(n, things.length)); } return; }
            if (n.matches('[role=button],[role=link],[role=option],[role=tab],[role=menuitem],[onclick]') && word(n) && word(n).length < 60 && !under(n, b)) { flush(); things.push(n); say(name(n, things.length)); }
          } }
        if (/^H[1-4]$/.test(n.tagName) && seen(n)) { flush(); const b = box(n); if (b.y + b.h > low && n.innerText.trim() && !n.querySelector(TOUCH)) { say('# ' + tidy(n.innerText)); return; } }
        if (n.shadowRoot) walk(n.shadowRoot); if (n.tagName === 'SLOT') { for (const c of n.assignedNodes()) walk(c); return; }
        if (n.tagName === 'IMG' && n.alt?.trim() && box(n).w > 60) run += ` (picture: ${tidy(n.alt, 80)}) `;
        for (const c of n.childNodes) { if (c.nodeType === 3 && c.data.trim()) { if (!seen(n)) continue; const r = n.ownerDocument.createRange(); r.selectNodeContents(c); const b = r.getBoundingClientRect(); if (b.bottom < low || b.top > far) { if (b.top > far) more = true; continue; } } walk(c); }
        if (n.tagName === 'BR' || n.matches('td,th')) run += ' '; if (!flat) flush();
      } else for (const c of n.childNodes) walk(c);
    };
    const games = document.body ? boards() : [], held = new Set(); for (const g of games) for (const c of g.cells.flat(2)) held.add(c);
    // A board comes first, row by row, because on a phone it is what the page is about.
    for (const g of games) { say(`Board, ${g.rows.length} rows and ${g.cols.length} columns. Every place has a number, from the top left:`); g.cells.forEach((row, y) => say(row.map((c, x) => { things.push({ spot: [g.cols[x], g.rows[y]], top: g.top, on: c[0] }); return `[${things.length}] ${c.map(e => (e.innerText || '').trim()).find(t => t && t.length < 6 && !/^[1-8a-h]$/.test(t)) || hint(...c.slice(0, 6)) || '-'}`; }).join(' | '))); }
    if (document.body) walk(document.body); flush(); window.__rocky = things;
    const at = document.scrollingElement || document.documentElement;
    return JSON.stringify({ url: location.href, title: document.title, text: `Page: ${tidy(document.title)}\nAddress: ${tidy(location.origin + location.pathname, 200)}\n${at.scrollTop > 9 ? '(there is more above)\n' : ''}${out.join('\n') || '(nothing to read)'}${more || at.scrollTop + H < at.scrollHeight - 9 ? '\n(there is more below: scroll down)' : ''}` });
  }

  // What must never be in a picture: your own fields with something in them, and after you had the browser, also windows we cannot look into.
  if (what === 'veil') { const out = []; const look = d => { for (const e of d.querySelectorAll('input,iframe')) { const b = box(e); if (b.w < 2 || b.h < 2 || b.y > H || b.y + b.h < 0) continue; let shut = false; if (e.matches('iframe')) { try { if (e.contentDocument?.body) { look(e.contentDocument); continue; } } catch { } shut = !!a.all; } if (shut || (e.matches('input') && yours(e) && e.value)) { const p = glass(b.x, b.y), q = glass(b.x + b.w, b.y + b.h); out.push([p.x, p.y, q.x, q.y].map(Math.round)); } } }; look(document); return JSON.stringify({ boxes: out }); }
  let e = window.__rocky?.[a.number - 1]; const bad = why => JSON.stringify({ no: why }); if (['tap', 'write', 'spot', 'what'].includes(what) && !(a.number > 0)) return bad('Nothing happened. You did not say which number.');
  /** What the rules want to know about a thing. */
  const about = e => ({ word: word(e), yours: yours(e), go: e.matches('a[href]') && !/button/.test(e.getAttribute('role')) && !e.getAttribute('href').startsWith('#') && !e.getAttribute('href').startsWith('javascript'), send: !!e.closest('form') && (e.type === 'submit' || (e.matches('button') && !e.getAttribute('type'))), post: e.closest('form')?.method === 'post' || e.matches('textarea') || e.isContentEditable, search: !!e.closest('[role=search],form[action*=search]') || !!e.closest('form')?.querySelector('input[type=search],input[name=q]') });
  // A spot he sees in the picture: what is really there?
  if (what === 'at') {
    const x = eye.x + a.x / 1000 * eye.w, y = eye.y + a.y / 1000 * eye.h, t = deep(x, y); if (!t) return bad('There is nothing there.');
    if (t.matches('iframe')) { let inside; try { inside = t.contentDocument?.elementFromPoint(x - t.getBoundingClientRect().left, y - t.getBoundingClientRect().top); } catch { } if (!inside) return JSON.stringify({ window: (() => { try { return new URL(t.src).hostname; } catch { return ''; } })() }); const n = inside.closest(TOUCH); return JSON.stringify(n ? about(n) : {}); }
    const n = t.closest(TOUCH) || t.closest('label')?.control; return JSON.stringify(n ? about(n) : {});
  }
  if (what === 'scroll') {
    const by = (a.way === 'up' ? -1 : 1) * H * 1.6; let s = document.scrollingElement; const top = s.scrollTop; s.scrollBy({ top: by, behavior: 'instant' });
    if (s.scrollTop === top) { let x = deep(W / 2, H / 2); while (x && !(x.scrollHeight > x.clientHeight + 9 && /auto|scroll/.test(getComputedStyle(x).overflowY))) x = x.parentElement; if (!x) return bad(`This is the ${a.way === 'up' ? 'top' : 'end'} of the page.`); const t = x.scrollTop; x.scrollBy({ top: by * .5, behavior: 'instant' }); if (x.scrollTop === t) return bad(`This is the ${a.way === 'up' ? 'top' : 'end'}.`); }
    return JSON.stringify({ ok: true });
  }
  if (e?.spot) { if (!e.top?.isConnected) return bad('That board is gone. Use the newest page.'); if (what === 'what') { const n = deep(...e.spot)?.closest(TOUCH); return JSON.stringify({ word: '', ...(n && word(n).length < 40 ? about(n) : {}), board: true }); } if (what === 'spot') { const g = glass(...e.spot); return JSON.stringify(g.x > 0 && g.x < 1000 && g.y > 0 && g.y < 1000 ? g : { hidden: true }); } if (what === 'tap') e = deep(...e.spot); else return bad('That is a place on a board. Use tap.'); }
  if (!e?.isConnected) return bad('That number is not on the page any more. Use one from the newest page.');
  if (what === 'what') return JSON.stringify(about(e));
  if (e.disabled) return bad('That one is switched off right now.');
  if ((what === 'tap' || what === 'spot') && e.matches('select')) return bad('That is a choice. Use write with the option you want.');
  if ((what === 'tap' || what === 'spot') && yours(e)) return bad('That field belongs to the person. Use ask.');
  e.scrollIntoView({ block: 'center', behavior: 'instant' });
  // Where a real finger has to go. Only when nothing else lies on top of it.
  if (what === 'spot' && !yours(e) && !e.disabled && !e.matches('select')) { const b = box(e), x = b.x + b.w / 2, y = b.y + Math.min(b.h / 2, H * .3); if (e.target === '_blank') e.removeAttribute('target'); const t = x > 0 && x < W && y > 0 && y < H && deep(x, y); return JSON.stringify(t && (t === e || e.contains(t) || t.contains(e)) && !e.matches('input[type=file],input[type=date],input[type=time],input[type=color]') && glass(x, y).x > 0 && glass(x, y).x < 1000 && glass(x, y).y > 0 && glass(x, y).y < 1000 ? glass(x, y) : { hidden: true }); }
  if (what === 'tap') {
    if (e.target === '_blank') e.removeAttribute('target'); const b = e.getBoundingClientRect(), V = e.ownerDocument.defaultView, at = { bubbles: true, cancelable: true, composed: true, view: V, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0 };
    for (const [K, t] of [['PointerEvent', 'pointerover'], ['MouseEvent', 'mouseover'], ['PointerEvent', 'pointerdown'], ['MouseEvent', 'mousedown'], ['PointerEvent', 'pointerup'], ['MouseEvent', 'mouseup']]) e.dispatchEvent(new V[K](t, { ...at, pointerId: 1, isPrimary: true, pointerType: 'touch', buttons: /down/.test(t) ? 1 : 0 }));
    e.focus?.({ preventScroll: true }); e.click(); return JSON.stringify({ ok: true });
  }
  if (what === 'write') {
    if (yours(e)) return bad('That field belongs to the person. Use ask.'); const t = String(a.text ?? '');
    if (e.matches('select')) { const low = t.trim().toLowerCase(), o = [...e.options].find(o => o.text.trim().toLowerCase() === low) || [...e.options].find(o => o.text.toLowerCase().includes(low)); if (!o) return bad('That is not one of the options.'); e.value = o.value; }
    else if (e.isContentEditable) { e.focus(); e.ownerDocument.getSelection().selectAllChildren(e); e.ownerDocument.execCommand('insertText', false, t); }
    else if (e.matches('input,textarea') && !e.readOnly) { e.focus(); const V = e.ownerDocument.defaultView; Object.getOwnPropertyDescriptor((e.matches('textarea') ? V.HTMLTextAreaElement : V.HTMLInputElement).prototype, 'value').set.call(e, t); }
    else return bad('That is not something to write in.');
    e.dispatchEvent(new Event('input', { bubbles: true, composed: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    if (a.enter) { const k = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true }; const go = e.dispatchEvent(new KeyboardEvent('keydown', k)); e.dispatchEvent(new KeyboardEvent('keypress', k)); e.dispatchEvent(new KeyboardEvent('keyup', k)); if (go && e.form && e.isConnected) try { e.form.requestSubmit(); } catch { e.form.submit(); } }
    return JSON.stringify({ ok: true });
  }
  return bad('I cannot do that.');
})
