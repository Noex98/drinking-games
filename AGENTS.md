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

## How we use git

- **No branches, no pull requests.** Everyone works on `main` and pushes straight to it.
- **AI agents: push every change straight to `main` without asking.** When you've made a change and checked it works, commit and push it right away. Don't ask for permission to commit or push. This standing permission covers this repo only, and the "never commit" rules above still apply.
- **Get the latest first:** pull before starting work and again right before pushing, so you don't overwrite the other person's changes.
- Commit small, finished pieces with a plain-English message saying what changed ("Add Kings Cup card list"), and push when it works.
- If a pull brings in a conflict, the agent sorts it out and keeps both people's work, then explains in one sentence what happened. Never force-push, and never throw away someone else's changes.

## Talking to the people working here (for AI agents)

The people using this repo are mostly **not developers**. Unless the user says they are a developer:

- **Explain git in plain words**, step by step, as what it means for them: "I'm saving your changes", "I'm getting Attila's latest changes", "I'm putting it live: it'll be on the site in about a minute".
- Do the git work for them rather than handing them commands to run. If they must do something themselves, give one simple step at a time.
- **Leave out technical detail**: no commit hashes, branch names, diffs, terminal output or jargon (rebase, merge, HEAD, origin…). Say what happened and what it means for them.
- After pushing, say it's live and give the link: https://noex98.github.io/drinking-games/
- If something goes wrong, say what it means in plain words and what you're doing about it.

If the user says they are a developer, normal technical detail is fine.

## Working here

- `main` is live: every push is published to GitHub Pages within about a minute. Make sure pages load and games run before pushing.
- Keep it small and readable. No dependencies, no build tooling, no external scripts beyond the Google Fonts already used.
- Copyrighted material (song audio, lyrics, other apps' text or artwork) does not go in. Music games reference the song; players play it themselves.
- Content is for adults (18+). Keep an alcohol-free way to play in mind, since the app stores will require it.
