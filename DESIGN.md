# House Rules: design direction

## What was wrong with v0.1 ("AI slop")
Common tells of AI-generated UI, according to practitioner guides ([925 Studios](https://www.925studios.co/blog/ai-slop-design-tells), [Laith0003 ban list](https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list), [Fountain Institute](https://pages.thefountaininstitute.com/posts/7-tells-that-a-ui-is-ai-generated), [dev.to](https://dev.to/alanwest/how-to-fix-the-ai-generated-look-in-your-frontend-1ahh), [impeccable anti-patterns](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns)). v0.1 had almost all of them:
- dark navy background with blurry gradient "aurora" blobs
- glassmorphism (blurred sticky header, blurred overlay)
- emoji used as icons everywhere
- everything in rounded cards, in a uniform grid
- pill badges and pill chips
- gradient buttons, glow rings, hover lift
- system-ui font with an oversized headline and one accent-coloured word
- uppercase tracked "eyebrow" label above the hero
- generic hero → search → filter → card grid layout

## Direction for v0.2: "the bodega rulebook"
The product is a **rulebook**, so it should look like one. Think of a printed rule booklet, a bodega menu board or a beer mat, not a SaaS dashboard.

- **Paper and ink.** Warm off-white paper, near-black ink, and one strong Danish red. No gradients, glows or blur.
- **Type with a point of view.** A condensed signage display face for headings (Big Shoulders Display), a readable book serif for rules (Newsreader), and a mono face for numbers and metadata (IBM Plex Mono). Fallbacks: condensed Helvetica, Georgia, Menlo.
- **An index, not a card grid.** The catalog is a numbered table of contents with dotted leaders, like a menu.
- **Print details.** Hairline rules, section marks (§), a drop cap, margin notes, a red rubber "stamp" for confirmations.
- **Tally marks for votes**, as you'd count them on a beer mat.
- **No emoji.** Card suits (♠ ♥ ♦ ♣) are the only symbols.
- **Square corners.** Hard offset shadows only where something should feel like a physical object (the playing card).

## Current direction (chosen 2026-12-15): "dark nightlife"
The paper "bodega rulebook" look was rejected. The team picked dark nightlife instead:
- **Near-black, flat.** Background #0c0c0b and panels #161615 with hairline borders. No navy, gradients, glow or blur, so it stays clear of the AI-slop tells above.
- **One acid accent (#d8ff3c)** for hover, selected filters, rule numbers and highlights. Nothing else is coloured.
- **Type:** Big Shoulders Display (condensed signage) for game names, Archivo for body text, IBM Plex Mono for labels and metadata.
- **Square corners,** with a thin accent bar on top of game pages.

## Current default: Neon lite (de-slopped), Dec 2026
- Flat near-black `#0b0a0d`. No radial haze, no glow (no text-shadow, box-shadow or drop-shadow), rounded corners everywhere (14px big boxes, 10px controls, 6px checkboxes, round slider thumb and player chips); nothing square.
- Colour carries meaning only: each category has a colour (cards red, dice cyan, cups yellow, music purple, no gear green), shown on the game icon and on its filter button, which doubles as the legend.
- One action accent: pink `#ff4fb8` (headline dot, Play buttons, active tab, rule numbers).
- Rows are neutral; the category colour appears on the border only on hover.
- Theme lives in `themes/themes.css` (`t-neonlite`) and is the default; the other explorations are in `themes/index.html`.

## Name and icons (Dec 2026)
- The app is called **AJ Games** (page titles, heading, pink "AJ" tab icon).
- Game icons are duotone drawings (soft tinted fill + outline) on a rounded tile tinted in the category colour. Still no glow or gradients. Drawings live in `ICONS` in `index.html`; tile styles at the end of `themes/themes.css`.

## Look & feel (Dec 2026)
- **Motion:** screens ease in, cards flip in 3D, dice tumble, Party cards are dealt in, buttons press down. All off with "reduce motion".
- **Sound & vibration:** synthesised in code (`AJ.sfx` in `app.js`), no audio files. Mute switch in the game top bar and on the Players page.
- **Celebrations:** confetti on end screens and Party duels (`AJ.confetti`).
- **Thumb-friendly:** in games, the buttons at the end of a screen go in a dock pinned to the bottom (`HR.render` in `shared.js`).
- **Player colours:** each player gets a colour by seat (`HR.color`), used on badges, turn chips, pass-the-phone and Party names.
- **Pass the phone:** full screen in the next player's colour, tap anywhere.
- **Rules pages:** icon tile + quick facts (players, gear, playable on phone).
- **Splash:** animated AJ logo when the installed app opens.

## Usability (Dec 2026)
- **Players first:** with no saved players the main page shows "Who's playing?". Saved players show as one line in game setup, with Edit.
- **Settings in games:** Drinks/Points and sound switches on every game's setup screen.
- **What should we play?** (`#pick`): players, gear and vibe give the 3 best games.
- **Play again:** last 3 games played at the top of the main page (`aj.recent`).
- **Undo:** every game calls `HR.track(() => S)`; `HR.render` keeps state copies; Undo in the top bar.
- **Hold to peek:** secret dice in Liar's Dice and Mia (`HR.holdReveal`).
- **Screen stays on** during games (Wake Lock).

## More features (Dec 2026)
- **New phone games:** Truth or Drink, Paranoia (secret question + coin flip), Screw the Dealer (tracks played cards), Beer Pong referee (tap the hit cup, streaks, re-racks). Questions live in `play/more-prompts.js`.
- **Party tools** (`AJ.tools` in app.js): "Who drinks?" wheel (players or fate), countdown timer, coin flip. Button in every game's top bar and next to Players on the main page.
- **My cards** (`play/packs.html`): write cards (dare, everyone, never have I ever, most likely to, truth), switch packs on or off, share a pack as a link. The pack sits in the link's `#` part, so it never reaches a server. Games show a "My cards" toggle when you have cards for them (`HR.packCards`).
- **Share results:** end screens draw a 1080x1350 picture and open the share sheet (`HR.resultsImage`).
- **House rules:** each rules page has "Your house rules" (saved in `aj.house`); the game's setup screen repeats them.
