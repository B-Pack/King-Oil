# Friends, company profiles and invitations

## Play with a friend

1. Sign in and open **Friends** in your account. Choose **Edit profile** to set a nickname, optional company and logo. Saved details become defaults for new games. Friends and pending contacts can see your profile. Pick a nickname you are happy to share.
2. Choose **Copy** beside your friend code. Share it privately. The other player enters it under **Add a friend** and chooses **Send**. Spaces, hyphens and letter case are optional. You can also send a request from an [opted-in Steam match](PROVIDERS.md).
3. Check **Friend requests** and choose **Accept**, **Decline** or **Block**. A badge counts incoming requests and game invitations. It updates while the signed-in page is visible. **Refresh** checks immediately.
4. Host or join a shared lobby with a free seat. Open **Friends** and choose **Invite** beside a friend. They can accept from their home screen under **Friends → Game invitations → Join lobby**, then choose their player details. Joining still requires a free seat. The invitation expires after ten minutes.
5. Use **Manage** to cancel a sent request, remove a friend or block a player. Removing or blocking a contact clears invitations both ways. A block prevents new requests and Steam matches in either direction. Unblocking lets you send a new request. Blocking leaves existing games and any lobby code already shared unchanged.

**Edit profile → Replace friend code** invalidates the old code immediately after confirmation. Existing contacts and pending requests stay in place. Friend codes only start requests. Keep game credentials and account sessions private.

## Private tables and availability · v0.8.0

To find a game, enable **Show friends when I’m online or in a game** in **Edit profile**, then check **Ready to play** in Friends. Available players appear in their own group. A linked active game takes precedence over readiness. The choice applies to the current login session. Clear it when you finish looking for a table. Signing out or switching off online status clears it too.

To host privately, sign in and select **Host by invitation only** before **Host game**. Only the host display can invite friends. Choose **Invite friends** and send individual invitations. The creator can take one seat on another device by signing in to the same account and entering the room code. The host display stays separate. For guest play, leave the checkbox clear.

A recipient opens **Friends → Game invitations → Join lobby** while signed in. Finish choosing your name and colour before the displayed deadline. If you have to retry, use the same account and room code. Opening an invitation leaves it revocable until you actually join. Forwarding the code cannot admit another account. Withdrawing the invitation, unfriending or blocking cancels an unused admission. Once someone has joined, the host can remove them in the lobby. A shared TV is still watch-only and never advertises a player QR code at a restricted table.

## Private team signals

In a team game with at least two solvent humans on the same team using separate devices, open **Company**. Choose a plot to review, flag interest in buying or planning a pipeline, or signal that you’re saving cash. A dot on Company indicates a teammate has a signal. Each player can replace or clear their own note. Signals expire when the round changes. They never place an order, commit money, interrupt another player’s screen or extend a timer. Other teams, computers, spectators and the host display cannot read them.

## Play again

Select **Play again** on the live results screen. Solo and pass-and-play start immediately. At shared tables the first returning player or host opens the rematch. Other players see **Join rematch** on their results screen. Each human uses their original device, returns to their reserved seat and chooses **Ready**. The host or first player starts as usual. The returning host can remove absent players and adjust options. To invite different people, host a new game instead.

### Left results already?

In a shared game, go back to the home screen in the same browser tab. Select **Play again** to open the new lobby, or **Join rematch** if someone else has already opened it. The countdown starts when you receive results and runs for 15 minutes. Refreshing home keeps the remaining time. The button on the live results screen still works after that countdown.

You can dismiss the shortcut with **×**. Signing out or entering another game as a player or host also clears it. It cannot take back a seat the host removed, move a seat back from another device or join a game already underway. If you leave results, keep the tab open until you have joined the new lobby. If the host replaces an absent teammate, check the team order before starting.

The lineup, team order, computer settings, drilling difficulty and table rules carry over. Everyone starts with fresh balances and no holdings. The server draws a new field, deck and opening order, even if the last table used a test seed. Use **Replay game** to review the old timeline. A saved replay or account history cannot claim a seat. A TV needs the new watch code.

## Privacy and scoring

Sharing online status and leaderboard results are separate settings in **Edit profile**. Both start off. Steam discovery is a third, independent choice under **Connections**.

- When you share status, accepted friends see **Online**, **Ready to play**, **In game** or **Offline**. In-game status requires a linked seat in an active game. Status reveals no room code or opponents. Turning it off clears your status immediately on the server.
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

Run `pnpm exec vitest run apps/server/src/social.test.ts apps/server/src/viewers.test.ts` from the repository root for isolated HTTP, socket and SQLite tests. After `pnpm build`, run `pnpm test:e2e tests/together.spec.ts` for private invitations, signals and shared rematches. To check the interface manually, use two browser profiles with separate test accounts. Follow the five steps above, switch on sharing for one account, then remove the friendship and refresh. Both players should lose access to each other’s status, leaderboard row and pending invitations.
