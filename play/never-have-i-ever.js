/* Never Have I Ever. Uses HR (shared.js) and HR_PROMPTS / HR_DECKS (prompts.js). */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null; // game state, set in start()
  HR.track(() => S);

  HR.setup({
    game: 'Never Have I Ever',
    min: 3, max: 12,
    options: [
      { id: 'mode', label: 'Mode', type: 'choice', default: 'f10',
        choices: [['f10', '10 fingers'], ['f5', '5 fingers'], ['sips', 'Sips']] },
      ...HR_DECKS.options('nhie'),
      { id: 'story', label: 'Story time', type: 'toggle', default: false },
    ],
    onStart: start,
  });

  function start(players, opts) {
    const decks = HR_DECKS.requireOne(opts);
    if (!decks) return;
    const fingers = opts.mode === 'f5' ? 5 : opts.mode === 'f10' ? 10 : 0;
    S = {
      fingersMode: fingers > 0,
      startFingers: fingers,
      story: !!opts.story,
      decks,
      pile: HR_DECKS.pile('nhie', decks),
      players: players.map(p => ({ id: p.id, name: p.name, fingers, sips: 0, done: 0, out: false, outRound: 0 })),
      reader: 0,      // index into players
      round: 0,       // prompts answered
      card: null,     // current { text, deck }
      picked: new Set(),
      last: null,     // result line of the previous prompt
      undo: null,     // snapshot to undo the previous confirm
    };
    drawCard();
  }

  /* ---------- flow ---------- */

  function active() { return S.players.filter(p => !p.out); }

  function drawCard() {
    S.picked = new Set();
    if (!S.pile.length) return showEmpty();
    S.card = S.pile.pop();
    showPrompt();
  }

  function nextReader() {
    const n = S.players.length;
    for (let i = 1; i <= n; i++) {
      const idx = (S.reader + i) % n;
      if (!S.players[idx].out) { S.reader = idx; return; }
    }
  }

  function confirmPicks() {
    S.undo = {
      players: S.players.map(p => Object.assign({}, p)),
      reader: S.reader, round: S.round, card: S.card, picked: new Set(S.picked),
    };
    S.round++;
    const did = S.players.filter(p => S.picked.has(p.id));
    const newlyOut = [];
    for (const p of did) {
      p.done++;
      if (S.fingersMode) {
        p.fingers--;
        if (p.fingers <= 0) { p.fingers = 0; p.out = true; p.outRound = S.round; newlyOut.push(p); }
      } else {
        p.sips++;
      }
    }
    S.last = resultLine(did, newlyOut);

    if (S.fingersMode && active().length <= 1) return finish(true);
    nextReader();
    drawCard();
  }

  function resultLine(did, newlyOut) {
    if (!did.length) return 'Nobody';
    const names = HR.list(did.map(p => p.name));
    const one = did.length === 1;
    let line = S.fingersMode
      ? `${names}: finger down`
      : `${names}: drink`;
    if (newlyOut.length) line += ` · Out: ${HR.list(newlyOut.map(p => p.name))}`;
    if (S.story) line += ` · Story: ${did[HR.randInt(did.length)].name}`;
    return line;
  }

  function undoLast() {
    const u = S.undo;
    if (!u) return;
    S.pile.push(S.card);
    S.players = u.players;
    S.reader = u.reader;
    S.round = u.round;
    S.card = u.card;
    S.picked = u.picked;
    S.last = null;
    S.undo = null;
    showPrompt();
  }

  function skip() {
    S.last = 'Skipped';
    S.undo = null;
    drawCard();
  }

  async function askEnd() {
    if (await HR.confirm('End game?', 'End')) finish(false);
  }

  /* ---------- screens ---------- */

  function standings() {
    return [
      el('p', { class: 'label nh-top' }, S.fingersMode ? 'Fingers' : 'Sips'),
      HR.turnBar(S.players, S.players[S.reader].id, p => S.fingersMode ? p.fingers : p.sips),
    ];
  }

  function showPrompt() {
    const reader = S.players[S.reader];
    const pickable = S.fingersMode ? active() : S.players;
    const confirmBtn = btn('', confirmPicks);
    const setConfirmLabel = () => {
      const n = S.picked.size;
      confirmBtn.textContent = n ? `Next (${n})` : 'Nobody';
    };
    setConfirmLabel();

    const picks = el('div', { class: 'pick' }, pickable.map(p => {
      const b = el('button', {
        type: 'button', class: S.picked.has(p.id) ? 'on' : '', 'aria-pressed': String(S.picked.has(p.id)),
        onclick: () => {
          if (S.picked.has(p.id)) S.picked.delete(p.id); else S.picked.add(p.id);
          const on = S.picked.has(p.id);
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
          setConfirmLabel();
        },
      }, el('span', { class: 'nm' }, p.name), S.fingersMode ? el('span', { class: 'ct' }, p.fingers) : null);
      return b;
    }));

    HR.render(
      standings(),
      S.last ? el('div', { class: 'result nh-last fade-in' },
        el('span', null, S.last),
        S.undo ? el('button', { type: 'button', class: 'nh-undo', onclick: undoLast }, 'Undo') : null) : null,
      el('p', { class: 'kicker nh-meta' }, `${reader.name} reads · ${S.pile.length} left`),
      el('section', { class: 'fade-in' },
        el('p', { class: 'nh-lead' }, 'Never have I ever'),
        el('h2', { class: 'prompt' }, S.card.text + '.')),
      el('h3', { class: 'label' }, 'Who has?'),
      picks,
      confirmBtn,
      el('div', { class: 'btn-row' },
        btn('Skip', skip, 'ghost'),
        btn('End', askEnd, 'ghost')),
    );
  }

  function showEmpty() {
    HR.render(
      standings(),
      S.last && S.undo ? el('div', { class: 'result' }, S.last) : null,
      HR.title('Deck empty'),
      btn('Reshuffle', () => { S.pile = HR_DECKS.pile('nhie', S.decks); S.last = null; S.undo = null; drawCard(); }),
      btn('End game', () => finish(false), 'ghost'),
    );
  }

  function finish(natural) {
    const n = S.round;
    const played = HR.plural(n, 'prompt');

    if (S.fingersMode) {
      const alive = active();
      let winners;
      if (alive.length) {
        const best = Math.max(...alive.map(p => p.fingers));
        winners = alive.filter(p => p.fingers === best);
      } else {
        winners = S.players.filter(p => p.outRound === S.round); // all went out on the same prompt
      }
      const many = winners.length > 1;
      const sub = natural && !alive.length ? `Tie · ${played}` : played;
      const rows = S.players.slice()
        .sort((a, b) => (b.fingers - a.fingers) || (b.outRound - a.outRound))
        .map(p => [p.name, p.out ? `out (round ${p.outRound})` : `${HR.plural(p.fingers, 'finger')} left`]);
      return HR.end({ title: `${HR.list(winners.map(p => p.name))} ${many ? 'win' : 'wins'}`, sub, rows });
    }

    const top = Math.max(0, ...S.players.map(p => p.sips));
    const leaders = S.players.filter(p => p.sips === top);
    const title = top === 0 ? 'Squeaky clean' : `Most sips: ${HR.list(leaders.map(p => p.name))}`;
    const rows = S.players.slice().sort((a, b) => b.sips - a.sips).map(p => [p.name, HR.sips(p.sips)]);
    HR.end({ title, sub: played, rows });
  }
})();
