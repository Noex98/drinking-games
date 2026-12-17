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
      AJ.sfx('ding');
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

  /* ---------- sound & vibration ----------
   * All sounds are synthesised with Web Audio: no audio files, nothing copyrighted.
   * AJ.sfx('flip' | 'dice' | 'win' | 'ding' | 'tap'). Muted with aj.sound = '0'. */
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  AJ.soundOn = () => store.get('aj.sound') !== '0';
  let ctx = null;
  const audio = () => {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  // iOS only allows audio after a tap: wake the audio context on the first one.
  addEventListener('pointerdown', () => { if (AJ.soundOn()) audio(); }, { once: true, capture: true });

  function tone(freq, at, dur, type = 'sine', vol = .18) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  function noise(at, dur, freq, vol = .25) {
    const a = audio(); if (!a) return;
    const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + at;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8; g.gain.value = vol;
    src.buffer = buf; src.connect(f).connect(g).connect(a.destination); src.start(t);
  }
  const SFX = {
    flip: () => { noise(0, .09, 2400, .35); tone(520, .02, .06, 'triangle', .05); },
    dice: () => { for (let i = 0; i < 5; i++) noise(i * .07 + Math.random() * .03, .035, 1500 + Math.random() * 1500, .4); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .35, 'triangle', .14)),
    ding: () => { tone(880, 0, .4, 'sine', .14); tone(1320, .12, .5, 'sine', .1); },
    tap: () => tone(700, 0, .05, 'sine', .06),
  };
  const lastPlayed = {};
  AJ.sfx = function (name) {
    if (!AJ.soundOn() || !SFX[name]) return;
    const now = Date.now();
    if (now - (lastPlayed[name] || 0) < 120) return; // several dice/cards at once = one sound
    lastPlayed[name] = now;
    try { SFX[name](); } catch {}
  };
  AJ.buzz = ms => { if (AJ.soundOn() && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate(ms); } catch {} };
  // A light tick on every button press (Android; iPhones don't allow web vibration).
  document.addEventListener('click', e => { if (e.target.closest('button, .btn, .play-btn, .party-cta')) AJ.buzz(8); }, true);

  AJ.setSound = on => { store.set('aj.sound', on ? '1' : '0'); document.querySelectorAll('.aj-sound').forEach(paintSound); if (on) AJ.sfx('tap'); };
  function paintSound(b) {
    const on = AJ.soundOn();
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>${on ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}</svg>`;
  }
  AJ.soundButton = () => { const b = el('button', { type: 'button', class: 'aj-sound', 'data-aj-keep': '' }); b.addEventListener('click', () => AJ.setSound(!AJ.soundOn())); paintSound(b); return b; };

  /* ---------- confetti ---------- */
  AJ.confetti = function (amount = 140) {
    if (reduceMotion()) return;
    const c = el('canvas', { class: 'aj-confetti', 'aria-hidden': 'true' });
    document.body.append(c);
    const dpr = Math.min(devicePixelRatio || 1, 2), W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const g = c.getContext('2d');
    const COLORS = ['#ff4fb8', '#3fe6ff', '#ffe14d', '#4dff9a', '#a873ff', '#ff9a3c'];
    const bits = Array.from({ length: amount }, () => ({
      x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
      vx: (Math.random() - .5) * 26 * dpr, vy: (-Math.random() * 22 - 8) * dpr,
      s: (6 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
      col: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
    const t0 = performance.now();
    (function frame(t) {
      const k = (t - t0) / 1800;
      g.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += .7 * dpr; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = Math.max(0, 1 - k * k);
        g.fillStyle = b.col; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
      }
      if (k < 1) requestAnimationFrame(frame); else c.remove();
    })(t0);
  };

  /* ---------- launch splash (installed app only, once per launch) ---------- */
  function splash() {
    if (!standalone() || isPlay || sessionStorage.getItem('aj.splash') || reduceMotion()) return;
    sessionStorage.setItem('aj.splash', '1');
    const s = el('div', { class: 'aj-splash', 'aria-hidden': 'true' }, el('div', { class: 'aj-splash-mark' }, 'AJ'), el('div', { class: 'aj-splash-name' }, 'Games'));
    document.body.append(s);
    setTimeout(() => s.classList.add('out'), 900);
    setTimeout(() => s.remove(), 1350);
  }

  const css2 = `
  .aj-confetti { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1100; }
  .aj-sound { width: 40px; height: 40px; display: inline-grid; place-items: center; padding: 0; background: none; border: 1px solid #27242d; border-radius: 10px; color: #f1eee8; cursor: pointer; }
  .aj-sound svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .aj-sound[aria-pressed="false"] { color: #a6a1b0; }
  .bar .aj-sound { width: 34px; height: 34px; border: 0; }
  .bar .aj-right { display: inline-flex; align-items: center; gap: 6px; }
  .aj-splash { position: fixed; inset: 0; z-index: 1200; display: grid; place-content: center; justify-items: center; gap: 14px; background: #0b0a0d; transition: opacity .45s; }
  .aj-splash.out { opacity: 0; }
  .aj-splash-mark { width: 112px; height: 112px; border-radius: 28px; background: #ff4fb8; color: #0b0a0d; display: grid; place-items: center; font: 900 3.4rem 'Big Shoulders Display', Impact, sans-serif; animation: aj-pop .6s cubic-bezier(.2,1.6,.4,1) both; }
  .aj-splash-name { font: 900 2rem 'Big Shoulders Display', Impact, sans-serif; text-transform: uppercase; letter-spacing: .08em; color: #f1eee8; animation: aj-rise .5s .25s ease-out both; }
  @keyframes aj-pop { from { transform: scale(.4) rotate(-12deg); opacity: 0; } }
  @keyframes aj-rise { from { transform: translateY(10px); opacity: 0; } }
  `;
  style.textContent += css2;

  /* ---------- keep the screen on while a game is open ---------- */
  let wake = null;
  async function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    const get = async () => { try { if (!wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch {} };
    document.addEventListener('visibilitychange', get);
    document.addEventListener('pointerdown', get, { once: true }); // some browsers need a tap first
    get();
  }

  /* ---------- main page: "Who's playing?" card and recently played ---------- */
  function recentAndCrew() {
    const slot = document.getElementById('aj-top-slot');
    if (!slot) return;
    let names = [], recent = [];
    try { names = (JSON.parse(store.get('hr.players')) || []).filter(n => (n || '').trim()); } catch {}
    try { recent = JSON.parse(store.get('aj.recent')) || []; } catch {}
    const parts = [];
    if (!names.length) {
      parts.push(el('a', { class: 'aj-crew-card', href: '#players' },
        el('span', { class: 'aj-crew-ic', 'aria-hidden': 'true' }, '+'),
        el('span', null, el('b', null, "Who's playing?"), el('span', null, 'Add names once. Every game uses them.'))));
    }
    if (recent.length) {
      parts.push(el('div', { class: 'aj-recent' }, el('span', { class: 'aj-lbl' }, 'Play again'),
        ...recent.map(r => el('a', { class: 'aj-recent-a', href: `play/${encodeURIComponent(r.id)}.html` }, r.name))));
    }
    slot.replaceChildren(...parts);
  }
  addEventListener('hashchange', () => { if (!location.hash) recentAndCrew(); });

  const css3 = `
  .aj-crew-card { display: flex; align-items: center; gap: 16px; margin: 0 0 18px; padding: 16px 18px; border-radius: 16px; border: 1px dashed #3a3542; color: #f1eee8; text-decoration: none; }
  .aj-crew-card:hover { border-color: #ff4fb8; }
  .aj-crew-ic { flex: none; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; background: #1d1b22; color: #ff4fb8; font: 900 1.6rem 'Big Shoulders Display', Impact, sans-serif; }
  .aj-crew-card b { display: block; font: 900 1.4rem/1 'Big Shoulders Display', Impact, sans-serif; text-transform: uppercase; }
  .aj-crew-card span span { color: #a6a1b0; font-size: .9rem; }
  .aj-recent { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 18px; }
  .aj-recent .aj-lbl { font: 600 .72rem 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: .05em; color: #a6a1b0; margin-right: 4px; }
  .aj-recent-a { padding: 9px 14px; border-radius: 999px; border: 1px solid #27242d; background: #131217; color: #f1eee8; text-decoration: none; font: 600 .78rem 'IBM Plex Mono', monospace; text-transform: uppercase; }
  .aj-recent-a::before { content: "▶ "; color: #ff4fb8; }
  .aj-recent-a:hover { border-color: #ff4fb8; }
  `;
  style.textContent += css3;

  /* ---------- party tools: spinner, timer, coin flip (one tap away on every screen) ---------- */
  const TOOL_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>';
  const FATE = ['Drink 1', 'Give 2', 'Everyone drinks', 'Safe', 'Drink 2', 'Pick a buddy', 'Waterfall', 'Give 1'];
  const SLICE_COLORS = ['#ff4fb8', '#3fe6ff', '#ffe14d', '#a873ff', '#4dff9a', '#ff5a5a', '#ff9a3c', '#6c8cff', '#f1eee8', '#ff7ad1'];
  const svgEl = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
  const crewNames = () => { try { return (JSON.parse(store.get('hr.players')) || []).map(n => (n || '').trim()).filter(Boolean); } catch { return []; } };

  function toolSpinner(body) {
    let mode = crewNames().length >= 2 ? 'crew' : 'fate', turn = 0, spinning = false;
    const wrap = el('div', { class: 'aj-wheel-wrap' });
    const out = el('p', { class: 'aj-tool-out', 'aria-live': 'polite' }, 'Tap spin');
    const modeRow = el('div', { class: 'aj-pen aj-tool-mode' });
    let wheel, items;
    function draw() {
      items = mode === 'crew' ? crewNames() : FATE;
      if (mode === 'crew' && items.length < 2) items = ['Add players', 'on the main page'];
      const n = items.length, R = 100;
      wheel = svgEl('svg', { viewBox: '-105 -105 210 210', class: 'aj-wheel' });
      const g = svgEl('g', {});
      items.forEach((name, i) => {
        const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
        const p = `M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 ${n === 1 ? 1 : 0} 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z`;
        g.append(svgEl('path', { d: p, fill: SLICE_COLORS[i % SLICE_COLORS.length], stroke: '#0b0a0d', 'stroke-width': 1.5 }));
        const mid = (a0 + a1) / 2, deg = mid * 180 / Math.PI;
        const label = name.length > 14 ? name.slice(0, 13) + '…' : name;
        g.append(svgEl('text', { x: 58, y: 0, transform: `rotate(${deg})`, 'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'aj-wheel-t' }, label));
      });
      wheel.append(g, svgEl('circle', { r: 12, fill: '#0b0a0d', stroke: '#f1eee8', 'stroke-width': 2 }));
      wheel.style.transform = `rotate(${turn}deg)`;
      wrap.replaceChildren(el('div', { class: 'aj-wheel-pin', 'aria-hidden': 'true' }), wheel);
      modeRow.replaceChildren(...[['crew', 'Players'], ['fate', 'Fate']].map(([k, t]) =>
        el('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { if (!spinning) { mode = k; out.textContent = 'Tap spin'; draw(); } } }, t)));
    }
    function spin() {
      if (spinning) return;
      spinning = true; out.textContent = '…';
      const n = items.length, pick = Math.floor(Math.random() * n);
      // the pin is at the top: slice `pick` centre must end at -90deg (top)
      const centre = (pick + .5) / n * 360;
      const target = 360 * 5 + (360 - centre);
      turn = turn - (turn % 360) + target;
      wheel.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform 3.2s cubic-bezier(.15,.85,.2,1)';
      wheel.style.transform = `rotate(${turn}deg)`;
      AJ.sfx('dice');
      setTimeout(() => { spinning = false; out.textContent = items[pick]; AJ.sfx('win'); AJ.buzz([30, 40, 30]); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 3250);
    }
    draw();
    body.replaceChildren(modeRow, wrap, out, el('button', { type: 'button', class: 'aj-btn main', onclick: spin }, 'Spin'));
  }

  let timer = null;
  function toolTimer(body) {
    const CIRC = 2 * Math.PI * 52;
    let total = 30, left = 30, running = false, last = 0;
    const ring = svgEl('circle', { r: 52, cx: 60, cy: 60, class: 'aj-ring-fg', 'stroke-dasharray': CIRC, 'stroke-dashoffset': 0 });
    const num = el('div', { class: 'aj-timer-n' });
    const go = el('button', { type: 'button', class: 'aj-btn main' });
    const presets = el('div', { class: 'aj-pen aj-tool-mode' });
    function paint() {
      const s = Math.ceil(left);
      num.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
      ring.setAttribute('stroke-dashoffset', String(CIRC * (1 - left / total)));
      num.classList.toggle('hot', running && left <= 5);
      go.textContent = running ? 'Pause' : left <= 0 ? 'Again' : left < total ? 'Resume' : 'Start';
      presets.replaceChildren(...[10, 30, 60, 120].map(t => el('button', { type: 'button', 'aria-pressed': String(total === t), onclick: () => { stop(); total = left = t; paint(); } }, t >= 60 ? `${t / 60} min` : `${t}s`)));
    }
    function stop() { running = false; cancelAnimationFrame(timer); timer = null; }
    function tick(t) {
      if (!running) return;
      const prev = Math.ceil(left);
      left = Math.max(0, left - (t - last) / 1000); last = t;
      if (Math.ceil(left) !== prev && left > 0 && left <= 5) AJ.sfx('tap');
      if (left <= 0) { stop(); AJ.sfx('ding'); AJ.buzz([200, 100, 200]); }
      paint();
      if (running) timer = requestAnimationFrame(tick);
    }
    go.addEventListener('click', () => {
      if (running) { stop(); paint(); return; }
      if (left <= 0) left = total;
      running = true; last = performance.now(); timer = requestAnimationFrame(tick); paint();
    });
    paint();
    body.replaceChildren(presets,
      el('div', { class: 'aj-timer' }, svgEl('svg', { viewBox: '0 0 120 120', class: 'aj-ring' }, svgEl('circle', { r: 52, cx: 60, cy: 60, class: 'aj-ring-bg' }), ring), num),
      go, el('button', { type: 'button', class: 'aj-small', onclick: () => { stop(); left = total; paint(); } }, 'Reset'));
  }

  function toolCoin(body) {
    const coin = el('div', { class: 'aj-coin' }, el('span', { class: 'aj-coin-h' }, 'H'), el('span', { class: 'aj-coin-t' }, 'T'));
    const out = el('p', { class: 'aj-tool-out', 'aria-live': 'polite' }, 'Call it in the air');
    let flips = 0, busy = false;
    function flip() {
      if (busy) return;
      busy = true; out.textContent = '…';
      const heads = Math.random() < .5;
      flips++;
      coin.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform 1.1s cubic-bezier(.3,.6,.3,1)';
      coin.style.transform = `rotateY(${flips * 1800 + (heads ? 0 : 180)}deg)`;
      AJ.sfx('flip');
      setTimeout(() => { busy = false; out.textContent = heads ? 'Heads' : 'Tails'; AJ.sfx('tap'); AJ.buzz(30); }, 1150);
    }
    coin.addEventListener('click', flip);
    body.replaceChildren(el('div', { class: 'aj-coin-stage' }, coin), out, el('button', { type: 'button', class: 'aj-btn main', onclick: flip }, 'Flip'));
  }

  AJ.tools = function (which = 'spin') {
    if (document.querySelector('.aj-tools')) return;
    const body = el('div', { class: 'aj-tool-body' });
    const tabs = el('div', { class: 'aj-tool-tabs', role: 'tablist' });
    const TABS = [['spin', 'Who drinks?', toolSpinner], ['timer', 'Timer', toolTimer], ['coin', 'Coin', toolCoin]];
    function show(k) {
      if (timer) { cancelAnimationFrame(timer); timer = null; }
      tabs.replaceChildren(...TABS.map(([id, label]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === k), onclick: () => show(id) }, label)));
      TABS.find(t => t[0] === k)[2](body);
    }
    const close = () => { if (timer) { cancelAnimationFrame(timer); timer = null; } v.remove(); removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    const v = el('div', { class: 'aj-veil aj-tools', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Party tools' },
      el('div', { class: 'aj-box' }, el('button', { type: 'button', class: 'aj-tools-x', 'aria-label': 'Close', onclick: close }, '×'), tabs, body));
    v.addEventListener('click', e => { if (e.target === v) close(); });
    addEventListener('keydown', esc);
    document.body.append(v);
    show(which);
  };
  AJ.toolsButton = () => { const b = el('button', { type: 'button', class: 'aj-tools-btn', 'aria-label': 'Party tools: spinner, timer, coin', title: 'Spinner, timer, coin' }); b.innerHTML = TOOL_IC; b.addEventListener('click', () => AJ.tools()); return b; };

  style.textContent += `
  .aj-tools-btn { width: 34px; height: 34px; display: inline-grid; place-items: center; padding: 0; background: none; border: 0; border-radius: 10px; color: #f1eee8; cursor: pointer; }
  .aj-tools-btn svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
  .mast .aj-tools-btn { position: absolute; top: 20px; right: 92px; width: 40px; height: 40px; border: 1px solid var(--line, #27242d); border-radius: 6px; background: var(--surface, #131217); }
  @media (max-width: 560px) { .mast .aj-tools-btn { top: 14px; right: 84px; } }
  .aj-tools .aj-box { position: relative; padding-top: 22px; text-align: center; }
  .aj-tools-x { position: absolute; top: 8px; right: 8px; width: 40px; height: 40px; background: none; border: 0; color: #a6a1b0; font-size: 1.6rem; cursor: pointer; }
  .aj-tool-tabs { display: flex; gap: 6px; margin: 0 36px 18px 0; }
  .aj-tool-tabs button { flex: 1; min-height: 40px; padding: 0 8px; border-radius: 10px; border: 1px solid #27242d; background: none; color: #a6a1b0; font: 600 .72rem 'IBM Plex Mono', monospace; text-transform: uppercase; letter-spacing: .04em; cursor: pointer; }
  .aj-tool-tabs button[aria-selected="true"] { background: #ff4fb8; border-color: #ff4fb8; color: #0b0a0d; }
  .aj-tool-mode { margin: 0 auto 14px; }
  .aj-tool-out { min-height: 2.2em; margin: 12px 0 14px !important; color: #f1eee8 !important; font: 900 2rem/1.1 'Big Shoulders Display', Impact, sans-serif; text-transform: uppercase; }
  .aj-wheel-wrap { position: relative; width: min(260px, 70vw); margin: 0 auto; }
  .aj-wheel { display: block; width: 100%; height: auto; }
  .aj-wheel-t { font: 700 11px Archivo, system-ui, sans-serif; fill: #0b0a0d; }
  .aj-wheel-pin { position: absolute; z-index: 1; top: -6px; left: 50%; transform: translateX(-50%); width: 0; height: 0; border-left: 11px solid transparent; border-right: 11px solid transparent; border-top: 20px solid #f1eee8; filter: drop-shadow(0 2px 2px rgba(0,0,0,.6)); }
  .aj-timer { position: relative; width: min(220px, 60vw); margin: 0 auto 16px; }
  .aj-ring { display: block; width: 100%; transform: rotate(-90deg); }
  .aj-ring-bg, .aj-ring-fg { fill: none; stroke-width: 8; }
  .aj-ring-bg { stroke: #27242d; }
  .aj-ring-fg { stroke: #ff4fb8; stroke-linecap: round; }
  .aj-timer-n { position: absolute; inset: 0; display: grid; place-items: center; font: 900 3.6rem 'Big Shoulders Display', Impact, sans-serif; color: #f1eee8; }
  .aj-timer-n.hot { color: #ff5a5a; animation: aj-beat 1s infinite; }
  @keyframes aj-beat { 50% { transform: scale(1.08); } }
  .aj-coin-stage { perspective: 800px; padding: 18px 0 6px; }
  .aj-coin { position: relative; width: 140px; height: 140px; margin: 0 auto; transform-style: preserve-3d; cursor: pointer; }
  .aj-coin span { position: absolute; inset: 0; border-radius: 50%; display: grid; place-items: center; font: 900 3.6rem 'Big Shoulders Display', Impact, sans-serif; backface-visibility: hidden; background: #ffe14d; color: #0b0a0d; border: 6px solid #e0c12f; }
  .aj-coin .aj-coin-t { transform: rotateY(180deg); background: #e8e3d6; border-color: #c9c3b4; }
  `;

  /* ---------- start ---------- */
  function start() {
    splash();
    if (AJ.penalty() === 'points') { document.documentElement.classList.add('aj-points'); startRewording(); }
    document.querySelectorAll('[data-aj-penalty]').forEach(slot => slot.replaceChildren(AJ.penaltySwitch()));
    document.querySelectorAll('[data-aj-sound]').forEach(slot => slot.replaceChildren(AJ.soundButton()));
    const restart = document.querySelector('.bar [data-restart]');
    if (restart) { const right = el('span', { class: 'aj-right' }); restart.replaceWith(right); right.append(...[document.querySelector('.bar .hr-undo'), AJ.toolsButton(), AJ.soundButton(), restart].filter(Boolean)); }
    const crewBtn = document.querySelector('.mast .crew');
    if (crewBtn) crewBtn.before(AJ.toolsButton());
    if (isPlay) keepAwake();
    recentAndCrew();
    if (!store.get('aj.age')) welcome();
    if (isPlay && AJ.penalty() === 'drinks') waterBreaks();
    showInstall();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
