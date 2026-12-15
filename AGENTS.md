# AGENTS.md

Instructions for anyone (people and AI coding agents) working in this repo.

## What this is

A **prototype** for an upcoming **Expo app** (iOS, Android and web): a catalog of drinking games with rules, versions, house rules and games you can play on one phone.

- The idea is locked in. This repo is for shaping the product (screens, flows, game logic, look and feel), not for exploring other ideas.
- It stays **plain HTML, CSS and JavaScript**: no build step, no frameworks, no packages. The real app will be built in Expo later, so don't spend effort on production architecture here.
- Game logic and content (rules, decks, prompts, variants) should stay easy to lift into the Expo app later.

See `README.md` for how to run it and `DESIGN.md` for the design rules.

## This repo is PUBLIC

Everything committed here is visible to anyone on the internet, including the full git history, and is published to GitHub Pages. Deleting something in a later commit does **not** remove it.

**Never commit:**
- Secrets of any kind: API keys, tokens, passwords, `.env` files, credentials, private URLs or tunnel links.
- Personal data: real names, emails, phone numbers, addresses, or anything about real people (use made-up player names in examples and tests).
- Business notes: idea docs, research, strategy, pricing, revenue, competitor analysis, meeting notes, or anything about the company or the people behind it. Those live outside this repo.
- Anything you wouldn't want a stranger to read.

**Before every commit:** check `git diff --staged` for any of the above. If something sensitive was already pushed, tell the repo owner straight away: the secret must be revoked or changed, because rewriting history is not enough once it's public.

## Working here

- `main` is live: every push is published to GitHub Pages within about a minute. Make sure pages load and games run before pushing.
- Keep it small and readable. No dependencies, no build tooling, no external scripts beyond the Google Fonts already used.
- Copyrighted material (song audio, lyrics, other apps' text or artwork) does not go in. Music games reference the song; players play it themselves.
- Content is for adults (18+). Keep an alcohol-free way to play in mind, since the app stores will require it.
