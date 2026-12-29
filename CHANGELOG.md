# Changelog

## 0.8.3 · Single-origin VPS release

- One versioned image serves the frontend, game API and Socket.IO. [First-release preparation](docs/DEPLOYMENT.md) is required before merging.
- Browser polling works on the shared hostname. Image checks cover web assets and both native architectures.

## 0.6.4 · Pipeline agreements and regional refineries

- Either owner of an active pipeline can privately negotiate a fee for lower future royalty bills.
- Companies can build refineries to boost royalty draws on connected plots, including competitors' land.
- Both modules are optional in Oil Tycoon and Sandbox. See [rules and examples](docs/EXPANDED_ENGINE.md#pipeline-agreements-and-regional-refineries).

## 0.6.3 · Portfolio acquisitions

- Hosts can enable portfolio purchases in Oil Tycoon or Sandbox. Review all properties, wells and projected pipeline payments before negotiating a single price with another player or a computer.
- Saved settings without this option keep single-plot trading.

## 0.6.2 · Solo game closure

- Choose Settings → End solo game and confirm to discard an unfinished solo save on every connected device without scoring it. Back to home still saves progress.
- Call server deployment directly after publishing the verified image and check the public version as well as health.

## 0.6.1 · Mountain fields

- New 12-company tables gain irregular properties and a raised green perimeter, with matching 2D maps and replay support.
- Oil Tycoon now deals all ten configurable experimental Wildcat events by default. Event cards show their scope, effect and value. Saved settings and Classic decks stay intact.

## 0.6.0 · Expansion review

- Added shared setup, 2–12 seats, generated fields, scaled funding, configurable Wildcat draws and ten opt-in events.
- Added fixed clocks, maximum bids, private plans, victory targets, per-player guidance and deterministic balance reports.
- Retained Classic and older saves. This revision has no public release tag.

## 0.4.0 · Milestones 5 and 6

- Added a separate spectator code and QR, live viewer count, synchronized displays and account-based transfers of active human seats.
- Added 14 original sound effects timed to shared game actions. Muting, pausing and skipping stop pending sounds.
- Added six company logos, saved profiles, friend requests, blocking, time-limited lobby invitations, optional presence, personal stats and opt-in friend rankings.
- Added optional Google sign-in and Steam discovery. Credentials stay on the server. See [operator setup](docs/PROVIDERS.md).
- Exposed the running server version at `GET /version` and the web version in the `king-oil-version` HTML meta tag. The existing health check keeps its previous format.

## Milestone 4 · Turn controls and game history

- Added playable 3D phone controls, turn following, quiet browsing with a return banner, plot zoom, remembered drill selections and recent turn summaries.
- Added company and transaction animations, clearer insolvency and auction notices, a Pay fine step, ranked standings and automatic cleanup of finished resume links.
- Added turn-based bidding, optional inactivity forfeits, three drilling distributions with live odds and computer trade valuations that account for cash reserves and future income.
- Added optional server accounts, email verification and password reset, plus private game history. Documented friend codes and the feasibility of Steam discovery.

## Milestone 3 · Computer opponents

- Added single-device solo play with one to three computer opponents and a choice of Easy, Medium or Hard for each.
- Added computers to hosted games with up to four seats. The first human can start even if a computer joined first.
- Connected the interactive 3D board to the solo controller. Added pause, adjustable computer speed and mobile board switching.
- Automated computer decisions, trades in response to player offers, auctions and result confirmations on the server. Human results still wait for the active person.
- Added tests for full games, computer permissions and finances, reloads, desktop and mobile solo games and mixed tables.

## Milestone 2 · Full local play

- Enabled the first joined player and the TV host to start a ready table of two to four players. Added a synchronized first-purchase spinner.
- Added server-enforced Continue on the active phone after each reveal, including across reconnections, restarts and local animation skips.
- Added the 32-card deck, declarations, property portfolios, pipeline charges, fire choices, private trading, insolvency, auctions and both endings.
- Added the six-tab controller, rulebook, ledger, property transfers, pipeline and fire effects, final timeline and accessible tables.
- Preserved existing practice saves and the supplied simulator. Added complete-game, deadline, rollback, shutdown, privacy and browser tests.

## Milestone 1 · Local review

- Added the pnpm workspace, typed contract, pure turn engine, SQLite-backed Socket.IO server and isolated client builds.
- Traced 18 properties and 169 playable sites. Added a local numbered overlay and exhaustive audits for the unchanged disc proposal.
- Added the interactive 3D table, land and site selection, two phone controllers, QR invitations, ready checks, permanent pieces, synchronized drill reveals and recovery.
- Added local testing and backup instructions, browser checks and deployment templates. No release or external infrastructure changes.
