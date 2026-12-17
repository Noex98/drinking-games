/* Screw the Dealer: guess the dealer's top card in two tries.
 * 1st guess right: dealer drinks 4 (or 5). 2nd guess right: dealer drinks 2.
 * Both wrong: guesser drinks the difference. 3 misses in a row: the next player deals.
 * Ace is high (14). Played cards stay face up, so the app shows how many of each rank are gone. */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null;
  HR.track(() => S);

  HR.setup({
    game: 'Screw the Dealer',
    min: 3, max: 8,
    options: [{ id: 'hit', label: '1st-guess hit', type: 'choice', default: 4, choices: [[4, 'Dealer drinks 4'], [5, 'Dealer drinks 5']] }],
    onStart: start,
  });

  const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

  function start(players, opts) {
    S = {
      deck: HR.newDeck(), hit: +opts.hit,
      players: players.map(p => ({ id: p.id, name: p.name, sips: 0, dealt: 0 })),
      dealer: 0, guesser: 1, misses: 0, seen: {}, card: null, first: null, last: null,
    };
    deal();
  }

  const P = i => S.players[i];
  const nextIdx = (i, skip) => { let j = (i + 1) % S.players.length; if (j === skip) j = (j + 1) % S.players.length; return j; };

  function deal() {
    if (!S.deck.length) return finish();
    S.card = S.deck.pop();
    S.first = null;
    show();
  }

  function seenTable() {
    return el('div', { class: 'std-seen' }, RANKS.map(r => {
      const n = S.seen[r] || 0;
      return el('div', { class: `std-r${n >= 4 ? ' gone' : ''}` }, el('b', null, HR.rankLabel(r)),
        el('span', { class: 'std-pips' }, [0, 1, 2, 3].map(i => el('i', { class: i < n ? 'on' : '' }))));
    }));
  }

  function show() {
    const d = P(S.dealer), g = P(S.guesser);
    const hint = S.first == null ? null : (S.card.rank > S.first ? 'Higher' : 'Lower');
    HR.render(
      HR.turnBar(S.players, g.id, p => p.id === d.id ? 'dealer' : HR.sips(p.sips)),
      el('p', { class: 'kicker' }, `${d.name} deals · ${g.name} guesses · ${S.deck.length} left`),
      S.last ? el('p', { class: 'last' }, S.last) : null,
      el('div', { class: 'stage' }, HR.cardEl(null, { faceDown: true, size: 'lg' })),
      hint ? el('div', { class: 'result' }, el('b', null, `${hint} than ${HR.rankLabel(S.first)}`), ' · last guess') : el('p', { class: 'center muted' }, 'First guess'),
      el('h3', { class: 'label' }, 'Played so far'),
      seenTable(),
      el('div', { class: 'std-guess' }, RANKS.map(r => {
        const out = (S.seen[r] || 0) >= 4 || (S.first != null && (hint === 'Higher' ? r <= S.first : r >= S.first));
        return el('button', { type: 'button', class: 'btn ghost', disabled: out, onclick: () => guess(r) }, HR.rankLabel(r));
      })),
    );
  }

  function guess(r) {
    const d = P(S.dealer), g = P(S.guesser), c = S.card;
    let msg;
    if (r === c.rank) {
      const n = S.first == null ? S.hit : 2;
      d.sips += n; S.misses = 0;
      msg = [el('b', null, `${g.name} got it.`), ` ${d.name} drinks ${n}.`];
      window.AJ && AJ.sfx('win');
    } else if (S.first == null) {
      S.first = r;
      return show();
    } else {
      const n = Math.abs(c.rank - r);
      g.sips += n; S.misses++;
      msg = [el('b', null, `${g.name} missed.`), ` Drink ${n}.`];
    }
    S.seen[c.rank] = (S.seen[c.rank] || 0) + 1;
    let swap = null;
    if (S.misses >= 3) {
      d.dealt++;
      S.dealer = nextIdx(S.dealer);
      S.misses = 0;
      swap = `3 misses in a row: ${P(S.dealer).name} deals now.`;
      S.guesser = nextIdx(S.dealer);
    } else {
      S.guesser = nextIdx(S.guesser, S.dealer);
    }
    S.last = null;
    HR.render(
      HR.turnBar(S.players, g.id, p => p.id === P(S.dealer).id ? 'dealer' : HR.sips(p.sips)),
      el('div', { class: 'stage' }, HR.cardEl(c, { size: 'lg', flip: true })),
      el('div', { class: `result ${r === c.rank ? 'win' : 'lose'}` }, msg, swap ? el('div', { class: 'muted' }, swap) : null),
      btn(S.deck.length ? `Next: ${P(S.guesser).name} guesses` : 'Results', deal),
    );
  }

  function finish() {
    const ranked = S.players.slice().sort((a, b) => a.sips - b.sips);
    HR.end({
      title: 'Deck done',
      sub: `Fewest sips: ${HR.list(ranked.filter(p => p.sips === ranked[0].sips).map(p => p.name))}`,
      rows: ranked.map(p => [p.name, HR.sips(p.sips)]),
    });
  }
})();
