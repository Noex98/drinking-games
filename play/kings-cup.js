/* King's Cup: one phone, one deck spread in a ring around a cup.
 * Each turn a player draws a card and does what it says. The fourth king ends the game. */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S; // game state, see newGame()
  HR.track(() => S);

  /* ---------- state ---------- */

  function newGame(players, opts) {
    S = {
      players,
      opts,
      ring: HR.newDeck().map(card => ({ card, taken: false })), // slot i sits at angle i/52
      turn: 0,          // index into players of whose turn it is
      kings: 0,
      rules: [],        // { by: playerId, text }
      mates: [],        // { from, to }: `to` drinks whenever `from` drinks
      thumb: null,      // playerId of the current thumb master (5/6 variant only)
      draws: players.map(() => 0),
      last: null,       // { player, card } of the previous draw
      cupDrinker: null,
    };
  }

  const current = () => S.players[S.turn];
  const nameOf = id => S.players[id].name;
  const others = id => S.players.filter(p => p.id !== id);
  const remaining = () => S.ring.filter(s => !s.taken).length;

  // Everyone who drinks when `id` drinks: themselves plus their mates, and their mates' mates.
  function drinkersWith(id) {
    const seen = [id];
    for (let i = 0; i < seen.length; i++) {
      for (const m of S.mates) if (m.from === seen[i] && !seen.includes(m.to)) seen.push(m.to);
    }
    return seen;
  }

  // "Ben drinks. + Ana, Kim"
  function drinkLine(id, verb) {
    const all = drinkersWith(id);
    const mates = all.slice(1).map(nameOf);
    return [el('b', null, nameOf(id)), ` ${verb}`, mates.length ? ` + ${mates.join(', ')}` : ''];
  }

  /* ---------- card rules ---------- */

  // Returns { name, text } for a card: a short name and a very short instruction.
  function ruleFor(rank) {
    const swap = S.opts.alt56;
    switch (rank) {
      case 14: return { name: 'Waterfall', text: 'Everyone drinks. You stop first.' };
      case 2: return { name: 'You', text: 'Pick who drinks.' };
      case 3: return { name: 'Me', text: 'You drink.' };
      case 4: return { name: 'Floor', text: 'Last to touch the floor drinks.' };
      case 5: return swap ? { name: 'Thumb master', text: 'Until the next 5.' } : { name: 'Guys', text: 'Guys drink.' };
      case 6: return swap ? { name: 'Never have I ever', text: '' } : { name: 'Girls', text: 'Girls drink.' };
      case 7: return { name: 'Heaven', text: 'Last to point up drinks.' };
      case 8: return { name: 'Mate', text: 'Pick a mate.' };
      case 9: return { name: 'Rhyme', text: '' };
      case 10: return { name: 'Categories', text: '' };
      case 11: return { name: 'Make a rule', text: '' };
      case 12: return { name: 'Questions', text: '' };
      case 13: return S.kings < 4 ? { name: "King's cup", text: 'Pour into the cup.' } : { name: "King's cup", text: '' };
    }
  }

  /* ---------- screens ---------- */

  function ringEl(clickable) {
    const slots = S.ring.map((s, i) => {
      const b = el('button', {
        type: 'button', tabindex: -1,
        class: `slot${s.taken ? ' gone' : ''}`,
        'aria-label': s.taken ? 'Taken' : 'Face-down card',
        disabled: s.taken || !clickable,
        onclick: () => draw(i),
      });
      b.style.setProperty('--a', `${(i * 360) / S.ring.length}deg`); // HR.el can't set CSS variables
      return b;
    });
    return el('div', { class: `ring${clickable ? '' : ' locked'}` },
      slots,
      el('div', { class: 'cup' },
        el('div', { class: 'glass' }, el('div', { class: 'level', style: { height: `${S.kings * 25}%` } })),
        el('div', { class: 'count' }, el('b', null, S.kings), '/4 kings')));
  }

  function turnBar() {
    return HR.turnBar(S.players, current().id, p => (S.thumb === p.id ? 'thumb' : null));
  }

  function turnScreen() {
    const p = current();
    HR.render(
      turnBar(),
      el('div', { class: 'turn-head fade-in' },
        el('h1', { class: 'title huge' }, p.name)),
      ringEl(true),
      el('p', { class: 'last' }, `${remaining()} left`),
      btn('Draw', () => draw(randomSlot())),
      tableState(),
    );
  }

  function randomSlot() {
    const open = S.ring.map((s, i) => (s.taken ? -1 : i)).filter(i => i >= 0);
    return open[HR.randInt(open.length)];
  }

  function draw(slot) {
    const s = S.ring[slot];
    if (!s || s.taken) return;
    s.taken = true;
    const p = current();
    S.draws[p.id]++;
    if (s.card.rank === 13) S.kings++;
    if (s.card.rank === 5 && S.opts.alt56) S.thumb = p.id;
    S.last = { player: p, card: s.card };
    revealScreen(p, s.card);
  }

  // The big flipped card, then whatever the card asks for in the area below it.
  function revealScreen(p, card) {
    const rule = ruleFor(card.rank);
    const area = el('div', null);
    HR.render(
      turnBar(),
      el('div', { class: 'reveal' },
        el('p', { class: 'kicker' }, p.name),
        el('div', { class: 'stage' }, HR.cardEl(card, { size: 'lg', flip: true })),
        el('h2', { class: 'prompt' }, rule.name),
        rule.text ? el('p', { class: 'what' }, rule.text) : null),
      area,
    );
    const fill = (...nodes) => area.replaceChildren(...nodes.flat(Infinity).filter(Boolean));

    switch (card.rank) {
      case 2: return pickPlayer(fill, p, 'Who drinks?', id => fill(result(drinkLine(id, 'drinks')), nextBtn()));
      case 3: return fill(result(drinkLine(p.id, 'drinks')), nextBtn());
      case 8: return pickPlayer(fill, p, 'Mate?', id => {
        if (!S.mates.some(m => m.from === p.id && m.to === id)) S.mates.push({ from: p.id, to: id });
        fill(result([el('b', null, nameOf(id)), ` drinks with ${p.name}`]), nextBtn());
      });
      case 11: return makeRule(fill, p);
      case 13: return S.kings < 4
        ? fill(nextBtn())
        : fill(result(drinkLine(p.id, 'drinks the cup')), btn('Finish', () => finish(p)));
      default: return fill(nextBtn());
    }
  }

  const result = content => el('div', { class: 'result win fade-in' }, content);
  const nextBtn = () => btn(`Next: ${S.players[(S.turn + 1) % S.players.length].name}`, nextTurn);

  function pickPlayer(fill, p, label, onPick) {
    fill(el('h3', { class: 'label' }, label),
      el('div', { class: 'pick' }, others(p.id).map(o => btn(o.name, () => onPick(o.id), 'ghost'))));
  }

  function makeRule(fill, p) {
    const input = el('textarea', { class: 'rule-input', rows: 2, maxlength: 90, placeholder: 'Rule' });
    const save = btn('Add rule', () => {
      const text = input.value.trim().replace(/\s+/g, ' ');
      if (!text) return;
      S.rules.push({ by: p.id, text });
      fill(result(['Rule ', el('b', null, S.rules.length), ': ', text]), nextBtn());
    }, 'primary', { disabled: true });
    input.addEventListener('input', () => { save.disabled = !input.value.trim(); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
    fill(input, save);
    input.focus();
  }

  function nextTurn() {
    S.turn = (S.turn + 1) % S.players.length;
    turnScreen();
  }

  // Everything the cards have set up so far: rules, mates, thumb master.
  function tableState() {
    const rules = S.rules.length
      ? el('ol', null, S.rules.map(r => el('li', null, r.text, el('span', { class: 'by' }, nameOf(r.by)))))
      : null;
    const mates = S.mates.length
      ? el('ul', null, S.mates.map(m => el('li', null, `${nameOf(m.to)} with ${nameOf(m.from)}`)))
      : null;
    const thumb = S.opts.alt56 && S.thumb != null;
    if (!rules && !mates && !thumb) return null;
    return el('section', { class: 'state' },
      thumb ? [el('h3', { class: 'label' }, 'Thumb master'), el('p', null, nameOf(S.thumb))] : null,
      rules ? [el('h3', { class: 'label' }, 'Rules'), rules] : null,
      mates ? [el('h3', { class: 'label' }, 'Mates'), mates] : null);
  }

  function finish(drinker) {
    S.cupDrinker = drinker.id;
    const drawn = 52 - remaining();
    HR.end({
      title: `${drinker.name} drinks the cup`,
      sub: `${drawn} cards`,
      rows: [
        ["King's Cup", drinker.name],
        ...S.players.map(p => [p.name, `${HR.plural(S.draws[p.id], 'card')}`]),
        ...S.rules.map((r, i) => [`Rule ${i + 1}: ${r.text}`, nameOf(r.by)]),
      ],
    });
  }

  HR.setup({
    game: "King's Cup",
    min: 3,
    max: 12,
    options: [
      { id: 'alt56', label: '5 and 6', type: 'choice', choices: [[false, 'Guys / Girls'], [true, 'Thumb / Never']], default: false },
    ],
    onStart(players, opts) {
      newGame(players, opts);
      turnScreen();
    },
  });
})();
