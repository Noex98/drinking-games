/* Mia: bluffing dice game for House Rules.
 * Two dice in a cup, rolled in secret. Announce a score that beats the last one, truth or lie.
 * The next player believes it and rolls, or calls the bluff.
 *
 * Rule interpretations:
 * - Order, lowest to highest: 31 32 41 42 43 51 52 53 54 61 62 63 64 65, then 11 22 33 44 55 66, then 21 (Mia).
 * - An announcement must be strictly higher than the previous one.
 * - Call bluff: the liar loses if the real roll is lower than the announcement; otherwise the caller loses.
 * - After an announced Mia you cannot roll: call it, or believe it and lose 1 life without rolling.
 * - "Mia costs double": announced Mia caught lying, or calling a real Mia, loses 2 lives and drinks 2 sips.
 * - "Rolling 32 means everyone drinks" triggers on a real 32 when rolled (not when announced, since
 *   anyone could announce it). The roller shows the table, everyone drinks a sip, and the roller rolls again.
 * - The loser of a round starts the next one (or the next player still in, if they are out).
 */

/* ---------- pure logic (also used by the node test) ---------- */
const MiaLogic = (function () {
  'use strict';
  // Every value, lowest first. Codes are strings, higher die first.
  const ORDER = ['31', '32', '41', '42', '43', '51', '52', '53', '54', '61', '62', '63', '64', '65',
    '11', '22', '33', '44', '55', '66', '21'];

  const code = (a, b) => String(Math.max(a, b)) + String(Math.min(a, b));
  const rank = c => ORDER.indexOf(c);
  const compare = (a, b) => rank(a) - rank(b); // >0 when a beats b
  const isMia = c => c === '21';
  const isDouble = c => c[0] === c[1];
  const name = c => isMia(c) ? 'Mia' : isDouble(c) ? `Double ${c[0]}s` : '';
  // Values you may announce after `prev` (null = start of a round: anything).
  const above = prev => prev == null ? ORDER.slice() : ORDER.slice(rank(prev) + 1);

  /* Who loses when `caller` calls the bluff of `announcer`.
   * Returns { loser: 'announcer'|'caller', amount, lied } */
  function resolveCall(announced, actual, miaDouble) {
    const lied = compare(actual, announced) < 0;
    const amount = isMia(announced) && miaDouble ? 2 : 1;
    return { loser: lied ? 'announcer' : 'caller', amount, lied };
  }

  return { ORDER, code, rank, compare, isMia, isDouble, name, above, resolveCall };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MiaLogic;

/* ---------- game (browser only) ---------- */
if (typeof window !== 'undefined' && window.HR) (function () {
  'use strict';
  const L = MiaLogic;
  const { el, btn } = HR;

  let S = null; // game state, see newGame()
  HR.track(() => S);

  function newGame(players, opts) {
    S = {
      opts, // { lives, cheers32, miaDouble }
      players: players.map(p => ({ id: p.id, name: p.name, lives: opts.lives, sips: 0, out: false, outOrder: 0 })),
      turn: 0,          // id of the player whose turn it is
      round: [],        // announcements this round: { pid, value }
      actual: null,     // real dice under the cup from the last announcement: [a, b]
      roundNo: 1,
      outCount: 0,
      lastResult: '',   // one line about how the previous round ended
    };
    startTurn();
  }

  const P = id => S.players[id];
  const alive = () => S.players.filter(p => !p.out);
  function nextAlive(id) {
    const n = S.players.length;
    for (let i = 1; i <= n; i++) { const p = S.players[(id + i) % n]; if (!p.out) return p.id; }
    return id;
  }
  const last = () => S.round[S.round.length - 1] || null;

  /* ---------- shared bits ---------- */

  const livesText = n => HR.plural(n, 'life', 'lives');
  const bar = () => HR.turnBar(S.players, S.turn, p => p.out ? 'out' : String(p.lives));

  function valueLabel(c) {
    const n = L.name(c);
    return n ? `${c} (${n})` : c;
  }

  function history() {
    if (!S.round.length) {
      return S.lastResult ? el('ul', { class: 'log' }, el('li', null, S.lastResult)) : null;
    }
    return [
      el('h3', { class: 'label' }, `Round ${S.roundNo}`),
      el('ul', { class: 'log' }, S.round.map((a, i) =>
        el('li', { class: i === S.round.length - 1 ? 'now' : '' }, el('b', null, P(a.pid).name), ' ', valueLabel(a.value)))),
    ];
  }

  function target() {
    const a = last();
    if (!a) return el('div', { class: 'mia-target' }, el('span', { class: 'big' }, 'Free'), el('span', { class: 'who' }, 'Anything'));
    return el('div', { class: 'mia-target' },
      el('span', { class: 'big' }, a.value),
      el('span', { class: 'who' }, P(a.pid).name, L.name(a.value) ? [el('br'), L.name(a.value)] : null));
  }

  /* ---------- turn flow ---------- */

  async function startTurn() {
    const a = last();
    const note = a ? `${P(a.pid).name}: ${valueLabel(a.value)}` : null;
    await HR.handoff(P(S.turn).name, note);
    decide();
  }

  // Public-ish screen: what to beat, history, call or roll.
  function decide() {
    const a = last();
    const me = P(S.turn);
    let choices;
    if (!a) {
      choices = el('div', { class: 'choice-row' }, btn('Roll', roll));
    } else if (L.isMia(a.value)) {
      choices = [
        el('div', { class: 'choice-row' },
          btn('Call bluff', callBluff, 'danger'),
          btn('Believe (-1)', believeMia, 'ghost')),
      ];
    } else {
      choices = [
        el('div', { class: 'choice-row' },
          btn('Call bluff', callBluff, 'danger'),
          btn('Roll', roll)),
      ];
    }
    HR.render(
      bar(),
      el('p', { class: 'kicker' }, `${me.name} · ${livesText(me.lives)}`),
      target(),
      history(),
      choices);
  }

  function rollDice() { return [HR.rollDie(), HR.rollDie()]; }

  // Private: only the current player sees this.
  function roll() {
    const dice = rollDice();
    const c = L.code(dice[0], dice[1]);
    if (S.opts.cheers32 && c === '32') return cheers(dice);
    showRoll(dice);
  }

  function cheers(dice) {
    for (const p of alive()) p.sips += 1;
    HR.render(
      bar(),
      HR.title('32: everyone drinks'),
      el('div', { class: 'dice-row' }, dice.map(v => HR.dieEl(v, { size: 'lg', roll: true }))),
      btn('Roll again', roll));
  }

  function showRoll(dice) {
    const real = L.code(dice[0], dice[1]);
    const a = last();
    const options = L.above(a && a.value);
    const canTruth = options.includes(real);
    HR.render(el('div', { class: 'fade-in' },
      el('p', { class: 'kicker' }, `${P(S.turn).name} only`),
      HR.holdReveal(() => el('div', null,
        el('div', { class: 'dice-row' }, dice.map(v => HR.dieEl(v, { size: 'lg', roll: true }))),
        el('div', { class: 'mia-mine' },
          el('span', { class: 'big' }, real),
          L.name(real) ? el('span', { class: 'muted' }, ' ', L.name(real)) : null)),
        el('div', { class: 'dice-row' }, dice.map(() => HR.dieEl(1, { size: 'lg', hidden: true })))),
      canTruth
        ? btn(`Announce ${real}`, () => announce(real, dice))
        : el('p', { class: 'center bad' }, `Lower than ${a.value}`),
      el('h3', { class: 'label' }, canTruth ? 'Or lie' : 'Lie'),
      el('div', { class: 'mia-announce' }, options.map(v => {
        const truth = v === real;
        return el('button', {
          type: 'button', class: `btn ${truth ? 'ghost truth' : 'ghost'}`,
          onclick: () => announce(v, dice),
        }, el('span', { class: 'v' }, v), el('span', { class: 't' }, truth ? 'Truth' : (L.name(v) || '')));
      }))));
  }

  function announce(value, dice) {
    S.round.push({ pid: S.turn, value });
    S.actual = dice;
    S.turn = nextAlive(S.turn);
    startTurn();
  }

  /* ---------- round endings ---------- */

  function lose(id, amount) {
    const p = P(id);
    p.lives = Math.max(0, p.lives - amount);
    p.sips += amount;
    if (p.lives === 0) { p.out = true; p.outOrder = ++S.outCount; }
  }

  function callBluff() {
    const a = last();
    const actual = L.code(S.actual[0], S.actual[1]);
    const r = L.resolveCall(a.value, actual, S.opts.miaDouble);
    const loserId = r.loser === 'announcer' ? a.pid : S.turn;
    const announcer = P(a.pid);
    lose(loserId, r.amount);
    const loser = P(loserId);
    showResult({
      head: r.lied ? 'Lie' : 'Truth',
      dice: S.actual,
      vs: [['Said', a.value, announcer.name], ['Real', actual, L.name(actual) || '']],
      loser, amount: r.amount,
      summary: `${loser.name} lost ${livesText(r.amount)}`,
    });
  }

  function believeMia() {
    const a = last();
    const me = P(S.turn);
    lose(me.id, 1);
    showResult({
      head: 'Mia stands',
      dice: null,
      loser: me, amount: 1,
      summary: `${me.name} lost 1 life`,
    });
  }

  function showResult({ head, dice, vs, loser, amount, summary }) {
    S.lastResult = summary;
    const left = alive();
    const over = left.length <= 1;
    const starter = loser.out ? nextAlive(loser.id) : loser.id;
    S.turn = loser.id;
    HR.render(
      HR.turnBar(S.players, loser.id, p => p.out ? 'out' : String(p.lives)),
      HR.title(head),
      dice ? el('div', { class: 'dice-row' }, dice.map(v => HR.dieEl(v, { size: 'lg', roll: true }))) : null,
      vs ? el('div', { class: 'mia-vs' }, vs.map(([lab, v, sub]) =>
        el('div', null, el('p', { class: 'label' }, lab), el('div', { class: 'big' }, v), el('div', { class: 'muted' }, sub)))) : null,
      el('div', { class: 'result lose' },
        el('b', null, loser.name), ` drinks ${amount}`,
        loser.out ? el('div', { class: 'bad' }, 'Out') : el('div', { class: 'muted' }, `${livesText(loser.lives)} left`)),
      history(),
      over
        ? btn('Winner', finish)
        : btn(`Next: ${P(starter).name}`, () => {
          S.round = []; S.actual = null; S.roundNo++; S.turn = starter;
          startTurn();
        }));
  }

  function finish() {
    const winner = alive()[0] || S.players[0];
    const ranked = S.players.slice().sort((a, b) => {
      if (a.out !== b.out) return a.out ? 1 : -1;
      return b.outOrder - a.outOrder; // eliminated later ranks higher
    });
    HR.end({
      title: `${winner.name} wins`,
      sub: HR.plural(S.roundNo, 'round'),
      rows: ranked.map((p, i) => [`${i + 1}. ${p.name}`, `${p.out ? 'out' : livesText(p.lives)} · ${HR.sips(p.sips)}`]),
    });
  }

  /* ---------- setup ---------- */

  HR.setup({
    game: 'Mia',
    min: 2, max: 10,
    options: [
      { id: 'lives', label: 'Lives', type: 'choice', choices: [[3, '3'], [6, '6']], default: 6 },
      { id: 'miaDouble', label: 'Mia costs double', type: 'toggle', default: true },
      { id: 'cheers32', label: 'Rolled 32: all drink', type: 'toggle', default: false },
    ],
    onStart: newGame,
  });
})();
