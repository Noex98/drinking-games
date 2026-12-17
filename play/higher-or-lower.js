/* Higher or Lower: House Rules.
 *
 * Rules as played here:
 * - One shared deck. The first card starts the row.
 * - On your turn you must guess at least once: will the next card be higher or lower?
 * - Right: the card joins the row and your streak grows. Then keep going, or pass.
 *   Passing hands the same row to the next player, so the risk grows for them.
 * - Wrong: drink one per card in the row (the number shown before you guessed).
 *   The wrong card starts a new row and the turn moves on.
 * - Same rank: wrong if "Same rank counts as wrong" is on, otherwise it counts as right.
 * - The game ends when the deck runs out.
 */
(function () {
  'use strict';

  /* ---------- pure logic (also tested in node) ---------- */

  // Numeric value used for comparing. Ace is 14 (high) or 1 (low).
  function cardValue(rank, acesLow) {
    return rank === 14 && acesLow ? 1 : rank;
  }

  // guess: 'higher' | 'lower'. Returns true if the guess is right.
  function judge(prevRank, nextRank, guess, opts) {
    const a = cardValue(prevRank, opts.acesLow);
    const b = cardValue(nextRank, opts.acesLow);
    if (a === b) return !opts.sameRankWrong;
    return guess === 'higher' ? b > a : b < a;
  }

  const logic = { cardValue, judge };
  if (typeof module === 'object' && module.exports) { module.exports = logic; return; }

  /* ---------- game ---------- */

  let S; // game state
  HR.track(() => S);

  function newGame(players, opts) {
    const deck = HR.newDeck();
    S = {
      players: players.map(p => ({ id: p.id, name: p.name, sips: 0, best: 0 })),
      opts: { sameRankWrong: !!opts.sameRankWrong, acesLow: opts.aces === 'low' },
      deck,
      row: [deck.pop()], // cards in the current row; last one is the card to beat
      turn: 0,           // index of current player
      streak: 0,         // right guesses in a row this turn
    };
    showGuess();
  }

  const cur = () => S.players[S.turn];
  const nextPlayer = () => S.players[(S.turn + 1) % S.players.length];
  const top = () => S.row[S.row.length - 1];

  function header() {
    return [
      HR.turnBar(S.players, cur().id, p => String(p.sips)),
      HR.el('div', { class: 'hol-meta' },
        HR.el('span', null, `Row ${S.row.length}`),
        HR.el('span', null, `Deck ${S.deck.length}`)),
    ];
  }

  function rowStrip(highlight) {
    // The cards in the current row, oldest first. The newest is shown big above.
    return HR.el('div', null,
      HR.el('div', { class: 'cards-row hol-row' }, S.row.map((c, i) => {
        const el = HR.cardEl(c, { size: 'sm' });
        if (highlight && i === S.row.length - 1) el.classList.add(highlight);
        return el;
      })));
  }

  function showGuess() {
    const p = cur();
    const risk = S.row.length;
    HR.render(
      header(),
      HR.el('p', { class: 'kicker' }, S.streak ? `${p.name} · streak ${S.streak}` : p.name),
      HR.el('div', { class: 'stage' }, HR.cardEl(top(), { size: 'lg' })),
      HR.el('p', { class: 'center muted hol-risk' }, `Wrong: drink ${risk}`),
      rowStrip(),
      HR.el('div', { class: 'choice-row' },
        HR.btn('Higher', () => guess('higher')),
        HR.btn('Lower', () => guess('lower'))),
    );
  }

  function guess(g) {
    const p = cur();
    const prev = top();
    const next = S.deck.pop();
    const right = judge(prev.rank, next.rank, g, S.opts);
    const same = prev.rank === next.rank && !right;
    let msg;

    if (right) {
      S.row.push(next);
      S.streak++;
      p.best = Math.max(p.best, S.streak);
      msg = 'Right';
    } else {
      const sips = S.row.length;
      p.sips += sips;
      msg = `${same ? 'Same' : 'Wrong'}: drink ${sips}`;
      S.row = [next]; // the wrong card starts a new row
    }
    showResult(right, prev, next, msg);
  }

  function showResult(right, prev, next, msg) {
    const p = cur();
    const deckEmpty = S.deck.length === 0;
    const nextEl = HR.cardEl(next, { size: 'lg', flip: true });
    nextEl.classList.add(right ? 'hit' : 'miss');

    let actions;
    if (deckEmpty) {
      actions = HR.btn('Results', finish);
    } else if (right) {
      actions = HR.el('div', { class: 'choice-row' },
        HR.btn('Keep going', showGuess),
        HR.btn(`Pass: ${nextPlayer().name}`, advance, 'ghost'));
    } else {
      actions = HR.btn(`Next: ${nextPlayer().name}`, () => advance());
    }

    HR.render(
      header(),
      HR.el('p', { class: 'kicker' }, right ? `${p.name} · streak ${S.streak}` : p.name),
      HR.el('div', { class: 'stage hol-pair' },
        HR.cardEl(prev, { size: 'md' }),
        nextEl),
      HR.el('div', { class: `result ${right ? 'win' : 'lose'}` }, HR.el('b', null, msg)),
      rowStrip(right ? 'hit' : null),
      actions,
    );
  }

  function advance() {
    S.turn = (S.turn + 1) % S.players.length;
    S.streak = 0;
    showGuess();
  }

  function finish() {
    const ranked = S.players.slice().sort((a, b) => b.sips - a.sips || b.best - a.best);
    const longest = Math.max(...S.players.map(p => p.best));
    const streakers = S.players.filter(p => p.best === longest && longest > 0).map(p => p.name);
    const topSips = ranked[0].sips;
    const drinkers = ranked.filter(p => p.sips === topSips).map(p => p.name);
    HR.end({
      title: topSips === 0 ? 'Nobody drank' : `${HR.list(drinkers)} drank most`,
      sub: longest > 0 ? `Best streak: ${HR.list(streakers)} (${longest})` : '',
      rows: ranked.map(p => [p.name, `${HR.sips(p.sips)} · streak ${p.best}`]),
    });
  }

  HR.setup({
    game: 'Higher or Lower',
    min: 2, max: 12,
    options: [
      { id: 'sameRankWrong', label: 'Same rank = wrong', type: 'toggle', default: true },
      { id: 'aces', label: 'Aces', type: 'choice', choices: [['high', 'High'], ['low', 'Low']], default: 'high' },
    ],
    onStart: newGame,
  });
})();
