# Friends, company profiles and invitations

## Play with a friend

1. Sign in and open **Friends** in your account. Choose **Edit profile** to set a nickname, optional company and logo. Saved details become defaults for new games. Friends and pending contacts can see your profile. Pick a nickname you are happy to share.
2. Choose **Copy** beside your friend code. Share it privately. The other player enters it under **Add a friend** and chooses **Send**. Spaces, hyphens and letter case are optional. You can also send a request from an [opted-in Steam match](PROVIDERS.md).
3. Check **Friend requests** and choose **Accept**, **Decline** or **Block**. A badge counts incoming requests and game invitations. It updates while the signed-in page is visible. **Refresh** checks immediately.
4. Host or join a shared lobby with a free seat. Open **Friends** and choose **Invite** beside a friend. They can accept from their home screen under **Friends → Game invitations → Join lobby**, then choose their player details. Joining still requires a free seat. The invitation expires after ten minutes.
5. Use **Manage** to cancel a sent request, remove a friend or block a player. Removing or blocking a contact clears invitations both ways. A block prevents new requests and Steam matches in either direction. Unblocking lets you send a new request. Blocking leaves existing games and any lobby code already shared unchanged.

**Edit profile → Replace friend code** invalidates the old code immediately after confirmation. Existing contacts and pending requests stay in place. Friend codes only start requests. Keep game credentials and account sessions private.

## Privacy and scoring

Sharing online status and leaderboard results are separate settings in **Edit profile**. Both start off. Steam discovery is a third, independent choice under **Connections**.

- When you share status, accepted friends see **Online**, **In game** or **Offline**. In-game status requires a linked seat in an active game. Status reveals no room code or opponents. Turning it off clears your status immediately on the server.
- **Stats & ranks** includes every finished game recorded in your account history, including earlier releases. A shared first place counts as a win. Best net worth uses finished, solvent results. The leaderboard includes you and accepted friends who opted in. It ranks by wins, with equal wins sharing a rank. Players with no results have no rank.
- Friends see only the nickname, logo, wins and number of games in the leaderboard. Your other statistics, financial results and game history stay private.

## Implementation and verification

The account router mounts four authenticated JSON POST endpoints. All use the existing account origin checks, request limits and no-store responses. Game snapshots carry no social data.

| Route              | Purpose                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/account/profile` | Load the current account’s defaults. An untouched profile has a random nickname, separate from the account email.                                                                           |
| `/account/friends` | List or edit the profile, requests, relationships, blocks and invitations. Changes run in SQLite transactions.                                                                              |
| `/account/pulse`   | Count pending items. Visible tabs check every 25 seconds. The server records presence only for opted-in accounts. Status goes offline after 65 seconds without an active session heartbeat. |
| `/account/scores`  | Aggregate the caller’s full history and opted-in friends’ win and game counts.                                                                                                              |

SQLite creates the social tables and indexes on startup. A unique unordered pair prevents duplicate and crossed requests. A list can contain up to 100 contacts including pending requests. Invitation creation requires an accepted friendship and the sender’s host or human credential for an open, shared lobby. Only the intended recipient can redeem the invitation for a room code, once. The server rechecks room eligibility, expiration and whether the recipient already has a linked seat. Removing the inviting seat invalidates its invitations. An invitation never reserves a seat.

Run `pnpm exec vitest run apps/server/src/social.test.ts` from the repository root for isolated HTTP and SQLite tests. To check the interface manually, use two browser profiles with separate test accounts. Follow the five steps above, switch on sharing for one account, then remove the friendship and refresh. Both players should lose access to each other’s status, leaderboard row and pending invitations.
