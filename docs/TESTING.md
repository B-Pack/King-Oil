# Milestone 1 test report

The local review used Node.js 24.22.3, pnpm 11.25.0 and Chromium 156 on Linux. The TV used WebGL with a software renderer at 1360 × 850. Each controller ran in a separate touch-enabled browser context at 390 × 844. The game server and SQLite database were real and local. See the [setup and play instructions](../README.md) to repeat the review.

## Recorded results

| Check | Result |
|---|---|
| Frozen install, ESLint, strict TypeScript, production Vite build | Passed |
| Vitest | 21 passed across four suites |
| Playwright, real-time playback | 2 passed |
| Playwright, extra live turns with TV close-ups | 2 passed. All four outcomes observed without setting the discs. |
| Unchanged disc CLI | 580,608 evaluations across 336 positions, 1,728 distinct maps. Matches the supplied baseline. |
| Board audit | 292,032 evaluations across 169 playable sockets, 1,728 distinct maps. All 18 property counts and $169,000 of land match. |
| Docker Compose configuration | A versioned configuration passed local validation. An empty version was rejected. |

The [calibration report](CALIBRATION.md) gives the measured residuals, per-plot chances and simulated distribution. The largest residual was 2.45 corrected units at 15-03. No socket changed plots. The full-grid mean drill cost was $5,208.33 and the playable-site mean was $5,196.58.

## What the tests cover

- Three geometry tests check socket counts, containment, uniqueness, alignment and shared-edge pipeline anchors. Three simulation tests check the full grid, mapped locations and invalid inputs.
- Seven engine cases cover lobby readiness, purchase order, equal-price choice, the four outcomes, charges, turn progression and exhaustion. These include fixed outcome inputs isolated to the tests.
- Eight server cases exercise real Socket.IO clients, origin checks, credential revocation, stale revisions, unauthorized and repeated commands, privacy, balanced ledger writes, rollback, expiry, online backup and recovery.
- The browser test inspects the 3D board, decodes the TV QR bitmap and joins a second phone by manual code. Both ready up, buy plots 1 and 10, pause and resume, preview and cancel, open and close the rulebook, and confirm a drill. The test compares the result, band count, cost, balance and next turn. It reloads a phone, stops the process, starts a fresh process on the same database, drills again and resumes a seat from Home. It checks that a used site is unavailable and the phone avoids loading the board bundle.
- The second browser suite check scans the web build for the simulator, private assets and database files. The server suite also checks HTTP access to source material.

## Interpreting the screenshots

The gallery follows two games. In the first, Clara paid $12,000 for plot 1, then $6,000 for a dry hole at 1-06. Her $62,000 balance persisted and Wyatt found deep oil at 10-01 after restart. In the second game, Wyatt hit medium oil at 10-02 and Clara hit shallow oil at 1-02. These are examples from randomly configured rooms. The photographed QR code and room identifiers are expired.

The real-time pass ran without clock controls. For the stills, Playwright briefly held only the TV clock during the reveal. Phone and server clocks kept running. The screenshots show actual committed outcomes. To collect extra turns after building, run the following in a POSIX shell.

```sh
HOLD_FRAME=1 REVIEW_ROUNDS=1 pnpm test:e2e
```

A new room may see fewer than four outcomes. No fixture forces a strike. The gallery and numbered photo overlay are separate review files. The overlay uses the owner's photo and stays outside the source archive and public build.

## Remaining checks

The Cloud browser proxy returned HTTP 503 for direct private IPv4 navigation. With `E2E_LOOPBACK=1`, the test decoded the real invitation, verified the LAN address against the server, fetched the page successfully from Node and opened the identical join path and hash on loopback in Chromium. The default local test uses the decoded URL directly.

Physical phone camera scanning, Wi-Fi reachability from a second device, iOS Safari, device sleep and TV hardware performance remain unverified. The tests establish shared results and progression, without measuring frame alignment across physical devices. Neither a container image nor hosted CI nor a production deployment was exercised. The simulation still needs measurements from a physical copy. Full-game rule and auction tests belong to the next milestone.
