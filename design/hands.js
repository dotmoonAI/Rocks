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
  const name = (e, n) => {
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
        if (n.matches('script,style,noscript,template,svg,[aria-hidden=true]')) return; const s = getComputedStyle(n); if (s.display === 'none' || +s.opacity < .05) return;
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
    if (document.body) walk(document.body); flush(); window.__rocky = things;
    const at = document.scrollingElement || document.documentElement;
    return JSON.stringify({ url: location.href, title: document.title, text: `Page: ${tidy(document.title)}\nAddress: ${tidy(location.origin + location.pathname, 200)}\n${at.scrollTop > 9 ? '(there is more above)\n' : ''}${out.join('\n') || '(nothing to read)'}${more || at.scrollTop + H < at.scrollHeight - 9 ? '\n(there is more below: scroll down)' : ''}` });
  }

  const e = window.__rocky?.[a.number - 1], bad = why => JSON.stringify({ no: why });
  if (what === 'scroll') {
    const by = (a.way === 'up' ? -1 : 1) * H * 1.6; let s = document.scrollingElement; const top = s.scrollTop; s.scrollBy({ top: by, behavior: 'instant' });
    if (s.scrollTop === top) { let x = deep(W / 2, H / 2); while (x && !(x.scrollHeight > x.clientHeight + 9 && /auto|scroll/.test(getComputedStyle(x).overflowY))) x = x.parentElement; if (!x) return bad(`This is the ${a.way === 'up' ? 'top' : 'end'} of the page.`); const t = x.scrollTop; x.scrollBy({ top: by * .5, behavior: 'instant' }); if (x.scrollTop === t) return bad(`This is the ${a.way === 'up' ? 'top' : 'end'}.`); }
    return JSON.stringify({ ok: true });
  }
  if (!e?.isConnected) return bad('That number is not on the page any more. Use one from the newest page.');
  if (what === 'what') return JSON.stringify({ word: word(e), yours: yours(e), go: e.matches('a[href]') && !/button/.test(e.getAttribute('role')) && !e.getAttribute('href').startsWith('#') && !e.getAttribute('href').startsWith('javascript'), send: !!e.closest('form') && (e.type === 'submit' || (e.matches('button') && !e.getAttribute('type'))), post: e.closest('form')?.method === 'post' || e.matches('textarea') || e.isContentEditable, search: !!e.closest('[role=search],form[action*=search]') || !!e.closest('form')?.querySelector('input[type=search],input[name=q]') });
  if (e.disabled) return bad('That one is switched off right now.');
  if (what === 'tap' && e.matches('select')) return bad('That is a choice. Use write with the option you want.');
  if (what === 'tap' && yours(e)) return bad('That field belongs to the person. Use ask.');
  e.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (what === 'tap') {
    if (e.target === '_blank') e.removeAttribute('target'); const b = e.getBoundingClientRect(), V = e.ownerDocument.defaultView, at = { bubbles: true, cancelable: true, composed: true, view: V, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0 };
    for (const [K, t] of [['PointerEvent', 'pointerover'], ['MouseEvent', 'mouseover'], ['PointerEvent', 'pointerdown'], ['MouseEvent', 'mousedown'], ['PointerEvent', 'pointerup'], ['MouseEvent', 'mouseup']]) e.dispatchEvent(new V[K](t, { ...at, pointerId: 1, isPrimary: true, pointerType: 'touch', buttons: /down/.test(t) ? 1 : 0 }));
    e.focus?.({ preventScroll: true }); e.click(); return JSON.stringify({ ok: true });
  }
  if (what === 'write') {
    if (yours(e)) return bad('That field belongs to the person. Use ask.'); const t = String(a.text ?? '');
    if (e.matches('select')) { const low = t.trim().toLowerCase(), o = [...e.options].find(o => o.text.trim().toLowerCase() === low) || [...e.options].find(o => o.text.toLowerCase().includes(low)); if (!o) return bad('That is not one of the options.'); e.value = o.value; }
    else if (e.isContentEditable) { e.focus(); e.ownerDocument.getSelection().selectAllChildren(e); e.ownerDocument.execCommand('insertText', false, t); }
    else if ('value' in e && !e.readOnly) { e.focus(); const V = e.ownerDocument.defaultView; Object.getOwnPropertyDescriptor((e.matches('textarea') ? V.HTMLTextAreaElement : V.HTMLInputElement).prototype, 'value').set.call(e, t); }
    else return bad('That is not something to write in.');
    e.dispatchEvent(new Event('input', { bubbles: true, composed: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    if (a.enter) { const k = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true }; const go = e.dispatchEvent(new KeyboardEvent('keydown', k)); e.dispatchEvent(new KeyboardEvent('keypress', k)); e.dispatchEvent(new KeyboardEvent('keyup', k)); if (go && e.form && e.isConnected) try { e.form.requestSubmit(); } catch { e.form.submit(); } }
    return JSON.stringify({ ok: true });
  }
  return bad('I cannot do that.');
})
