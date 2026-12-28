# Local review security

Use synthetic names on a trusted network. The development host listens on all interfaces for phone testing. Plain HTTP does not protect a bearer credential from a network observer. Bind to loopback for a one-machine rehearsal. Keep the local service off the public internet.

## Trust boundary

The room code is an invitation. Separate random shared-host and human-seat credentials identify authorized sessions. The database stores digests. Each browser profile remembers its most recent credential in local storage, so a new room in that profile replaces the previous recovery shortcut. Do not share profiles, browser storage, database files, network traces or backups. An active lobby seat can be removed by its host. There is no account-based recovery after local data loss.

Only the server imports the simulation during a game. It samples the three hidden settings once and resolves confirmed sites against its own map. The app receives public geometry and already-committed outcomes. Previews carry only the plot and optional site ID. A result is committed and delivered before playback, so inspecting the network can reveal the committed result sooner than the animation. Other sites remain unresolved. The shuffled deck, cursor, invoice queue and live standings history stay private. Offers appear only on participating phones. A finished game publishes the shared scoring timeline, while the itemized ledger stays private. The proposed patterns and mapping are reproducible from source, so this is a casual local game with no guarantee against statistical inference.

The server validates shapes, identity, host permissions, phase, turn, site availability, price and revision. The synchronous SQLite transaction covers state, action receipt and paired entries. Replays cannot bill twice. The server sends an explicit view per role. Inspection of one's own screen cannot reveal another credential or a private ledger. Private cash masks summary fields but does not hide public payments.

Computer seats are server identities without credentials. The host can add or change them only before play. The client cannot nominate an acting seat. Each decision uses the same allowlisted snapshot that a person in that seat could receive. Secret settings and the future deck are unavailable even at Hard difficulty. Solo rooms are closed to joins. No disconnected human can be replaced by a computer, and only that human can acknowledge a result. Opted-in inactivity forfeits run separately on the server.

## Optional accounts

A signed-in player can transfer only a seat bound to that account. Recovery rotates the seat token and invalidates prior controllers. Share TV codes only with trusted viewers. Anyone with the code can watch until the room expires and can see the player invitation while seats are open in the lobby. The invitation allows a new player to request a seat. It cannot recover an existing seat or control the host. Use HTTPS. Keep email credentials on the server. Protect the database and backups as personal information. Development without a sender allows fictional test registrations only on an isolated database. Never promote that database to production. Production requires a configured sender for email registration and password resets. Enable [identity providers](PROVIDERS.md) separately. Keep secrets and callback query strings out of logs. Friend presence, leaderboards and discovery default to private. See [account details and retention considerations](ACCOUNTS.md).

## Files and release checks

Only the Vite output is served. Keep the database outside it. No private photos, ZIPs, environment files, recovery material or VPS credentials belong in a build or new Git commit. The upstream baseline already tracked the 13 originals and archive. This checkout preserves its history. Review upstream visibility before any publication. Removing tracked files later would not remove older revisions.

Review Socket.IO origin validation, per-client limits, inactive room expiry and the reverse proxy trust boundary before a public release. Test backups and credential revocation. Treat all public web environment variables as readable by players. Follow the [deployment boundary](DEPLOYMENT.md).
