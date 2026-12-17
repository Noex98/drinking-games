/* House Rules: Liar's Dice.
 * One phone, passed around. Each player sees only their own dice after a hand-off screen.
 *
 * Rule choices (also explained in-game):
 * - Five dice per player, re-rolled every round.
 * - A raise is more dice of any face, or the same number of a higher face.
 * - Ones wild: ones count toward every bid, and you cannot bid on ones.
 * - Liar called: if the table has at least the bid, the caller loses; otherwise the bidder loses.
 * - "Lose a die": the loser drops a die; at 0 dice you are out; last one with dice wins.
 * - "Drink": nobody is out; the loser drinks one sip per die the bid was off by (1 to 5),
 *   for a fixed number of rounds. Fewest sips wins.
 * - The loser starts the next round (or the next player still in, if the loser is out).
 */
(function () {
  'use strict';

  const DICE_PER_PLAYER = 5;

  /* ---------- pure logic (no DOM; tested in node) ---------- */

  const Logic = {
    // Lowest face you may bid on.
    minFace: wild => (wild ? 2 : 1),

    // Lowest legal quantity for a face, given the current bid (null = opening bid).
    minQty(face, prev) {
      if (!prev) return 1;
      return face > prev.face ? prev.qty : prev.qty + 1;
    },

    isLegalBid(bid, prev, wild, total) {
      if (!bid || !Number.isInteger(bid.qty) || !Number.isInteger(bid.face)) return false;
      if (bid.face < Logic.minFace(wild) || bid.face > 6) return false;
      if (bid.qty < 1 || bid.qty > total) return false;
      if (!prev) return true;
      return bid.qty > prev.qty || (bid.qty === prev.qty && bid.face > prev.face);
    },

    // Is there any legal raise left? If not, the next player must call liar.
    anyLegalRaise(prev, wild, total) {
      for (let f = Logic.minFace(wild); f <= 6; f++) if (Logic.minQty(f, prev) <= total) return true;
      return false;
    },

    // Does a single die count toward a bid on `face`?
    counts: (die, face, wild) => die === face || (wild && die === 1 && face !== 1),

    countMatches(allDice, face, wild) {
      return allDice.filter(d => Logic.counts(d, face, wild)).length;
    },

    // Who loses when liar is called on `bid`.
    resolveCall(bid, allDice, wild) {
      const count = Logic.countMatches(allDice, bid.face, wild);
      const bidTrue = count >= bid.qty;
      return { count, bidTrue, loser: bidTrue ? 'caller' : 'bidder' };
    },

    // Drink mode: one sip per die the bid was off by, at least one, at most five.
    sipsFor(bid, count) {
      return Math.min(5, Math.max(1, Math.abs(count - bid.qty)));
    },

    // Next player (after index `from`, wrapping) who still has dice.
    nextActive(players, from) {
      const n = players.length;
      for (let step = 1; step <= n; step++) {
        const p = players[(from + step) % n];
        if (p.dice > 0) return p.id;
      }
      return null;
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  if (typeof window === 'undefined' || typeof window.HR === 'undefined') return;

  /* ---------- UI ---------- */

  const HR = window.HR;
  const { el, btn } = HR;
  const FACE_WORD = { 1: 'ones', 2: 'twos', 3: 'threes', 4: 'fours', 5: 'fives', 6: 'sixes' };
  const FACE_ONE = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
  const bidText = b => `${b.qty} ${b.qty === 1 ? FACE_ONE[b.face] : FACE_WORD[b.face]}`;

  let S = null; // game state
  HR.track(() => S);

  function start(players, opts) {
    S = {
      wild: !!opts.wild,
      mode: opts.mode,              // 'die' | 'drink'
      rounds: opts.rounds,          // drink mode only
      players: players.map(p => ({ id: p.id, name: p.name, dice: DICE_PER_PLAYER, roll: [], sips: 0, out: false, outRound: 0 })),
      round: 0,
      starter: 0,
      turn: 0,
      bid: null,                    // { qty, face, by }
      history: [],                  // bids this round
      eliminated: [],               // ids, in order of going out
      seen: {},                     // id -> has seen their dice this round (for the roll animation)
    };
    newRound();
  }

  const active = () => S.players.filter(p => p.dice > 0);
  const totalDice = () => active().reduce((n, p) => n + p.dice, 0);
  const player = id => S.players[id];

  function newRound() {
    S.round++;
    for (const p of active()) {
      p.roll = Array.from({ length: p.dice }, HR.rollDie).sort((a, b) => a - b);
    }
    S.bid = null;
    S.history = [];
    S.seen = {};
    S.turn = S.starter;
    takeTurn();
  }

  function chipExtra(p) {
    if (S.mode === 'drink') return HR.sips(p.sips);
    return p.dice > 0 ? String(p.dice) : 'out';
  }

  function roundLabel() {
    return S.mode === 'drink' ? `Round ${S.round} of ${S.rounds}` : `Round ${S.round}`;
  }

  async function takeTurn() {
    const me = player(S.turn);
    await HR.handoff(me.name);
    drawTurn();
  }

  function drawTurn() {
    const me = player(S.turn);
    const total = totalDice();
    const prev = S.bid;
    const minF = Logic.minFace(S.wild);
    const canRaise = Logic.anyLegalRaise(prev, S.wild, total);

    // Draft bid: start at the lowest legal raise on the lowest face that allows one.
    let face = minF;
    if (prev) {
      face = prev.face;
      if (Logic.minQty(face, prev) > total) face = prev.face + 1;
    }
    face = Math.min(Math.max(face, minF), 6);
    let qty = Math.max(Logic.minQty(face, prev), 1);

    const firstLook = !S.seen[me.id];
    S.seen[me.id] = true;

    const qtyVal = el('span', { class: 'val' });
    const faceVal = el('span', { class: 'val face-val' });
    const qMinus = el('button', { type: 'button', 'aria-label': 'Fewer dice', onclick: () => { qty--; sync(); } }, '−');
    const qPlus = el('button', { type: 'button', 'aria-label': 'More dice', onclick: () => { qty++; sync(); } }, '+');
    const fMinus = el('button', { type: 'button', 'aria-label': 'Lower face', onclick: () => stepFace(-1) }, '−');
    const fPlus = el('button', { type: 'button', 'aria-label': 'Higher face', onclick: () => stepFace(1) }, '+');
    const bidBtn = btn('Bid', () => placeBid(qty, face));
    const preview = el('p', { class: 'bid-preview' });

    function faceOk(f) { return f >= minF && f <= 6 && Logic.minQty(f, prev) <= total; }
    function stepFace(dir) {
      let f = face + dir;
      while (f >= minF && f <= 6 && !faceOk(f)) f += dir;
      if (!faceOk(f)) return;
      face = f;
      qty = Math.max(qty, Logic.minQty(face, prev));
      sync();
    }
    function sync() {
      const lo = Logic.minQty(face, prev);
      qty = Math.min(Math.max(qty, lo), total);
      qtyVal.textContent = qty;
      faceVal.replaceChildren(HR.dieEl(face, { size: 'sm' }));
      qMinus.disabled = qty <= lo;
      qPlus.disabled = qty >= total;
      let f = face - 1; while (f >= minF && !faceOk(f)) f--;
      fMinus.disabled = f < minF;
      f = face + 1; while (f <= 6 && !faceOk(f)) f++;
      fPlus.disabled = f > 6;
      const legal = canRaise && Logic.isLegalBid({ qty, face }, prev, S.wild, total);
      bidBtn.disabled = !legal;
      bidBtn.textContent = legal ? `Bid ${bidText({ qty, face })}` : 'Max bid';
      preview.textContent = canRaise ? '' : 'Call liar';
    }

    HR.render(
      HR.turnBar(S.players.map(p => Object.assign({}, p, { out: p.dice === 0 })), me.id, chipExtra),
      el('p', { class: 'kicker' }, `${roundLabel()} · ${me.name}`),
      el('div', { class: 'bid-box' },
        el('div', null,
          el('span', { class: 'label' }, 'Bid'),
          prev
            ? el('div', { class: 'bid-now' }, el('span', { class: 'big' }, prev.qty, ' ×'), HR.dieEl(prev.face, { size: 'md' }))
            : el('div', { class: 'big muted' }, '–'),
          prev ? el('p', { class: 'muted small' }, player(prev.by).name) : null),
        el('div', { class: 'total' },
          el('span', { class: 'label' }, 'Dice'),
          el('div', { class: 'big' }, total))),
      el('h3', { class: 'label' }, 'Yours'),
      HR.holdReveal(() => el('div', { class: 'dice-row' }, me.roll.map(v => HR.dieEl(v, { roll: true, mark: prev && Logic.counts(v, prev.face, S.wild) }))),
        el('div', { class: 'dice-row' }, me.roll.map(() => HR.dieEl(1, { hidden: true })))),
      el('h3', { class: 'label' }, prev ? 'Raise' : 'Open'),
      el('div', { class: 'stepper' }, el('span', { class: 'muted' }, 'Qty'), el('div', { class: 'step-ctl' }, qMinus, qtyVal, qPlus)),
      el('div', { class: 'stepper' }, el('span', { class: 'muted' }, 'Face'), el('div', { class: 'step-ctl' }, fMinus, faceVal, fPlus)),
      preview,
      bidBtn,
      btn('Liar!', callLiar, 'danger', { disabled: !prev }),
    );
    sync();
  }

  function placeBid(qty, face) {
    const bid = { qty, face, by: S.turn };
    if (!Logic.isLegalBid(bid, S.bid, S.wild, totalDice())) return;
    S.bid = bid;
    S.history.push(bid);
    S.turn = Logic.nextActive(S.players, S.turn);
    takeTurn(); // hand-off screen replaces (hides) this player's dice
  }

  async function callLiar() {
    const b = S.bid;
    if (!b) return;
    const ok = await HR.confirm(`Liar on ${bidText(b)}?`, 'Liar!');
    if (ok) reveal(S.turn);
  }

  function reveal(callerId) {
    const b = S.bid;
    const caller = player(callerId), bidder = player(b.by);
    const all = active().flatMap(p => p.roll);
    const res = Logic.resolveCall(b, all, S.wild);
    const loser = res.loser === 'caller' ? caller : bidder;

    let consequence;
    if (S.mode === 'drink') {
      const n = Logic.sipsFor(b, res.count);
      loser.sips += n;
      consequence = `${loser.name}: drink ${n}`;
    } else {
      loser.dice--;
      if (loser.dice === 0) {
        loser.outRound = S.round;
        S.eliminated.push(loser.id);
        consequence = `${loser.name} is out`;
      } else {
        consequence = `${loser.name}: −1 die`;
      }
    }

    const verdict = res.bidTrue ? 'True' : 'Lie';

    // Next starter: the loser, or the next player still in.
    S.starter = loser.dice > 0 ? loser.id : Logic.nextActive(S.players, loser.id);
    const over = S.mode === 'drink' ? S.round >= S.rounds : active().length <= 1;

    const rows = S.players.filter(p => p.roll.length && (p.dice > 0 || p.id === loser.id)).map(p =>
      el('div', { class: `reveal-row${p.id === loser.id ? ' loser' : ''}` },
        el('div', { class: 'reveal-name' },
          el('span', null, p.name),
          el('small', { class: 'muted' }, `${Logic.countMatches(p.roll, b.face, S.wild)} match`)),
        el('div', { class: 'dice-row tight' }, p.roll.map(v => HR.dieEl(v, { size: 'sm', roll: true, mark: Logic.counts(v, b.face, S.wild) })))));

    HR.render(
      el('p', { class: 'kicker' }, roundLabel()),
      el('div', { class: 'tally' },
        el('div', null, el('span', { class: 'label' }, 'Bid'), el('div', { class: 'big' }, b.qty)),
        el('div', null, el('span', { class: 'label' }, 'On table'), el('div', { class: `big ${res.bidTrue ? 'good' : 'bad'}` }, res.count)),
        el('div', null, el('span', { class: 'label' }, 'Face'), el('div', { class: 'tally-face' }, HR.dieEl(b.face, { size: 'sm' })))),
      rows,
      el('div', { class: 'result lose' }, el('div', null, verdict), el('b', null, consequence)),
      over ? btn('Results', finish) : btn('Next round', newRound),
    );
  }

  function finish() {
    if (S.mode === 'drink') {
      const sorted = S.players.slice().sort((a, b) => a.sips - b.sips);
      const least = sorted[0].sips, most = sorted[sorted.length - 1].sips;
      const best = sorted.filter(p => p.sips === least).map(p => p.name);
      const worst = sorted.filter(p => p.sips === most).map(p => p.name);
      HR.end({
        title: best.length === 1 ? `${best[0]} wins` : `${HR.list(best)} tie`,
        sub: `Most: ${HR.list(worst)}`,
        rows: sorted.map(p => [p.name, HR.sips(p.sips)]),
      });
      return;
    }
    const winner = active()[0];
    const order = [winner].concat(S.eliminated.slice().reverse().map(player));
    HR.end({
      title: `${winner.name} wins`,
      rows: order.map((p, i) => [`${i + 1}. ${p.name}`, i === 0 ? HR.plural(p.dice, 'die', 'dice') : `out R${p.outRound}`]),
    });
  }

  HR.setup({
    game: "Liar's Dice",
    min: 2, max: 6,
    options: [
      { id: 'mode', label: 'Loser', type: 'choice', choices: [['die', '−1 die'], ['drink', 'Drinks']], default: 'die' },
      { id: 'rounds', label: 'Rounds (drinks)', type: 'choice', choices: [[5, '5'], [10, '10'], [15, '15']], default: 10 },
      { id: 'wild', label: 'Ones wild', type: 'toggle', default: false },
    ],
    onStart: start,
  });
})();
