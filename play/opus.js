/* Opus: play the song "Opus" by Eric Prydz. Players holding a die roll it again and again:
 * 1 passes it left, 6 passes it right, 3 is a sip (option). Whoever holds a die when the
 * beat drops drinks. The app is the dice and the referee; the music comes from your own speaker. */
(function () {
  const H = HR;
  const SONG_URL = 'https://open.spotify.com/search/Opus%20Eric%20Prydz';
  let S; // game state
  HR.track(() => S);

  H.setup({
    game: 'Opus',
    playersLabel: 'Players, clockwise',
    min: 3, max: 12,
    options: [
      { id: 'dice', label: 'Dice', type: 'choice', choices: [['auto', 'Auto'], [1, '1'], [2, '2'], [3, '3']], default: 'auto' },
      { id: 'one', label: '1 passes', type: 'choice', choices: [['left', 'Left'], ['anyone', 'Anyone']], default: 'left' },
      { id: 'drop', label: 'At the drop', type: 'choice', choices: [['finish', 'Finish drink'], ['shot', 'Shot']], default: 'finish' },
      { id: 'threeSip', label: '3 = sip', type: 'toggle', default: true },
    ],
    onStart(players, opts) {
      const n = players.length;
      const diceCount = opts.dice === 'auto' ? (n <= 4 ? 1 : 2) : Math.min(opts.dice, n);
      const first = H.randInt(n);
      // spread dice evenly around the circle
      const dice = Array.from({ length: diceCount }, (_, i) => ({
        id: i, holder: (first + Math.round(i * n / diceCount)) % n, value: null, note: '', rolls: 0, picking: false, fresh: false,
      }));
      S = { players: players.map(p => Object.assign(p, { sips: 0, rolls: 0 })), opts, dice, started: 0, timer: null };
      ready();
    },
  });

  const name = i => S.players[i].name;
  const left = i => (i + 1) % S.players.length;
  const right = i => (i - 1 + S.players.length) % S.players.length;

  function ready() {
    H.render(
      H.title('Play Opus'),
      H.el('a', { class: 'btn ghost', href: SONG_URL, target: '_blank', rel: 'noopener' }, 'Spotify ↗'),
      H.btn('Go', () => { S.started = Date.now(); table(); }),
    );
  }

  function clock() {
    const s = Math.floor((Date.now() - S.started) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function roll(d) {
    if (d.picking) return;
    const v = H.rollDie();
    const p = S.players[d.holder];
    d.value = v; d.rolls++; p.rolls++; d.fresh = true;
    if (v === 6) {
      const to = right(d.holder);
      d.note = '6 → right';
      d.holder = to;
    } else if (v === 1 && S.opts.one === 'left') {
      const to = left(d.holder);
      d.note = '1 → left';
      d.holder = to;
    } else if (v === 1) {
      d.note = '1 → pick';
      d.picking = true;
    } else if (v === 3 && S.opts.threeSip) {
      p.sips++;
      d.note = '3: sip';
    } else {
      d.note = '';
    }
    table();
  }

  function pass(d, to) {
    d.picking = false;
    d.note = `1 → ${name(to)}`;
    d.holder = to;
    d.fresh = false;
    table();
  }

  function dieCard(d) {
    const holder = S.players[d.holder];
    const face = d.value ? H.dieEl(d.value, { size: 'lg', roll: d.fresh }) : H.dieEl(1, { size: 'lg', hidden: true });
    d.fresh = false;
    const body = [
      H.el('h2', { class: 'opus-holder' }, holder.name),
      H.el('div', { class: 'opus-face' }, face),
      H.el('p', { class: 'opus-note' }, d.note),
    ];
    if (d.picking) {
      body.push(H.el('div', { class: 'opus-pick' }, S.players.filter(p => p.id !== d.holder).map(p =>
        H.el('button', { type: 'button', class: 'btn ghost', onclick: e => { e.stopPropagation(); pass(d, p.id); } }, p.name))));
    } else {
      body.push(H.el('span', { class: 'btn opus-roll', 'aria-hidden': 'true' }, 'Roll'));
    }
    return H.el(d.picking ? 'div' : 'button', {
      type: d.picking ? undefined : 'button',
      class: 'opus-die' + (d.picking ? ' picking' : ''),
      onclick: d.picking ? null : () => roll(d),
      'aria-label': d.picking ? null : `Roll for ${holder.name}`,
    }, body);
  }

  function table() {
    clearInterval(S.timer);
    H.render(
      H.el('div', { class: 'opus-top' },
        H.el('span', { class: 'opus-clock', id: 'opus-clock' }, clock())),
      H.el('div', { class: 'turnbar' }, S.players.map(p => {
        const held = S.dice.filter(d => d.holder === p.id).length;
        return H.el('span', { class: 'chip' + (held ? ' on' : '') }, p.name, held ? H.el('small', null, '●'.repeat(held)) : null);
      })),
      H.el('div', { class: 'opus-dice n' + S.dice.length }, S.dice.map(dieCard)),
      H.btn('Drop!', drop, 'danger', { class: 'btn danger opus-drop' }),
    );
    window.scrollTo(0, 0);
    S.timer = setInterval(() => { const c = document.getElementById('opus-clock'); if (c) c.textContent = clock(); else clearInterval(S.timer); }, 1000);
  }

  function drop() {
    clearInterval(S.timer);
    const time = clock();
    const caught = [...new Set(S.dice.map(d => d.holder))];
    const what = S.opts.drop === 'shot' ? 'takes a shot' : 'finishes their drink';
    const whatMany = S.opts.drop === 'shot' ? 'take a shot' : 'finish their drinks';
    const names = caught.map(name);
    const rows = S.players
      .map(p => [p.name + (caught.includes(p.id) ? ' (caught)' : ''),
        [S.opts.threeSip ? H.sips(p.sips) : null, H.plural(p.rolls, 'roll')].filter(Boolean).join(' · ')])
      .sort((a, b) => (b[0].includes('caught') - a[0].includes('caught')));
    H.end({
      title: names.length === 1 ? `${names[0]} ${what}` : `${H.list(names)} ${whatMany}`,
      sub: `${time} · ${H.plural(S.dice.reduce((s, d) => s + d.rolls, 0), 'roll')}`,
      rows,
    });
  }
})();
