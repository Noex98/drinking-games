/* Ride the Bus: three phases on one phone.
 * 1. Four (or five) questions per player.  2. The pyramid.  3. The bus.
 * House rules used here:
 * - Ace is high (14).
 * - Higher/lower: the same rank as card 1 counts as wrong.
 * - Inside/outside: matching card 1 or card 2 counts as wrong.
 * - Odd/even: J = 11, Q = 12, K = 13, A = 14.
 * - Pyramid: every matching card in a hand is removed and is worth the row value in sips to hand out.
 * - Bus: everyone tied for most cards rides, one after another.
 *   Wrong on card N = drink N sips and start over. Face-card rule: a J, Q or K sends you back too.
 */
(function () {
  'use strict';
  const { el, btn } = HR;

  /* ---------- state ---------- */

  const S = {
    players: [],   // { id, name, hand: [card], drank, gave }
    opts: {},
    deck: [],      // phase 1 + 2 draw pile
    p1: null,      // { pi, qi, last }
    pyr: null,     // { cards: [{ card, row }], next, last }
    bus: null,     // { riders, ri, row, pos, pile, discard, attempts, last, results }
  };
  HR.track(() => S);

  /* ---------- phase 1 questions ---------- */

  const isFace = c => c.rank >= 11 && c.rank <= 13;
  const MERCY_AFTER = 10; // attempts before "Let them off the bus" shows up

  const QUESTIONS = [
    {
      title: 'Red or black?',
      choices: [['red', 'Red'], ['black', 'Black']],
      note: () => '',
      judge: (hand, c, g) => (g === 'red') === c.red,
    },
    {
      title: 'Higher or lower?',
      choices: [['higher', 'Higher'], ['lower', 'Lower']],
      note: hand => `Than ${HR.rankLabel(hand[0].rank)}`,
      judge: (hand, c, g) => g === 'higher' ? c.rank > hand[0].rank : c.rank < hand[0].rank,
    },
    {
      title: 'Inside or outside?',
      choices: [['inside', 'Inside'], ['outside', 'Outside']],
      note: hand => {
        const [lo, hi] = span(hand);
        return `${HR.rankLabel(lo)} – ${HR.rankLabel(hi)}`;
      },
      judge: (hand, c, g) => {
        const [lo, hi] = span(hand);
        return g === 'inside' ? c.rank > lo && c.rank < hi : c.rank < lo || c.rank > hi;
      },
    },
    {
      title: 'Which suit?',
      choices: ['♠', '♥', '♦', '♣'].map(s => [s, HR.suitGlyph(s)]),
      note: () => '',
      judge: (hand, c, g) => c.suit === g,
    },
    {
      title: 'Odd or even?',
      choices: [['odd', 'Odd'], ['even', 'Even']],
      note: () => 'J 11 · Q 12 · K 13 · A 14',
      judge: (hand, c, g) => (c.rank % 2 === 1) === (g === 'odd'),
    },
  ];

  function span(hand) {
    const a = hand[0].rank, b = hand[1].rank;
    return [Math.min(a, b), Math.max(a, b)];
  }

  const questionCount = () => S.opts.fifth ? 5 : 4;

  /* ---------- small view helpers ---------- */

  const phaseKicker = (n, name) => el('p', { class: 'kicker' }, name);

  const scoreBar = active => HR.turnBar(S.players, active, p => HR.sips(p.drank));

  const markCard = (e, cls) => { e.classList.add(cls); return e; };

  function handRow(cards, opts = {}) {
    const slots = cards.map(c => HR.cardEl(c, { size: 'sm' }));
    for (let i = cards.length; i < (opts.slots || 0); i++) slots.push(HR.cardEl(null, { faceDown: true, size: 'sm' }));
    return el('div', { class: 'cards-row hand' }, slots);
  }

  /* ---------- start ---------- */

  function start(players, opts) {
    S.opts = opts;
    S.players = players.map(p => ({ id: p.id, name: p.name, hand: [], drank: 0, gave: 0 }));
    S.deck = HR.newDeck();
    S.pyr = null;
    S.bus = null;
    beginPlayer(0);
  }

  /* ---------- phase 1 ---------- */

  async function beginPlayer(pi) {
    await HR.handoff(S.players[pi].name);
    S.p1 = { pi, qi: 0, last: null };
    drawQuestion();
  }

  function drawQuestion() {
    const { pi, qi, last } = S.p1;
    const p = S.players[pi];
    const total = questionCount();
    const q = QUESTIONS[qi];

    const head = [
      phaseKicker(1, `${qi + 1}/${total}`),
      scoreBar(p.id),
      el('h1', { class: 'title' }, p.name),
    ];

    if (!last) {
      HR.render(head,
        handRow(p.hand, { slots: total }),
        el('p', { class: 'prompt' }, q.title),
        q.note(p.hand) ? el('p', { class: 'muted' }, q.note(p.hand)) : null,
        el('div', { class: `choice-row${q.choices.length === 4 ? ' suits' : ''}` },
          q.choices.map(([val, label]) => btn(label, () => guess(val), 'ghost', { class: `btn ghost${val === 'red' ? ' rtb-red' : ''}` }))),
      );
      return;
    }

    const isLast = qi === total - 1;
    const nextLabel = !isLast ? 'Next'
      : pi < S.players.length - 1 ? `Next: ${S.players[pi + 1].name}` : 'Pyramid';
    HR.render(head,
      handRow(p.hand, { slots: total }),
      el('div', { class: 'stage rtb-stage' }, markCard(HR.cardEl(last.card, { size: 'md', flip: true }), last.ok ? 'hit' : 'miss')),
      el('div', { class: `result ${last.ok ? 'win' : 'lose'} fade-in` },
        el('p', { class: 'big' }, last.ok ? 'Right' : `Drink ${qi + 1}`)),
      btn(nextLabel, advance),
    );
  }

  function guess(val) {
    const { pi, qi } = S.p1;
    const p = S.players[pi];
    const q = QUESTIONS[qi];
    const card = S.deck.pop();
    const ok = q.judge(p.hand, card, val);
    p.hand.push(card);
    if (!ok) p.drank += qi + 1;
    S.p1.last = { card, ok, label: HR.suitName(val) || val };
    drawQuestion();
  }

  function advance() {
    const { pi, qi } = S.p1;
    if (qi < questionCount() - 1) {
      S.p1.qi++; S.p1.last = null; drawQuestion();
    } else if (pi < S.players.length - 1) {
      beginPlayer(pi + 1);
    } else {
      startPyramid();
    }
  }

  /* ---------- phase 2: pyramid ---------- */

  function startPyramid() {
    const cards = [];
    [4, 3, 2, 1].forEach((count, i) => {
      for (let k = 0; k < count; k++) cards.push({ card: S.deck.pop(), row: i + 1 });
    });
    S.pyr = { cards, next: 0, last: null };
    drawPyramid();
  }

  function flipPyramid() {
    const slot = S.pyr.cards[S.pyr.next];
    const matches = [];
    for (const p of S.players) {
      const hits = p.hand.filter(c => c.rank === slot.card.rank);
      if (!hits.length) continue;
      p.hand = p.hand.filter(c => c.rank !== slot.card.rank);
      const sips = hits.length * slot.row;
      p.gave += sips;
      matches.push({ p, hits, sips });
    }
    S.pyr.last = { slot, matches };
    S.pyr.next++;
    drawPyramid();
  }

  function drawPyramid() {
    const { cards, next, last } = S.pyr;
    const done = next >= cards.length;
    const nextRow = done ? null : cards[next].row;

    // Draw top row (row 4) first.
    const rows = [4, 3, 2, 1].map(r => el('div', { class: 'pyr-row' },
      el('span', { class: 'pyr-val' }, HR.sips(r)),
      el('div', { class: 'pyr-cards' }, cards.map((s, i) => [s, i]).filter(([s]) => s.row === r).map(([s, i]) => {
        if (i >= next) return HR.cardEl(null, { faceDown: true, size: 'sm' });
        const e = HR.cardEl(s.card, { size: 'sm', flip: i === next - 1 });
        e.classList.add(i === next - 1 ? 'hit' : 'dim');
        return e;
      }))));

    let result;
    if (!last) {
      result = null;
    } else if (!last.matches.length) {
      result = el('div', { class: 'result fade-in' },
        el('p', { class: 'big' }, `${HR.rankName(last.slot.card.rank)}: nobody`));
    } else {
      result = el('div', { class: 'result win fade-in' },
        el('p', { class: 'big' }, HR.rankName(last.slot.card.rank)),
        last.matches.map(m => el('div', { class: 'pyr-match' },
          el('div', { class: 'pyr-match-cards' }, m.hits.map(c => HR.cardEl(c, { size: 'sm' }))),
          el('p', { class: 'rtb-line' }, el('b', null, m.p.name), ` gives ${m.sips}`))));
    }

    HR.render(
      HR.title('Pyramid'),
      el('div', { class: 'pyr' }, rows),
      result,
      done ? btn('The bus', busIntro) : btn(`Flip · ${nextRow}`, flipPyramid),
      handsList(),
    );
  }

  function handsList() {
    return el('div', { class: 'hands' },
      el('h3', { class: 'label' }, 'Hands'),
      S.players.map(p => el('div', { class: 'hand-line' },
        el('div', { class: 'hand-name' }, el('span', null, p.name), el('span', { class: 'muted' }, HR.plural(p.hand.length, 'card'))),
        p.hand.length ? el('div', { class: 'hand-cards' }, p.hand.map(c => HR.cardEl(c, { size: 'sm' })))
          : null)));
  }

  /* ---------- phase 3: the bus ---------- */

  function busIntro() {
    const most = Math.max(...S.players.map(p => p.hand.length));
    const riders = S.players.filter(p => p.hand.length === most);
    S.bus = { riders, ri: 0, results: [] };
    HR.render(
      phaseKicker(3, 'The bus'),
      HR.title(`${HR.list(riders.map(r => r.name))} ${riders.length === 1 ? 'rides' : 'ride'}`),
      el('table', { class: 'scores' }, el('tbody', null, S.players.slice().sort((a, b) => b.hand.length - a.hand.length)
        .map(p => el('tr', null, el('td', null, p.name), el('td', null, HR.plural(p.hand.length, 'card')))))),
      btn('Go', () => startRider(0)),
    );
  }

  async function startRider(ri) {
    const rider = S.bus.riders[ri];
    await HR.handoff(rider.name);
    Object.assign(S.bus, { ri, pile: HR.newDeck(), discard: [], row: [], pos: 0, attempts: 1, last: null });
    for (let i = 0; i < S.opts.busLength; i++) S.bus.row.push(busDraw());
    drawBus();
  }

  // Draw from the bus pile; reshuffle used cards when it runs out.
  function busDraw() {
    const b = S.bus;
    if (!b.pile.length) { b.pile = HR.shuffle(b.discard); b.discard = []; }
    return b.pile.pop();
  }

  function busGuess(color) {
    const b = S.bus;
    const card = b.row[b.pos];
    const right = card.red === (color === 'red');
    const face = S.opts.faceRestart && isFace(card);
    const n = b.pos + 1;
    if (right && !face) {
      b.pos++;
      b.last = { ok: true, card, n };
      if (b.pos >= b.row.length) return offTheBus();
    } else {
      S.bus.riders[b.ri].drank += n;
      b.last = { ok: false, card, n, face: right && face, faceWrong: !right && face };
    }
    drawBus();
  }

  function restartBus() {
    const b = S.bus;
    // The flipped cards (including the one that failed) are used; deal fresh ones in their place.
    for (let i = 0; i <= b.pos; i++) b.discard.push(b.row[i]);
    for (let i = 0; i <= b.pos; i++) b.row[i] = busDraw();
    b.pos = 0;
    b.attempts++;
    b.last = null;
    drawBus();
  }

  function busRow(failed) {
    const b = S.bus;
    const len = b.row.length;
    const cols = len <= 5 ? len : Math.ceil(len / 2);
    const upTo = failed ? b.pos + 1 : b.pos;
    return el('div', { class: 'bus-row', style: { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } },
      b.row.map((c, i) => {
        const wrap = el('div', { class: 'bus-slot' });
        let e;
        if (i < upTo) {
          e = HR.cardEl(c, { size: 'sm', flip: i === upTo - 1 && !!b.last });
          if (failed && i === b.pos) e.classList.add('miss');
          else if (i === upTo - 1 && b.last) e.classList.add('hit');
        } else {
          e = HR.cardEl(null, { faceDown: true, size: 'sm' });
          if (i === b.pos && !failed) e.classList.add('next');
        }
        wrap.append(e, el('span', { class: 'bus-num' }, String(i + 1)));
        return wrap;
      }));
  }

  function drawBus() {
    const b = S.bus;
    const rider = b.riders[b.ri];
    const failed = b.last && !b.last.ok;
    const head = [
      phaseKicker(3, 'The bus'),
      scoreBar(rider.id),
      el('h1', { class: 'title' }, rider.name),
      el('p', { class: 'sub' }, `Try ${b.attempts}`),
    ];

    if (failed) {
      const l = b.last;
      HR.render(head, busRow(true),
        el('div', { class: 'result lose fade-in' },
          el('p', { class: 'big' }, `Drink ${l.n}`),
          l.face ? el('p', { class: 'rtb-line' }, 'Face card') : null),
        btn('Start over', restartBus),
        b.attempts >= MERCY_AFTER ? btn('Let off', letOff, 'ghost') : null);
      return;
    }

    HR.render(head, busRow(false),
      el('p', { class: 'rtb-status good fade-in' }, b.last ? 'Right' : ''),
      el('p', { class: 'prompt' }, 'Red or black?'),
      el('div', { class: 'choice-row' },
        btn('Red', () => busGuess('red'), 'ghost', { class: 'btn ghost rtb-red' }),
        btn('Black', () => busGuess('black'), 'ghost')),
    );
  }

  // A pure red/black bus can take dozens of attempts. After a while the table may let the rider off.
  async function letOff() {
    if (await HR.confirm(`Let ${S.bus.riders[S.bus.ri].name} off?`, 'Let off')) {
      offTheBus(true);
    }
  }

  function offTheBus(mercy) {
    const b = S.bus;
    const rider = b.riders[b.ri];
    b.results.push({ p: rider, attempts: b.attempts, mercy: !!mercy });
    const more = b.ri < b.riders.length - 1;
    HR.render(
      phaseKicker(3, 'The bus'),
      el('h1', { class: 'title huge' }, 'Off the bus'),
      el('p', { class: 'sub' }, `${rider.name} · ${HR.plural(b.attempts, 'try', 'tries')}`),
      mercy ? null : busRow(false),
      more ? btn(`Next: ${b.riders[b.ri + 1].name}`, () => startRider(b.ri + 1)) : btn('Results', finish),
    );
  }

  /* ---------- end ---------- */

  function finish() {
    const res = S.bus.results;
    const ranked = S.players.slice().sort((a, b) => b.drank - a.drank);
    const rows = ranked.map(p => [p.name, `drank ${p.drank} · gave ${p.gave}`]);
    res.forEach(r => rows.push([`Bus: ${r.p.name}`, HR.plural(r.attempts, 'try', 'tries') + (r.mercy ? ', let off' : '')]));
    HR.end({
      title: `${HR.list(res.map(r => r.p.name))} ${res.length === 1 ? 'is' : 'are'} off the bus`,
      rows,
    });
  }

  /* ---------- setup ---------- */

  HR.setup({
    game: 'Ride the Bus',
    min: 2, max: 8,
    options: [
      { id: 'busLength', label: 'Bus length', type: 'choice', choices: [[5, '5'], [7, '7'], [10, '10']], default: 5 },
      { id: 'fifth', label: 'Odd or even', type: 'toggle', default: false },
      { id: 'faceRestart', label: 'Face card resets', type: 'toggle', default: false },
    ],
    onStart: start,
  });
})();
