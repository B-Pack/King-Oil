# Development status

## Milestone 1 complete · Waiting for visual review

Local branch `milestone-1` starts from `40cd191`. No remote push, publication or VPS access. Stop here until the owner reviews the board, controls and drilling sequence. No production credentials are needed.

### What works

- Read the full build brief and inspected the 13 supplied photographs. The shared survey assigns 169 unique sockets to 18 properties. Both the interactive 3D table and phone map use it. The overhead overlay and [audit](docs/CALIBRATION.md) show no count mismatches.
- Host one display and join two independent phones by QR or code. Ready up, buy properties, preview a site, confirm a drill and watch the same server-timed reveal. The table keeps a cap or derrick. Both clients receive the next turn and saved balance appropriate to their role.
- The Socket.IO server stores secret settings, authoritative state, accepted command IDs, events and ledger entries in SQLite. It uses the supplied `King-Oil-Discs.mjs` unchanged. Clients recover after reload and process restart. See [architecture](docs/ARCHITECTURE.md) and [server recovery](docs/SERVER.md).

### Verification

Frozen install, lint, strict type checks, all 21 Vitest cases, production build, both Playwright tests and both map audits passed. The additional screenshot run captured all four outcomes. Local Compose configuration was checked without launching a container. See [test results and limitations](docs/TESTING.md). The browser proxy required a split QR destination and loopback browser test. Physical Wi-Fi devices and Safari remain to be checked.

### Resume here

1. Read `AGENTS.md`, `King-Oil-Codex-Update.md`, [rules and decisions](docs/GAME_DESIGN.md) and the [roadmap](docs/ROADMAP.md). Use Node 24 and pnpm 11.25.0. Follow the [local playthrough](README.md). Keep the same database path for recovery.
2. For regression checks run `pnpm check`, `pnpm build`, `node King-Oil-Discs.mjs`, `pnpm audit:map` and `pnpm test:e2e`. Regenerate the local numbered overlay using the original checkout with `refs/01-board.webp`. The source ZIP excludes the raw photos.
3. After review, incorporate board feedback and verify the provisional disc mapping with physical measurements. Record any change as a versioned map or simulator and preserve saved games. The review uses one drill per turn, a random start on equal-priced land and a conservative practice stopping rule. Full Wildcat play, fire, pipeline payments, trades, auctions, bankruptcy, scoring and four seats remain ahead.
4. Deployment is a separate decision. Follow [deployment notes](docs/DEPLOYMENT.md) and obtain the owner's handoff report and explicit authorization first. The later instructions use the existing managed tunnel and supersede the original Caddy proposal. No external service was changed.
