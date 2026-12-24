# Development status

## Milestone 3 · Solo and mixed play ready for review

The owner moved computer opponents ahead of the hardware review. The local `milestone-3` branch builds on the merged Milestone 2 code. **No Milestone 3 publication or production deployment has been made.** The owner confirmed the Milestone 2 site is live, and the public HTTPS address served the game page.

- **Play solo** opens a private room immediately with one human and one to three computers. Choose Easy, Medium or Hard for each one. Desktop has the 3D table and controller together. Phones can switch between the controls and 3D board. A map pick previews a choice and still needs confirmation.
- **Host game → Add computer** fills vacant seats before play. Each room needs at least one human and holds at most four companies. The host and first human to join can start the ready table. The opening spinner includes all companies. Computers confirm their own results only. No timeout can confirm a human result.
- Computer turns run in the server and use the ordinary transaction path. No computer receives a login, a private deck, another company's private ledger or disc positions. They respond to offers and handle auctions. They do not initiate trades. Solo and hosted games both require the server. Pause before breaking away from an auction to freeze its deadline.
- Passed the frozen install, production build, ESLint, strict TypeScript, 65 tests in seven suites, all six Chromium browser tests, the original disc CLI and the unchanged map audit. In a separate development exercise 360 simulated games finished. The owner-only preview passed solo recovery and mixed starts over polling and WebSocket after workspace wake. See [test evidence](docs/TESTING.md).

## Milestone 2 · Public deployment

[PR #2](https://github.com/B-Pack/King-Oil/pull/2) merged into `main` at `ea43f2b`. The game changes are in `04cc96c`. The follow-up work updates CI for this repository’s Git object format and adds native server image tests. The owner authorized a Milestone 2 VPS test. The infrastructure handoff has been reviewed. The [release workflow](https://github.com/B-Pack/King-Oil/actions/runs/51376477511) published `v0.2.0-rc.1` for ARM64 and AMD64. The release candidate, PR and main passed CI. The published image also passed the local UID 1000, polling and WebSocket tests. The owner approved public access. GitHub [deployed the frontend](https://github.com/B-Pack/King-Oil/actions/runs/51472708670) from the separate `gh-pages` branch at `9cb5a40`. Only 21 compiled web files, `CNAME` and `.nojekyll` went into the publication. Pages reports a successful build and the custom domain `oil.packfam.ca`.

The public API now returns a successful game health response. Headless Chromium used the exact published files from a local copy at the intended HTTPS origin against the live API. The QR destination, two independent controllers, first-player start, spinner, purchases, card, confirmed drill, reload with the same cash, active-only Continue and next turn passed. Both polling and WebSocket traffic were observed. No direct host access was needed for these external tests. The host image digest has not been independently inspected.

- Two to four players can join a shared 3D table. The first remaining joined player or TV host can start once every seat is connected and ready. A synchronized spinner chooses the first buyer. The highest unique starting purchase determines the first regular turn.
- The server persists every pending reveal. Only the active phone can press Continue. Time, local skip, reduced motion, pausing, reconnecting and restarting leave that decision with the player. A lost phone must reconnect using the same browser profile and origin.
- Play includes the finite bank, 32 Wildcat cards, multi-property drilling, fire, pipeline placement and payments, private offers and counters, emergency sales, bankruptcy, timed auctions and both endings. The controller includes six tabs and an illustrated rulebook. The postgame report includes score components, cash, assets, pipeline payments, net worth, drilling outcomes and a timeline with player filters.
- The original disc module is unchanged. The server protects hidden settings, deck order and live financial records. The model and several physical rules remain provisional. Read the [rules and decisions](docs/GAME_DESIGN.md), [architecture](docs/ARCHITECTURE.md) and [survey](docs/CALIBRATION.md) before changing them.
- Local checks include frozen install, strict types, lint, a production build, 47 Vitest cases including six full games, three Playwright tests and both simulation audits. See [test evidence and physical checks](docs/TESTING.md). The review gallery distinguishes live gameplay from test saves.

## Resume here

1. Read `AGENTS.md`, `King-Oil-Codex-Update.md` and the [roadmap](docs/ROADMAP.md). Follow the [VS Code and local play instructions](README.md) with Node 24 and pnpm 11.25.0. Preserve the SQLite database before upgrading. A practice save retains cash, land and drilled sites. Regular play resumes at a fresh Wildcat.
2. Run `pnpm check`, `pnpm build`, `node King-Oil-Discs.mjs`, `pnpm audit:map` and `pnpm test:e2e`. Use the original checkout with `refs/01-board.webp` for the numbered photo overlay. The standalone ZIP excludes the raw photographs.
3. Review solo pacing and difficulty and test a mixed table on real devices. The original hardware review remains open, including two synchronized displays, four independent phones, Safari, remote recovery, accessibility, performance and a restore rehearsal. Keep map and disc changes versioned for old saves.
4. Keep Milestone 2 live until release approval. For an authorized release, review the Milestone 3 branch, test a versioned ARM64 and AMD64 image, back up the database, verify the matching API first, then update the frontend. Old hosted rooms remain human-only unless the host adds computers before starting. Refresh older clients so they display the new roles.

## Milestone 1 · Reviewed and published

The [milestone-1 branch](https://github.com/B-Pack/King-Oil/tree/milestone-1) was pushed and verified at `546fe5e` on top of `40cd191`. It preserves the original local two-player milestone. The build brief and 13 photographs informed the shared 18-property, 169-socket map, 3D table, QR invitation, phone previews, confirmed drill and recovery. Its 21 Vitest tests, two Playwright tests, production build and both map audits passed.
