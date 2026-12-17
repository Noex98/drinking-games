/* Party mode: one stream of mixed cards for the whole group.
 * Uses HR (shared.js), HR_PROMPTS / HR_DECKS (prompts.js) and AJ_PARTY (party-cards.js).
 * Card types: dare, group, nhie, mlt, minigame, duel, virus (lasting rule) and "rule over" cards.
 */
(function () {
  'use strict';
  const { el, btn } = HR;
  const C = window.AJ_PARTY;

  // How often each type comes up (relative weights).
  const WEIGHTS = { dare: 30, group: 16, nhie: 12, mlt: 12, minigame: 12, duel: 8, virus: 10 };
  const KIND = {
    dare: { label: 'Dare', color: '#ff4fb8' },
    group: { label: 'Everyone', color: '#ffe14d' },
    nhie: { label: 'Confess', color: '#4dff9a' },
    mlt: { label: 'Vote', color: '#3fe6ff' },
    minigame: { label: 'Mini-game', color: '#a873ff' },
    duel: { label: 'Duel', color: '#ff5a5a' },
    virus: { label: 'New rule', color: '#ff9a3c' },
    cure: { label: 'Rule over', color: '#a6a1b0' },
  };
  const MAX_RULES = 2;

  let S = null;
  HR.track(() => S);

  HR.setup({
    game: 'Party mode',
    intro: 'Dares, votes, rules and mini-games, all mixed. Pass the phone or read out loud.',
    min: 2, max: 20,
    options: [
      { id: 'length', label: 'Length', type: 'choice', default: 60,
        choices: [[30, 'Short'], [60, 'Standard'], [100, 'Long']] },
      ...HR_DECKS.options(['dare', 'group', 'nhie', 'mlt']),
    ],
    onStart: start,
  });

  /* ---------- building the pile ---------- */

  function pools(decks) {
    // 'mine' = your own cards. If a type ends up empty (say only "My cards" is on), use the Mild deck for it.
    const take = (src, type) => {
      let cards = decks.flatMap(d => d === 'mine' ? HR.packCards(type) : (src[d] || []));
      if (!cards.length) cards = src.mild.slice();
      return HR.shuffle(cards);
    };
    const prompts = type => { const p = HR_DECKS.pile(type, decks); return (p.length ? p : HR_DECKS.pile(type, ['mild'])).map(c => c.text); };
    return {
      dare: take(C.dares, 'dare'),
      group: take(C.group, 'group'),
      virus: take(C.viruses, 'virus'),
      nhie: prompts('nhie'),
      mlt: prompts('mlt'),
      minigame: HR.shuffle(C.minigames),
      duel: HR.shuffle(C.duels),
    };
  }

  function drawFrom(type) {
    if (!S.pools[type].length) S.pools[type] = pools(S.decks)[type]; // ran out: reshuffle that type
    return S.pools[type].pop();
  }

  function pickType() {
    const w = Object.assign({}, WEIGHTS);
    if (S.players.length < 2) w.duel = 0;
    if (S.rules.length >= MAX_RULES || S.n - S.lastVirus < 4 || S.left < 6) w.virus = 0;
    if (S.lastType) w[S.lastType] = Math.round(w[S.lastType] / 3); // avoid long runs of one type
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    let r = HR.randInt(total);
    for (const [t, v] of Object.entries(w)) { if ((r -= v) < 0) return t; }
    return 'dare';
  }

  // Players take turns in shuffled rounds, so everyone gets the same number of turns.
  function nextPlayer() {
    if (!S.order.length) S.order = HR.shuffle(S.players.map(p => p.id));
    return S.players[S.order.pop()];
  }
  const others = (...not) => HR.shuffle(S.players.filter(p => !not.includes(p)));

  /* ---------- game ---------- */

  function start(players, opts) {
    const decks = HR_DECKS.requireOne(opts);
    if (!decks) return;
    S = {
      decks,
      pools: pools(decks),
      players: players.map(p => ({ id: p.id, name: p.name, done: 0, chicken: 0, duelsWon: 0, duelsLost: 0 })),
      order: [],
      total: +opts.length,
      n: 0,             // cards shown
      left: +opts.length,
      rules: [],        // active lasting rules { text, end, until }
      lastVirus: -99,
      lastType: null,
      card: null,
    };
    next();
  }

  function next() {
    // A lasting rule ran out: say so first (doesn't count as a card).
    const over = S.rules.find(r => r.until <= S.n);
    if (over) {
      S.rules = S.rules.filter(r => r !== over);
      return show({ type: 'cure', text: over.end, names: over.names });
    }
    if (S.left <= 0) return finish();

    const type = pickType();
    const a = nextPlayer();
    const [b, c] = others(a);
    const names = { a: a.name, b: b ? b.name : a.name, c: c ? c.name : (b ? b.name : a.name) };
    const card = { type, a, b, names };

    if (type === 'nhie') card.text = `Never have I ever ${drawFrom('nhie')}. Everyone who has, drinks.`;
    else if (type === 'mlt') card.text = `Who is most likely to ${drawFrom('mlt')}? On three, everyone points. Most votes drinks 2.`;
    else if (type === 'virus') {
      const v = drawFrom('virus');
      card.text = v.start;
      S.rules.push({ text: fill(v.start.split('. ')[0].replace(/\.$/, '') + '.', names), end: v.end, names, until: S.n + 4 + HR.randInt(5) });
      S.lastVirus = S.n;
      card.sound = 'ding';
    } else card.text = drawFrom(type);

    S.n++; S.left--; S.lastType = type;
    show(card);
  }

  const fill = (text, names) => text.replace(/\{([abc])\}/g, (m, k) => names[k]);

  // Text with player names highlighted.
  function rich(text, names) {
    return text.split(/(\{[abc]\})/).map(part => {
      const m = /^\{([abc])\}$/.exec(part);
      return m ? el('b', { class: 'pm-name', style: { '--pc': HR.colorOf(names[m[1]]) || 'var(--k)' } }, names[m[1]]) : part;
    });
  }

  const cheer = () => { window.AJ && AJ.confetti(60); window.AJ && AJ.sfx('win'); };

  function show(card) {
    S.card = card;
    if (window.AJ) AJ.sfx(card.sound || (card.type === 'cure' ? 'ding' : 'flip'));
    const k = KIND[card.type];
    const actions = [];
    if (card.type === 'dare') {
      actions.push(btn('Done', () => { card.a.done++; next(); }));
      actions.push(btn('Drank instead', () => { card.a.chicken++; next(); }, 'ghost'));
    } else if (card.type === 'duel' && card.b) {
      actions.push(el('p', { class: 'pm-ask' }, 'Who lost? Loser drinks 2.'));
      actions.push(el('div', { class: 'btn-row' },
        btn(card.a.name, () => { card.a.duelsLost++; card.b.duelsWon++; cheer(); next(); }, 'ghost'),
        btn(card.b.name, () => { card.b.duelsLost++; card.a.duelsWon++; cheer(); next(); }, 'ghost')));
    } else {
      actions.push(btn(card.type === 'cure' ? 'Got it' : 'Next', next));
    }

    HR.render(
      el('div', { class: 'pm-top' },
        el('span', { class: 'pm-count' }, `${Math.min(S.n, S.total)} / ${S.total}`),
        el('button', { type: 'button', class: 'pm-end', onclick: askEnd }, 'End game')),
      S.rules.length ? el('div', { class: 'pm-rules', 'aria-label': 'Rules in play' },
        el('span', { class: 'pm-rules-h' }, 'In play'),
        S.rules.map(r => el('span', { class: 'pm-rule' }, r.text))) : null,
      el('article', { class: `pm-card fade-in pm-${card.type}`, style: { '--k': k.color } },
        el('p', { class: 'pm-kind' }, k.label),
        el('h2', { class: 'pm-text' }, rich(card.text, card.names))),
      el('div', { class: 'pm-actions' }, actions),
    );
  }

  async function askEnd() {
    if (await HR.confirm('End the party now?', 'End')) finish();
  }

  function finish() {
    const P = S.players;
    const top = (key) => {
      const max = Math.max(...P.map(p => p[key]));
      return max > 0 ? HR.list(P.filter(p => p[key] === max).map(p => p.name)) : null;
    };
    const lines = [
      top('done') && `Dare champion: ${top('done')}`,
      top('chicken') && `Biggest chicken: ${top('chicken')}`,
      top('duelsWon') && `Duel king: ${top('duelsWon')}`,
    ].filter(Boolean);
    HR.end({
      title: "Party's over",
      sub: lines.length ? lines.join(' · ') : `${S.n} cards played.`,
      rows: P.slice().sort((x, y) => y.done - x.done).map(p => [p.name,
        `${HR.plural(p.done, 'dare')} done · ${p.chicken} skipped · ${p.duelsWon}–${p.duelsLost} duels`]),
    });
  }
})();
