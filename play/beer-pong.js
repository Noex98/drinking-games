/* Beer Pong referee: tap the cup that was hit, or Miss. Two throws per turn.
 * Tracks cups left, streaks ("heating up" at 2 hits in a row, "on fire" at 3), re-racks and the winner.
 * 2 players = 1 v 1. 3–4 players = two teams (seats 1+3 vs 2+4). */
(function () {
  'use strict';
  const { el, btn } = HR;

  let S = null;
  HR.track(() => S);

  HR.setup({
    game: 'Beer Pong',
    intro: 'The phone keeps score. Tap the cup that got hit.',
    min: 2, max: 4,
    options: [
      { id: 'cups', label: 'Cups each', type: 'choice', default: 10, choices: [[6, '6'], [10, '10']] },
      { id: 'reracks', label: 'Re-racks', type: 'choice', default: 1, choices: [[0, 'None'], [1, '1'], [2, '2']] },
    ],
    onStart: start,
  });

  // Triangle positions (x, y in cup units), back row first.
  function formation(n) {
    let m = 1; while (m * (m + 1) / 2 < n) m++;
    const rows = []; let left = n;
    for (let k = m; left > 0; k--) { const take = Math.min(k, left); rows.push(take); left -= take; }
    const out = [];
    rows.forEach((k, y) => { for (let i = 0; i < k; i++) out.push({ x: i - (k - 1) / 2, y }); });
    return out;
  }

  function start(players, opts) {
    const teams = players.length === 2
      ? [[players[0]], [players[1]]]
      : [players.filter((p, i) => i % 2 === 0), players.filter((p, i) => i % 2 === 1)];
    const n = +opts.cups;
    S = {
      teams: teams.map((t, i) => ({
        name: t.map(p => p.name).join(' & '), color: HR.color(t[0].id),
        cups: formation(n).map((pos, id) => ({ id, ...pos, up: true })),
        reracks: +opts.reracks, hits: 0, throws: 0, streak: 0, idx: i,
      })),
      turn: 0, throwsLeft: 2, last: null, over: false,
    };
    show();
  }

  const T = i => S.teams[i];
  const left = t => t.cups.filter(c => c.up).length;

  function rack(t, active) {
    const cups = t.cups.filter(c => c.up);
    const xs = t.cups.map(c => c.x), ys = t.cups.map(c => c.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), maxY = Math.max(...ys);
    return el('div', { class: `bp-rack${active ? ' target' : ''}`, style: { '--tc': t.color, width: `min(100%, ${(maxX - minX + 1) * 64}px)`, aspectRatio: `${(maxX - minX + 1) * 1.05} / ${maxY + 1}` } },
      t.cups.map(c => el('button', {
        type: 'button', class: `bp-cup${c.up ? '' : ' hit'}`, disabled: !c.up || !active,
        'aria-label': c.up ? 'Cup: tap if hit' : 'Cup gone',
        style: { left: `${(c.x - minX) / (maxX - minX + 1) * 100}%`, top: `${c.y / (maxY + 1) * 100}%`, width: `${100 / (maxX - minX + 1)}%`, height: `${100 / (maxY + 1)}%` },
        onclick: () => hit(t, c),
      })),
      el('span', { class: 'bp-left' }, `${cups.length} left`));
  }

  function show() {
    const shooter = T(S.turn), target = T(1 - S.turn);
    const fire = shooter.streak >= 3 ? 'On fire' : shooter.streak === 2 ? 'Heating up' : null;
    HR.render(
      el('div', { class: 'bp-head', style: { '--tc': shooter.color } },
        el('p', { class: 'kicker' }, `${shooter.name} throwing`),
        el('p', { class: 'bp-throws' }, `${S.throwsLeft} throw${S.throwsLeft === 1 ? '' : 's'} left`, fire ? el('b', { class: 'bp-fire' }, ` · ${fire}`) : null)),
      S.last ? el('p', { class: 'last' }, S.last) : null,
      el('p', { class: 'label' }, `${target.name}'s cups · tap the one that got hit`),
      rack(target, true),
      target.reracks > 0 && left(target) > 1 && left(target) < target.cups.length
        ? el('button', { type: 'button', class: 'linkish', onclick: () => rerack(target) }, `Re-rack ${target.name}'s cups (${target.reracks} left)`) : null,
      el('p', { class: 'label' }, `${shooter.name}'s cups`),
      rack(shooter, false),
      el('div', { class: 'choice-row' }, btn('Miss', miss, 'ghost')),
    );
  }

  function hit(target, cup) {
    const shooter = T(S.turn);
    cup.up = false;
    shooter.hits++; shooter.throws++; shooter.streak++;
    window.AJ && AJ.sfx('flip'); window.AJ && AJ.buzz(30);
    S.last = `Hit! ${target.name} drinks that cup.`;
    if (!left(target)) return win(shooter, target);
    afterThrow();
  }

  function miss() {
    const shooter = T(S.turn);
    shooter.throws++; shooter.streak = 0;
    S.last = `${shooter.name} missed.`;
    afterThrow();
  }

  function afterThrow() {
    const shooter = T(S.turn);
    S.throwsLeft--;
    if (shooter.streak >= 3 && S.throwsLeft === 0) { S.throwsLeft = 1; S.last += ' On fire: shoot again.'; } // keep shooting until a miss
    if (S.throwsLeft <= 0) { S.turn = 1 - S.turn; S.throwsLeft = 2; }
    show();
  }

  function rerack(t) {
    const up = t.cups.filter(c => c.up).length;
    t.cups = formation(up).map((pos, id) => ({ id, ...pos, up: true }));
    t.reracks--;
    S.last = `${t.name}'s cups re-racked.`;
    show();
  }

  function win(w, l) {
    const pct = t => t.throws ? Math.round(t.hits / t.throws * 100) + '%' : '–';
    HR.end({
      title: `${w.name} win${w.name.includes('&') ? '' : 's'}`,
      sub: `${l.name}: drink what's left.`,
      rows: [w, l].map(t => [t.name, `${t.hits} hits · ${pct(t)} accuracy`]),
    });
  }
})();
