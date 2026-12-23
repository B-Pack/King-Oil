# Development status

## Milestone 2 · Local game ready for review

Work is on the local `milestone-2` branch, based on `546fe5e`. Only Milestone 1 was requested on GitHub. No changes were made to the remote main branch, the Oracle VPS or existing infrastructure.

- Two to four players can join a shared 3D table. The first remaining joined player or TV host can start once every seat is connected and ready. A synchronized spinner chooses the first buyer. The highest unique starting purchase determines the first regular turn.
- The server persists every pending reveal. Only the active phone can press Continue. Time, local skip, reduced motion, pausing, reconnecting and restarting leave that decision with the player. A lost phone must reconnect using the same browser profile and origin.
- Play includes the finite bank, 32 Wildcat cards, multi-property drilling, fire, pipeline placement and payments, private offers and counters, emergency sales, bankruptcy, timed auctions and both endings. The controller includes six tabs and an illustrated rulebook. The postgame report includes score components, cash, assets, pipeline payments, net worth, drilling outcomes and a timeline with player filters.
- The original disc module is unchanged. The server protects hidden settings, deck order and live financial records. The model and several physical rules remain provisional. Read the [rules and decisions](docs/GAME_DESIGN.md), [architecture](docs/ARCHITECTURE.md) and [survey](docs/CALIBRATION.md) before changing them.
- Local checks include frozen install, strict types, lint, a production build, 47 Vitest cases including six full games, three Playwright tests and both simulation audits. See [test evidence and physical checks](docs/TESTING.md). The review gallery distinguishes live gameplay from test saves.

## Resume here

1. Read `AGENTS.md`, `King-Oil-Codex-Update.md` and the [roadmap](docs/ROADMAP.md). Follow the [VS Code and local play instructions](README.md) with Node 24 and pnpm 11.25.0. Preserve the SQLite database before upgrading. A practice save retains cash, land and drilled sites. Regular play resumes at a fresh Wildcat.
2. Run `pnpm check`, `pnpm build`, `node King-Oil-Discs.mjs`, `pnpm audit:map` and `pnpm test:e2e`. Use the original checkout with `refs/01-board.webp` for the numbered photo overlay. The standalone ZIP excludes the raw photographs.
3. Collect feedback and physical readings. Keep map and disc changes versioned for old saves. Milestone 3 covers two synchronized displays, four independent phones, Safari, remote recovery, accessibility, performance and a restore rehearsal.
4. Keep deployment separate. Follow the [deployment notes](docs/DEPLOYMENT.md) only after explicit authorization and the infrastructure handoff. The later instructions use an existing managed tunnel.

## Milestone 1 · Reviewed and published

The [milestone-1 branch](https://github.com/B-Pack/King-Oil/tree/milestone-1) was pushed and verified at `546fe5e` on top of `40cd191`. It preserves the original local two-player milestone. The build brief and 13 photographs informed the shared 18-property, 169-socket map, 3D table, QR invitation, phone previews, confirmed drill and recovery. Its 21 Vitest tests, two Playwright tests, production build and both map audits passed.
