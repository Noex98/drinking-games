/* Paranoia: the phone shows a "who here…" question to one player only. They name someone out loud.
 * Then a coin flip (or the named person drinking) decides whether everyone gets to hear the question.
 * The named person asks next. Uses HR, HR_DECKS and AJ_MORE. */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null;
  HR.track(() => S);

  HR.setup({
    game: 'Paranoia',
    intro: 'A secret question, a name said out loud, and a coin flip.',
    min: 3, max: 16,
    options: [
      { id: 'reveal', label: 'Reveal the question', type: 'choice', default: 'coin',
        choices: [['coin', 'Coin flip'], ['drink', 'Drink to hear']] },
      ...HR_DECKS.options(),
    ],
    onStart: start,
  });

  const pile = decks => HR.shuffle(decks.flatMap(d => AJ_MORE.paranoia[d].map(text => ({ text, deck: d }))));

  function start(players, opts) {
    const decks = HR_DECKS.requireOne(opts);
    if (!decks) return;
    S = {
      decks, pile: pile(decks), coin: opts.reveal === 'coin',
      players: players.map(p => ({ id: p.id, name: p.name, named: 0, revealed: 0 })),
      asker: HR.randInt(players.length), round: 0, card: null, target: null, last: null,
    };
    turn();
  }

  async function turn() {
    if (!S.pile.length) S.pile = pile(S.decks);
    S.card = S.pile.pop();
    const p = S.players[S.asker];
    await HR.handoff(p.name, 'Only you look. Read it, then say a name out loud.');
    ask();
  }

  function ask() {
    const p = S.players[S.asker];
    const others = S.players.filter(o => o.id !== p.id);
    HR.render(
      el('p', { class: 'kicker' }, `${p.name} only`),
      el('div', { class: 'tod-card fade-in', style: { '--pc': HR.color(p.id) } },
        el('p', { class: 'tod-who' }, 'Secret question'),
        el('h2', { class: 'tod-q' }, S.card.text)),
      el('h3', { class: 'label' }, 'Who did you name? Say it out loud, then tap'),
      el('div', { class: 'pick-grid' }, others.map(o =>
        el('button', { type: 'button', class: 'btn ghost pick-p', style: { '--pc': HR.color(o.id) }, onclick: () => named(o) },
          HR.badge(o.name, o.id), o.name))),
    );
  }

  function named(o) {
    S.target = o.id; o.named++;
    S.round++;
    const p = S.players[S.asker];
    HR.render(
      el('p', { class: 'kicker' }, `Round ${S.round}`),
      el('div', { class: 'para-named fade-in' }, HR.badge(o.name, o.id, 'xl'),
        el('h1', { class: 'title' }, `${p.name} named ${o.name}`),
        el('p', { class: 'sub' }, S.coin ? 'Flip the coin. Heads: everyone hears the question.' : `${o.name} can drink to hear the question.`)),
      S.coin
        ? btn('Flip the coin', flip)
        : el('div', { class: 'choice-row' },
          btn(`${o.name} drinks: reveal`, () => reveal(true)),
          btn('Keep it secret', () => reveal(false), 'ghost')),
    );
  }

  async function flip() {
    const heads = HR.randInt(2) === 0;
    window.AJ && AJ.sfx('flip');
    HR.render(
      el('div', { class: 'coin-stage' }, el('div', { class: `coin spin ${heads ? 'heads' : 'tails'}` },
        el('span', { class: 'coin-h' }, 'H'), el('span', { class: 'coin-t' }, 'T'))),
      el('p', { class: 'center muted' }, 'Flipping…'));
    await HR.sleep(1100);
    reveal(heads, true);
  }

  function reveal(show, byCoin) {
    const o = S.players.find(p => p.id === S.target);
    if (show) o.revealed++;
    S.asker = S.players.indexOf(o); // the named person asks next
    HR.render(
      byCoin ? el('p', { class: 'kicker' }, show ? 'Heads' : 'Tails') : null,
      show
        ? el('div', { class: 'tod-card fade-in', style: { '--pc': HR.color(o.id) } },
          el('p', { class: 'tod-who' }, 'The question was'),
          el('h2', { class: 'tod-q' }, S.card.text))
        : el('div', { class: 'tod-card fade-in muted-card' },
          el('p', { class: 'tod-who' }, 'Secret'),
          el('h2', { class: 'tod-q' }, `${o.name} will never know…`)),
      el('button', { type: 'button', class: 'linkish', onclick: async () => { if (await HR.confirm('End the game?', 'End')) finish(); } }, 'End game'),
      btn(`Next: ${o.name} asks`, turn),
    );
  }

  function finish() {
    const P = S.players;
    const m = Math.max(...P.map(p => p.named));
    HR.end({
      title: 'Paranoia over',
      sub: m > 0 ? `Most named: ${HR.list(P.filter(p => p.named === m).map(p => p.name))}` : `${S.round} rounds.`,
      rows: P.slice().sort((a, b) => b.named - a.named).map(p => [p.name, `named ${HR.plural(p.named, 'time')} · heard ${p.revealed}`]),
    });
  }
})();
