/* Pyramid: House Rules.
 *
 * Rules as played here:
 * - Everyone gets four cards, looks at them once in private, then they stay hidden.
 * - A face-down pyramid (rows 5,4,3,2,1 or 4,3,2,1) is turned one card at a time from the bottom.
 *   Bottom row is worth 1 drink, the next 2, and so on.
 * - After each card anyone may claim a match and give the row's drinks to someone.
 *   The target accepts (drinks N) or calls the bluff.
 *   Bluff called: if the claimer holds the rank, the target drinks 2N and the claimer swaps that
 *   card for a fresh one (memorized in private). If not, the claimer drinks 2N.
 * - One card backs one claim per pyramid card. Claiming twice on the same card needs two matching cards.
 *   A card you just got as a replacement can't back another claim on the same pyramid card.
 * - Optional memory test at the end: name your four ranks (any order), drink one per wrong card.
 */
(function () {
  'use strict';

  /* ---------- pure logic (also tested in node) ---------- */

  // Row sizes from the bottom up, e.g. 5 -> [5,4,3,2,1].
  function rowSizes(rows) {
    const out = [];
    for (let n = rows; n >= 1; n--) out.push(n);
    return out;
  }

  const pyramidSize = rows => rows * (rows + 1) / 2;

  // Drinks for the i-th flipped card (0 = first card, bottom-left). Bottom row = 1.
  function rowValue(i, rows) {
    const sizes = rowSizes(rows);
    let seen = 0;
    for (let r = 0; r < sizes.length; r++) {
      seen += sizes[r];
      if (i < seen) return r + 1;
    }
    throw new Error('Card index outside the pyramid');
  }

  // Index of a card in `hand` with this rank that hasn't backed a claim yet (usedIds: Set), or -1.
  function findMatch(hand, rank, usedIds) {
    return hand.findIndex(c => c.rank === rank && !usedIds.has(c.id));
  }

  // How many of the guessed ranks are wrong. Order doesn't matter; duplicates count once each.
  function memoryWrong(guesses, hand) {
    const left = hand.map(c => c.rank);
    let right = 0;
    for (const g of guesses) {
      const i = left.indexOf(g);
      if (i >= 0) { left.splice(i, 1); right++; }
    }
    return hand.length - right;
  }

  // Decks needed so everyone gets four cards, the pyramid fits, and a few spare cards remain for swaps.
  const SPARE = 8;
  const decksNeeded = (players, rows) => Math.ceil((players * 4 + pyramidSize(rows) + SPARE) / 52);

  const logic = { rowSizes, pyramidSize, rowValue, findMatch, memoryWrong, decksNeeded };
  if (typeof module === 'object' && module.exports) { module.exports = logic; return; }

  /* ---------- game ---------- */

  let S; // game state
  HR.track(() => S);
  let deckCount = 0;

  function freshDeck() {
    const offset = 52 * deckCount++;
    return HR.newDeck().map(c => Object.assign({}, c, { id: c.id + offset }));
  }

  function draw() {
    if (!S.deck.length) S.deck = freshDeck();
    return S.deck.pop();
  }

  function newGame(players, opts) {
    deckCount = 0;
    const rows = opts.rows;
    let deck = [];
    for (let i = decksNeeded(players.length, rows); i > 0; i--) deck = deck.concat(freshDeck());
    deck = HR.shuffle(deck);
    S = {
      rows,
      memory: !!opts.memory,
      deck,
      players: players.map(p => ({ id: p.id, name: p.name, sips: 0, hand: [] })),
      pyramid: [],
      flip: -1,          // index of the face-up current card
      used: new Set(),   // hand card ids that already backed a claim on the current card
      log: [],
    };
    for (let k = 0; k < 4; k++) for (const p of S.players) p.hand.push(S.deck.pop());
    for (let i = 0; i < pyramidSize(rows); i++) S.pyramid.push(S.deck.pop());
    memorizeAll();
  }

  /* ----- private viewing ----- */

  function handRow(cards, opts = {}) {
    return HR.el('div', { class: 'pyr-hand' }, cards.map((c, i) => {
      const hidden = opts.only != null && i !== opts.only;
      const el = HR.cardEl(c, { size: 'md', faceDown: hidden, flip: opts.only === i });
      if (opts.only === i) el.classList.add('hit');
      return el;
    }));
  }

  function waitTap(nodes, label) {
    return new Promise(resolve => HR.render(nodes, HR.btn(label, resolve)));
  }

  async function memorizeAll() {
    for (const p of S.players) {
      await HR.handoff(p.name);
      await waitTap([
        HR.el('p', { class: 'kicker' }, p.name),
        HR.title('Memorize'),
        handRow(p.hand),
      ], 'Hide');
    }
    await waitTap([
      HR.el('div', { class: 'handoff' },
        HR.el('h1', { class: 'title huge' }, 'Phone in the middle')),
    ], 'Flip');
    nextCard();
  }

  /* ----- board ----- */

  function turnBar() {
    return HR.turnBar(S.players, -1, p => String(p.sips));
  }

  function pyramidEl() {
    const sizes = rowSizes(S.rows);
    const starts = [];
    sizes.reduce((acc, n) => (starts.push(acc), acc + n), 0);
    const curRow = S.flip >= 0 ? rowValue(S.flip, S.rows) - 1 : -1;
    const rowsEl = [];
    for (let r = sizes.length - 1; r >= 0; r--) { // top row first on screen
      const cards = [];
      for (let k = 0; k < sizes[r]; k++) {
        const i = starts[r] + k;
        const card = S.pyramid[i];
        const up = i <= S.flip;
        const el = HR.cardEl(card, { size: 'sm', faceDown: !up, flip: i === S.flip });
        if (up && i !== S.flip) el.classList.add('dim');
        if (i === S.flip) el.classList.add('hit');
        cards.push(el);
      }
      rowsEl.push(HR.el('div', { class: 'pyr-row' },
        HR.el('span', { class: `val${r === curRow ? ' on' : ''}` }, `×${r + 1}`),
        cards,
        HR.el('span', { class: 'pad' })));
    }
    return HR.el('div', { class: 'pyr' }, rowsEl);
  }

  function nextCard() {
    S.flip++;
    S.used = new Set();
    showBoard();
  }

  const current = () => S.pyramid[S.flip];
  const value = () => rowValue(S.flip, S.rows);
  const isLast = () => S.flip === S.pyramid.length - 1;

  function showBoard() {
    const card = current();
    const n = value();
    let nextLabel = 'Next card';
    let nextFn = nextCard;
    if (isLast()) {
      nextLabel = S.memory ? 'Memory test' : 'Finish';
      nextFn = S.memory ? memoryTest : finish;
    }
    HR.render(
      turnBar(),
      HR.el('p', { class: 'kicker' }, `${S.flip + 1}/${S.pyramid.length}`),
      pyramidEl(),
      HR.el('div', { class: 'pyr-now' },
        HR.el('div', null,
          HR.el('div', { class: 'big' }, HR.rankName(card.rank)),
          HR.el('div', { class: 'muted' }, `Give ${n}`))),
      HR.el('h3', { class: 'label' }, 'Claim'),
      HR.el('div', { class: 'pyr-pick' }, S.players.map(p => HR.btn(p.name, () => pickTarget(p), 'ghost'))),
      HR.btn(nextLabel, nextFn),
    );
  }

  function pickTarget(claimer) {
    const n = value();
    const rank = HR.rankName(current().rank);
    HR.render(
      turnBar(),
      HR.el('p', { class: 'kicker' }, `${claimer.name} · ${rank} · ${n}`),
      HR.title('Who drinks?'),
      HR.el('div', { class: 'pyr-pick' }, S.players.filter(p => p !== claimer).map(p =>
        HR.btn(p.name, () => respond(claimer, p)))),
      HR.btn('Back', showBoard, 'ghost'),
    );
  }

  function respond(claimer, target) {
    const n = value();
    const rank = HR.rankName(current().rank);
    HR.render(
      turnBar(),
      HR.el('p', { class: 'kicker' }, `${claimer.name} → ${target.name}`),
      HR.title(rank),
      HR.el('div', { class: 'choice-row' },
        HR.btn(`Drink ${n}`, () => accept(claimer, target)),
        HR.btn(`Bluff (${2 * n})`, () => callBluff(claimer, target), 'danger')),
      HR.btn('Back', () => pickTarget(claimer), 'ghost'),
    );
  }

  function accept(claimer, target) {
    const n = value();
    target.sips += n;
    // A real match is spent silently, so the same card can't back a second claim on this pyramid card.
    const i = findMatch(claimer.hand, current().rank, S.used);
    if (i >= 0) S.used.add(claimer.hand[i].id);
    showBoard();
  }

  function callBluff(claimer, target) {
    const n = value();
    const rank = current().rank;
    const i = findMatch(claimer.hand, rank, S.used);

    if (i < 0) {
      claimer.sips += 2 * n;
      const spent = claimer.hand.some(c => c.rank === rank); // had it, but already used on this card
      HR.render(
        turnBar(),
        HR.title(spent ? 'Already used' : 'Lie'),
        HR.el('div', { class: 'result lose' }, HR.el('b', null, `${claimer.name}: drink ${2 * n}`)),
        HR.btn('Continue', showBoard),
      );
      return;
    }

    target.sips += 2 * n;
    const shown = claimer.hand[i];
    const fresh = draw();
    claimer.hand[i] = fresh;
    S.used.add(fresh.id); // a brand-new card can't back another claim on this pyramid card
    const cardEl = HR.cardEl(shown, { size: 'lg', flip: true });
    cardEl.classList.add('hit');
    HR.render(
      turnBar(),
      HR.title('True'),
      HR.el('div', { class: 'stage' }, cardEl),
      HR.el('div', { class: 'result win' }, HR.el('b', null, `${target.name}: drink ${2 * n}`)),
      HR.btn(`New card: ${claimer.name}`, () => rememorize(claimer, i)),
    );
  }

  async function rememorize(p, slot) {
    await HR.handoff(p.name);
    await waitTap([
      HR.el('p', { class: 'kicker' }, 'New card'),
      handRow(p.hand, { only: slot }),
    ], 'Hide');
    showBoard();
  }

  /* ----- memory test ----- */

  async function memoryTest() {
    for (const p of S.players) {
      await HR.handoff(p.name, 'Memory test');
      const guesses = await pickRanks(p);
      const wrong = memoryWrong(guesses, p.hand);
      p.sips += wrong;
      p.memWrong = wrong;
      await showMemoryResult(p, guesses, wrong);
    }
    finish();
  }

  function pickRanks(p) {
    return new Promise(resolve => {
      const picks = [null, null, null, null];
      const RANKS = [14, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
      function paint() {
        const done = picks.every(x => x != null);
        HR.render(
          HR.el('p', { class: 'kicker' }, p.name),
          HR.title('Your cards?'),
          picks.map((val, s) => HR.el('div', { class: 'slot' },
            HR.el('div', { class: 'slot-head' },
              HR.el('span', { class: 'muted' }, s + 1),
              HR.el('b', null, val == null ? '–' : HR.rankName(val))),
            HR.el('div', { class: 'ranks' }, RANKS.map(r => HR.el('button', {
              type: 'button', class: val === r ? 'on' : '', 'aria-label': `Card ${s + 1}: ${HR.rankName(r)}`,
              onclick: () => {
                picks[s] = r;
                const y = window.scrollY;
                paint();
                window.scrollTo(0, y); // HR.render scrolls to top; keep the player's place
              },
            }, HR.rankLabel(r)))))),
          HR.btn('Lock in', () => resolve(picks.slice()), 'primary', { disabled: !done }),
        );
      }
      paint();
    });
  }

  function showMemoryResult(p, guesses, wrong) {
    const left = p.hand.slice();
    const lines = guesses.map(g => {
      const i = left.findIndex(c => c.rank === g);
      const ok = i >= 0;
      if (ok) left.splice(i, 1);
      return HR.el('div', { class: 'mem-row' },
        HR.el('span', null, HR.rankName(g)),
        HR.el('span', { class: ok ? 'good' : 'bad' }, ok ? 'Right' : 'Wrong'));
    });
    const idx = S.players.indexOf(p);
    const nextP = S.players[idx + 1];
    return waitTap([
      HR.el('p', { class: 'kicker' }, p.name),
      HR.title(wrong === 0 ? 'Perfect' : `${wrong} wrong`),
      handRow(p.hand),
      lines,
      HR.el('div', { class: `result ${wrong ? 'lose' : 'win'}` },
        HR.el('b', null, wrong ? `Drink ${wrong}` : 'No drinks')),
    ], nextP ? `Next: ${nextP.name}` : 'Results');
  }

  /* ----- end ----- */

  function finish() {
    const ranked = S.players.slice().sort((a, b) => b.sips - a.sips);
    const most = ranked[0].sips;
    const drinkers = ranked.filter(p => p.sips === most).map(p => p.name);
    const handText = p => p.hand.map(c => c.label).join(' ');
    HR.end({
      title: most === 0 ? 'Nobody drank' : `${HR.list(drinkers)} drank most`,
      rows: ranked.map(p => [
        `${p.name} (${handText(p)})`,
        HR.sips(p.sips) + (p.memWrong != null ? ` · ${p.memWrong} wrong` : ''),
      ]),
    });
  }

  HR.setup({
    game: 'Pyramid',
    min: 3, max: 10,
    options: [
      { id: 'rows', label: 'Rows', type: 'choice', choices: [[5, '5'], [4, '4']], default: 5 },
      { id: 'memory', label: 'Memory test', type: 'toggle', default: true },
    ],
    onStart: newGame,
  });
})();
