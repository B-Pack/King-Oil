# Development status

## v0.9.9 · Financial intelligence and pipeline management

Based on main eebf130 after PR #42. Root, web, server and example image tag target 0.9.9.

- Added all eight requested areas. Bank and Properties show private financial results. Players can trace settled payments in History and Bank, preview pipeline investments off-turn, check four levels of contextual reserve warnings and review auction finances. The board shows transfers and signed amounts, with separate sound cues for major personal transactions. The report recognizes eight company awards without changing victory conditions.
- [Accounting decisions](docs/GAME_DESIGN.md#financial-reports-and-pipeline-tools--v099) include expense-based ROI, five table turns, paid royalties only and ties for awards. Old saves with missing plot records show partial results. Portfolio prices remain whole. Existing common-ownership lines go idle under the verified rules. [Architecture](docs/ARCHITECTURE.md#financial-reporting-in-v099) covers private projections and settlement.
- Local lint, strict TypeScript, 385 tests, web build, supplied simulation, unchanged calibration audit and Compose validation passed. Browser coverage includes a three-company pipeline payment, private previews, auction bidding, company and plot results, and final awards. Check full Chromium and native image results on the PR. No production change or manual tag.
- Next, test live audio and route overlays on physical phones and TV. Audit current friend, invitation and account features before scoping v0.10.0.

## v0.9.8 · While you were away

Based on main 8c4a44a after PR #41. Root, web, server and example image tag target 0.9.8.

- Returning on the same browser after a disconnect, reload or hidden tab can show a personal recap. Open **While you were away** or **History → While away** for missed moves, the turn log, well and plot links, and personal payments. The shortcut respects the current tab and yields to bidding, offers and planning. Pending decisions and timers remain live.
- [Recovery positions](docs/ARCHITECTURE.md#reconnecting-in-v098) are local to the room and seat. Only numeric positions and a read flag are saved. The window ends at reconnection. Reopening it never adds later play. The controller flags expired board history and computes cash from the full personal ledger. First visits, spectators and shared devices have no personal recap. No server, rules or save format changes.
- Local lint, strict TypeScript, 369 tests, web build, disc simulation, unchanged map audit and Compose validation passed. A two-player Chromium scenario covers a server restart, a disconnected handset, a missed drill, an incoming pipeline bill, tab preservation, reopening the recap and explicit confirmation.
- Check the full Chromium suite and native image jobs on the PR. Next, explore tracing Bank and History payments to linked properties. Physical device testing remains open. No deployment or manual tag.

## v0.9.7 · Computer turn recap

Based on main f7448eb after PR #40. Root, web, server and example image tag target 0.9.7.

- Added **Review skipped moves** on the handoff turn from any player tab on Classic and expanded boards. Inspect wells or plots in play order with previous and next controls, read the turn log, or review personal cash changes. Closing restores the current tab. Dismissing the shortcut is local. The range remains in **History → Last computer skip** while retained.
- The server saves optional revision and turn bounds for the latest run. Only seated humans receive completed bounds. A mid-turn skip includes that computer’s earlier activity, and the next human’s incoming bill stays in full history. Older saves need no migration. No changes to game rules, balances, confirmation, timers or bot speed.
- Local lint, strict TypeScript, 364 tests, web build, disc simulation, unchanged map audit and Compose validation passed. Three Chromium scenarios covered a Classic Bank view, 12-seat expanded play and 11 skipped opponents across reload, map navigation and a pending human pipeline receipt.
- Check full Chromium and both native image jobs on the PR. Next, investigate a similar recap after reconnecting to a live multiplayer table. Physical phone testing remains useful. No deployment or manual release tag.

## v0.9.6 · Live catch-up

Based on main 202f570 after PR #39. Root, frontend, server and example image tag target 0.9.6.

- [Recent moves](docs/EXPANDED_BOARD.md#catching-up-during-play) now counts new matching changes while you inspect an earlier move, plot or well. Tap the count to read them in order, or Latest to skip ahead. Follow live is opt-in and stops when you choose a move. Added keyboard navigation, larger captions on shared screens and individual well IDs in the selector.
- Review progress is local to the current finder and decision. It uses the existing filtered activity window. An event affecting multiple plots counts once. No changes to timers, camera tracking, visibility rules, storage, server commands or gameplay.
- Local lint, strict TypeScript, 361 tests, web build, disc simulation, unchanged calibration audit and Compose validation passed. A Chromium fixture with two phone clients and a 1080p spectator exercised four live drill confirmations on a 12-seat, 81-plot board. Checked independent follow and pinned views, reading in order, keeping a well selected, and yielding on turn handoff.
- Verify the full Chromium suite and native image checks on the PR. Next, test physical phone and TV controls, then consider a shortcut to catch up after skipping computer turns from any tab. No manual tag or deployment.

## v0.9.5 · Recent moves

Based on main 5627e66 after PR #38. Root, web, server and example image tag target 0.9.5.

- Added [Recent moves](docs/EXPANDED_BOARD.md#recent-moves) alongside Overview during live expanded games. Browse by turn, current holdings and change type. Select a parcel, follow either end of a pipeline, or jump to a revealed well in 2D or 3D. Back to live restores the full field.
- The map shows current ownership over the existing role-filtered activity window. Anonymous views use the full available window. Structured locations only, no new server fields, storage keys or changes to the rules. Retired wells fall back to their plot. Selection follows the event as new moves arrive. The dialog yields to a new local decision.
- Local lint, strict TypeScript, 358 tests, production web build, disc simulation, unchanged calibration audit and Compose validation passed. Targeted Chromium scenarios covered a 12-seat solo game and two clients at an 81-plot table, mobile filters, linked plots, well focus in both renderers and turn handoff.
- Review the full Chromium suite and native ARM64 and AMD64 jobs on the PR. Next, compare fast-turn readability on a physical phone and TV. No deployment or manual release tag.

## v0.9.4 · Field overview

Based on main 20a44a7 after PR #37. Root, web, server and example image tag target 0.9.4.

- Added a [field overview](docs/EXPANDED_BOARD.md#field-overview) on expanded maps in phone controls and in the 3D finder. Filter by owner, My land, Unowned or Closed. Tap a parcel or use a number selector and large previous/next controls to compare properties, then jump or reset.
- The overview uses the existing public polygons and revealed wells. It lists physical pipelines, refinery and suspension status. No purchases, previews, bids or drilling commands originate from this dialog. Current game decisions take priority. The Classic finder remains unchanged.
- Camera and SVG jumps now centre on the polygon bounds. A named well keeps its individual close-up. No migration, account changes, new assets or new server fields.
- Local lint, strict TypeScript, 353 tests, web build, disc simulation, unchanged calibration audit and Compose validation passed. In mobile Chromium, a two-client 12-seat fixture selected plot 81, isolated one company's four plots, reset the view and automatically closed the map on a turn handoff. Both targeted Playwright scenarios passed. The desktop test jumped to plot 54 with another purchase pending and verified that the choice stayed unchanged. The phone test also covered Escape and 320-pixel layout width.
- Review the full Chromium suite and native ARM64 and AMD64 checks on the PR. Next, compare phone touch accuracy and TV readability on real devices. No deployment or manual release tag.

## v0.9.3 · Board animations and playback controls

Based on main 9d41774 after PR #36. Root, server, web and the example image version target 0.9.3.

- A [3D purchase marker](docs/ARCHITECTURE.md#board-motion-in-v093) shows the company's name, emblem and plot number. A travelling collar marks the new line on parallel routes. A short ring marks a fresh derrick or cap. Bankruptcy highlights the company's remaining land and the auction notice gives the lot count.
- Payment ribbons and coin paths use the visible activity feed, grouping parallel amounts by direction and category. No game state, turn timing, finances, server projections or save formats changed.
- Normal computer moves get a brief close-up. Dragging, inspecting a plot, using fast play or disabling **Gameplay → Follow computer moves in 3D** keeps the player in control. Compact expanded maps limit texture dimensions. Existing piece layouts survive unrelated state updates.
- **Audio** adds Shuffle, Previous and Repeat current track to the [five-track mix](docs/ARCHITECTURE.md#background-music). Listening order stays in memory, and the two mode switches are local device preferences. No new audio assets.
- Local verification passed the disc run, unchanged calibration audit, Compose validation, web build and three mobile Chromium scenarios. A WebGL fixture rendered 12 companies and all 760 sites on 81 plots, filtered to one owner's seven plots and focused plot 81. Both compact map layers measured 2048 × 1926 pixels.
- PR #37 caught an extra shuffle advance near a chapter boundary. Custom playback now checks the end of the selected track and tests include a seek 25 ms before its start. Require green full browser, unit and both native image checks before merge. Next, inspect the camera on physical phones and TVs with a large table. Leave merging and release automation to the owner.

## v0.9.2 · Western playlist and organized settings

Based on main 173d863 after PR #35. Root, web, server and example image target 0.9.2.

- **Settings** separates Audio, Gameplay, Display & accessibility and About King Oil. The existing save, exit and admin controls remain at the top. **Game options** orders gameplay before [experimental modules](docs/EXPANSION.md#finding-experimental-settings), with prerequisites before events and each description next to its own switch. Changing the presentation leaves deck order and game rules untouched.
- The [Western playlist](docs/ARCHITECTURE.md#background-music) uses all five supplied tracks in request order, with artist credits from the upload names and direct Pixabay links. The single 10:44 mix starts after interaction and continues from the home screen through lobby and play. Select a song or skip ahead. This supersedes the initial browser import prototype.
- At the midpoint of a drill the plunger is fully recessed on all outcomes. It rises with the oil to expose three, two or one bands. Dry holes stay down with dust and the supplied air release. The gauge and rig use one clock function. No outcome, timing authority or confirmation changes.
- Local checks include the disc simulation, calibration audit, Compose validation, web build, mobile options, real MP3 chapter changes, wraparound, menu-to-game continuity, volume and mute. Reviewed WebGL renders of all four outcomes side by side. Check the full regression suite and both image jobs on the latest PR head. Next, check sound levels on physical phones and TV speakers.

## v0.9.1 · Scattered wells and clearer turn sounds

Based on main 01fc3ac after PR #34. The root, server, web client and example image target 0.9.1. The existing release workflow runs after merge and successful main checks.

- [Odd-shaped fields](docs/EXPANDED_BOARD.md#scattered-wells-in-v091) now sample the full polygon around markers. Classic and rectangular fields retain their existing positions. The generated positions are deterministic and use only public terrain. Saved strikes and replays retain the same plots, site IDs and underground assignments.
- Across four 54-plot layouts (terrain 0, 47, 83052227 and 1073741823), the mean distance to each site's closest neighbour on the same plot increased from 46.85–47.33 to 70.71–73.51 drawing units. Regression checks cover sizes 7–81, edge and marker clearance, spacing, connectivity and individual disc assignments.
- The phone drill map scales the site markers and gives each tap up to half the space to the next well. The 3D and fallback boards use larger odd-field hit areas. The phone test previews all ten sites on plot 28 using off-centre taps and checks that no drill was committed. Terrain 242388659 matches the v0.9.0 review screenshot.
- The music [briefly fades](docs/ARCHITECTURE.md#background-music) under drilling, auction and bell cues. Local Chromium verification observed the temporary gain move to 45% and recover to 100% of the player's saved setting after a drill.
- The web build and focused board and phone tests passed locally. Verify the full test suite and both image jobs on the PR. Next, review drilling accuracy on a physical phone and levels on actual TV speakers.

## v0.9.0 · Expanded well spacing and audio controls

Based on main 52ced45 after PR #33. Root, web, server and example image tag target 0.9.0. Existing release automation runs after merge and successful main checks.

- [Expanded boards](docs/EXPANDED_BOARD.md#well-spacing-in-v090) give neighbouring holes more space. The minimum centre distance is 38 drawing units on rectangular fields and 40 on odd-shaped fields. The measured Classic map is unchanged. Older expanded saves show their strikes in the revised positions.
- Compared all sizes from 7 to 81 with main, using rectangular fields and four terrain seeds (0, 47, 83052227, 1073741823). Parcel boundaries, pipeline geometry, site IDs, plots, regions, rings and slots matched. On 54-property boards the mean distance to the closest hole on the same plot increased from 36.10 to 43.56 on rectangles and from 36.24–36.66 to 46.85–47.33 on irregular fields.
- **Settings** offers separate device-local effects and music sliders. The [two CC0 recordings](docs/ARCHITECTURE.md#background-music) loop as one 5:20 stream. The host display, solo and pass & play start at 20% music, companion seats and secondary displays at zero. Master mute keeps the mix.
- Local checks passed for the production web build, disc simulation, map audit with unchanged calibration, Compose validation and a Chromium phone test for saved levels, live playback, independent volume and mute. Run the complete release suite and both native image checks on the PR before merging.
- Next, compare well selection on physical touchscreens and listen for the balance between turn cues and music in a shared room. Mobile browsers may require a tap before playback.

## v0.8.5 · Solo saves and multiplayer admin

Based on main 4b0459b after PR #32. Root, web, server and the example image tag target 0.8.5. Existing release automation runs after merge and successful main checks.

- Signed-in players have [three active solo saves](docs/ACCOUNTS.md#solo-saves). Closing and finishing free slots. Existing saves survive the normal seven-day cleanup, including older accounts already over the cap. Save & exit pauses play. Closing the browser alone leaves deadlines running.
- At an untimed multiplayer table the first human to join can confirm skipping the remainder of another player’s turn from Settings. The [server checks eligibility](docs/ARCHITECTURE.md#v085-solo-saves-and-multiplayer-admin), settles mandatory charges and fire losses and logs the action. Manual skips carry no inactivity fine.
- Local review covered a phone save, desktop transfer, cancellation and closure from the original phone, a disconnected player skip, restart, simulated room expiry, full-account rollback, pending drill payments and mandatory fire losses. Build, disc simulation, unchanged calibration and Compose validation passed. Check the PR suite and both native review images before merging.
- Next, review saved games across real phones and desktops. Test a group with an absent participant. No new services, deployment settings or secrets are required.


## v0.8.4 · Return to a rematch from home

Based on main d96308a after PR #31. The owner confirmed the migration and the live site reported v0.8.3. The root, server, web and example image versions now target 0.8.4. Existing release automation runs after merge and successful main checks.

- Hosts and players can [return to a shared table](docs/SOCIAL.md#left-results-already) in the original tab. The 15-minute window starts at results. The original results action, solo and pass-and-play flows stay available. The shortcut never lists a completed game under Resume.
- A [private pass](docs/ARCHITECTURE.md#v084-return-from-home) can only open or join the rematch lobby. SQLite creates the pass table and expiry index at startup. No new secrets, mounts, OAuth settings or services are required.
- The targeted socket test exercised a server restart, expiration, transfer, retries and a team rematch with an absent player replaced by a bot. Chromium verified desktop and mobile return, dismissal, refresh and ready checks. The local build, supplied simulation, unchanged calibration and Compose validation passed. Check the full PR suite and both native images before merging.
- Next, try the 15-minute window on physical phones after a team game. Include a player who stays on results while someone else starts the rematch from home. Check friend discovery on those devices.


## v0.8.3 · Same-origin VPS delivery

Based on main 59ce8e1 after PR #30. The four release version files target 0.8.3. The existing automatic tag and deployment triggers remain in place. [Read the one-time cutover checklist before merging](docs/DEPLOYMENT.md). The approved merge starts release automation after main passes.

- Both native candidates include the root Vite release, with the server URL empty and the existing socket path. A read-only runtime bind replaces the old image copy of the private simulation. PR jobs exercise both architectures without publishing.
- A production-mode Chromium test reproduced an initial polling failure without an Origin header. The new test passed Host, Join and Solo with the restricted same-origin polling check. The root release build also passed with deliberately conflicting inherited Vite variables. The supplied disc simulation, calibration audit and Compose validation passed locally. Local Docker dependency installation ran out of space. Use the two GitHub review-image jobs for image results.
- Before release, prepare the host mount and register the same-origin Google callback. Keep the current live routes until the combined image passes loopback checks. Then switch the public API setting and proxied CNAME, verify the original game sessions, OAuth and iOS Safari and Brave, and retire the old route. No live changes or tag were made during development.

## v0.8.2 · Gmail address matching

Based on 36db5d7 after PR #29. The v0.8.1 native image, manifest and deployment jobs succeeded. Root, server, frontend and example image now target 0.8.2.

- Both Google linking paths, password sign-in, recovery and duplicate checks share [mailbox matching](docs/ACCOUNTS.md#matching-your-email). The Google flow still requires a verified token and either an existing session or a password check. Client settings, scopes and redirect URIs are unchanged.
- Startup indexes existing account addresses without changing them. New accounts keep their supplied spelling. Pre-existing collisions remain separate, with new Google links blocked until resolved. Recovery mail goes to the original recipient. [Implementation notes](docs/ARCHITECTURE.md#v082-mailbox-matching)
- Local verification includes 31 passing focused tests using simulated Google and mail, a successful phone link from an undotted password account to a dotted Google identity, the production build, strict typecheck, lint, disc simulation, unchanged calibration and Compose validation. Review the complete release checks in the PR before merging. After release, confirm the account address and game history with a controlled Google account.

## v0.8.1 · Google signup and saved game settings

Based on main at 6dabad9 after PR #28. The v0.8.0 release jobs for ARM64, AMD64, manifest and deployment succeeded. Root, web, server and the example image tag now target 0.8.1. No production or workflow changes are part of this branch.

- New players can register through Google and choose their King Oil username. Existing password players can link from Connections or prove their password after signing in with the same Google email. Matching the address alone never grants access. The existing profile, friends, history, credentials and setup library stay with one account. [Identity design](docs/ARCHITECTURE.md#v081-account-identity-and-saved-setups)
- **Game options → My presets** saves private versioned JSON across devices for either sign-in method. Each account gets 24 named presets and one automatic slot for the last applied setup. You can opt out when applying. Named edits use revision checks. Browser presets and JSON import/export still work for guests. [Player guide](docs/EXPANSION.md#account-presets)
- Local checks use temporary databases, a disposable signing key, simulated Google responses and intercepted mail. The two new Chromium scenarios cover a phone signup, a JSON import restored on desktop, guest isolation, a password account linked with its prior username and saved setup, and opting out of automatic saving.

Local verification passed lint, strict TypeScript, 311 unit and integration tests, the production build, the supplied disc simulation, the map audit with unchanged calibration and Compose validation. All 34 Chromium scenarios passed across the 32 existing tests and the two new account tests. A clean build also passed both Google scenarios and the private asset exclusion check. [PR #29](https://github.com/B-Pack/King-Oil/pull/29) passed [GitHub checks on the implementation commit](https://github.com/B-Pack/King-Oil/actions/runs/52553055064). The test provider ran locally. No live Google exchange or real email was used.

The live API reported Google disabled during development. After review, follow the [server setup guide](docs/PROVIDERS.md#enabling-google-on-the-hosted-game) with a Google Web client. Verify the callback using controlled accounts on desktop and a physical phone. Check both native image jobs, the server tag and both version labels after merging. Provider credentials are unnecessary for account presets.

## v0.8.0 · Play together

Based on dac05f4 after PRs #26 and #27. Both merge commits passed main checks and received their server tags. Root, web, server and example image versions are 0.8.0. See [multiplayer instructions](docs/SOCIAL.md) and [session design](docs/ARCHITECTURE.md#v080-multiplayer-sessions).

- Existing public hosting and guest play remain the default. Signed-in hosts can restrict new seats to specific friends. Admission is checked when joining and remains revocable after opening an invitation. Ready to play uses the existing opt-in presence setting and is scoped to a login session.
- Company shows private, replaceable round signals between solvent human teammates on separate devices. The clock and financial state stay untouched. Computers do not read signals.
- Play again starts a fresh solo or pass-and-play game, or opens one shared return lobby. Human players claim their previous seats from live results before leaving. The host can remove absentees. Room credentials, geology, balances, opening order and deck are fresh. A replay cannot authorize a return.

Local verification passed lint, strict TypeScript, 304 unit and integration tests, production web build, supplied disc simulation, unchanged calibration, Compose validation and 32 Chromium scenarios (29 regression cases plus three new multiplayer cases). The new flows use disposable accounts and simulated phone viewports. Tests cover invitation withdrawal and expiry, account changes, reconnects, team privacy, a shared-device restart, concurrent rematches and a 12-seat solo restart. No production or release workflow changes.

Next, check the PR on GitHub before merging. Review the invite flow with two real accounts and test team coordination on physical phones. Verify the native image jobs and both version labels separately after release.


## v0.7.4 · Computer investments and cash reserves

Built on v0.7.3 (PR #26 at e0110f0). Merge the board review release first. Computer opponents estimate returns using the configured card mix, bank balance, remaining round limit and publicly visible network. They compare new refinery coverage and marginal pipeline earnings. Cash reserves protect upcoming invoices and limit extra drills. Emergency sales consider the last open drilling field. The rules, economy, negotiation permissions and visibility of private information are unchanged. See the [strategy notes](docs/GAME_DESIGN.md#computer-investments--v074).

Verification passed lint, strict TypeScript, all 298 unit and integration tests, build, supplied disc simulation, map audit with unchanged calibration, Compose validation and all 29 browser scenarios. One account transfer and backup test exceeded five seconds during the first concurrent check. The full check passed on retry with the original limits. The [400-game comparison](docs/BALANCE.md#computer-investments--v074) had no stalls, rejections, money discrepancies, invalid fields or deck errors. The new strategies built fewer refineries. The small bankruptcy differences were inconclusive.

Next, review investment choices with human players. Compare returns from new refineries under different decks and in team games. Verify GitHub checks before merging, then check both tagged native builds and the frontend version separately. No deployment or tags from these branches.

## v0.7.3 · History map and turn warnings

Branched from 8df7f13 after PR #25. History now lists plot links and outlines all distinct board changes in the chosen range. The live board centers on a selected well or property without picking a game action. The active player gets a final ten-second warning on a timed turn and an additional last-minute alert under the inactivity rule. The mobile renderer limits high-quality pixel ratio on expanded fields and reuses the field overlay across unrelated snapshot changes. See [architecture](docs/ARCHITECTURE.md#v073-local-board-review).

Local verification passed lint, strict TypeScript, 291 unit and integration tests, production build, disc simulation, unchanged map calibration, Compose validation and all 29 browser scenarios. Rechecked 109 engine tests with extra route, fire and portfolio assertions. The final focused mobile, expanded map and two-controller countdown tests passed. Screenshots covered a twelve-seat table with 54 properties and a specific well after skipping eleven opponents.

Next, verify physical phone performance and the visibility of warnings while browsing. Check frontend and server versions separately on release. GitHub Pages and the tagged server have separate publication paths. No infrastructure or deployment changes.

## v0.7.2 · Turn history and personal cash changes

Branched from af2debf after PR #24. At a twelve-seat table the old five-turn window lost the earliest six opposing turns after a full skip. **History → Since my last turn** now shows every intervening turn plus the live turn. Use **All recent turns** to include your previous turn. The recap separates your settled payments from all companies’ activity. **My cash** lists each transfer with its turn, category and counterparty. Opening the log never confirms a result or stops the clock.

Older rooms show **Recent activity** until a previous regular turn is marked. Discarded turns cannot be restored. The [projection and retention rules](docs/ARCHITECTURE.md#v072-turn-history) preserve seat privacy and keep the smaller feed for computers and spectators. Gameplay and bot decisions are unchanged. The in-game guide also reflects the optional computer offers setting.

Local checks passed lint, strict TypeScript, 290 tests, the production build, disc simulation, map audit with unchanged calibration and Compose validation. The new browser test skips eleven opponents, reloads, verifies two pipeline transfers and a $1,000 net gain, then returns to the pending Continue button. The existing browser suite passed 27 of 28 on the first run. The desktop solo scenario timed out clicking Pause during concurrent checks. It passed unchanged in isolation after a fresh build, bringing the total to 29 distinct browser cases passed across runs.

Next, review mobile readability and timing with a live twelve-seat table. Check GitHub CI before merging. The release workflow runs the native ARM64 and AMD64 image checks after tagging.

## v0.7.1 · Offer controls and private history

Based on main at 1cdb9be after PR #23. The host can set a 15–120 second reply budget and a 1–4 round limit per recipient. The v0.7.0 defaults remain 45 seconds and one approach per round with two further rounds between approaches by the same computer. Classic and ordinary player trades keep their prior behaviour.

Each player can switch off future approaches from computers under **Settings → Receive computer offers**. It follows the seat through reconnects, keeps the current offer intact and leaves other players’ turns and deadlines alone. **History → Computer offers** displays the last eight closed proposals for that player. The price sequence appears during counters. Older open offers show only the known steps. See [rules](docs/EXPANDED_ENGINE.md#computer-offers) and [privacy](docs/ARCHITECTURE.md#v071-private-offer-preferences-and-history).

Local verification passed lint, strict TypeScript, 284 unit and integration tests, production web build, disc simulation, unchanged map calibration and Compose validation. All 28 Playwright cases passed, including phone and desktop negotiations, saved presets, multiple controllers and reconnects. All 400 [twelve-seat simulations](docs/BALANCE.md#v071-offer-pacing) finished with no stalls or money discrepancies. Next, review offer frequency and reply times on a large human table. Check GitHub CI before merging. Leave tagging and deployment to the existing release workflows.

## v0.7.0 · Computer negotiations and release numbers

Resumed `v0.7.0-negotiators` from 96eb45a and merged main at 673459a after PR #22. Settings shows the loaded frontend and live server independently. The game remains usable during a version check. If they differ or the server version is unavailable, retry from Settings.

**Game options → Gameplay → Computer offers** is off by default on Expanded, Tycoon and Sandbox tables. It allows an opponent to seek land, offer a plot to cover a bill, or propose a pipeline discount when agreements are enabled. The 45-second reply limit, one contact per recipient per round and two quiet rounds for the same pair are initial pacing choices. Keep them under review on larger live tables. Computers use only eligible contacts and projected seat data. Classic, older settings, player-initiated negotiations and scoring retain their original behaviour. See [rules](docs/EXPANDED_ENGINE.md#computer-offers), [architecture](docs/ARCHITECTURE.md) and [mixed simulations](docs/BALANCE.md#v070-mixed-negotiations).

Verification passed lint, strict TypeScript, 278 unit and integration tests, the production web build, supplied disc simulation, map audit with unchanged calibration, Compose validation and 60 mixed simulations. All 26 browser cases in the full run passed. A focused run passed the land negotiation again plus two additional scenarios covering a 360px emergency sale and a desktop pipeline discount, for 28 distinct cases. Check the pull request workflow before merging. The existing main-release workflow owns tagging, publication and deployment.

## v0.6.11 · Geological surveys

Branched from 1790002 after PR #21 merged. The Geological discovery Wildcat shows the free result privately on the recipient’s device. The optional land purchase screen offers a survey for the selected eligible plot, warns about shortfalls, and reuses saved readings without a second charge. The configured price, opening pick restriction, sampling formula and redraw rules are unchanged. See docs/EXPANDED_ENGINE.md for eligibility. Previous reports are still available in Properties without source labels.

Local checks passed lint, strict TypeScript, 267 tests, production build, disc simulation and map audit with unchanged calibration. Three targeted browser tests passed, including the twelve-seat Tycoon sequence, Properties surveys and two independent mobile sessions checking free discovery, reload, paid survey, privacy and purchase. Review the full GitHub checks before merging. No deployment or tag.

### PR #22 follow-up · Survey choice and pipeline decisions

Geological discovery now gives the active player a choice of eligible owned or vacant land. The private report survives reload. Skip or survey to keep the redraw. Computers and headless simulations use the same eligible fields. A refinery preview estimates payback on newly covered wells and lists other beneficiaries. One turn-entry statement groups pipeline obligations while keeping separate ledger rows and stopping at a shortfall. Auction forecasts compare current and prospective gross payments, including lines that would become idle. See [rules and examples](docs/EXPANDED_ENGINE.md) and [persistence](docs/ARCHITECTURE.md).

Local verification passed lint, strict TypeScript, 270 unit and integration tests, production build, supplied simulation and map audit. An account recovery test timed out during simultaneous browser and simulation runs and passed in the standalone full check. Six targeted Playwright cases passed across surveys, statements, auctions, twelve-seat Tycoon, help and notifications. The 36-game [event smoke test](docs/BALANCE.md) passed. Review CI and phone screenshots before merging PR #22. No tag or deployment.

## v0.6.10 · Wildcat and gameplay review

Branched from main at 9072007, separately from the paused 0.7.0 work. The 18-item owner brief covers redraws, timing, company notifications, surveys, pipeline navigation, delayed drill settlement, auction bidding, terrain, planning, optional financing, readability and chart inspection. See docs/EXPANDED_ENGINE.md and docs/EXPANDED_BOARD.md for decisions. Existing games and Classic keep finance disabled. Review the $15,000 recovery floor, d20 threshold, return on funding, interest tiers and failure of a borrower or lender before release.

Draft PR #21 also includes two lobby changes. Watching TVs display a player invitation with an enlarged view while seats are available. The host can edit settings above the lobby QR without creating a new game. Human players confirm readiness again after a change. Changing capacity cannot evict players. See docs/ARCHITECTURE.md for the seed handling and docs/EXPANDED_ENGINE.md for the opening ledger adjustment.

Local verification passed pnpm check (lint, strict types and 265 tests), the production build, supplied simulation, map audit with unchanged calibration and 36 event simulation games. All 22 browser scenarios passed across full and focused runs using E2E_LOOPBACK=1 for local routing. The final two targeted browser scenarios passed with the combined changes. Both captured QR sizes decoded to the same player route. Four touch controllers joined and the watch TV reconnected. A two-phone lobby expanded from two to six seats, then started after both players confirmed. GitHub checks passed at 86233b1 before the lobby additions. Check the latest PR run before merging. No deployment or release tag.

## v0.6.9 · Board clarity and financial previews

The regional notices from #18 are included. Expanded boards now have optional region labels and outlines. Timed effects count the current turn. The pipeline preview compares the current route against a new line at the same production level, with a slider for hypothetical extra wells. Settlement animations use projected payments. Auctions show participation, lot progress and the next plot, with the bidding company's own remaining cash on its device.

The cloud executor failed to start, so verification runs in GitHub Actions. The first run passed lint and TypeScript and exposed two server-rendered preview failures. The region preference now supplies a server default. Check the latest PR run for release status. Review overlays at phone sizes and on a physical TV after deployment.

## Regional Wildcat explanations · local review

Built on the merged v0.6.8 release. Added a shared description for shortage and moratorium, targeted notices for affected owners, activity history and shading based on numbered regions. The draw notice clears on Continue. Board shading clears when the modifier expires. No changes to settlement, duration, stacking or the version number.

Verified 246 tests, lint, strict TypeScript, production web build and unchanged map calibration. All 20 existing Playwright scenarios passed, plus the new three-controller scenario run separately. The new test covers a 12-company game with plot 27 as the first holding and verifies the affected player's Bank tab stays open. Screenshots are outside the repository. Next, review readability on physical phones. No publication or deployment.

## v0.6.8 · Regional suspensions and team decisions

Verified the existing moratorium waiver on both regular turns and fixed timeouts. Affected players retain their normal purchase permission until turn expiry. Added explicit waiver status, card text, map markers and separate suspended-site counts. Team bots pass behind teammates at auctions, avoid charging teammates with new lines and may provide limited support when transfers and public balances are enabled.

Verified 241 tests, lint, type checking, build, two Chromium scenarios, map calibration, disc simulation and ten seeded twelve-company games. The browser check covered phone markers on a twelve-company table. Follow up with physical 3D device review and human team balance testing. See [team decisions](docs/BALANCE.md#team-decisions--v068).

## v0.6.7 · Shared Wildcat redraws

Built on the merged v0.6.6 map settings release. Oil boom, oil market crash, regional oil shortage and drilling moratorium keep the active company on the same turn. Continue releases each reveal, then the player draws again. Shared effects can chain and the fixed turn timer does not restart. A circuit includes this turn so the drawing company gets one opportunity under the effect. Previously saved modifier deadlines remain intact. Company-only events and Fire retain their previous rules.

Updated card footers, in-game tips and rulebook. Verified 235 tests, lint, type checking, production build, disc simulation and map calibration. Chromium covered desktop reveal, phone reload and four successive shared events followed by a company card. The help scenario also passed. The [simulation smoke check](docs/BALANCE.md#shared-wildcat-redraws--v067) covers 36 games. Review extended balance runs before changing draw frequencies.

## v0.6.5 · Teams, round planning and Wildcat help

Oil Tycoon and Sandbox now support equal teams, independent finances, shared objectives and optional voluntary transfers. Shared planning is a timed preparation window with sequential confirmation and settlement. Intentions stay on the device. Pass & Play skips the shared countdown. Bots do not coordinate or initiate gifts. See [implementation decisions](docs/EXPANDED_ENGINE.md#teams-and-private-round-planning).

Each of the ten events gets a dedicated rulebook chapter, targeted tip and contextual link when present in the configured deck. Help also describes enabled gameplay options. Shorter screens have a scrollable chapter list.

Verified 232 tests across 24 files, lint, TypeScript, production build, disc simulation, unchanged map calibration and five Chromium scenarios. Repeated the transfer and help scenarios after adjusting the chapter list. The SQLite restart test verifies team privacy and planning expiry.

Review the [ten-seed team check](docs/BALANCE.md#team-reliability-check--v065). Next, evaluate timing and gift decisions with human teams on physical devices. Let CI run the full browser suite and verify the release job and matching Pages build after merge.

## v0.6.4 · Pipeline agreements and regional refineries

Based on merged PR #12. Both options default off and require Oil Tycoon or Sandbox. The Pipelines tab supports private proposals, counteroffers, withdrawal, projected savings and refinery coverage. Computers consider proposals and can build refineries. They do not initiate negotiations. The $500 discount, $15,000 build cost and $500 royalty bonus are experimental. Review the [rules](docs/EXPANDED_ENGINE.md#pipeline-agreements-and-regional-refineries) before balancing.

Local verification passed lint, types, 227 tests, production build, disc simulation, map audit and four focused Chromium scenarios. Ten seeded 12-seat Tycoon simulations with all three infrastructure and portfolio flags enabled completed with no stalls, invalid boards, deck or money errors. These simulations check reliability. The mobile browser scenario separately exercised a private agreement with a bot, refinery construction and a portfolio purchase. Full browser regression remains in CI. Follow up with human balancing and physical device review. Team finance and simultaneous planning remain disabled.

## v0.6.3 · Portfolio acquisitions

Opt-in whole-company land sales are available through the shared phone and desktop Properties controls in Oil Tycoon and Sandbox. The company itself survives. The server snapshots holdings for bilateral negotiation and commits the full transfer in one transaction. See [settlement rules](docs/EXPANDED_ENGINE.md).

Verified 220 tests, lint, TypeScript, production build, disc simulation, map audit and a focused Chromium scenario buying two plots from a bot on a phone at a twelve-company table. The first browser run exposed a missing plot field on the ledger. Portfolio postings now explicitly store null and the repeated browser run passed. Full browser regression runs in CI. Review on physical devices and check publication of the matching Pages build after merge.

The v0.6.2 server workflow completed successfully, including public health and version checks. At review time the website still reported v0.6.1. No deployment from this branch.

## Solo closure and release automation · v0.6.2

Verified v0.6.1 on Pages and the live API. The manual VPS deployment succeeded but its runner health probe failed. Version bumps now dispatch tag checks and call deployment directly after manifest verification. The VPS can independently verify the same public endpoints. Test this path on the next merged release and publish Pages separately.

Settings offers permanent deletion only for unfinished solo games. The server checks the authenticated seat, removes the room and dependent credentials, cancels pending work and evicts all tabs. No standings are recorded. Browser coverage checks cancellation, confirmation and local save removal. Server tests cover a second connection and rejected host requests.

## Twelve-player mountain board · v0.6.1 local review

Branch `twelve-player-fields` follows `07b3886`. No deployment, tag or infrastructure changes. The cap stays at 12. New tables with exactly 12 seated humans and computers combined use the [mountain layout](docs/EXPANDED_BOARD.md), except a manual 18-plot game. Older saves retain their routes. The public terrain number travels with snapshots and replays. Hidden geology stays on the server.

Oil Tycoon now enables the ten existing server event effects, dynamic market and surveys by default. Its standard 12-seat draw pile has 96 base cards and ten events. Each event has a distinct icon, scope and effect text. Classic, Expanded and Sandbox retain their defaults.

Checks passed locally including lint, types, 214 tests, build, supplied disc simulation and map audit. Five focused Chromium scenarios covered phone and desktop, event reload, setup, surveys, shared turns and help. The extracted offline ZIP passed health and a separate 12-seat shared-phone test. A stress run across 1,000 fields of 41, 54, 68 and 81 plots found no marker clipping or misplaced endpoints in 436,632 candidate crossings. Ten seeded Tycoon simulations finished without stalls, deck, board or money errors. These are smoke checks. Historical balance results predate the new geometry.

PR #10 runs the full browser suite in CI. Successful checks on its exact main merge create server-v0.6.1 and dispatch the server build. Verify the tag, deployment and physical phone performance after merge. For review choose Oil Tycoon with 11 bots and one human.

## Configurable expansion · v0.6.0 local review

Branch `expansion` follows PR #7 at `6541166`. This work is local. No release tag, public deployment, or infrastructure changes. Historical release notes below describe their respective builds.

1. **Multiplayer audit.** Verified 18 properties, 169 holes and a 32-card deck with seven land opportunities against the existing implementation, owner schedule and visible references. [Inventory and ambiguities](docs/EXPANSION.md). Added 12 numbered seats, colours, authentication, connection recovery and projection tests.
2. **Board.** [Connected fields](docs/EXPANDED_BOARD.md) cover 7–81 properties, 4 density presets and regional disc rotations. Both layouts support focus, filters and a reset. Replays carry the original field size.
3. **Economy.** The server validates the capacity, funds the participating seats, retires unused opening float and reconciles the locked supply in play. Original prices and finite-bank settlement remain in force.
4. **Cards.** Versioned configuration, deterministic allocation, purchase overrides and ten optional events use [shared rules](docs/EXPANDED_ENGINE.md). Paid surveys are private. Production modifiers require the market.
5. **Setup.** Host, solo and shared-device setup accept presets, local saves, validated JSON, seed, capacity, live projections, warnings and a public summary. Changes to field, deck and economy apply before room creation.
6. **Pacing and scoring.** Sequential turns, optional fixed deadlines, private maximum bids, revalidated plans, round/time boundaries and score targets are implemented. Negotiated lines, acquisitions, refineries, teams and simultaneous rounds remain disabled and planned.
7. **Assistance.** Skippable introduction, reference, searchable rules, contextual tips, confirmations and per-device preferences share the projected game data. Help never changes a deadline.
8. **Playtesting.** The headless runner uses engine transitions and public computer inputs. [Balance report](docs/BALANCE.md) covers the matrix, paired 12-player runs and isolated events. No Classic defaults were changed by simulations.
9. **Regression.** Passed lint, type checking, 212 automated tests, 19 Chromium scenarios, clean installation and build, disc and map checks, Compose validation and a fresh offline extraction. The new twelve-person handoff test passed on both local and packaged servers. See the [test report](docs/TESTING.md).

### Resume here

All nine expansion milestones are implemented for local review. The [balance report](docs/BALANCE.md) and five importable presets cover 3,428 deterministic runs with no recorded stalls, rejected moves, invalid boards, cash reconciliation failures or deck errors. The main comparison used 100 seeds per configuration. The broader matrix used three seeds per cell for screening. The clean source install reproduced seed zero's complete results with [preset B](docs/balance/presets/B-classic-30.json).

Start human testing with preset B at twelve seats. Measure real waiting time, auction pace and ease of finding a plot on the largest field. Confirm mobile performance, installation, wake and reconnect on physical devices, and test the launcher on Windows. Confirm the second fire card and disc measurements against a physical set if available. Common ownership suspends royalty payments and keeps lines on the board as in the established engine. Leave Classic unchanged. Keep future modules disabled pending design review and independent tests. Release, hosted trials and native container checks remain separate from this local work.

## Milestone 7 · v0.5.0 review

Branch `milestone-7` follows merged [PR #6](https://github.com/B-Pack/King-Oil/pull/6) at `a678b33`. Production remains v0.4.1.

- Added installable site assets and an offline rulebook, the [offline desktop package](docs/OFFLINE.md), private shared-device turns for two to four players, four computer styles, board replay, expanded statistics and improved 3D lighting.
- A guest handoff blocks actions and hides the new seat’s private data until accepted. Shared auctions wait to start the full 15 seconds. Games from earlier builds retain their existing summaries. Only new histories contain board replay and detailed income data.
- [Test report](docs/TESTING.md) covers 140 passing tests, 15 browser scenarios, calibration, production-mode web compatibility and a clean offline package. Review the browser captures and test native phone installation, device handoffs and the Windows launcher.
- No release tag or public deployment. When approved, use the [release guide](docs/DEPLOYMENT.md) and include the worker, manifest and icons when publishing the web client.

## v0.4.1 · Computer pace and drilling

[PR #4](https://github.com/B-Pack/King-Oil/pull/4) merged the game changes. [PR #5](https://github.com/B-Pack/King-Oil/pull/5) added auto-deployment. This patch aligns the server, frontend and Compose example with the new release tag.

- Normal computer actions, bids and confirmations now take at least three seconds. Longer opening draws and drills, Fast and Skip retain their timing.
- Oil jets start at the moving cap. The camera leaves room for the spray. Dry wells scatter grit and dust at the base.
- Passed lint, type checking, 128 tests and the production build. Reviewed shallow, deep and dry frames in Chromium, including an alternate angle. A local solo game measured 3.025, 3.003 and 3.002 seconds between normal computer actions.
- [Release checks](https://github.com/B-Pack/King-Oil/actions/runs/51864531390) passed all 12 browser tests and both native smoke tests. The published image `ghcr.io/b-pack/king-oil-server:v0.4.1` covers ARM64 and AMD64. Manifest digest `sha256:3e85451429bcc0c9f2b020f2d76e27442d4c9350e5c21a4c66370cb5d24afa8e`.
- [Pages commit 96dcf20](https://github.com/B-Pack/King-Oil/commit/96dcf204dc4ad66ecdbc7510ecd0c018252e9615e514381865901933fbe4dc3c) is live at [oil.packfam.ca](https://oil.packfam.ca/). Verified v0.4.1, the exact 3D bundle, solo setup, audio, WebSocket and polling.
- **Server v0.4.1 is live.** After the repository secret was restored, [the deployment run](https://github.com/B-Pack/King-Oil/actions/runs/51867375224) confirmed the database backup, deployed the published image and passed the host health check. The runner's final HTTP check returned curl exit 22, so GitHub marked the run failed. Subsequent independent checks returned HTTP 200 for [health](https://oil-api.packfam.ca/health) and [version](https://oil-api.packfam.ca/version) with v0.4.1. Chromium also verified the mobile lobby, audio loading, solo setup, WebSocket and polling. No further deployment is pending.

## Milestone 6 · Profiles, friends and sound · v0.4.0

[PR #4](https://github.com/B-Pack/King-Oil/pull/4) proposes `milestone-5-6` against `main` from `f7eee5f`. [Milestone 4 PR #3](https://github.com/B-Pack/King-Oil/pull/3) merged and the preceding release was `server-v0.3.0`.

- [Friends](docs/SOCIAL.md) includes saved names and company logos, codes, requests, blocking, lobby invites, private statistics and optional presence and rankings. The server derives results from the player's finished history.
- [Provider setup](docs/PROVIDERS.md) describes optional Google sign-in and linking, Steam linking and discovery. Discovery requires both users to opt in. Provider tests use fixtures. No real credentials or provider configuration changes are included.
- The browser schedules 14 sound effects against the shared game clock. Test the spinner, deed, drill, cash and gavel after a browser gesture. Mute is local. Visible shared displays can each play sounds.
- [Release workflow 51810572720](https://github.com/B-Pack/King-Oil/actions/runs/51810572720) passed for `server-v0.4.0` at `cb0ef5d`. Both native image smoke tests passed. The published image `ghcr.io/b-pack/king-oil-server:v0.4.0` contains Linux AMD64 and ARM64. Registry inspection confirmed digest `sha256:49ef1d2fd811b2db71fd39e9c60f8ddac8499673da93bb528fbdf9e16046771e`.
- A later CI run exposed a timing race between a pause tap and a fast computer move. The PR includes a browser-only correction after the server tag. Refresh the web bundle from the PR for this fix. No server files changed. A slow 3D frame can span several computer moves. The browser now retries an explicit pause only after a confirmed conflict with a newer board, using the original command ID, up to six times within five seconds. Purchases, bids, Continue and Resume are never resubmitted against a changed board.
- The owner authorized GitHub Pages publication. [Pages commit 2eae43e](https://github.com/B-Pack/King-Oil/commit/2eae43ed34ef586e6a3f1cf362c4e2bc26bc2f07f44dba36fe006c0d6a786242) publishes the v0.4.0 web client at [oil.packfam.ca](https://oil.packfam.ca/), preserving the domain and previous assets. At publication the [API version endpoint](https://oil-api.packfam.ca/version) still returned 404. No manual VPS changes were made.
- The web build supports both API versions. Sound and existing play work with the previous server. On page load the web build checks the API for spectator, logo and account support. Once the updated server is running, reload the page to see those controls. See the [release guide](docs/DEPLOYMENT.md).

## Milestone 5 · Spectators, controller recovery and testing

- **Share TV** issues a separate read-only invitation with an eight-character code and a QR. **Watch** follows a shared game across displays without taking a seat, exposing private balances or giving viewers host authority. Solo stays private.
- A human can [transfer an active seat](docs/ACCOUNTS.md#move-an-active-game) after signing in on the original device. Transfer revokes prior controllers. Existing history alone cannot authorize it.
- Verified backup and restart with a pending trade. Checked a host, four clients and two additional read-only displays at the server. Browser coverage includes a host and a second display with four emulated touch controllers. The private preview retains a separate test database and passed health, version, recovery, polling, WebSocket, watch access and mixed play after a verified online backup.
- Combined [checks](docs/TESTING.md) passed with 125 Vitest cases in 15 suites, 12 Chromium scenarios, a mobile WebKit review, a 4K layout check, strict types, lint, production build, Compose validation, supplied disc CLI and unchanged map calibration. Physical devices and live provider callbacks remain separate checks.

## Milestone 4 · Released in v0.3.0

[PR #3](https://github.com/B-Pack/King-Oil/pull/3) merged `milestone-4` into `main`. It includes the separate Milestone 3 commit `aaa1f3e` and the changes below.

- Play from the 3D controller, inspect individual plots, keep the last drill selection and follow computers without leaving the Bank or another reference tab. Use **Skip computers** and **History** for a recap. Company initials appear on lines. Payments, purchases, bankruptcy and construction have board feedback. Mobile vibration depends on device support.
- Review the [rules](docs/GAME_DESIGN.md) for sequential 15-second auction windows, the irreversible pass for a single plot, manual no-site fines, the optional five-minute limit with a $10,000 penalty, computer trade pricing and final rankings. Three drilling modes start at 45.5%, 51.7% and 57.7% oil. Hard preserves the supplied model.
- Guest play remains the default. [Account & history](docs/ACCOUNTS.md) supports email and password, email verification, recovery and results for authenticated participation. Finished games disappear from Resume. Configure a verified sender on the server before public registration. Development without mail uses a separate database for disposable test accounts. Friends and Steam linking were added in Milestone 6.
- The private testing preview uses a separate SQLite file. Its previous contents were backed up with the SQLite online API before restart. The new server passed health, solo recovery, mixed start, odds, time settings, private cash and both transport checks. See [test evidence](docs/TESTING.md) for the build, rules and browser runs.

## Milestone 3 · Solo and mixed play

The owner moved computer opponents ahead of the hardware review. The `milestone-3` branch builds on the merged Milestone 2 code. It was tested privately before inclusion in Milestone 4. The owner confirmed the Milestone 2 site is live, and the public HTTPS address served the game page.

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
3. For v0.4.0, check the PR and tagged workflow, then the actual API at `/version` and the web HTML metadata. Keep the previous version and database backup available. Do not assume image publication activated the server. Never change secrets or infrastructure without authorization.
4. Test the mobile controls, sound timing, sleep and recovery, private cash, pause and auctions with four physical phones and two displays across networks. Check accessibility and frame rates. Verify delivery to a controlled inbox and any configured provider callbacks with approved test identities. Confirm personal-data retention with the owner. Keep map and disc revisions compatible with older saves.

## Milestone 1 · Reviewed and published

The [milestone-1 branch](https://github.com/B-Pack/King-Oil/tree/milestone-1) was pushed and verified at `546fe5e` on top of `40cd191`. It preserves the original local two-player milestone. The build brief and 13 photographs informed the shared 18-property, 169-socket map, 3D table, QR invitation, phone previews, confirmed drill and recovery. Its 21 Vitest tests, two Playwright tests, production build and both map audits passed.
