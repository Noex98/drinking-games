/* Truth or Drink: one question to one player at a time. Answer honestly or drink.
 * Uses HR (shared.js), HR_PROMPTS / HR_DECKS (prompts.js, for the deck list) and AJ_MORE (more-prompts.js). */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null;
  HR.track(() => S);

  HR.setup({
    game: 'Truth or Drink',
    intro: 'Read the question out loud. Answer honestly, or drink.',
    min: 2, max: 16,
    options: [...HR_DECKS.options('truth')],
    onStart: start,
  });

  function pile(decks) {
    return HR.shuffle(decks.flatMap(d => (d === 'mine' ? HR.packCards('truth') : AJ_MORE.truths[d]).map(text => ({ text, deck: d }))));
  }

  function start(players, opts) {
    const decks = HR_DECKS.requireOne(opts);
    if (!decks) return;
    S = {
      decks, pile: pile(decks),
      players: players.map(p => ({ id: p.id, name: p.name, told: 0, drank: 0 })),
      turn: 0, round: 0, card: null,
    };
    next();
  }

  function next() {
    if (!S.pile.length) S.pile = pile(S.decks);
    S.card = S.pile.pop();
    show();
  }

  function show() {
    const p = S.players[S.turn];
    HR.render(
      HR.turnBar(S.players, p.id),
      el('p', { class: 'kicker' }, `${HR_DECKS.label(S.card.deck)} · question ${S.round + 1}`),
      el('div', { class: 'tod-card fade-in', style: { '--pc': HR.color(p.id) } },
        el('p', { class: 'tod-who' }, HR.badge(p.name, p.id), p.name),
        el('h2', { class: 'tod-q' }, S.card.text)),
      el('button', { type: 'button', class: 'linkish', onclick: async () => { if (await HR.confirm('End the game?', 'End')) finish(); } }, 'End game'),
      el('div', { class: 'choice-row' },
        btn('Answered', () => answer(true)),
        btn('Drank', () => answer(false), 'ghost')),
    );
  }

  function answer(told) {
    const p = S.players[S.turn];
    told ? p.told++ : p.drank++;
    S.round++;
    S.turn = (S.turn + 1) % S.players.length;
    next();
  }

  function finish() {
    const P = S.players;
    const best = key => { const m = Math.max(...P.map(p => p[key])); return m > 0 ? HR.list(P.filter(p => p[key] === m).map(p => p.name)) : null; };
    const lines = [best('told') && `Most honest: ${best('told')}`, best('drank') && `Most mysterious: ${best('drank')}`].filter(Boolean);
    HR.end({
      title: 'Truth is out',
      sub: lines.join(' · ') || `${S.round} questions asked.`,
      rows: P.slice().sort((a, b) => b.told - a.told).map(p => [p.name, `${p.told} answered · ${p.drank} drank`]),
    });
  }
})();
