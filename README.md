# Drinking games (prototype)

Plain HTML, CSS and JavaScript. No build step, no dependencies.

- `index.html` – the catalog: games, favourites, your own games, players
- `play/` – the playable games (one `.html` + `.js` per game, shared engine in `shared.js`, styles in `play.css`)
- `themes/` – theme explorations; `themes/index.html` is the gallery. The default look is `t-neonlite`
- `DESIGN.md` – design rules

## Run locally

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765

## Live site

Every push to `main` is published by GitHub Pages.
