# Milestone 3 test report

Local review used Node.js 24.22.3, pnpm 11.25.0 and Chromium 156 on Linux. The main browser test used a software WebGL renderer, a 1360 × 850 display and two independent 390 × 844 touch contexts. The report ran at 1440 × 1100. Each test used a local Node server and a disposable SQLite database. See [local play and repeatable checks](../README.md).

## Results

| Check | Result |
|---|---|
| Frozen dependency install, ESLint, strict TypeScript and Vite build | Passed |
| Vitest | 65 passed in seven suites |
| Playwright | 6 passed |
| Unchanged disc CLI | 580,608 evaluations across 336 positions, 1,728 distinct maps |
| Board audit | 292,032 evaluations across 169 sockets, 1,728 distinct maps. All 18 plot counts and $169,000 in land match. |

The [calibration report](CALIBRATION.md) covers the measurements and per-plot distribution. The largest residual was 2.45 corrected units at 15-03. No socket changed plots. The full-grid mean bill was $5,208.33. The playable-site mean was $5,196.58. The supplied model remains provisional.

## Automated coverage

- The survey, 3D layout and simulation suites check unique sites, plot containment, shared borders, bar placement and both simulated grids.
- Engine tests verify the cash inventory, starting allocations, 32-card inventory, reshuffle, opening order, declarations, drill outcomes, fee calculations, negotiated sales, fire and pipeline support. Private state and random inputs stay on the server during play.
- Six scripted games play through to the last solvent player or bank exhaustion with two, three and four companies. The policies use public choices and reproducible test inputs with the supplied simulator. They check ledger entries against running balances, total cash of $692,000 and recorded drill results. The report tests also check asset values, zero-sum pipeline payments and winning scores.
- Server tests cover simultaneous $500 bids, duplicate commands, late bids, auction pause, process recovery, unbid retirement, the next opening bid, common ownership, separate pipeline invoices and reconnecting during settlement. They also check credentials, personal ledger and offer privacy, transaction rollback, game expiry, backup recovery, practice-save migration and shutdown with an unfinished HTTP request.
- The first browser test decodes the actual QR image, joins by link and code, starts from the first phone and compares the spinner across devices. Only the active phone can continue. It checks land, cards, the searchable rules, preview cancellation, the drill result, cost and exposed bands. It refreshes the phone and restarts the server before acknowledging the result. All devices recover the same turn and the active player pays once.
- The second browser test scans the public bundle for private files and simulator code. The third uses a staged three-company auction and a saved 168-turn four-company game. It tests the alert over the rulebook, bidding, score charts, drilling outcomes, timeline, player filter and transaction-order table. These saves exist only in the test database.

## Computer play evidence

- Nine seeded games exercise one, two and three computers with a scripted human, rotating the levels. They check a winner and conserved cash. Isolated policy tests cover trade responses, auction limits, drilling, cash reserves, fire losses and pipeline choices.
- A separate development simulation used the supplied discs and projected seat views for 360 games. All finished, with 274 last-solvent wins and 86 empty-bank endings. With equal representation the strategies recorded 78 Easy, 126 Medium and 156 Hard wins. This compares scripted strategies. It does not predict a person's chance of winning.
- Live server tests cover invalid counts and difficulty, one solo credential, private cash, refunds, host permissions, the first human joining after computers, disconnection during a computer turn, restart, protected Continue, drill payments, a private sale and an auction settled after a human pass.
- Chromium played a desktop solo game with all three levels, selected land, reloaded before Continue, drew a card and paused a computer turn. A separate phone-sized solo game switched between the 3D board and controls. Two isolated phones then joined a hosted table with two computers and the first human started the game. The final six-test run passed in 2.9 minutes. An earlier concurrent run timed out during rendering. The new tests allow additional time for initial software rendering and reload.
- The private preview listener was checked after workspace wake using its configured origin. HTTP health, the solo bundle, private balances, pause and resume, host and two controllers, first-human start, WebSocket and HTTP polling all passed. These checks are separate from production.

## Repeat the browser review

Build first. Run `pnpm exec playwright install chromium` if needed, then `pnpm test:e2e`. Screenshots go to `test-results/screens` unless `CAPTURE_DIR` is set. Room codes in the captured images expire with the test server. Opening draws, cards and drill outcomes vary in ordinary rooms.

The Cloud proxy returned HTTP 503 for Chromium navigation to private addresses. With `E2E_LOOPBACK=1`, the test decoded the invitation, verified its LAN destination and fetched that page from Node. Chromium opened the same join path and hash over loopback. The default test on a local computer uses the decoded URL directly.

## Still to verify

Physical camera scanning and Wi-Fi, phone lock and sleep, iOS Safari, multiple remote displays and hardware frame rates need device testing. Browser tests verify shared state and timing behavior without measuring frame alignment between physical devices. The AMD64 container passed the disposable [image checks](DEPLOYMENT.md). Check the tagged workflow for native architecture results. The public site is running Milestone 2. Verify both modes again after an approved Milestone 3 release. Physical disc readings and a complete deck inspection would allow comparison against the supplied model and inventory.
