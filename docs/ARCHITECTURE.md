# Local architecture

## v0.8.5 solo saves and multiplayer admin

The SQLite view `active_solo_saves` derives current saves from unfinished solo rooms and their authenticated seat owners. This preserves pre-upgrade saves without copying room data. The sweep, room load, resume probe and account listing retain these rooms beyond seven days. The three-slot check runs when ownership is inserted, inside the same immediate transaction as game creation or rematch. A full account rolls back a new start. A guest reclaim can continue without adding a save. Completed rooms leave the view immediately. Account closure checks a fresh login, room and original seat ID together before deleting the room, then cancels scheduled work and disconnects controllers. Account ownership stays separate from participation history.

The first human in join order is the admin even if a computer joined first or another player won the opening draw. A seat transfer keeps that role. The game engine evaluates skip eligibility for both the player projection and command. The request names the expected active seat and carries the usual revision and receipt ID. Only another human’s untimed turn can be skipped. Solo, shared devices, paused games, auctions, simultaneous planning, inactivity forfeits and fixed turn clocks are excluded. The admin retains the role after elimination. Skipping ends the remaining turn through the normal forfeit path. It settles committed drilling, invoices, required fines and fire losses without an inactivity fine. An unpaid bill can trigger bankruptcy. Pending trades lapse and no optional purchase or new drill is chosen. The activity feed names both parties.

## v0.8.4 return from home

On the first finished broadcast per authenticated shared controller session, the server sends a random 256-bit rematch pass privately. SQLite stores its digest with the source controller and credential digest. Expiry is enforced on use and the room sweep deletes expired rows. Source credential removal cascades. No pass enters snapshots, account history, watch links or the command log. Solo and shared-device restarts still use the live results screen.

The browser keeps this shortcut in session storage. A visible home screen checks availability on entry, on visibility changes and every 15 seconds. The server returns lobby availability and remaining milliseconds without opening, touching or claiming a room. Only tapping the shortcut enters the existing rematch transaction. It validates the pass again and restricts pass holders to the lobby. A repeated request derives the same new credential for a lost reply. A different pass, removal or transfer cannot override an existing claim. The original results screen keeps its own credential in memory.

## v0.8.3 same-origin delivery

The native image jobs build the frontend at the root and copy just the public Vite output into the existing Express static directory. The same process serves the page, accounts, Socket.IO and version endpoints. Assets include the generated service worker, manifest, icons, local fonts and effects. The Docker context excludes the supplied simulation and photos. The server imports the unchanged simulation through a read-only runtime bind. See [deployment and rollback](DEPLOYMENT.md).

Same-origin browser polling GETs can omit Origin. The production handshake accepts that case only with same-origin fetch metadata, an allowlisted Host, polling transport and no upgrade. Explicit foreign origins remain denied. WebSocket handshakes still require a permitted Origin. Authentication, room authority and the database stay unchanged.

## v0.8.2 mailbox matching

The server derives an indexed comparison key from the original account address or the verified Google email claim. [Mailbox matching](ACCOUNTS.md#matching-your-email) also applies to code issuance and password attempt limits. Startup fills missing keys without rewriting addresses or account IDs. The index is deliberately non-unique so databases with older alias collisions can open. Both signup paths check for any matching key inside their immediate write transaction, including after an asynchronous password hash or an earlier Google signup prompt.

When more than one legacy account matches, new links fail closed. Password login and recovery can resolve a single original spelling, ignoring case. A reset code is bound to the specific stored address, and a previously linked Google subject still identifies its own account. No history, seats or provider associations are transferred.

## v0.8.1 account identity and saved setups

The [Google integration](PROVIDERS.md) adds an interactive completion step to the existing server-verified provider flow. The API advertises protocol support with `googleSignup` and actual configuration with `google`. Older clients keep the previous completion response. New clients send `interactive: true` on signed-out completion. A linked Google subject signs in directly. For an unlinked subject the server consumes the popup proof and exchanges it for an opaque one-use ticket in the bounded attempt store. The ticket keeps the verified identity, trusted origin and original deadline on the server. It never goes into a URL, local storage or a room.

- New accounts choose the existing profile nickname. The server creates the account, provider link, profile and login in one SQLite transaction. A conflicting claim rolls everything back. A Google account outside Gmail or Workspace needs a separate mailbox challenge with its own purpose and limits. Google-only accounts retain the existing password recovery and unlink safeguards.
- Matching email never suffices to link. The current session can link through Connections, or the password login path can consume the ticket and check the existing password. The latter rechecks the deadline, password hash and provider uniqueness before committing a session and link together. A failed password attempt requires restarting Google sign-in. Account IDs and all existing associations stay in place.
- `accountPresets` advertises a private HTTPS account API independent of the enabled providers. `POST /account/presets` accepts list, save, delete and latest actions. Authentication determines the owner. The larger JSON allowance is scoped to this endpoint. Validated [GameSetup](EXPANSION.md#account-presets) JSON is stored in `account_presets` keyed by account ID and name. Named writes enforce a per-owner limit and compare revisions before replacing or deleting. An empty name identifies the separate automatic slot, where the last successful write wins.
- A loaded preset only changes the editor draft. The ordinary host validation still runs when applying settings. A lobby edit saves the automatic slot after host acknowledgement. An account service outage must not block table creation or roll back a committed edit. The setup library, profile links and account sessions are never room data. Browser-only saves remain separate and are never migrated in bulk.

## v0.8.0 multiplayer sessions

The providers response advertises `playTogether` so a separately published web build can hide unsupported controls. Existing rooms and open invitations retain their previous behaviour. SQLite creates all new tables on startup.

- Private lobby creation requires a current login. Sending invitations requires both the host credential and the creator’s account. The account ID remains in `private_tables`. An opened invitation has a pending `admissions` row tied by foreign key to the invitation. The join transaction verifies the current socket login and consumes admission together with the seat allocation. A rejected name or colour rolls back both. A controller token alone never identifies the invite recipient. The host’s creator admission is single use.
- A session’s `available` row depends on its opt-in presence heartbeat. Accepted contacts see availability only while the existing session and heartbeat are current. No profile or contact ID enters a game snapshot.
- Signals use a rate-limited socket event. The server derives the sender, team and legal plots, then saves at most one signal per sender per round in the room. Like offer preferences, changes do not advance the revision. Only eligible team sockets receive the update. The projection filters by current team, solvency and round on every read. Stale notes are omitted and pruned on the next write.
- The first authorized rematch request builds the room and its ledger inside one transaction. A unique source room in `rematches` serializes simultaneous requests. `return_seats` maps previous actors to new ones, including host or shared-device roles where applicable. No bot credentials exist. A per-rematch random nonce and the original capability yield a repeatable new token for lost acknowledgements. Retry requires the current digest to match. Removing or transferring a seat prevents reclaim. Seat links to account history are made only when a player returns. No previous settings stream, survey, bid, signal, debt or turn history is copied.

## Expanded tables

The shared [setup contract](EXPANSION.md) is a strict, versioned input to the existing engine. The client previews the same pure allocation used by the server. Only the server commits the starting roster, effective field, reserve, deck order, regional rotations and random streams. A public property count and optional terrain number select a cached [board](EXPANDED_BOARD.md) across live and replay views. Legacy saves without a setup follow Classic.

[Turn boundaries](EXPANDED_ENGINE.md) persist the companies still due a turn and applicable deadlines. Only the server resolves timeouts. Seat projections filter bids, survey signals, cash and offers. A local plan can yield a standard command only after a fresh eligibility check and explicit confirmation. Help consumes projections through `apps/web/src/assistance.ts` and sends no game commands. The headless [laboratory](BALANCE.md) injects deterministic inputs into the same transitions.

One Node process owns Socket.IO and a static Vite build on the same origin. SQLite stores rooms and command receipts. Use synchronous serialized mutations and one transaction per accepted durable command. A full, allowlisted snapshot follows commit. Indicators of connectivity and short-lived previews are ephemeral. Secret disc settings stay on the server and are sampled once at room creation.

The pure engine receives outcomes from the adapter after target validation. The web app imports only the protocol and configuration. Site IDs reference the same normalized map on both screens. R3F uses the XZ plane with north towards negative Z. Phone SVG uses north up. Classic board extent is 0 to 1000 on each axis with centre (500, 500). Stable edges identify future pipeline routes.

A six-character code invites a phone. A different random capability authenticates each human seat and the shared host. Browsers store their own recovery credential locally, outside the URL. Joining or reconnecting returns the current authorized view. Each reveal has a server timestamp. A durable hold separates committing the result from accepting the next decision. A human result requires Continue from the authenticated active seat. Computers can acknowledge only their own holds.

## Components

| Location | Responsibility |
|---|---|
| `packages/config/src/survey.ts` | Measured centres in source-photo space, grouped by property |
| `packages/config/src/map.ts` | Projection, stable IDs, common borders, anchors, containment and prices |
| `packages/config/src/rules.ts` | Public card inventory, charges, live routes, property and socket queries, pipeline geometry |
| `packages/protocol` | Public snapshot and Socket.IO event types, with no persistence schema |
| `packages/engine` | Pure copy-on-write transition, eligibility and signed financial postings |
| `packages/engine/src/bot.ts` | One decision from a projected seat snapshot using injected randomness |
| `apps/server/src/computers.ts` | Eligible computer seat and visibility time for results |
| `apps/web/src/Setup.tsx` | Solo settings and shared player entry |
| `apps/web/src/BoardSelection.ts` | Pass 3D picks to the mounted legal-choice selector for a preview |
| `apps/server/src/wire.ts` | Strict input schemas and explicit public or private projection |
| `apps/server/src/store.ts` | SQLite transactions, room versioning, credential digests, receipt replay and disc lookups |
| `apps/server/src/server.ts` | Socket binding, validation, presence, ephemeral previews and post-commit fan-out |
| `apps/web/src/session.ts` | Zustand store, credential recovery, estimated server clock and idempotent retry |
| `apps/web/src/board` | Lazy Three.js renderer, off-axis TV camera, relief, perforated insert, rig and pieces |
| `apps/web/src/phone` | Independent touch controller, SVG site selection and private balance display |
| `tools/audit.ts` | Offline full-grid and measured-map audit and local overlay |

## Player views and accounts

The phone keeps one controller mounted across 2D and 3D. A selected reference tab stays open while the server advances. The header follows the active seat while cash and bank history still belong to the viewer. The active seat can acknowledge from either layout.

The engine builds a bounded public activity feed from committed messages and paired payments. The server masks private bankruptcy amounts. The feed drives the turn recap, history and board effects. Separate posting turns distinguish a forfeited turn from the next company’s invoices committed in the same revision. The server calculates live oil odds using public strikes and potential rotations in `apps/server/src/drilling.ts`. No room settings or site predictions enter the response.

An optional account token accompanies a socket connection. After authenticating the seat, the server can link it to a signed-in account. On completion the same transaction stores the final personal summary. The lobby checks for an unfinished room using the saved credential before offering resume. See [account security and mail](ACCOUNTS.md).

## Computer turns

Solo creation records the room, funded seats, human readiness and opening draw in one SQLite transaction. There is one human credential and no host login. Hosted lobbies use the same transitions. `Seat.bot` is optional so existing rooms remain human-only. Startup adds the nullable ledger posting turn and account tables. Existing rooms keep their rules defaults and old final reports derive ranks from saved history.

Publishing a committed state checks whether a computer is due to act. Holds belong to the active seat. Pending offers belong to the other party. In an auction only the designated bidder can act. Old shared-clock lots retain their original selection until they close. At most one computer timer is pending per room. The callback rereads the state and checks presence, auction expiry, revision and eligibility before asking the strategy for a single action. It submits the action through the normal command store with a per-revision receipt. A stale decision is discarded. No browser schedules computer turns.

The strategy takes only the public protocol snapshot projected for its own seat. It has no reference to the database, hidden game state or drill adapter. The server cancels computer work on pause, an empty room, game end or shutdown. Reconnecting rebuilds the timer from the saved state. Auction deadlines remain absolute except when paused. Online presence counts actual authenticated sessions separately from the always-ready computer badges.

## A confirmed drill

1. The authenticated phone sends a preview of a legal site. The server validates eligibility, then broadcasts its ID for up to 15 seconds. The host can independently inspect the board without spending.
2. Confirmation sends a unique ID, the last seen revision and a drill intent with one site ID. The server derives room and actor from the authenticated connection. It rejects client-supplied settings, coordinates, costs and outcomes.
3. The store starts a write transaction, checks for a duplicate ID before checking the revision, and calls the engine. The engine validates plot ownership and availability. The server adapter resolves the outcome using the original disc module and the room's persistent settings.
4. The store records the new revision, snapshot, event and two postings. A cash shortfall records a pending bill in the snapshot instead of negative balances. A failed transaction rolls back the entire command. The server clears the preview and sends each connected browser its permitted snapshot.
5. The TV and phones compare the stored timestamp with the estimated server clock. At the end of playback every screen still shows the result. Reconnecting restores an unfinished animation or the pending decision. A TV, spectator phone, animation timer or local skip cannot trigger progression.
6. The active player submits a new, revision-checked Continue. The engine proceeds to the next committed drill, debt, optional purchase or end decision. A replay returns the original success without advancing twice.

## Turn, auction and reporting state

The pure engine receives random integer and drill functions from the Node adapter. It shuffles the fixed inventory on the server, advances a private cursor and persists it alongside the deck. The opening spinner's destination comes from the stored first seat. The client's reduced motion option bypasses the spin visually. It still requires Continue.

An auction stores the seller, remaining property order, lot index, exclusive bidder, passed seats, high bidder, bid, absolute deadline and any pause time. A timer only wakes up the server. The database transaction rechecks the current deadline and state. Startup reloads unresolved auctions and opted-in inactivity deadlines. Timeout is a separate internal command that can forfeit a turn even with a pending reveal. A bid, pass or internal expiry can settle the lot once. Each eligible bidder gets a new deadline. The next lot waits for the previous result to clear. The server never trusts a client clock or accepts a client expiry command.

The active player may negotiate a single offer with a second seat. Only those two see the terms. The host TV and both participants receive a pending row with the sender and recipient seat IDs. A counter reverses the row and a new offer or counter plays a short cue, subject to mute. The separate watch feed receives neither the row nor the terms. Acceptance revalidates funds, ownership and declared drills. Charges use the current directed graph of holdings, production and pipeline capacity. Committed rows preserve the historical origin, destination, rate, line count and well count so later changes do not rewrite bills.

Each significant transition appends a standings frame ordered by revision and turn. The public projection excludes the history until the game ends, then publishes the shared final report. SQLite filters private ledger rows by authenticated seat throughout. The postgame graphs share a turn axis and order individual actions inside each turn.

Milestone 1 saves are recognized by the absence of a deck. The upgrade retains site IDs, original drill settings, assets and balances, converts the single plot to a holding list and starts a fresh card sequence. The ledger schema gains nullable route columns. The imported state is the first chart point. The original transactions remain available in Bank.

The local design serializes all writes in one Node process. It assumes a single writer and does not coordinate broadcasts or presence across replicas. A future multi-process deployment needs shared ownership of room sequencing and delivery. Gameplay and guest access run independently of email delivery.

## Multiple displays and devices

For an open multiplayer lobby the host receives `canConfigure`. A revision-checked `configure` command reuses the creation schema and runs only for the host before Start. SQLite commits any change to private region settings with the snapshot, ledger and command digest. An omitted seed preserves the server stream, an empty seed requests fresh randomness, and a new test seed replaces the stream. Existing regions survive an unseeded resize where possible. Terrain stays stable for unrelated edits. No seed travels back in a snapshot or enters the event log. Applying a change clears human ready flags. Seat identities, host credentials and both room codes stay valid.

SQLite associates a watch code with a shared room. An older save receives one when the host resumes. A viewer has a separate role and an explicit public projection. One projection per revision can serve all watching sockets. Previews reach every display. Viewers cannot submit selections, keep an abandoned game alive or make computers run. The host stays in charge. Player and TV links use distinct URL fragments. In a shared lobby with an open seat, the server also sends viewers a public player invitation. The TV generates its QR locally using the same join route as the host. New snapshots remove the invitation when the game starts or the last seat fills. Disconnecting hides it immediately. Scanning opens the usual join form on a separate device and leaves the viewer read-only.

Ownership for recovery is unique per seat and per account in a room. An authenticated live seat establishes ownership. Historical links alone are insufficient. Token rotation commits before the previous controllers are removed. A restore test covers a pending trade and the replacement credential. Social records, provider associations, offers and personal balances never enter a spectator feed except for financial information already public under the table rules.

## Animation sound

The web app decodes a small MP3 on the first browser gesture. The cue table maps committed reveals and public activity to offsets. The original cues retain their positions. For dry holes v0.9.2 uses a 1.65 s excerpt from the supplied **Slips Air Release V1** by Freesound_Community (Pixabay 107120) at offset 16 s. New snapshots of the same reveal do not retrigger it. Clients cancel sounds on mute, pause, a hidden tab or fast-forward. Reduced motion avoids long lead-ins. Audio availability never determines game progress.

The 3D rig and phone gauge sample `plungerHeight` using elapsed server time divided by the selected animation duration. From 33% to 46% every plunger drops through all three bands. The plunger stays down until 50%, when the air or oil cue and matching particles start. Oil lifts the plunger rapidly to the result by 59.5%. A dry plunger stays down. Late viewers jump to the corresponding frame at either speed. The server still controls the strike and confirmation.

## Financial reporting in v0.9.9

The engine calculates the usual combined royalty and records the paid amount per property in the private game snapshot. The calculation includes global and regional percentages and any refinery bonus. The total is rounded once. Proportional shares of actual cash use largest remainders with lower plot numbers first on ties. This also handles bank shortfalls. Depletion and flat card payments stay at company level. The bank still posts a single award. The headless balance runner omits production detail.

The server projects only the controller’s own production rows and last recorded scoring value per turn. The current auction lot has a separate public lifetime production total with no owner breakdown. There is no raw production book in the wire format. A missing book on an active pre-upgrade save marks production history incomplete. No retrospective attribution uses current ownership. Public activity adds plot and rate fields only for settled pipeline charges. An old personal payment can recover a route from a unique matching ledger entry. Ambiguous links are omitted.

On finish, the store uses the final postings and replay frames to calculate company awards inside the same transaction. Only recipients and winning figures enter the finished report. Private ledgers remain separate. The shared property accounting helper attributes route income and construction to the source plot, route expenses to the destination and production to the plot that earned it. See [calculation details](GAME_DESIGN.md#financial-reports-and-pipeline-tools--v099).

Map review stays local to the controller. The camera fits both polygons. Historical payments use recorded terms, even for lines that later disappeared. Planning uses the next physical crossing and projected rates. Neither path broadcasts a selection, advances play or grants permission to build. Live effects use the public transfers in the latest committed activity. Personal audio uses the matching ledger revision. Bank counting interpolates displayed balances only.

## Reconnecting in v0.9.8

The personal controller tracks the last connected, visible turn and revision under a local key scoped to room and seat. A hidden tab, socket disconnect or page reload starts a comparison at the next connected, visible snapshot. First visits establish a baseline. A quiet reconnect preserves the prior recap. A new gap with activity, payments or expired history replaces it. A rollback discards stale bounds. The controller removes its key on seeing a finished game. Shared devices and spectator screens are excluded.

The browser saves numeric bounds and a dismissal flag only. It reconstructs the recap from projected activity and the seat’s private ledger, excluding the last seen revision and including the return revision. This captures both sides of a handoff while excluding later play. After the engine’s history limit (the greater of five turns or the table size), old board changes may disappear. Personal totals still use the full ledger. The summary never authorizes a command. It leaves the selected tab, pending confirmations and clocks alone. Auction, negotiation and planning controls take priority over the shortcut. The full range remains selectable in History.

## Computer skip recap in v0.9.7

The server stores the first and last revisions of the latest skip and its start and stop turn numbers in the room snapshot. When a player skips mid-turn, the first revision reaches back to the acting computer’s first retained entry of that turn, bounded by any previous skip. This keeps an already revealed drill with its settlement. Repeated skip requests share the same range. The marker expires with the first retained turn of the run. Older saves work without a marker.

Only seated human controllers receive the completed range. The client selects computer entries in the existing role-filtered activity window. One revision can contain the last computer’s action and the next person’s opening bill, so both revision and actor matter. No second log, account data, ledger query, socket command or new timer is involved. The map uses current public geometry and revealed wells. The shortcut is local to the handoff turn. Dismissing it leaves History available and closing history preserves the underlying tab.

## Expanded field navigation

The v0.9.4 overview is an on-demand SVG built from the same public polygons as the expanded board. The renderer accepts the public map fields available in both live and replay views. The current seat comes from a React context so TV and anonymous views do not assume a player's identity. Its only output is a local finder change. No game actions, socket events, storage keys or save migrations are added.

A new local decision invalidates the open dialog through a React key. Routine updates, including an opponent's change of holdings, leave it open and recompute the filtered results. The existing bounded 2D viewport, 3D finder and computer purchase camera share the bounding box of the parcel's actual vertices. A specific well still takes precedence when revisiting a strike.

In v0.9.5, Recent moves and Overview share the numbered SVG. Recent moves uses the same turn boundary and settled board-change categories as History. It consumes only structured plot references from the existing role-filtered activity. It checks the current board size, strike and site membership before offering a well jump. Ownership filters use the current snapshot. The event text describes the past.

The selected turn and revision identify one event even when two turns share a revision. New rows leave the selected event and pipeline endpoint in place until they drop out of the matching window. Inspection lives in the local finder. A decision change dismisses the dialog and releases the temporary focus. Initial inspection jumps skip the usual saved camera write. The engine, persistence schema, game actions and network payloads are unchanged.

The v0.9.6 finder holds a local reading position for each decision. Its starting revision comes from the current snapshot. Recent moves counts matching committed changes with greater revisions in the current filtered window. The counter selects the oldest remaining arrival. Jumping ahead advances the read position through the selected revision. Backtracking never reduces it. Following takes the newest matching row and remembers that progress when the user stops. The count is computed from the existing feed, so repeat snapshots cannot increment it. Expired rows drop out, and a filter change starts a fresh review.

The review state survives a local finder jump. Its lifetime ends on a decision change, leaving inspection or losing the current view. It does not add reads or writes to the network, local storage, account or game save. The follow toggle affects the dialog only and is independent of camera tracking and game speed.

## Board motion in v0.9.3

The web client derives short-lived visual effects from committed holds, strikes and the role-filtered activity feed. The projected server clock sets their age on mount. The last appended line and its ordinal identify the new bar on parallel routes. The deed uses the current owner and the plotted label. The well beacon starts at the rig handoff, using the drill duration at that instant. Bankruptcy takes priority over a new turn recorded in the same revision. Grouped payments retain direction and category. The banner totals only visible movements and the board batches coins in one instanced mesh, keeping the separate pipeline bill animation on each paid bar.

Camera follow is a per-device Gameplay preference, enabled by default. Normal computer purchases, pipeline builds and refineries briefly frame their targets using the current bearing. Orbit input cancels the flight. Inspection, filtering, review, pause, skipping, fast computers and reduced motion suppress automatic computer close-ups. No client animation acknowledges a hold or changes any turn deadline.

Compact or low-quality expanded fields cap both paper and ownership textures at 2048 pixels per side. The layout cache keys on visible piece inputs, so a new bid or clock update leaves instance buffers intact. Classic shed placement is computed on demand. Only changing pieces need falling transforms. Board coordinates, hit testing and geology remain shared with the existing map.

## Background music

In v0.9.3 the default order keeps native looping. Shuffle draws from the remaining chapters before starting another pass. Previous follows up to 100 recent choices and Next retraces that path after a step back. Repeat one takes priority at the next boundary while manual track changes remain available. In these modes media events and a short timer near the chapter fade check actual playback time before seeking. Only shuffle and repeat flags persist under `king-oil:playlist`. Listening history stays in memory.

The v0.9.2 soundtrack combines five owner-supplied MP3s with level matching (approximately −18 LUFS per track) and short edge fades in one 10:44 stereo stream. The browser loops it natively. The offsets in `apps/web/src/soundtrack.ts` map the media clock to the credit and act as seek targets. Keep them aligned with the mix when changing songs. Source links only open at the player’s request. Credits use the supplied file names.

| Start (seconds) | Song | Artist |
| ---: | --- | --- |
| 0 | [Dark Western](https://pixabay.com/music/modern-country-dark-western-618214/) | The_Mountain |
| 128.7 | [American Western Country](https://pixabay.com/music/usa-american-western-country-636460/) | Monume |
| 256.4 | [American Western Country](https://pixabay.com/music/folk-american-western-country-350098/) | TuneTank |
| 411.4 | [Western Upbeat](https://pixabay.com/music/acoustic-group-western-upbeat-314736/) | VinceMcGill |
| 524.7 | [Dark Western](https://pixabay.com/music/modern-country-dark-western-149423/) | Roybushband |

Effects default to 100%. Music defaults to 20% on the main menu, host, solo and pass & play, and to 0% on companions and secondary Watch displays. A saved slider setting overrides the corresponding default on this browser. The first eligible gesture starts playback. Menu, lobby and game share one media element. Master mute, a hidden tab, a lost game connection or pause suspends playback. The service worker skips the soundtrack during installation. Enabled players stream it from the game origin. Audio is optional when offline.

The mixer routes music and effects through independent Web Audio gains. A second music gain temporarily reduces the music to 45% of the selected level for drilling, oil, air release, auction and bell cues. Recovery follows the last overlapping cue. Cancelling effects cancels the fade. No audio preferences are sent to the server.

## Account services

The existing SQLite database keeps social data separate from gameplay. Authenticated profile, history, game list and social requests share a per-account budget so polling through one proxy does not exhaust other players’ sign-in allowance. Private statistics derive from committed history. See [identity](PROVIDERS.md) and [friends](SOCIAL.md) for consent and visibility.

## Milestone 7

**Shared device.** A single transaction creates a private guest table, joins two to twelve seats within the table limit, marks them ready and starts the draw. The browser receives one opaque device credential. The engine chooses the seat from the current hold, offer, bidder or active player. No command accepts an arbitrary seat switch. A locked handoff persists through reload. Its projection has no personal ledger or private offer. The socket maps to the designated seat after acknowledgement. Receipt keys stay scoped to the device so a retry after a seat change cannot spend twice. No account is linked, even if the browser was signed in.

**Completed games.** Each new history starts with a board frame. Subsequent frames retain only changes to property ownership, drills and capping, and the pipe list when it changes. The report becomes visible at game end. One archive row stores the replay for all linked participants. The authenticated replay endpoint joins through the caller’s history row. Deleting the last history link removes the archive. Original history entries without board data remain readable. Old history cannot recover a seat.

**Installation and offline use.** Vite generates a versioned service worker with an exact list of static assets and a cache namespace per app scope. HTML uses the network first. The fallback marks the document so the public site can display the rulebook on a disconnected network. Requests with credentials in authorization headers, API data, query strings, and sockets are outside the asset list. The separate offline package runs the same game server on loopback port 3074. Only the web build is served. The Node bundle and database stay outside its static root.

**Staged upgrades.** The existing provider capability response advertises shared play. A client pointed at a separate API waits for that flag before exposing the new game type or sending personality fields. A bundled same-origin client expects its accompanying server.

## Experimental infrastructure

The v0.6.4 server reuses the private offer channel, including shared-device handoff, for a proposed source plot, destination plot and fee. Explicit rate reply commands prevent an old single-plot acceptance from settling the wrong type of offer. The accepted route and line count become public. Existing charge snapshots keep their original amounts. Ownership changes, line count changes and insolvency invalidate affected terms.

Refinery sites persist as plot IDs. Shared map functions compute service areas from actual pipeline connections. The server adds the non-stacking bonus to the existing royalty award before the finite bank settles it. Clients project coverage using the same public board data. Replay deltas carry the refinery list when plants open or close.

## Regional Wildcat notices

The server still resolves and refreshes modifiers before publishing a card hold. The shared regional formatter in packages/config/src/regional.ts uses the recorded zero-based region, percentage and inclusive final turn. It clips the final property interval to the configured board. The original regionOf calculation now lives beside the formatter so payouts, audience checks and map overlays use the same plot-number boundaries.

The public activity message captures the original drawer and first property at draw time. During the hold, the controller reads the last appended modifier matching the drawn card. The drawer always sees the notice. For other seats, the client checks current ownership and public producing wells for shortage, or ownership alone for moratorium. It uses the current owner even if a different company drilled a well. No additional private data is transmitted. Browsing another menu keeps it open. The compact announcement clears on Continue, and the active-effects list and board shading follow the server modifier list until expiry. If effects overlap, suspension shading takes precedence and both entries remain in the list.

## Board and financial previews in v0.6.9

Region outlines use the existing polygons and plot-number regions. Find land and phone map controls share an in-memory display preference for the current tab. Server-rendered previews start with outlines off. Timed effects use the inclusive final turn. Next-drill discounts continue to appear under active effects without an artificial clock.

The controller computes line forecasts from two calls to the public route calculator. A hypothetical extra pipe changes the rate and invalidates agreements tied to the old count. The slider compares both rates at the same hypothetical well count, with no access to drilling outcomes. Displayed cash flow totals use current production. Payback is the construction price divided by incremental receipts, rounded up to whole payments. The activity feed supplies payment endpoints and amounts for visual receipts. No setting or preview submits a move.

## v0.7.4 computer investments

The engine’s `investment.ts` evaluates individual build candidates using a seat projection and the public card inventory. `bot.ts` creates at most one forecast per decision, then compares affordability and returns. A build goes through normal command validation. After settlement the next decision uses the updated ownership, coverage, pipeline rates and available cash. The estimates never enter a save or a shared projection. The simulation runner counts successful refinery builds and includes an investment scenario group.

## v0.7.3 local board review

A committed entry can include additional public plot numbers in `relatedPlots`. The server adds both ends of lines, settled portfolios, pipeline statement routes and affected fire plots. Private proposals and survey targets do not supply links. Old entries use whatever structured plot data was saved. The client never parses messages for coordinates.

Review uses the same map, camera and SVG fallback as live play. Its scope includes room and seat. The controller bypasses command pickers and public previews while inspecting the map. A handoff clears the review. It does not write over the regular view in local storage. The board layer reuses one texture while its visible inputs are unchanged. On compact expanded boards high quality limits the pixel ratio to 1.5. Low quality stays at 1. The overlay is depth-biased for distant views.

## v0.7.2 turn history

The persisted activity window includes the current turn and the preceding `max(5, seats.length)` turns. Eliminated seats still count toward retention. Human controllers receive this window after the usual payment filtering. TVs, locked handoffs and computer projections keep the five-turn lookback. A recap consumes only the current seat’s projection and does not request a ledger or send commands.

Optional `beginsTurn` marks the incoming side of a turn transition. One revision can both close a turn and start the next. Optional `discovery` preserves a committed drill outcome if a plot later leaves play. Older rooms use the public strikes still present and report missing results separately. Without an earlier marked turn for this seat the client shows the available rows, including opening activity if retained. Previously discarded rows cannot be reconstructed.

## v0.7.1 private offer preferences and history

`offerPacing` supplies host limits to the engine, setup summary and help. Eligibility checks both the most recent approach by any opponent and the most recent from this particular computer. Prune the contact list when a new offer opens, retaining enough rounds for both checks. The deadline freezes on table pause and never restarts on a counter.

The authenticated `muteOffers` event accepts only the current room code and a boolean. The session determines the seat. The store checks eligibility and changes the muted seat list inside the SQLite write transaction. This preference creates no command revision, timer reset, preview clear, public notification or change to the strategy seed. Only sessions for that seat get a refreshed projection. An offer already committed remains binding on its existing terms.

The server records opening, counter and final amounts as each step commits. Closing the offer stores a bounded receipt in the same transaction as settlement. Only the human recipient gets the corresponding `offerInbox` projection. These records never enter public replay frames or account history. An older pending offer contributes its last known step without reconstructing earlier amounts.

## v0.7.0 computer offers and version display

The optional v1 field `computerOffers` defaults to off. The engine filters eligible contacts by seat type, connection, team, round, recent contacts and skip state. Only the acting computer receives its eligible IDs. It evaluates public assets, its own cash and publicly visible balances through the existing projection. The server verifies eligibility again when committing the ordinary offer or pipeline proposal. The default contact history window covers three rounds.

Only a computer opening an offer starts `replyBy`. The server persists this timestamp with the existing private terms, keeps it across counters and shifts it by the duration of a table pause. The scheduler and SQLite startup scan include these deadlines. The system timeout drops the offer before the next computer decision. The engine rejects late responses and counters to a final price. Accepted transfers reuse ordinary settlement, postings and public activity. The host receives names only. Other seats and spectators receive no pending terms.

Settings reads the loaded HTML metadata locally and checks `GET /version` at the configured game server. The endpoint returns only the running server package version with caching disabled and the configured origin allowlist. This check uses no account or seat credentials. Closing Settings cancels the request. Unavailable and mismatched releases offer a manual retry. Health checks, service worker updates and deployment triggers are unchanged.

## v0.6.11 private surveys

Only the recipient gets the report in the existing role-filtered surveys array. A new report carries either the paid price or the timestamp of the discovery hold. The active seat can match the current card on reload without placing its result in shared card data, activity or replay. Existing reports without those fields remain readable in Properties. The purchase selector uses the same public eligibility function and server command as Properties. Only the server samples the field. A purchase requires a separate confirmation.

The discovery hold carries an optional `freeSurvey` flag. Only the active seat can redeem it once using a distinct command. The engine checks the selected plot against the same eligible fields as a paid survey and removes the flag on success. Continue skips any unclaimed survey. Legacy holds without the flag grant no additional report. Bots use their own projection, preferring an eligible holding and then vacant land.

## v0.6.11 pipeline settlement and previews

At turn entry the engine freezes the ordered route amounts. After any bank interest, it retains `pipelineBills` for the statement while draining the payment queue in a single transition. Each payment still has its own paired ledger entries. The first shortfall leaves a debt and the unpaid tail. Financing or selling assets cannot reprice the statement. Continue clears it after settlement. Earlier snapshots can resume from the current debt and queue. Timeouts settle only outstanding obligations.

Auction previews call the shared `routes` calculation with and without the prospective transfer. Refinery forecasts subtract `refinedPlots` from the proposed hub’s `refineryReach` and count producing wells by owner. Both calculations use public data and issue no commands.

## v0.6.10 persistence

The normal deadline scheduler now wakes at the earliest applicable auction, planning, drilling or turn deadline. A suspended turn deadline cannot fire. A private pending drill timestamp survives restart and is cleared atomically with the posting. A Continue that races only that same system debit may cross the single intervening revision. Other stale commands are still rejected. No browser can send a system settlement.

Finance uses the existing paired ledger and room snapshot. Only the borrower and lender receive outstanding balances and offers. Completed transfers go into the public activity stream, with private insolvency amounts redacted. A recovery roll is keyed by seat and round. See [finance and recovery](EXPANDED_ENGINE.md#finance-and-recovery--experimental) for scoring and the proposed defaults.
