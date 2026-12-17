/* AJ Games: app-wide basics, loaded on every page (catalog and play screens).
 * - 18+ welcome check (once per phone)
 * - Penalty setting: drinks or points (alcohol-free). In points mode every "drink"/"sip" on screen is reworded.
 * - Water break reminder during long sessions (drinks mode only)
 * - Install as an app (home screen) + offline support via sw.js
 * Settings live in localStorage: aj.age, aj.penalty ('drinks' | 'points'), aj.water.
 */
(function () {
  'use strict';
  const ROOT = new URL('.', document.currentScript.src);       // site root, works from / and /play/
  const isPlay = location.pathname.includes('/play/');
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  };
  const AJ = window.AJ = {};

  /* ---------- styles for everything this file adds ---------- */
  const css = `
  .aj-veil { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 24px; background: rgba(8,7,10,.92); }
  .aj-box { width: min(420px, 100%); background: #131217; border: 1px solid #27242d; border-radius: 14px; padding: 28px 24px 22px; color: #f1eee8; font-family: Archivo, system-ui, sans-serif; }
  .aj-box .aj-mark { width: 56px; height: 56px; border-radius: 14px; background: #ff4fb8; color: #0b0a0d; display: grid; place-items: center; font: 900 1.7rem 'Big Shoulders Display', Impact, sans-serif; margin-bottom: 18px; }
  .aj-box h2 { font: 900 2.4rem/.9 'Big Shoulders Display', Impact, sans-serif; text-transform: uppercase; margin: 0 0 10px; }
  .aj-box p { margin: 0 0 18px; color: #a6a1b0; line-height: 1.45; }
  .aj-btn { display: block; width: 100%; min-height: 54px; margin: 0 0 10px; border-radius: 10px; border: 1px solid #27242d; background: none; color: #f1eee8; font: 600 1rem Archivo, system-ui, sans-serif; cursor: pointer; }
  .aj-btn.main { background: #ff4fb8; border-color: #ff4fb8; color: #0b0a0d; }
  .aj-btn:hover { border-color: #ff4fb8; }
  .aj-small { display: block; margin: 6px auto 0; background: none; border: 0; color: #a6a1b0; font: .8rem 'IBM Plex Mono', monospace; text-decoration: underline; cursor: pointer; }
  .aj-pen { display: inline-flex; border: 1px solid #27242d; border-radius: 10px; overflow: hidden; }
  .aj-pen button { min-height: 40px; padding: 0 14px; background: none; border: 0; color: #a6a1b0; font: 600 .72rem 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: .05em; cursor: pointer; }
  .aj-pen button[aria-pressed="true"] { background: #f1eee8; color: #0b0a0d; }
  .aj-pen-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 0 0 20px; }
  .aj-pen-row .aj-lbl { font: 600 .72rem 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: .05em; color: #a6a1b0; }
  .aj-install { display: flex; align-items: center; gap: 14px; margin: 22px 0 0; padding: 16px; border: 1px solid #27242d; border-radius: 14px; background: #131217; color: #f1eee8; }
  .aj-install .aj-mark { flex: none; width: 44px; height: 44px; border-radius: 11px; background: #ff4fb8; color: #0b0a0d; display: grid; place-items: center; font: 900 1.3rem 'Big Shoulders Display', Impact, sans-serif; }
  .aj-install div { flex: 1; font-size: .92rem; line-height: 1.35; }
  .aj-install b { display: block; font-size: 1rem; }
  .aj-install span { color: #a6a1b0; }
  .aj-install button { flex: none; min-height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: #ff4fb8; color: #0b0a0d; font: 600 .8rem 'IBM Plex Mono', monospace; text-transform: uppercase; cursor: pointer; }
  .aj-install .aj-x { background: none; color: #a6a1b0; padding: 0 6px; font-size: 1.1rem; }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    e.append(...kids.filter(k => k != null));
    return e;
  };
  const veil = (...kids) => {
    const v = el('div', { class: 'aj-veil', role: 'dialog', 'aria-modal': 'true' }, el('div', { class: 'aj-box' }, ...kids));
    document.body.append(v);
    return v;
  };
  const mark = () => el('div', { class: 'aj-mark', 'aria-hidden': 'true' }, 'AJ');

  /* ---------- penalty: drinks or points ---------- */
  AJ.penalty = () => store.get('aj.penalty') === 'points' ? 'points' : 'drinks';
  AJ.setPenalty = mode => {
    if (mode === AJ.penalty()) return;
    store.set('aj.penalty', mode);
    location.reload(); // simplest way to reword everything back and forth
  };

  // Points-mode wording. Order matters: specific phrases first, the plain verb last.
  const P = (n) => n === '1' ? '1 point' : `${n} points`;
  const RULES = [
    [/\bdrink responsibly\b/gi, 'play nice'],
    [/\bfinish(es)? (their|your|the) drinks?\b/gi, (m, s) => `take${s ? 's' : ''} 3 points`],
    [/\btakes? a shot\b/gi, m => m.toLowerCase().startsWith('takes') ? 'takes 3 points' : 'take 3 points'],
    [/\bshot\b/gi, '3 points'],
    [/\bdrinks (\d+) sips?\b/gi, (m, n) => `takes ${P(n)}`],
    [/\bdrinks the cup\b/gi, 'takes 5 points'],
    [/\bdrink the big one\b/gi, 'take 5 points'],
    [/\bdrinks it\b/gi, 'takes 5 points'],
    [/\bdrink (that cup|a middle cup)\b/gi, 'take a point'],
    [/\bdrinks (that cup|a middle cup)\b/gi, 'takes a point'],
    [/\bdrink what's left\b/gi, 'take a point per cup left'],
    [/\bdrink the difference\b/gi, 'take the difference in points'],
    [/\bdrinks? (double)\b/gi, m => m.toLowerCase().startsWith('drinks') ? 'takes double' : 'take double'],
    [/\bdrinks (\d+N?|2N)\b/g, (m, n) => `takes ${n} point${n === '1' ? '' : 's'}`],
    [/\bdrink (\d+(?:[–-]\d+)?N?)\b/gi, (m, n) => `take ${n} point${n === '1' ? '' : 's'}`],
    [/\b(\d+) drinks\b/gi, (m, n) => P(n)],
    [/\b(no|top|give|of|hand out) drinks\b/gi, (m, w) => `${w} points`],
    [/\(drinks\)/gi, '(points)'],
    [/\bdrinks a sip\b/gi, 'takes a point'],
    [/\bsips each\b/gi, 'takes a point each'],
    [/\bdrank most\b/gi, 'took the most points'],
    [/\bdrank (\d+)/gi, 'took $1'],
    [/\bdrank\b/gi, 'took points'],
    [/\bdrinking\b/gi, 'taking points'],
    [/\bdrinks per\b/gi, 'points per'],
    [/\bdrink per\b/gi, 'point per'],
    [/\bdrink once per\b/gi, 'take a point per'],
    [/\bdrinks\b/gi, 'takes a point'],
    [/\bdrink\b/gi, 'take a point'],
    [/\b(\d+) sips\b/gi, (m, n) => P(n)],
    [/\b1 sip\b/gi, '1 point'],
    [/\ba sip\b/gi, 'a point'],
    [/\bsips\b/gi, 'points'],
    [/\bsip\b/gi, 'point'],
  ];
  const keepCase = (from, to) => /^[A-Z]/.test(from) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
  AJ.word = function (text) {
    if (AJ.penalty() !== 'points' || !/drink|drank|sip|shot/i.test(text)) return text;
    for (const [re, to] of RULES) {
      text = text.replace(re, (...a) => keepCase(a[0], typeof to === 'function' ? to(...a) : to.replace(/\$(\d)/g, (x, i) => a[i])));
    }
    return text;
  };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
  // Leave alone: code, form fields, and anything marked data-aj-keep (like the Drinks/Points switch).
  const keep = n => { const p = n.parentElement; return !p || SKIP.has(p.nodeName) || !!p.closest('[data-aj-keep]'); };
  function reword(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => keep(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = AJ.word(n.nodeValue);
      if (t !== n.nodeValue) n.nodeValue = t;
    }
  }
  function startRewording() {
    reword(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') { if (keep(m.target)) continue; const t = AJ.word(m.target.nodeValue); if (t !== m.target.nodeValue) m.target.nodeValue = t; }
        else for (const n of m.addedNodes) n.nodeType === 3 ? (keep(n) || (n.nodeValue = AJ.word(n.nodeValue))) : n.nodeType === 1 && reword(n);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // A two-button switch: [Drinks | Points]
  AJ.penaltySwitch = function () {
    const mode = AJ.penalty();
    const b = (m, label) => el('button', { type: 'button', 'aria-pressed': String(mode === m), onclick: () => AJ.setPenalty(m) }, label);
    return el('div', { class: 'aj-pen', role: 'group', 'aria-label': 'Penalty', 'data-aj-keep': '' }, b('drinks', 'Drinks'), b('points', 'Points'));
  };

  /* ---------- 18+ welcome ---------- */
  function welcome() {
    const v = veil(
      mark(),
      el('h2', null, 'Welcome to AJ Games'),
      el('p', null, 'Party games for adults 18+. Play with drinks, or play alcohol-free with points. You can change this any time.'),
      el('button', { type: 'button', class: 'aj-btn main', onclick: () => done('drinks') }, "I'm 18+, play with drinks"),
      el('button', { type: 'button', class: 'aj-btn', onclick: () => done('points') }, "I'm 18+, play with points"),
      el('button', { type: 'button', class: 'aj-small', onclick: under }, "I'm under 18"),
    );
    function done(mode) {
      store.set('aj.age', '18');
      store.set('aj.penalty', mode);
      if (mode === 'points') location.reload(); else v.remove();
    }
    function under() {
      v.querySelector('.aj-box').replaceChildren(mark(), el('h2', null, 'Sorry'), el('p', null, 'AJ Games is for adults only. Come back when you’re 18.'));
    }
  }

  /* ---------- water break (play screens, drinks mode) ---------- */
  const WATER_EVERY = 30 * 60 * 1000, SESSION_GAP = 3 * 60 * 60 * 1000;
  function waterBreaks() {
    const now = Date.now(), last = +store.get('aj.water') || 0;
    if (!last || now - last > SESSION_GAP) store.set('aj.water', String(now)); // new night out: start the clock
    setInterval(() => {
      if (document.hidden || document.querySelector('.aj-veil')) return;
      if (Date.now() - (+store.get('aj.water') || 0) < WATER_EVERY) return;
      store.set('aj.water', String(Date.now()));
      const v = veil(
        el('h2', null, 'Water break'),
        el('p', null, 'Everyone grab a glass of water before the next round. Your tomorrow will thank you.'),
        el('button', { type: 'button', class: 'aj-btn main', onclick: () => v.remove() }, 'Done, keep playing'),
      );
    }, 30 * 1000);
  }

  /* ---------- install as an app ---------- */
  let installEvent = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; showInstall(); });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function showInstall() {
    const slot = document.getElementById('aj-install-slot');
    if (!slot || standalone() || store.get('aj.noinstall') || slot.firstChild) return;
    if (!installEvent && !isIOS()) return;
    const text = installEvent
      ? [el('b', null, 'Get the AJ Games app'), el('span', null, 'Free, no ads, works offline.')]
      : [el('b', null, 'Get the AJ Games app'), el('span', null, 'Tap Share, then “Add to Home Screen”.')];
    const box = el('div', { class: 'aj-install' }, mark(), el('div', null, ...text),
      installEvent ? el('button', { type: 'button', onclick: async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; box.remove(); } }, 'Install') : null,
      el('button', { type: 'button', class: 'aj-x', 'aria-label': 'Hide', onclick: () => { store.set('aj.noinstall', '1'); box.remove(); } }, '✕'),
    );
    slot.append(box);
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register(new URL('sw.js', ROOT)).catch(() => {});
  }

  /* ---------- start ---------- */
  function start() {
    if (AJ.penalty() === 'points') { document.documentElement.classList.add('aj-points'); startRewording(); }
    document.querySelectorAll('[data-aj-penalty]').forEach(slot => slot.replaceChildren(AJ.penaltySwitch()));
    if (!store.get('aj.age')) welcome();
    if (isPlay && AJ.penalty() === 'drinks') waterBreaks();
    showInstall();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
