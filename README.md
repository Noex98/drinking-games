# AJ Games (prototype)

Plain HTML, CSS and JavaScript. No build step, no dependencies.

- `index.html` – the catalog: games, favourites, your own games, players
- `play/` – the playable games (one `.html` + `.js` per game, shared engine in `shared.js`, styles in `play.css`)
- `play/party.html` – Party mode: mixed dares, group cards, lasting rules, mini-games and duels. Cards live in `play/party-cards.js`
- `themes/` – theme explorations; `themes/index.html` is the gallery. The default look is `t-neonlite`
- `DESIGN.md` – design rules
- `app.js` – loaded on every page: 18+ welcome, Drinks/Points penalty switch (points mode rewords every "drink"/"sip"), water-break reminder, install-as-app
- `sw.js` + `manifest.webmanifest` + `icons/` – make it installable and playable offline. Add new files to the list in `sw.js` and bump its `VERSION`

## Run locally

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765

## Live site

Every push to `main` is published by GitHub Pages.
