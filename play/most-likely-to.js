/* Most Likely To. Uses HR (shared.js) and HR_PROMPTS / HR_DECKS (prompts.js). */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null; // game state, set in start()
  HR.track(() => S);

  HR.setup({
    game: 'Most Likely To',
    min: 3, max: 12,
    options: [
      { id: 'voting', label: 'Voting', type: 'choice', default: 'point',
        choices: [['point', 'Point'], ['secret', 'Secret']] },
      { id: 'drink', label: 'Drinks', type: 'choice', default: 'per',
        choices: [['per', 'Sip per vote'], ['most', 'Top drinks']] },
      ...HR_DECKS.options('mlt'),
    ],
    onStart: start,
  });

  function start(players, opts) {
    const decks = HR_DECKS.requireOne(opts);
    if (!decks) return;
    S = {
      secret: opts.voting === 'secret',
      perVote: opts.drink !== 'most',
      decks,
      pile: HR_DECKS.pile('mlt', decks),
      players: players.map(p => ({ id: p.id, name: p.name, votes: 0, sips: 0, tops: 0, best: null })),
      reader: 0,   // index into players
      round: 0,    // questions revealed
      card: null,  // current { text, deck }
      tally: [],   // votes per player id this round
    };
    drawCard();
  }

  /* ---------- flow ---------- */

  function drawCard() {
    S.tally = S.players.map(() => 0);
    if (!S.pile.length) return showEmpty();
    S.card = S.pile.pop();
    showPrompt();
  }

  const totalVotes = () => S.tally.reduce((a, b) => a + b, 0);

  async function askEnd() {
    if (await HR.confirm('End game?', 'End')) finish();
  }

  function question(size) {
    return el('section', { class: 'fade-in' },
      el('p', { class: 'ml-lead' }, 'Who is most likely to'),
      el('h2', { class: `prompt${size === 'sm' ? ' ml-small' : ''}` }, S.card.text + '?'));
  }

  function standings() {
    return [
      el('p', { class: 'label ml-top' }, 'Votes'),
      HR.turnBar(S.players, S.players[S.reader].id, p => p.votes),
    ];
  }

  /* ---------- question screen ---------- */

  function showPrompt() {
    const reader = S.players[S.reader];
    HR.render(
      standings(),
      el('p', { class: 'kicker ml-meta' }, `${reader.name} reads · ${S.pile.length} left`),
      question(),
      S.secret ? secretStart() : pointPanel(),
      el('div', { class: 'btn-row' },
        btn('Skip', drawCard, 'ghost'),
        btn('End', askEnd, 'ghost')),
    );
  }

  // Point on three: one person taps a name once per finger pointing at them.
  function pointPanel() {
    const max = S.players.length; // everyone points once
    const countEls = [], plusEls = [], minusEls = [];
    const status = el('p', { class: 'muted ml-status' });
    const reveal = btn('Reveal', () => showReveal());

    const refresh = () => {
      const total = totalVotes();
      S.players.forEach((p, i) => {
        countEls[i].textContent = S.tally[i];
        minusEls[i].disabled = S.tally[i] === 0;
        plusEls[i].disabled = total >= max;
        plusEls[i].classList.toggle('on', S.tally[i] > 0);
      });
      status.textContent = `${total}/${max} votes`;
      reveal.disabled = total === 0;
    };

    const rows = S.players.map((p, i) => {
      plusEls[i] = el('button', {
        type: 'button', class: 'ml-name', 'aria-label': `Add a vote for ${p.name}`,
        onclick: () => { if (totalVotes() < max) { S.tally[i]++; refresh(); } },
      }, el('span', null, p.name), countEls[i] = el('b', { class: 'ml-count' }, '0'));
      minusEls[i] = el('button', {
        type: 'button', class: 'ml-minus', 'aria-label': `Remove a vote from ${p.name}`,
        onclick: () => { if (S.tally[i] > 0) { S.tally[i]--; refresh(); } },
      }, '−');
      return el('div', { class: 'ml-row' }, plusEls[i], minusEls[i]);
    });

    const box = el('div', null,
      el('h3', { class: 'label' }, 'Point on three'),
      el('div', { class: 'ml-rows' }, rows),
      status,
      reveal);
    refresh();
    return box;
  }

  function secretStart() {
    return el('div', null,
      btn('Vote', runSecretVote));
  }

  /* ---------- secret vote ---------- */

  async function runSecretVote() {
    S.tally = S.players.map(() => 0);
    const n = S.players.length;
    for (let k = 0; k < n; k++) {
      const voter = S.players[(S.reader + k) % n];
      await HR.handoff(voter.name);
      const choice = await voteScreen(voter, k + 1, n);
      if (choice == null) { S.tally = S.players.map(() => 0); return showPrompt(); }
      S.tally[choice]++;
    }
    HR.render(el('section', { class: 'handoff' },
      el('h1', { class: 'title huge' }, 'Votes in'),
      btn('Reveal', () => showReveal())));
  }

  // Resolves with the chosen player index, or null if the vote is cancelled.
  function voteScreen(voter, num, total) {
    return new Promise(resolve => {
      let chosen = null;
      const lock = btn('Lock in', () => resolve(chosen), 'primary', { disabled: true });
      const buttons = S.players.map((p, i) => el('button', {
        type: 'button', class: 'ml-vote',
        onclick: () => {
          chosen = i;
          buttons.forEach((b, j) => b.classList.toggle('on', j === i));
          lock.disabled = false;
        },
      }, p.name, p.id === voter.id ? el('small', null, ' (you)') : null));

      HR.render(
        el('p', { class: 'kicker' }, `${voter.name} · ${num}/${total}`),
        question('sm'),
        el('div', { class: 'ml-votes' }, buttons),
        lock,
        btn('Cancel', async () => {
          if (await HR.confirm('Cancel vote?', 'Cancel vote', 'Keep voting')) resolve(null);
        }, 'ghost'),
      );
    });
  }

  /* ---------- reveal ---------- */

  function tallyMarks(n) {
    const groups = [];
    for (let left = n; left > 0; left -= 5) {
      const k = Math.min(5, left);
      groups.push(el('span', { class: `tm${k === 5 ? ' five' : ''}` }, Array.from({ length: Math.min(k, 4) }, () => el('i'))));
    }
    return el('span', { class: 'tally', 'aria-hidden': 'true' }, groups);
  }

  function showReveal() {
    S.round++;
    const tally = S.tally;
    const top = Math.max(...tally);
    const tops = S.players.filter((p, i) => tally[i] === top);

    S.players.forEach((p, i) => {
      p.votes += tally[i];
      if (S.perVote) p.sips += tally[i];
    });
    for (const p of tops) {
      p.tops++;
      if (!S.perVote) p.sips++;
      if (!p.best || top > p.best.votes) p.best = { text: S.card.text, votes: top };
    }

    let line;
    if (S.perVote) {
      const drinkers = S.players.map((p, i) => [p, tally[i]]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      line = drinkers.map(([p, v]) => `${p.name} ${HR.sips(v)}`).join(' · ');
    } else {
      line = `${HR.list(tops.map(p => p.name))} ${tops.length === 1 ? 'drinks' : 'drink'}`;
    }

    const order = S.players.map((p, i) => i).filter(i => tally[i] > 0).sort((a, b) => tally[b] - tally[a]);

    // Variation: in "most votes drinks", whoever got the most votes reads next.
    const nextIdx = S.perVote ? (S.reader + 1) % S.players.length : S.players.indexOf(tops[HR.randInt(tops.length)]);

    HR.render(
      el('p', { class: 'kicker' }, `Round ${S.round}`),
      el('p', { class: 'ml-lead' }, 'Most likely to ' + S.card.text),
      el('h1', { class: 'title huge ml-winner fade-in' }, HR.list(tops.map(p => p.name))),
      el('p', { class: 'muted' }, `${HR.plural(top, 'vote')}${tops.length > 1 ? ' each' : ''}`),
      el('table', { class: 'scores ml-tallies' }, el('tbody', null, order.map(i =>
        el('tr', { class: tally[i] === top ? 'top' : '' },
          el('td', null, S.players[i].name),
          el('td', null, tallyMarks(tally[i]), el('span', { class: 'n' }, tally[i])))))),
      el('div', { class: 'result win' }, line),
      btn(`Next: ${S.players[nextIdx].name} reads`, () => { S.reader = nextIdx; drawCard(); }),
      btn('End', () => finish(), 'ghost'),
    );
  }

  /* ---------- deck empty / end ---------- */

  function showEmpty() {
    HR.render(
      standings(),
      HR.title('Deck empty'),
      btn('Reshuffle', () => { S.pile = HR_DECKS.pile('mlt', S.decks); drawCard(); }),
      btn('End game', () => finish(), 'ghost'),
    );
  }

  function finish() {
    const ranked = S.players.slice().sort((a, b) => (b.votes - a.votes) || (b.tops - a.tops));
    const top = ranked[0].votes;
    const leaders = ranked.filter(p => p.votes === top);
    const title = top === 0 ? 'Nobody nominated' : `Most nominated: ${HR.list(leaders.map(p => p.name))}`;
    const sub = `${HR.plural(S.round, 'question')} · ${HR.plural(S.players.reduce((n, p) => n + p.votes, 0), 'vote')}`;
    const rows = ranked.map(p => [p.name, `${HR.plural(p.votes, 'vote')} · ${HR.sips(p.sips)}`]);
    HR.end({ title, sub, rows });

    // HR.end has no slot for extra content, so add the "titles" right after its score table.
    const titled = ranked.filter(p => p.best);
    const table = HR.app().querySelector('.scores');
    if (!titled.length || !table) return;
    table.after(
      el('h3', { class: 'label' }, 'Titles'),
      el('ul', { class: 'ml-titles' }, titled.map(p =>
        el('li', null, el('b', null, p.name), ` is most likely to ${p.best.text}`,
          el('small', null, ` · ${HR.plural(p.best.votes, 'vote')}${p.tops > 1 ? `, top ${p.tops} times` : ''}`)))));
  }
})();
