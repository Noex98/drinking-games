/* House Rules: shared play engine.
 * Classic script (no modules) so pages also work when opened straight from disk.
 * Every game page loads this first, then its own <game>.js, and renders into <main id="app">.
 * Exposes one global: window.HR.
 */
(function () {
  'use strict';
  const HR = {};

  /* ---------- DOM helpers ---------- */

  // HR.el('button', { class: 'btn', onclick: fn, disabled: true }, 'Label', childNode, [more])
  HR.el = function (tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? e.style.setProperty(sk, sv) : (e.style[sk] = sv);
      }
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') e.value = v;
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return e;
  };

  HR.app = () => document.getElementById('app');

  // Replace the whole screen.
  // Main buttons at the end of a screen go in a dock pinned to the bottom (thumb-friendly).
  // A group counts too when it holds nothing but buttons (e.g. Red / Black).
  const DOCKABLE = n => n.nodeType === 1 && (n.matches('.btn, .btn-row, .pm-actions') || n.dataset.dock != null
    || (n.children.length > 0 && n.children.length <= 6 && [...n.children].every(c => c.matches('button, .btn'))));
  HR.render = function (...nodes) {
    const list = nodes.flat(Infinity).filter(n => n != null && n !== false)
      .map(n => n instanceof Node ? n : document.createTextNode(String(n)));
    let i = list.length;
    while (i > 0 && DOCKABLE(list[i - 1])) i--;
    const body = list.slice(0, i), dock = list.slice(i);
    const app = HR.app();
    app.replaceChildren(...body, ...(dock.length ? [HR.el('div', { class: 'dock' }, dock)] : []));
    app.classList.remove('screen-in'); void app.offsetWidth; app.classList.add('screen-in'); // replay the entrance
    window.scrollTo(0, 0);
    remember(list[0]);
  };

  /* ---------- undo ----------
   * A game calls HR.track(() => S) once. After every screen we keep a copy of the state and the screen itself.
   * Undo puts the state back *into the same objects* (so buttons that point at players still work)
   * and shows the previous screen again. Pass-the-phone and setup screens are not undo points. */
  let getState = null, inSetup = false;
  const history = [];
  HR.track = fn => { getState = fn; };
  function snapshot(root) {
    const pairs = new Map();
    (function walk(o) {
      if (!o || typeof o !== 'object' || pairs.has(o) || o instanceof Node) return;
      const copy = o instanceof Set ? new Set(o) : o instanceof Map ? new Map(o) : Array.isArray(o) ? o.slice() : Object.assign({}, o);
      pairs.set(o, copy);
      for (const v of (o instanceof Set || o instanceof Map ? [...o.values(), ...(o instanceof Map ? o.keys() : [])] : Array.isArray(o) ? o : Object.values(o))) walk(v);
    })(root);
    return pairs;
  }
  function restore(pairs) {
    for (const [o, copy] of pairs) {
      if (o instanceof Set) { o.clear(); copy.forEach(v => o.add(v)); }
      else if (o instanceof Map) { o.clear(); copy.forEach((v, k) => o.set(k, v)); }
      else if (Array.isArray(o)) { o.length = 0; o.push(...copy); }
      else { for (const k of Object.keys(o)) if (!(k in copy)) delete o[k]; Object.assign(o, copy); }
    }
  }
  function remember(first) {
    const S = getState && getState();
    if (inSetup || !S || (first && first.classList && first.classList.contains('handoff'))) return paintUndo();
    history.push({ root: S, pairs: snapshot(S), nodes: [...HR.app().childNodes] });
    if (history.length > 40) history.shift();
    paintUndo();
  }
  HR.clearUndo = () => { history.length = 0; paintUndo(); };
  HR.undo = function () {
    if (history.length < 2 || document.querySelector('.dialog')) return;
    history.pop();
    const prev = history[history.length - 1];
    if (prev.root !== (getState && getState())) { HR.clearUndo(); return; }
    restore(prev.pairs);
    const app = HR.app();
    app.replaceChildren(...prev.nodes);
    app.classList.remove('screen-in'); void app.offsetWidth; app.classList.add('screen-in');
    paintUndo();
  };
  const undoBtn = HR.el('button', { type: 'button', class: 'hr-undo', 'aria-label': 'Undo last step', onclick: () => HR.undo() },
    HR.el('span', { 'aria-hidden': 'true' }, '↶'), ' Undo');
  function paintUndo() { undoBtn.hidden = history.length < 2; }
  paintUndo();
  document.addEventListener('DOMContentLoaded', () => { const r = document.querySelector('.bar [data-restart]'); if (r && !undoBtn.isConnected) r.before(undoBtn); });

  /* ---------- hold to reveal ----------
   * HR.holdReveal(() => secretNode, coverNode): shows the cover; while a finger (or space bar) is held down,
   * shows the secret. Lifting the finger hides it again, so people glancing over see nothing. */
  HR.holdReveal = function (makeSecret, cover) {
    const box = HR.el('div', { class: 'hold', role: 'button', tabindex: '0', 'aria-label': 'Hold to see' },
      HR.el('div', { class: 'hold-cover' }, cover), HR.el('div', { class: 'hold-secret' }),
      HR.el('p', { class: 'hold-hint' }, 'Hold to peek'));
    const secret = box.querySelector('.hold-secret');
    const show = e => { if (e) e.preventDefault(); if (box.classList.contains('on')) return; secret.replaceChildren(makeSecret()); box.classList.add('on'); window.AJ && AJ.buzz && AJ.buzz(10); };
    const hide = () => { box.classList.remove('on'); secret.replaceChildren(); };
    box.addEventListener('pointerdown', show);
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => box.addEventListener(ev, hide));
    box.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') show(e); });
    box.addEventListener('keyup', hide);
    box.addEventListener('contextmenu', e => e.preventDefault());
    return box;
  };

  /* ---------- player colours ---------- */
  HR.COLORS = ['#ff4fb8', '#3fe6ff', '#ffe14d', '#4dff9a', '#a873ff', '#ff9a3c', '#ff5a5a', '#5aa8ff', '#c6ff4d', '#ff8ad8'];
  HR.color = id => HR.COLORS[((+id || 0) % HR.COLORS.length + HR.COLORS.length) % HR.COLORS.length];
  HR.colorOf = name => { const i = (HR._lastPlayers || []).indexOf(name); return i < 0 ? null : HR.color(i); };
  // A coloured round badge with the player's initial.
  HR.badge = (name, id, size) => HR.el('span', { class: `badge${size ? ' ' + size : ''}`, style: { '--pc': id == null ? (HR.colorOf(name) || '#a6a1b0') : HR.color(id) }, 'aria-hidden': 'true' }, (name || '?').trim().charAt(0).toUpperCase());
  const fx = (name) => window.AJ && AJ.sfx && AJ.sfx(name);

  // Button shortcut. variant: 'primary' (default) | 'ghost' | 'danger'
  HR.btn = (label, onClick, variant = 'primary', extra = {}) =>
    HR.el('button', Object.assign({ type: 'button', class: `btn ${variant}`, onclick: onClick }, extra), label);

  HR.title = (text, sub) => [HR.el('h1', { class: 'title' }, text), sub ? HR.el('p', { class: 'sub' }, sub) : null];

  /* ---------- randomness ---------- */

  HR.randInt = function (n) { // 0..n-1, unbiased
    const buf = new Uint32Array(1), limit = Math.floor(0x100000000 / n) * n;
    let x;
    do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
    return x % n;
  };
  HR.shuffle = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = HR.randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  HR.rollDie = () => HR.randInt(6) + 1;

  /* ---------- cards ---------- */

  // \uFE0E forces text (not emoji) rendering of suits on iOS.
  const SUITS = ['♠', '♥', '♦', '♣'];
  HR.suitGlyph = s => s + '\uFE0E';
  const SUIT_NAMES = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' };
  const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const RANK_NAME = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };

  HR.rankLabel = r => RANK_LABEL[r] || String(r);
  HR.rankName = r => RANK_NAME[r] || String(r);
  HR.suitName = s => SUIT_NAMES[s];
  HR.cardName = c => `${HR.rankName(c.rank)} of ${HR.suitName(c.suit)}`;

  // 52 shuffled cards. rank: 2..14 (Ace = 14). red: hearts/diamonds.
  HR.newDeck = function () {
    const deck = [];
    let id = 0;
    for (const suit of SUITS) for (let rank = 2; rank <= 14; rank++) {
      deck.push({ id: id++, rank, suit, red: suit === '♥' || suit === '♦', label: HR.rankLabel(rank) });
    }
    return HR.shuffle(deck);
  };

  // A playing card element. opts: { faceDown, size: 'sm'|'md'|'lg', flip: animate a flip-in, onclick }
  HR.cardEl = function (card, opts = {}) {
    const size = opts.size || 'md';
    if (opts.flip) fx('flip');
    if (opts.faceDown || !card) {
      return HR.el('div', { class: `pcard ${size} down`, onclick: opts.onclick, 'aria-label': 'Face-down card' });
    }
    return HR.el('div', {
      class: `pcard ${size} ${card.red ? 'red' : 'black'}${opts.flip ? ' flip' : ''}`,
      onclick: opts.onclick,
      'aria-label': HR.cardName(card),
    },
      HR.el('span', { class: 'ix tl' }, card.label, HR.el('br'), HR.suitGlyph(card.suit)),
      HR.el('span', { class: 'pip' }, HR.suitGlyph(card.suit)),
      HR.el('span', { class: 'ix br' }, card.label, HR.el('br'), HR.suitGlyph(card.suit)),
    );
  };

  /* ---------- dice ---------- */

  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  // A die element. opts: { size: 'sm'|'md'|'lg', hidden: show a blank cup-covered die, roll: animate }
  HR.dieEl = function (value, opts = {}) {
    const size = opts.size || 'md';
    if (opts.hidden) return HR.el('div', { class: `die ${size} hidden`, 'aria-label': 'Hidden die' }, '?');
    if (opts.roll) fx('dice');
    const cells = [];
    for (let i = 1; i <= 9; i++) cells.push(HR.el('i', { class: PIPS[value].includes(i) ? 'on' : '' }));
    return HR.el('div', { class: `die ${size}${opts.roll ? ' roll' : ''}${opts.mark ? ' mark' : ''}`, 'aria-label': `Die showing ${value}` }, cells);
  };

  /* ---------- wording ---------- */

  HR.sips = n => `${n} ${n === 1 ? 'sip' : 'sips'}`;
  HR.plural = (n, word, many) => `${n} ${n === 1 ? word : (many || word + 's')}`;
  HR.list = names => names.length <= 1 ? (names[0] || '') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

  /* ---------- pass-the-phone ---------- */

  // Hides the screen until the named player taps. Resolves when they're ready.
  HR.handoff = function (name, note) {
    return new Promise(resolve => {
      const go = () => { fx('tap'); resolve(); };
      const pc = HR.colorOf(name) || 'var(--accent)';
      HR.render(HR.el('section', { class: 'handoff', style: { '--pc': pc }, role: 'button', tabindex: '0', 'aria-label': `${name}: tap to show`,
        onclick: go, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } },
        HR.badge(name, null, 'xl'),
        HR.el('p', { class: 'kicker' }, 'Pass the phone to'),
        HR.el('h1', { class: 'title huge' }, name),
        note ? HR.el('p', { class: 'sub' }, note) : null,
        HR.el('p', { class: 'tap-hint' }, 'Tap anywhere when ready'),
      ));
    });
  };

  /* ---------- setup screen ---------- */

  const STORE = 'hr.players';
  const loadNames = () => { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch { return []; } };
  const saveNames = names => { try { localStorage.setItem(STORE, JSON.stringify(names)); } catch { /* private mode */ } };

  /* HR.setup({
   *   game: 'Ride the Bus', intro: 'one line', min: 2, max: 10,
   *   options: [
   *     { id: 'busLength', label: 'Bus length', type: 'choice', choices: [[5,'5'],[7,'7'],[10,'10']], default: 5 },
   *     { id: 'faceRestart', label: 'Face card sends you back', type: 'toggle', default: false },
   *   ],
   *   onStart(players, opts) {}   // players: [{ id, name }]
   * })
   * Player names are remembered across games in localStorage.
   */
  HR.setup = function (cfg) {
    const min = cfg.min || 2, max = cfg.max || 12;
    // The crew is shared with the catalog ("Players" top right). Never trim it to fit a game:
    // if there are too many or too few, say so and let people fix it.
    let names = loadNames();
    if (!names.length) while (names.length < min) names.push('');
    const LIMIT = 20;
    const opts = {};
    const keep = cfg === HR._lastSetup && HR._lastOpts;
    for (const o of cfg.options || []) opts[o.id] = keep && o.id in HR._lastOpts ? HR._lastOpts[o.id] : o.default;
    HR._lastSetup = cfg;

    // Names already saved (from the main page or a previous game): show them as one line with Edit.
    let editing = !(names.length >= min && names.length <= max && names.every(n => (n || '').trim()));

    function draw() {
      inSetup = true; history.length = 0;
      const summary = HR.el('div', { class: 'crew-sum' },
        HR.el('div', { class: 'crew-sum-names' }, names.map((n, i) => HR.el('span', { class: 'crew-sum-p' }, HR.badge(n, i), n))),
        HR.btn('Edit', () => { editing = true; draw(); }, 'ghost', { class: 'btn ghost crew-sum-edit' }));
      const settings = HR.el('div', { class: 'setrow' },
        HR.el('span', { class: 'lbl' }, 'Penalty'), HR.el('span', { 'data-aj-penalty': '' }),
        HR.el('span', { class: 'lbl' }, 'Sound'), HR.el('span', { 'data-aj-sound': '' }));
      if (window.AJ && AJ.penaltySwitch) {
        settings.querySelector('[data-aj-penalty]').append(AJ.penaltySwitch());
        settings.querySelector('[data-aj-sound]').append(AJ.soundButton());
      }
      const list = HR.el('ol', { class: 'players' }, names.map((n, i) =>
        HR.el('li', null,
          HR.badge(n || String(i + 1), i),
          HR.el('input', {
            type: 'text', value: n, placeholder: `Player ${i + 1}`, maxlength: 16, autocomplete: 'off',
            oninput: e => { names[i] = e.target.value; saveNames(names); },
            onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); start(); } },
          }),
          names.length > 1 ? HR.el('button', { type: 'button', class: 'x', 'aria-label': 'Remove player', onclick: () => { names.splice(i, 1); saveNames(names); draw(); } }, '✕') : null,
        )));

      const optionEls = (cfg.options || []).map(o => {
        if (o.type === 'toggle') {
          return HR.el('label', { class: 'opt toggle' },
            HR.el('input', { type: 'checkbox', checked: !!opts[o.id], onchange: e => { opts[o.id] = e.target.checked; } }),
            HR.el('span', null, o.label));
        }
        return HR.el('div', { class: 'opt' },
          HR.el('span', { class: 'lbl' }, o.label),
          HR.el('div', { class: 'seg' }, o.choices.map(([val, lab]) =>
            HR.el('button', {
              type: 'button', class: opts[o.id] === val ? 'on' : '',
              onclick: () => { opts[o.id] = val; draw(); },
            }, lab))));
      });

      const n = names.length, fits = n >= min && n <= max;
      const range = max >= LIMIT ? `${min}+` : `${min}–${max}`;
      const fix = n < min ? `Too few. Add ${min - n}.` : n > max ? `Too many. Remove ${n - max}.` : '';
      const startBtn = HR.btn('Start game', start);
      if (!fits) startBtn.disabled = true;
      HR.render(
        HR.title(cfg.game, cfg.intro),
        HR.el('h3', { class: 'label' }, `${cfg.playersLabel || 'Players'} · ${range}`),
        editing ? list : summary,
        editing && n < LIMIT ? HR.btn('+ Add player', () => { names.push(''); saveNames(names); draw(); setTimeout(() => { const ins = document.querySelectorAll('.players input'); ins[ins.length - 1]?.focus(); }, 0); }, 'ghost') : null,
        optionEls.length ? [HR.el('h3', { class: 'label' }, 'Options'), HR.el('div', { class: 'opts' }, optionEls)] : null,
        settings,
        HR.el('p', { class: 'err', id: 'setup-err' }),
        fix ? HR.el('p', { class: 'count-warn', role: 'status' }, fix) : null,
        startBtn,
      );
      inSetup = false;
    }

    function start() {
      if (names.length < min || names.length > max) return;
      const cleaned = names.map((n, i) => (n || '').trim() || `Player ${i + 1}`);
      const lower = cleaned.map(n => n.toLowerCase());
      const dup = lower.find((n, i) => lower.indexOf(n) !== i);
      if (dup) { document.getElementById('setup-err').textContent = 'Same name twice.'; return; }
      saveNames(names.map(n => (n || '').trim()));
      HR._lastPlayers = cleaned;
      HR.clearUndo();
      // Recently played (shown at the top of the main page)
      try {
        const id = location.pathname.split('/').pop().replace('.html', '');
        const recent = (JSON.parse(localStorage.getItem('aj.recent')) || []).filter(r => r.id !== id);
        recent.unshift({ id, name: cfg.game });
        localStorage.setItem('aj.recent', JSON.stringify(recent.slice(0, 3)));
      } catch { /* private mode */ }
      HR._lastOpts = Object.assign({}, opts);
      cfg.onStart(cleaned.map((name, id) => ({ id, name })), Object.assign({}, opts));
    }

    draw();
  };

  // Restart with the same players and options (used by end screens).
  HR.replay = function () {
    const cfg = HR._lastSetup;
    if (!cfg || !HR._lastPlayers) return location.reload();
    HR.clearUndo();
    cfg.onStart(HR._lastPlayers.map((name, id) => ({ id, name })), Object.assign({}, HR._lastOpts));
  };

  /* ---------- end screen ---------- */

  /* HR.end({ title: 'Sofie wins', sub: '…', rows: [['Sofie', '12 sips'], …] })
   * Shows a summary with "Play again" (same players) and "New players". */
  HR.end = function ({ title, sub, rows }) {
    fx('win');
    setTimeout(() => window.AJ && AJ.confetti && AJ.confetti(), 150);
    HR.render(
      HR.el('p', { class: 'kicker' }, 'Game over'),
      HR.title(title, sub),
      rows && rows.length ? HR.el('table', { class: 'scores' }, HR.el('tbody', null,
        rows.map(([a, b]) => HR.el('tr', null, HR.el('td', null, a), HR.el('td', null, b))))) : null,
      HR.el('div', { class: 'btn-row' },
        HR.btn('Play again', HR.replay),
        HR.btn('New players', () => HR.setup(HR._lastSetup), 'ghost')),
    );
  };

  /* ---------- small pieces ---------- */

  // Row of player chips; `active` is the current player's id. extra(p) adds text after a name.
  HR.turnBar = (players, active, extra) => HR.el('div', { class: 'turnbar' }, players.map(p =>
    HR.el('span', { class: `chip${p.id === active ? ' on' : ''}${p.out ? ' out' : ''}`, style: { '--pc': HR.color(p.id) } },
      HR.el('i', { class: 'dot', 'aria-hidden': 'true' }), p.name, extra ? HR.el('small', null, extra(p)) : null)));

  // Tiny confirm dialog. Resolves true/false.
  HR.confirm = (text, yes = 'Yes', no = 'Cancel') => new Promise(resolve => {
    if (document.querySelector('.dialog')) return resolve(false);
    const wrap = HR.el('div', { class: 'dialog' }, HR.el('div', { class: 'dialog-box' },
      HR.el('p', null, text),
      HR.el('div', { class: 'btn-row' },
        HR.btn(yes, () => { wrap.remove(); resolve(true); }),
        HR.btn(no, () => { wrap.remove(); resolve(false); }, 'ghost'))));
    document.body.append(wrap);
  });

  HR.sleep = ms => new Promise(r => setTimeout(r, ms));

  // Header "Restart" link asks first.
  document.addEventListener('click', async e => {
    const a = e.target.closest('[data-restart]');
    if (!a) return;
    e.preventDefault();
    if (await HR.confirm('Restart the game? Progress is lost.', 'Restart')) location.reload();
  });

  window.HR = HR;
})();
