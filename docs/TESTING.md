# Test report

## Configurable expansion · v0.6.0

Local testing used Node 24.22.3, pnpm 11.25.0 and Chromium 156 on Linux. The release checks include the following.

- Lint, strict TypeScript and 212 tests in 24 files passed. The integration suite covers live clients, all eleven roster sizes, twelve separate seat credentials, private signals and auction limits, reconnects, SQLite recovery, multi-property bankruptcy auctions, deadlines, equal-opportunity round boundaries and simultaneous attempts. Future modules remain excluded from v1.
- The original disc program evaluated 580,608 site outcomes over 1,728 settings. Its 336 ring positions are distinct from the 169 sockets used on the measured map. The map audit left the existing calibration unchanged.
- The production Vite build and Compose configuration validation passed. The offline archive ran from a fresh extraction with a disposable home directory. Its health check and browser tests passed with outside requests blocked. The two-player test covered handoff privacy and recovery. A second test imported the twelve-seat Moderate preset, switched between all twelve players, reloaded before the seventh acceptance, bought twelve different properties and reached the first regular draw.
- All 19 Chromium scenarios passed. The main suite completed 18 in 8.2 minutes. The additional 12-company Moderate test passed separately on both the local server and the packaged edition. The first Chromium run exposed a spinner test reading the winner prematurely and a pause racing a fast computer. The test now waits for the announced player. The server checks recent computer-only events before allowing a solo pause to cross a revision. A new regression test rejects stale speed changes, resumes and pauses spanning human input.
- A clean copy of the tracked source without the photo folder or reference archive passed a frozen offline install using the existing package cache. It built successfully and ran the disc and calibration tools. The Moderate comparison preset reproduced the seed zero simulation exactly over 220 turns, apart from its scenario label and measured execution time.
- The [simulation report](BALANCE.md) distinguishes playtest pacing from elapsed compute time. Reproduce the five comparisons by importing the files in `docs/balance/presets`. Use the same number of players, strategy rotation and numeric seed range when comparing runs.

### Recheck locally

```sh
pnpm install --frozen-lockfile
node King-Oil-Discs.mjs
pnpm audit:map
git diff --exit-code docs/CALIBRATION.md
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm pack:offline
docker compose --env-file infrastructure/.env.example -f infrastructure/compose.yaml config --quiet
```

To exercise a freshly extracted offline edition, launch it in a disposable user profile, then run `TEST_OFFLINE_KIT=1 pnpm exec playwright test tests/shared.spec.ts tests/expansion.spec.ts -g 'one phone passes|the Moderate preset'`. Set `CAPTURE_DIR` to a local folder for screenshots. The desktop and touch tests use local Chromium with software rendering. They do not establish performance on real phones, iOS or Android installation, Windows launcher behavior, remote latency, physical board accuracy or human game length. Native container releases and deployment were outside this local review.

## Milestone 7 · v0.5.0

- Lint, strict type checking and 140 tests passed in 17 files. The disc simulation and map audit passed with no calibration changes.
- 15 Playwright tests passed in Chromium with a software WebGL renderer. Coverage includes handoff and reload, styles in both lobbies, replay controls, archive access, private stats, installation guidance, cache replacement and request exclusions.
- Ran a fresh copy of the offline ZIP on loopback with Node 24. The shared-device test blocked external requests and passed with local server state. A separate production-mode test used a disposable API and the Pages build to verify capability detection, solo play, viewer QR, polling and audio. A simulated offline reload displayed the rulebook.
- Phone-sized browser tests cannot certify real iOS or Android installation, wake behavior or GPU performance. Windows launcher and native device installation still need hands-on review.

## Milestones 5 and 6 · v0.4.0

Local review used Node.js 24.22.3, pnpm 11.25.0 and Chromium 156 on Linux. The main browser test used a software WebGL renderer, a 1360 × 850 display and two independent 390 × 844 touch contexts. The report ran at 1440 × 1100. Each test used a local Node server and a disposable SQLite database. See [local play and repeatable checks](../README.md).

## Results

| Check | Result |
|---|---|
| Frozen dependency install, ESLint, strict TypeScript and Vite build | Passed |
| Vitest | 125 passed in 15 suites |
| Playwright | 12 Chromium scenarios passed |
| Unchanged disc CLI | 580,608 evaluations across 336 positions, 1,728 distinct maps |
| Board audit | 292,032 evaluations across 169 sockets, 1,728 distinct maps. All 18 plot counts and $169,000 in land match. |

The [calibration report](CALIBRATION.md) covers the measurements and per-plot distribution. The largest residual was 2.45 corrected units at 15-03. No socket changed plots. The full-grid mean bill was $5,208.33. The playable-site mean was $5,196.58. The supplied model remains provisional.

## Milestones 5 and 6

- The tagged server build passed 120 tests. A later browser run exposed a race between a fast computer move and a pause. Five additional client tests cover a pause arriving after the board changes, duplicate suppression and rejection of stale decisions. A separate two-connection browser check inserted a speed change during the pause request. The browser retried once with the same command ID and the next revision. The table paused, then resumed with a single click. With software WebGL under load, two consecutive pause attempts reached the server after further bot actions. The bounded retry handled both conflicts and the server recorded one pause.

- `apps/server/src/viewers.test.ts` exercises four players, a host and two read-only displays, spectator privacy, reconnect, older saves, revocation, transfers, a failed transfer rollback and a restore with a trade pending. Spectators alone cannot keep a table active.
- The browser suite opens a second display and four touch controllers, reconnects the viewer, checks that the first-pick animation schedules decoded audio and verifies that muting stops subsequent cues. The sound unit tests cover every shared reveal type, fast drilling, reduced motion, pausing and skipping.
- Two test accounts save a profile, exchange a friend request, invite a player into a shared game and use a third device to take control. The old controller loses access. Server tests also cover blocking, score privacy, opt-in presence, shared proxy limits and invitation checks.
- Google and Steam tests use controlled provider responses. Email tests intercept messages. No live mail, identity or friend-list service is needed for these checks.
- A separate Linux WebKit 27.2 run with a touch viewport verified profile setup, joining a game and reload. Account layout had no horizontal overflow at 320, 375 and 430 CSS pixels. Chromium rendered the spectator WebGL canvas at 3840 × 2160 with no horizontal overflow. These runs used emulation and software rendering.
- The local Docker build reached a storage limit. The [tagged Actions run](https://github.com/B-Pack/King-Oil/actions/runs/51810572720) passed native AMD64 and ARM64 builds. Both images passed health, package version, origin filtering, SQLite room creation, polling and WebSocket resume. The published manifest was independently checked with `docker buildx imagetools inspect ghcr.io/b-pack/king-oil-server:v0.4.0`.
- The clean source archive passed frozen installation, production build, HTTP health and serving the app. Isolated browser checks with the new production web build passed the origin policy, sound loading, polling fallback, decoding the TV QR and opening a second display. The previous Pages bundle at `eca3426` could also host, join with two players, draw the first buyer, purchase and reload against v0.4.0. These checks used a disposable local API.

## Pages compatibility

The v0.4.0 Pages bundle was exercised against separate disposable production-mode servers. With the previous API from `f7eee5f`, the test hosted a game with two players, started the turn draw, checked decoded effects, bought land, reloaded the controller, started solo play and paused. With the v0.4.0 API, the test verified the watch link, decoded its QR code, connected the second display, checked the viewer count, selected a logo and started solo play. The tests used the production origins with local routing and kept the public database untouched.

## Automated coverage

- The survey, 3D layout and simulation suites check unique sites, plot containment, shared borders, bar placement and both simulated grids.
- Engine tests verify the cash inventory, starting allocations, 32-card inventory, reshuffle, opening order, declarations, drill outcomes, fee calculations, negotiated sales, fire and pipeline support. Private state and random inputs stay on the server during play.
- Six scripted games play through to the last solvent player or bank exhaustion with two, three and four companies. The policies use public choices and reproducible test inputs with the supplied simulator. They check ledger entries against running balances, total cash of $692,000 and recorded drill results. The report tests also check asset values, zero-sum pipeline payments and winning scores.
- Server tests cover simultaneous $500 bids, duplicate commands, late bids, auction pause, process recovery, unbid retirement, the next opening bid, common ownership, separate pipeline invoices and reconnecting during settlement. They also check credentials, personal ledger and offer privacy, transaction rollback, game expiry, backup recovery, practice-save migration and shutdown with an unfinished HTTP request.
- The first browser test decodes the actual QR image, joins by link and code, starts from the first phone and compares the spinner across devices. Only the active phone can continue. It checks land, cards, the searchable rules, preview cancellation, the drill result, cost and exposed bands. It refreshes the phone and restarts the server before acknowledging the result. All devices recover the same turn and the active player pays once.
- The second browser test scans the public bundle for private files and simulator code. The third uses a staged three-company auction and a saved 168-turn four-company game. It tests the alert over the rulebook, bidding, score charts, drilling outcomes, timeline, player filter and transaction-order table. These saves exist only in the test database.

## Milestone 4 checks

- The drilling test compares all 292,032 playable outcomes on Hard to the supplied simulation. Easier modes convert only dry holes. Live odds use public discoveries and exclude retired plots. A separate test verifies ordered places, ties and imported final reports.
- Rules and Socket.IO tests cover first access to auctions by human bidders, 15-second expiry, passing, reopening on a new plot, the legacy shared clock, timer opt-in, pause, restart, forfeit charges, fire losses, bankruptcy and the explicit fine. A skip across two computer turns stops at the next person and retains the transactions.
- Chromium tests cover the timed mixed lobby, phone 3D drilling and Wildcat controls, keeping the previous plot, turn totals, property zoom, the Bank tab during a computer drill, catching up through History, the fine, registration during play, standings, recorded results and clearing the lobby shortcut.
- Account tests use an in-memory mailbox. They cover registration, code expiry, failed guesses, password reset, invalidated sessions, allowed origins, history ownership, logout, restart and cleanup. Real email delivery requires a verified sender and a controlled inbox.
- A separate touch test selected land in portrait mode, confirmed in landscape and returned to portrait with the same balance and pending result. A clean archive installed, built, served the web bundle and shut down successfully. The Compose template passed offline validation. The private listener passed a solo and mixed lobby check using the configured HTTPS origin, HTTP polling and WebSocket. This is a private test environment with its own saves.

## Computer play evidence

- Nine seeded games exercise one, two and three computers with a scripted human, rotating the levels. They check a winner and conserved cash. Isolated policy tests cover trade responses, auction limits, drilling, cash reserves, fire losses and pipeline choices.
- Before the Milestone 4 trade changes, a separate Milestone 3 simulation used the supplied discs and projected seat views for 360 games. All finished, with 274 last-solvent wins and 86 empty-bank endings. With equal representation the strategies recorded 78 Easy, 126 Medium and 156 Hard wins. This compares scripted strategies. It does not predict a person's chance of winning.
- Live server tests cover invalid counts and difficulty, one solo credential, private cash, refunds, host permissions, the first human joining after computers, disconnection during a computer turn, restart, protected Continue, drill payments, a private sale and an auction settled after a human pass.
- Chromium played a desktop solo game with all three levels, selected land, reloaded before Continue, drew a card and paused a computer turn. A separate phone-sized solo game switched between the 3D board and controls. Two isolated phones then joined a hosted table with two computers and the first human started the game.
- The private preview listener was checked after workspace wake using its configured origin. HTTP health, the solo bundle, private balances, pause and resume, host and two controllers, first-human start, WebSocket and HTTP polling all passed. These checks are separate from production.

## Repeat the browser review

Build first. Run `pnpm exec playwright install chromium` if needed, then `pnpm test:e2e`. Screenshots go to `test-results/screens` unless `CAPTURE_DIR` is set. Room codes in the captured images expire with the test server. Opening draws, cards and drill outcomes vary in ordinary rooms.

The Cloud proxy returned HTTP 503 for Chromium navigation to private addresses. With `E2E_LOOPBACK=1`, the test decoded the invitation, verified its LAN destination and fetched that page from Node. Chromium opened the same join path and hash over loopback. The default test on a local computer uses the decoded URL directly.

## Still to verify

Physical camera scanning and Wi-Fi, phone lock and sleep, iOS Safari, multiple remote displays and hardware frame rates need device testing. Browser tests verify shared state and timing behavior without measuring frame alignment between physical devices. Check audio latency on actual speakers, including a muted phone next to a TV. Verify both live builds, optional identity callbacks and email delivery with approved accounts after configuration. Physical disc readings and a complete deck inspection would allow comparison against the supplied model and inventory.
