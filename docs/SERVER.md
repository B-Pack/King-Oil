# Local game server

Run `pnpm build` once and `pnpm start` from the repository root with Node 24. Rebuild after web changes. One process serves `apps/web/dist`, Socket.IO, the optional `/account/` endpoints and `GET /health`. On a trusted LAN, open the TV at the computer's Wi-Fi address so a phone can use the same URL. HTTP on a LAN exposes traffic to anyone able to observe that connection. Use a trusted network, synthetic player names and a fresh room for local tests.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Bind address. Set to `127.0.0.1` to test on one machine. |
| `PORT` | `3000` | HTTP and Socket.IO port. |
| `DATABASE_PATH` | `.local/king.sqlite` | Private, persistent SQLite file. Overrides the legacy `DB_PATH` setting for both the server and online backups. Keep its directory outside all public files and backups out of Git. |
| `SOCKET_PATH` | `/socket.io/` | Absolute Socket.IO path, which must match the client and proxy path. |
| `ALLOWED_ORIGINS` | empty | Comma-separated list of exact browser origins with scheme and optional port. No wildcards or paths. |
| `PUBLIC_WEB_URL` | empty | The site's origin is used when `ALLOWED_ORIGINS` is empty. A repository subpath is permitted in this URL. |
| `RESEND_API_KEY` | unset | Optional server secret for verification and password recovery. Never pass it to the web build. |
| `ACCOUNT_EMAIL_FROM` | unset | Verified sender address. Production email registration and recovery require both settings. See [accounts](ACCOUNTS.md). |
| `NODE_ENV` | unset | Set to `production` to require an explicit origin allowlist or public web URL. |

Local development also accepts same-origin and originless handshakes for browser and scripted tests. Production rejects absent or unlisted handshake origins even when Host matches. A reverse proxy must forward the original browser Origin, HTTP polling and WebSocket upgrades to the configured socket path. The browser bundle must connect to the corresponding API origin and socket path. The local HTTP server does not terminate TLS. Production-mode tests use loopback sockets only.

Health returns `{"ok":true}`. Outside production a direct loopback request can also get `lanOrigin` for local QR generation. The first non-internal IPv4 address can belong to the wrong adapter on machines with a VPN or multiple networks. In that case open the TV at the correct LAN URL. The health response omits this hint for remote and forwarded requests.

## Authority and recovery

A code invites players into a lobby for 2–4 Classic or 2–12 expansion seats. The shared host and each human receive distinct 256-bit bearer credentials. Computers have no credentials. Solo creates a private room with a single human credential. Only digests are stored server-side. Treat browser storage as sensitive. The same credential can resume a role in multiple tabs. Removing a lobby player revokes their credential and all their open sessions. Guests and hosts need their original credential. A previously bound account can [move a player seat](ACCOUNTS.md#move-an-active-game).

The server validates origin, payload, role, phase, revision and target. There is a limit of 60 access requests per IP per minute and 80 messages per socket per five seconds. A preview clears on cancellation, committed play, source disconnect or after 15 seconds. It has no ledger entry and never samples a well. The server prunes rooms after seven days without activity or a connected client.

The SQLite store uses WAL and a synchronous transaction per durable mutation. `rooms` contains the authoritative snapshot, immutable map revision, simulator version and secret regional disc settings. `credentials` contains role digests. `events` orders accepted requests by room and revision, with action ID, actor, turn and timestamp. `ledger` joins events by room and revision, recording signed amounts and running balances in sequence. In Classic the bank opens at $692,000. Joining allocates $80,000 to each seat and lobby removal reverses the allocation. Cash visibility affects the projection only. Public costs and purchases can still be used to infer balances.

Resending an accepted command with the same actor, ID and action returns its original revision. No payment or animation repeats. During reconnect the latest committed state replaces the client's view. Settings remain fixed. A save with an unknown map or simulator version is rejected. Keep a matching checkout with backups until explicit version migration is available.

## Solo and lobby commands

`access` accepts `solo` with the human name, colour, optional company, public cash preference, an array of one to three Classic or up to eleven expansion difficulty values in `bots` and optional `speed` and `drilling`. This immediately opens the first draw. A hosted lobby accepts host-only `addBot`, `setBot` and `remove` actions. Levels are `easy`, `medium` and `hard`. The solo human or shared host can send `botSpeed` with `normal` or `fast` and can pause or resume. These controls never release a result. Human-only rooms from Milestone 2 use the same storage layout.

The hosted `options` command selects drilling difficulty and whether to enforce inactivity. The server requires at least two human seats at start for inactivity. On timed tables players may pause as well. Bids go to one eligible seat at a time. Only the server may expire a bid or a turn. See [rules](GAME_DESIGN.md).

The process must remain available for solo play. From v0.8.3, [one image](DEPLOYMENT.md) serves both the web build and the matching API. Provide the private simulation as a read-only runtime mount.

## Backup and restore

From the repository root run `pnpm exec tsx apps/server/src/backup.ts` with the same `DATABASE_PATH` as the running server. This manual online backup includes committed writes from the WAL, runs SQLite's integrity check and prints the new file in a private `backups` directory beside the database. Secure copies separately on trusted storage. Backups retain room secrets, player data and credential digests.

To restore, stop the game process. Preserve the original database and any matching WAL and SHM files together. Copy the verified backup to a **new** private filename, for example `.local/restored.sqlite`, with no existing sidecar files. Start the matching version with `DATABASE_PATH=.local/restored.sqlite pnpm start`. Check `/health` and resume from a previously authorized browser. Continue to use the restored path for subsequent starts and backups. The seven-day expiration policy still applies. To revert, stop the process and restart with the untouched original path.

## Verification

`pnpm exec vitest run packages/engine apps/server` runs the domain and live Socket.IO tests. These include all four depth outcomes with fixed test inputs, real disc lookup, concurrent writes, target validation, revocation, private views, restart, late posting failure with rollback, and recovery from an online backup. The suite also exercises clock recovery, active-seat acknowledgements, private trade offers, bankrupt estates and both game endings. During shutdown the server clears timers, closes Socket.IO, drops unfinished browser connections after one second and closes SQLite. See [verification](TESTING.md).

## Displays, transfers and identity

- `GET /version` returns the running package version with caching disabled. Keep the health probe on `GET /health`.
- A host snapshot contains `watchCode`. Supply it to socket access as `{type: "watch", code}`. The viewer snapshot keeps the TV code in `code`. It includes a separate six-character `joinCode` only for a shared lobby with room for another player. The server rechecks availability on join. No credential is issued. Viewers can reconnect with the TV code, including after a process restart.
- `POST /account/games` requires an authenticated bearer and returns that player's active seat labels. Socket access `{type: "recover", code}` requires the owning account in handshake auth. Listen for `transferred` to discard the replaced credential. The account and seat token are separate.
- Use [social endpoints](SOCIAL.md) and [provider setup](PROVIDERS.md) for optional accounts. Set `PUBLIC_API_URL` on the server to the canonical HTTPS API origin for callbacks. Google requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Steam linking requires `STEAM_LINK_ENABLED=true`, and discovery also needs `STEAM_WEB_API_KEY`.

## Expanded sessions

Create, solo and shared-device requests accept an optional [v1 setup](EXPANSION.md). The server validates actual membership and funding at start. Regional settings and a private installation seed namespace are included in SQLite backups. Keep the full database private. Never use a live game seed for competition after distributing an export to the table. The public configuration omits the seed. Reveal projections also filter private maximum bids and surveys. An authorized solo pause may cross up to six computer-only commits from the preceding five seconds. It cannot cross another human action, resume or timeout. Other stale decisions remain rejected.

Use matching client and server builds. A separately served client waits for expanded capability before offering the new setup. The local server and packaged desktop edition serve their bundled client directly. No additional environment variables are required for expansion.
