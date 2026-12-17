/* My card packs: write your own cards for Party mode, Never Have I Ever, Most Likely To and Truth or Drink,
 * switch packs on or off, and share a pack as a link. The whole pack travels in the link's # part,
 * so it never reaches a server. Saved in localStorage 'aj.packs' (helpers in shared.js). */
(function () {
  'use strict';
  const { el, btn } = HR;
  const MAX_CARDS = 150, MAX_LEN = 220;
  const typeLabel = t => (HR.PACK_TYPES.find(x => x[0] === t) || [, t])[1];
  const uid = () => Math.random().toString(36).slice(2, 9);

  /* ---------- share links ---------- */
  const toB64 = str => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const TYPES = HR.PACK_TYPES.map(t => t[0]);
  function encode(pack) {
    return toB64(JSON.stringify({ n: pack.name, c: pack.cards.map(c => [TYPES.indexOf(c.type), c.text]) }));
  }
  function decode(code) {
    const d = JSON.parse(fromB64(code));
    const cards = (d.c || []).slice(0, MAX_CARDS)
      .map(([t, text]) => ({ type: TYPES[t], text: String(text || '').slice(0, MAX_LEN).trim() }))
      .filter(c => c.type && c.text);
    return { id: uid(), name: String(d.n || 'Shared pack').slice(0, 40), on: true, cards };
  }
  async function share(pack) {
    const url = `${location.origin}${location.pathname}#import=${encode(pack)}`;
    const text = `Play my "${pack.name}" cards on AJ Games`;
    if (navigator.share) { try { await navigator.share({ title: pack.name, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in your group chat.'); return; } catch {}
    const box = el('textarea', { class: 'pk-link', readonly: '' }); box.value = url;
    HR.render(HR.title('Share link'), el('p', { class: 'sub' }, 'Copy this and send it to your friends.'), box, btn('Done', home));
    box.select();
  }
  function toast(msg) {
    const t = el('div', { class: 'pk-toast', role: 'status' }, msg);
    document.body.append(t);
    setTimeout(() => t.remove(), 2600);
  }

  /* ---------- screens ---------- */
  function home() {
    const packs = HR.packs();
    HR.render(
      HR.title('My cards'),
      el('p', { class: 'sub' }, 'Write your own cards. Packs that are on get mixed into Party mode, Never Have I Ever, Most Likely To and Truth or Drink: tick "My cards" in the game setup.'),
      packs.length
        ? el('ul', { class: 'pk-list' }, packs.map(p => el('li', { class: `pk-item${p.on === false ? ' off' : ''}` },
          el('button', { type: 'button', class: 'pk-open', onclick: () => edit(p.id) },
            el('b', null, p.name), el('span', null, `${HR.plural(p.cards.length, 'card')}${p.on === false ? ' · off' : ''}`)),
          el('button', { type: 'button', class: 'pk-sw', role: 'switch', 'aria-checked': String(p.on !== false), 'aria-label': `${p.name} on`,
            onclick: () => { const all = HR.packs(); const q = all.find(x => x.id === p.id); q.on = q.on === false; HR.savePacks(all); home(); } }))))
        : el('div', { class: 'pk-empty' }, el('b', null, 'No packs yet'), el('span', null, 'Inside jokes, house dares, questions about your crew: make it yours.')),
      btn('+ New pack', () => { const all = HR.packs(); const p = { id: uid(), name: 'My pack', on: true, cards: [] }; all.push(p); HR.savePacks(all); edit(p.id); }),
    );
  }

  function edit(id) {
    const all = HR.packs();
    const p = all.find(x => x.id === id);
    if (!p) return home();
    const save = () => HR.savePacks(all);
    let type = edit.lastType || 'dare';
    const name = el('input', { class: 'pk-name', value: p.name, maxlength: '40', 'aria-label': 'Pack name' });
    name.addEventListener('input', () => { p.name = name.value.trim() || 'My pack'; save(); });
    const help = el('p', { class: 'muted small pk-help' });
    const typeRow = el('div', { class: 'pk-types', role: 'radiogroup', 'aria-label': 'Card type' });
    const input = el('textarea', { class: 'pk-input', rows: '3', maxlength: String(MAX_LEN), placeholder: 'Write a card…' });
    const list = el('ol', { class: 'pk-cards' });
    function paintTypes() {
      typeRow.replaceChildren(...HR.PACK_TYPES.map(([t, label]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(t === type),
        onclick: () => { type = edit.lastType = t; paintTypes(); input.focus(); } }, label)));
      help.textContent = HR.PACK_TYPES.find(x => x[0] === type)[2];
    }
    function paintList() {
      list.replaceChildren(...p.cards.map((c, i) => el('li', null,
        el('span', { class: 'pk-t' }, typeLabel(c.type)), el('span', { class: 'pk-x-text' }, c.text),
        el('button', { type: 'button', class: 'pk-del', 'aria-label': 'Delete card', onclick: () => { p.cards.splice(i, 1); save(); paintList(); } }, '×'))).reverse());
      count.textContent = HR.plural(p.cards.length, 'card');
    }
    const count = el('span', { class: 'label' });
    function add() {
      const text = input.value.replace(/\s+/g, ' ').trim();
      if (!text) return input.focus();
      if (p.cards.length >= MAX_CARDS) return toast(`A pack holds up to ${MAX_CARDS} cards.`);
      p.cards.push({ type, text }); save();
      input.value = ''; input.focus();
      paintList();
    }
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } });
    paintTypes();
    HR.render(
      el('button', { type: 'button', class: 'linkish pk-back', onclick: home }, '← All packs'),
      name,
      el('h3', { class: 'label' }, 'Card type'), typeRow, help,
      input,
      el('button', { type: 'button', class: 'btn pk-add', onclick: add }, 'Add card'),
      el('div', { class: 'pk-head' }, count),
      list,
      el('div', { class: 'pk-foot' },
        el('button', { type: 'button', class: 'linkish', onclick: async () => {
          if (await HR.confirm(`Delete "${p.name}" and its ${HR.plural(p.cards.length, 'card')}?`, 'Delete')) { HR.savePacks(HR.packs().filter(x => x.id !== p.id)); home(); }
        } }, 'Delete pack')),
      el('div', { class: 'btn-row', 'data-dock': '' },
        btn('Share', () => p.cards.length ? share(p) : toast('Add some cards first.'), 'ghost'),
        btn('Done', home)),
    );
    paintList();
  }

  function offerImport(code) {
    let pack;
    try { pack = decode(code); } catch { pack = null; }
    history.replaceState(null, '', location.pathname);
    if (!pack || !pack.cards.length) { toast('That link is broken or empty.'); return home(); }
    const counts = HR.PACK_TYPES.map(([t, label]) => [label, pack.cards.filter(c => c.type === t).length]).filter(x => x[1]);
    HR.render(
      el('p', { class: 'kicker' }, 'Someone shared cards with you'),
      HR.title(pack.name),
      el('p', { class: 'sub' }, counts.map(([l, n]) => `${n} × ${l}`).join(' · ')),
      el('ol', { class: 'pk-cards preview' }, pack.cards.slice(0, 6).map(c => el('li', null, el('span', { class: 'pk-t' }, typeLabel(c.type)), el('span', { class: 'pk-x-text' }, c.text)))),
      pack.cards.length > 6 ? el('p', { class: 'muted small center' }, `+ ${pack.cards.length - 6} more`) : null,
      el('div', { class: 'btn-row', 'data-dock': '' },
        btn('No thanks', home, 'ghost'),
        btn('Add pack', () => { const all = HR.packs(); all.push(pack); HR.savePacks(all); toast(`"${pack.name}" added.`); home(); })),
    );
  }

  const m = /#import=([\w-]+)/.exec(location.hash);
  if (m) offerImport(m[1]); else home();
})();
