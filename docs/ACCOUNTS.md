# Player accounts and game history

Guest play stays available. In **Account & history** on the home screen or under **Settings** on the player device, create an account or sign in with email and password. Use 12–128 characters. The account stays signed in for the current tab for up to seven days. On shared devices, sign out when done.

## Which games count

Join a table or play solo while signed in, or sign in partway through play. When the server checks both the account session and the human seat credential, it links the seat to that account. This includes a seat in the lobby. The first linked seat per account in a room counts. A removed lobby seat loses its link. The shared display and computers cannot earn results.

Signing out, disconnecting or changing a password after linking preserves participation. The server saves the result with the final move, once, and only for seats still in the game. This includes a player who went bankrupt. Games already finished before linking, abandoned rooms and guest-only play leave no history on the account. An account cannot take over or recover a seat on a new device. Keep the original player tab available for reconnecting.

Sign in again on any supported device to see completed games, newest first. Each entry shows your finishing place, ties, number of players, date, player name and solo or table play. Expand a game for company, final net worth or bankruptcy, turn count, drilling difficulty and ending. The summary remains after the room expires. It contains no invitation, other player names, private offers or ledger. It cannot resume or replay the game.

## Email verification and recovery

On a server with mail configured, creating an account requires the latest eight-digit code sent to that address. For an existing account, select **Forgot password?**, request a reset code, then enter the code and a new password. A successful reset revokes every account session. Sign in again to see the same history.

A code works for one purpose and one address. It expires after 15 minutes, five incorrect guesses, a new code for that purpose, successful use or a server restart. The server retains only a keyed digest in memory. There are no reset links or credentials in URLs. To protect account privacy, the request screen gives the same response for a known or unknown address. If no message arrives, check the address and spam folder or contact the host. A delivery error generates a generic server warning.

### Operator setup

- Use HTTPS for both the web app and game API. Serve `/account/` on the game API origin alongside the socket service. Configure the exact web origin in `ALLOWED_ORIGINS` or `PUBLIC_WEB_URL`. The browser also supports localhost development. On a plain HTTP LAN address, use guest play.
- Verify a sending domain with [Resend](https://resend.com/docs/dashboard/domains/introduction). Set `RESEND_API_KEY` to a sending-only key for that domain and `ACCOUNT_EMAIL_FROM` to an approved sender address in the **server process environment**. Keep both out of the repository, client build, Vite variables, URLs and logs. Restart the server to read new settings. The server sends the recipient and a plain-text code message to the [Resend email endpoint](https://resend.com/docs/api-reference/emails/send-email).
- When either setting is missing, production disables registration and password recovery. Existing sign-in, history and guests continue to work. Development without mail allows immediate registration for local testing. Use fictional addresses and throwaway passwords on a separate development database. These local addresses have no proof of ownership.
- Run `pnpm exec vitest run apps/server/src/accounts.test.ts` for a local check. The test mailbox intercepts delivery in memory. Before enabling a public service, separately verify delivery to a controlled inbox with operator approval.

### Data and safeguards

The API accepts JSON POST bodies up to 2 KiB, allows exact origins in production and marks responses private through `Cache-Control: no-store`. For sign-in, the server trims and lowercases the address, preserves the password as entered and uses asynchronous scrypt with a random 16-byte salt, N = 32,768, r = 8 and p = 3. It limits concurrent password work to three hashes. Unknown accounts go through the same password work as a failed login.

A random 32-byte bearer token lives in browser session storage. The server saves its SHA-256 digest and expiry. Logout revokes the current session. Account credentials travel separately from seat credentials. Only an authenticated account can request its own history. The database and backups contain email addresses, password hashes, session digests and long-lived game summaries. Restrict file access and decide account and backup retention before public use. Restoring a backup can restore old sessions and passwords. Invalidate restored sessions and assess credential changes before reopening access.

The single server limits account requests to 60 per minute per direct peer, eight password operations per address and operation type per 15 minutes, and three code requests per address and purpose per 15 minutes. These counters and outstanding codes reset on restart. Behind the tunnel the direct peer can represent many players. Review traffic limits at the trusted edge before scaling. The server ignores untrusted forwarding headers. Multiple server processes would need shared challenge and rate-limit storage.

## Friends list proposal

A first version could add **Friends** beside **Game history** in the account panel. Keep names separate from email and use a shareable, replaceable friend code. A friend request becomes a connection only after both sides agree. A compact phone view could look like this.

| Friends                      | Available action          |
| ---------------------------- | ------------------------- |
| Your friend code · K7P4 W9CA | Copy · Replace            |
| Add by friend code           | Enter code · Send request |
| Requests (1) · Bea           | Accept · Decline · Block  |
| Friends (2) · Ada            | Invite to lobby · Remove  |
| Cal · Invitation pending     | Cancel invite             |

Use an optional public nickname. Share lobby invitations only when the host permits them, with an expiry and a fresh seat check at join. Keep emails, history, live presence and room codes private by default. Blocking removes pending requests and invitations in both directions. Avoid a searchable directory. A first release can use the existing room invitation link without adding chat, presence or push notifications.

| Scope                       | Relative effort                  | Main work                                                                                     |
| --------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| Native requests and friends | Moderate                         | Unique codes, per-pair request states, blocks, abuse limits, private UI and concurrency tests |
| Direct in-game invitations  | Moderate additional work         | Account-targeted delivery, expiry, host permission and full or closed lobbies                 |
| Find friends through Steam  | Moderate to high additional work | Identity linking, API access, consent, private-list handling, unlinking and provider failures |
| Steam overlay invitations   | High and separate                | Steamworks client integration and mapping Steam lobbies to browser rooms                      |

### Steam feasibility

Start with friend codes. A later opt-in **Find Steam friends** button could suggest existing King Oil players who have also opted in. No Steam credentials or friend data are used in this release.

1. [Steam OpenID](https://partner.steamgames.com/doc/features/auth#website) lets a browser user prove a Steam identity. Bind the verified callback to the signed-in account, reject replay, store the 64-bit SteamID as a decimal string and support unlinking. Signing in with Steam alone gives no friend-list access.
2. Obtain an appropriate [Steam Web API key](https://partner.steamgames.com/doc/webapi_overview/auth), review its terms and send it only from the server using the `x-webapi-key` header. [GetFriendList](https://partner.steamgames.com/doc/webapi/ISteamUser#GetFriendList) can return HTTP 401 for a private list. Keep the friend-code path available if access is private or Steam is unavailable.
3. Match only consenting linked accounts, discard the raw list, exclude blocks and show suggestions for manual approval. Keep local friendships independent of future imports. Unlinking stops discovery and removes the Steam association.
4. Browser invitations can use the existing King Oil lobby link. Valve’s [overlay invite dialog](https://partner.steamgames.com/doc/api/ISteamFriends#ActivateGameOverlayInviteDialog) operates on a Steam lobby through the Steamworks client. Treat that as separate work if a native Steam release is planned.
