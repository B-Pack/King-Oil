# Player accounts and game history

Guest play stays available. In **Account & history** on the home screen or under **Settings** on the player device, choose [Google](PROVIDERS.md) when enabled, or use an email address and a 12–128 character password. The account stays signed in for the current tab for up to seven days. On shared devices, sign out when done.

## Matching your email

Addresses are matched without regard to case. For `gmail.com` and `googlemail.com`, dots and a `+tag` in the part before the @ sign do not affect matching. Both domains refer to the same Gmail mailbox. For all other domains, dots and tags matter. This applies to sign-in, recovery, Google linking and duplicate checks.

The original account address stays on your profile and receives password reset messages. If older accounts already share a Gmail mailbox, sign in by password with the exact address used for the intended account. New Google links are blocked while the match is ambiguous. Existing Google sign-ins still use the linked Google identity.

## My presets

When signed in, open **Game options → My presets** to save or load a private setup on any device. To copy an existing file, import its JSON under **Testing & saved presets**, then save it to your account. [See what is included](EXPANSION.md#account-presets).

## Which games count

Join a table or play solo while signed in, or sign in partway through play. When the server checks both the account session and the human seat credential, it links the seat to that account. This includes a seat in the lobby. The first linked seat per account in a room counts. A removed lobby seat loses its link. The shared display and computers cannot earn results.

Signing out, disconnecting or changing a password after linking preserves participation. The server saves the result with the final move, once, and only for seats still in the game. This includes a player who went bankrupt. Games already finished before linking, abandoned rooms and guest-only play leave no history on the account. Recovery uses a separate binding to an active seat.

Sign in again on any supported device to see completed games, newest first. Each entry shows your finishing place, ties, number of players, date, player name and solo or table play. Expand a game for company, final net worth or bankruptcy, turn count, drilling difficulty and ending. The summary remains after the room expires. It contains no invitation, other player names, private offers or ledger. It cannot resume or replay the game.

## Solo saves

Sign in before you start a solo game. Each unfinished game uses one of three slots. The server saves each committed move, including the turn, board, hidden field and finances. Use **Settings → Save & exit** before a break to pause the game and its clocks. Simply closing the browser does not pause a timed turn. The sign-in session can expire without losing your saves.

From home or solo setup, open **Account & history → Games**. Check the game code and turn, then choose **Resume here → Move seat**. Tap **Resume** when ready to unpause. A solo rematch uses a slot just like a new game. When all slots are in use, finish a game or choose **Close game → Close permanently**. Closing a game disconnects its controller, deletes the unfinished save and records no result. A normal finish frees a slot and keeps the result in history.

Guest games use the ordinary seven-day room lifetime. Signing in during guest play saves the game if you have room. If your slots are full, the game remains a guest game. Free a slot, then resume that guest seat while signed in to link it. Signing out never transfers an existing save to a different account. Older accounts above the limit can still open all their existing games and must get below three to save another.

## Move an active game

Sign in while controlling your seat. The first authenticated account bound to that seat on v0.4.0 or later can move it. For a game from an older release, resume on the original browser and sign in there once. A history entry alone gives no control. A different login on the same device cannot displace the owner.

On the next device, sign in at the home screen. Choose **Games → Resume here → Move seat**. The server replaces the seat credential in a transaction, then removes all sessions using the old one. A failed transfer leaves the previous controller connected. The game keeps the current turn, cash, pending decision and deadlines. Pause first if you need more time.

This works for solo and shared player seats while the room is active. Hosts, spectators, computers and finished games are excluded. Signing out leaves the local game credential in place. On a shared device, move your game to your own device before leaving it unattended.

## Email verification and recovery

On a server with mail configured, creating a password account requires the latest eight-digit code sent to that address. Verified Gmail and Google Workspace signup skips this step. For Google accounts using other mailboxes, confirm the address within the five-minute Google sign-in window. For an existing account, select **Forgot password?**, request a reset code, then enter the code and a new password. A successful reset revokes every account session. Sign in again to see the same history.

A code works for one purpose and one address. It expires after 15 minutes (five for Google), five incorrect guesses, a new code for that purpose, successful use or a server restart. The server retains only a keyed digest in memory. There are no reset links or credentials in URLs. To protect account privacy, the request screen gives the same response for a known or unknown address. If no message arrives, check the address and spam folder or contact the host. A delivery error generates a generic server warning.

### Operator setup

- Use HTTPS for both the web app and game API. Serve `/account/` on the game API origin alongside the socket service. Configure the exact web origin in `ALLOWED_ORIGINS` or `PUBLIC_WEB_URL`. The browser also supports localhost development. On a plain HTTP LAN address, use guest play.
- Verify a sending domain with [Resend](https://resend.com/docs/dashboard/domains/introduction). Set `RESEND_API_KEY` to a sending-only key for that domain and `ACCOUNT_EMAIL_FROM` to an approved sender address in the **server process environment**. Keep both out of the repository, client build, Vite variables, URLs and logs. Restart the server to read new settings. The server sends the recipient and a plain-text code message to the [Resend email endpoint](https://resend.com/docs/api-reference/emails/send-email).
- When either setting is missing, production disables email registration and password recovery. Existing sign-in, history and guests continue to work. Development without mail allows immediate registration for local testing. Use fictional addresses and throwaway passwords on a separate development database. These local addresses have no proof of ownership.
- Run `pnpm exec vitest run apps/server/src/accounts.test.ts` for a local check. The test mailbox intercepts delivery in memory. Before enabling a public service, separately verify delivery to a controlled inbox with operator approval.

### Data and safeguards

The API accepts JSON POST bodies up to 2 KiB (68 KiB on `/account/presets` for setup JSON), allows exact origins in production and marks responses private through `Cache-Control: no-store`. For sign-in, the server trims the address and compares its mailbox key, preserves the password as entered and uses asynchronous scrypt with a random 16-byte salt, N = 32,768, r = 8 and p = 3. It limits concurrent password work to three hashes. Unknown accounts go through the same password work as a failed login.

A random 32-byte bearer token lives in browser session storage. The server saves its SHA-256 digest and expiry. Logout revokes the current session. Account credentials travel separately from seat credentials. Only an authenticated account can request its own history. The database and backups contain email addresses, password hashes, session digests, linked identities, saved setup JSON including any supplied seeds, and long-lived game summaries. Restrict file access and decide account and backup retention before public use. Restoring a backup can restore old sessions and passwords. Invalidate restored sessions and assess credential changes before reopening access.

The single server limits account requests to 60 per minute per direct peer, eight password operations per mailbox and operation type per 15 minutes, and three code requests per mailbox and purpose per 15 minutes. Gmail aliases share these limits. These counters and outstanding codes reset on restart. Behind the tunnel the direct peer can represent many players. Review traffic limits at the trusted edge before scaling. The server ignores untrusted forwarding headers. Multiple server processes would need shared challenge and rate-limit storage.

## Friends and linked accounts

- [Profiles, friend codes, invitations, stats and privacy](SOCIAL.md)
- [Google sign-in and optional Steam discovery](PROVIDERS.md)

Profiles, friend relationships, opt-ins, invitations, seat associations and linked provider identifiers are personal data. Restrict access to live databases and backups. A friend code grants permission to send a request only. A lobby invite shares a join code. Neither can recover a seat.
