# King Oil · v0.9.9 local review

Explore the new [financial reports and pipeline tools](docs/GAME_DESIGN.md#financial-reports-and-pipeline-tools--v099) from a phone or desktop.

- **Bank** shows cash and net worth history, income, spending, five-turn profit, return on investment and how your holdings compare. Choose a plot in **Properties** for its own breakdown.
- Expand a payment in **Bank** or choose **Trace payment** in **History**. Follow the payment from the billed plot back to the line owner. **Pipelines → Preview in 3D** shows proposed construction and lets you compare neighbours between turns.
- **Lot finances** shows what a winning bid would leave after pipeline bills. Contextual hints warn about low reserves. At the end of the game, see which companies earned awards.
- Watch signed transfers on the 3D board. Reduced motion keeps the static route review available. The sound effects controls apply to the new credit and debit cues too.

Returning to a game in the same browser? Tap **While you were away** for the latest absence. See what changed on the board, who paid you and what you paid. Select a well or plot to find it in 3D. **Your turn** takes you back to any pending decision. Timers keep running.

Dismissing the shortcut keeps the recap in **History → While away**. Older moves can drop out of the log. When that happens, the recap labels the remaining changes and still counts all personal payments during the break. Shared devices and spectators have no personal recap.

After **Skip computers**, tap **Review skipped moves** from any tab on Classic or expanded boards. The recap lists changes in play order. Select a well or plot to inspect it, then use the arrows to step through changes on the current map. Choose **Turn log** for the full actions or **My cash** for your transfers. Close the recap to return to your tab. Timers keep running and human results still need confirmation.

You can reopen the recap through **History → Last computer skip** while those turns are available. It includes the first computer’s turn even if you skipped halfway through. Switch to **Since my last turn** or **All recent turns** to include bills from the next human turn.

On expanded boards, **Recent moves** keeps your place while other companies play. Tap the gold **2 new** button to read the first of two incoming moves, or **Latest** to catch up at once. The count also appears next to **Back to live** while you inspect a well or plot. For a hands-free view on a TV, turn on **Follow live**. Selecting a different move or plot stops following.

Missed a few turns on an expanded board? Open **Recent moves** beside **Overview** in 2D or under **Find land** in 3D. Tap a highlighted plot to see what happened there. Use **On my land** to check for changes on your current holdings, including pipelines from other companies. Choose **View well** or **View plot** for a close-up. **Back to live** returns to the full board. The game keeps running while you look.

On expanded boards, tap **Overview** above the 2D property map or open **Find land → Overview** in 3D. In the compact layout, look for the folded map icon. Filter by **My land**, **Unowned**, a company or a property status. Tap a plot number or use the arrows to compare plots. **View plot** moves the local camera, leaving your current game choice intact. **Show whole board** clears the filter and zoom. Game timers continue while the overview is open.

On the 3D board, watch a new pipeline grow across its border, see the buyer’s logo on a sold plot and look for the gold rings around a newly drilled well. The payment banner groups visible transfers and the bankruptcy notice counts the plots going to auction.

The camera follows computer moves at normal speed and returns to your view. Drag to take control, or turn off **Settings → Gameplay → Follow computer moves in 3D**. Reduced motion also disables these camera moves.

The five-song Western playlist starts after you tap or click in the main menu. It continues through the lobby and game, then loops. **Settings → Audio** shows the current song and artist. Choose **Shuffle** to vary the order, **Previous track** to retrace what you heard, **Next track** to skip ahead or **Repeat current track** to loop one song. Open **Western playlist** to pick a song or follow its title to Pixabay. The browser remembers shuffle and repeat on this device.

The plunger now drops all the way on each drill. Oil lifts it to three bands for shallow, two for medium or one for deep. Dry holes leave it down and release a puff of dust with a hiss.

Use **Gameplay** for vibration and drilling speed, **Display & accessibility** for readability, motion and graphics, and **About King Oil** for versions and installation.

In **Settings → Audio**, adjust **Sound effects** and **Background music** independently before joining or during play. The browser remembers your sliders. The [soundtrack](docs/ARCHITECTURE.md#background-music) starts quietly at the host display, in solo and in pass & play. Raise the music slider to listen on a companion or secondary TV. Music briefly softens for drilling, auction and bell sounds. Odd-shaped fields have [scattered wells and larger tap targets](docs/EXPANDED_BOARD.md#scattered-wells-in-v091).

Sign in for [three solo saves](docs/ACCOUNTS.md#solo-saves). **Settings → Save & exit** pauses your game. Resume or close it in **Account & history → Games**. At untimed multiplayer tables the first person to join is the admin. To move past a stalled turn, choose **Admin** or **Settings**, check the player’s name and confirm the skip.

The [combined VPS release](docs/DEPLOYMENT.md) serves the app and game server at one address. No separate frontend publish is needed.

Open **Account & history** to [sign up with Google or link an existing account](docs/PROVIDERS.md) on a configured server. Use the same mailbox to keep your custom username, friends and games. [Gmail aliases](docs/ACCOUNTS.md#matching-your-email) are recognized. In **Game options → My presets**, save a [private game configuration](docs/EXPANSION.md#account-presets) to reuse on another phone or computer. Password accounts can use the same library. Guest play and local JSON files still work.

Sign in and select **Host by invitation only** before hosting to restrict new seats to invited accounts. In **Friends**, enable online status to mark yourself **Ready to play**. At a team table, use **Company** to flag a plot privately for human teammates. After a shared game, select **Play again** on the results screen. If you leave results, the same tab offers **Play again** or **Join rematch** on the home screen for 15 minutes from results. [Multiplayer guide](docs/SOCIAL.md)

Use **Game options** before creating a table or **Edit game settings** above the QR code in your hosted lobby. Applying lobby changes keeps the room and everyone’s seat. Human players must ready up again. **Classic** keeps the original 2–4 companies. **Expanded** scales to 12, with up to 11 computer opponents in solo play. Choose **Oil Tycoon** for all ten Wildcat events and surveys. **Custom Sandbox** starts with experiments off. Start with 12 seated companies for a randomized mountain board. Selecting exactly 18 properties always restores the Classic map. Review the projected land, bank reserve and deck, then apply your settings. A hosted table recalculates its size as seats fill.

- In Tycoon or Sandbox, choose equal teams and optional cash transfers. Enable simultaneous planning for a private countdown before each regular round on separate devices. Open **Company** to plan or send money. [Team and planning rules](docs/EXPANDED_ENGINE.md#teams-and-private-round-planning)
- Select **Rules** for the introduction, current settings, quick reference, assistance preferences and searchable rulebook. The turn clock keeps running while help is open.
- Use owner filters and numbered plots to navigate a large field. Prepare orders while waiting when planning is enabled. Confirm each eligible order on your turn.
- The same server runs every mode. SQLite saves private state, disc positions, transactions and pending decisions. See the [configuration and inventory](docs/EXPANSION.md), [expanded rules](docs/EXPANDED_ENGINE.md), [balance tests](docs/BALANCE.md) and [status](DEVELOPMENT_STATUS.md).

For v0.6.10, all expansion events except Pipeline inspection allow another draw after resolution. Enable **Loans, gifts and bankruptcy recovery** under **Game options → Gameplay** on an expanded table to try the proposed [credit rules](docs/EXPANDED_ENGINE.md#finance-and-recovery--experimental). Open **Bank** for transfers and borrowing.

## Catch up after skipping computers

Open **History** on your phone or desktop. **Since my last turn** includes every intervening turn and the current one, even with 11 opponents. Switch to **All recent turns** to include your previous turn. Until the game has recorded a previous turn for you, the panel shows **Recent activity**.

The top line shows your cash change. The four counts below cover all companies. Expand a turn in **Turn log** to see actions and payments or choose **My cash** to see only transfers involving your seat. The clock keeps running while you read. Closing History returns to your pending decision.

### Find a change on the board

In **History**, tap **Map** to outline changed plots in gold. The number counts distinct plots in your selected range. Expand a turn and choose a plot number to center it. Drilling entries take you to the specific well. The map shows the board as it is now, so a property may have changed hands. Select **Overview** to see the full field or close History to return to the pending action. You can do this from 2D controls or while already viewing the board.

On a timed turn, the active player sees a final ten-second warning. The five-minute inactivity option also warns at one minute. Vibration follows your device setting and browser support. Opening History leaves the deadline unchanged.

## Computer strategy

Choose a difficulty and personality for each computer in Solo or the hosted lobby. Conservative players favour a quick return. Aggressive players can commit more of their cash for longer. Strategic players favour pipeline connections. All styles leave room for known bills when choosing optional spending. A mandatory drill can still leave a company short.

In a Sandbox or Oil Tycoon game, enable refineries and compare the decisions of two companies with similar cash but different connected wells. Computers now compare the extra royalty income from **new** coverage against a pipeline on the same turn. See [investment decisions](docs/GAME_DESIGN.md#computer-investments--v074).

## Computer offers and version checks

In Expanded, Oil Tycoon or Sandbox, open **Game options → Gameplay → Computer offers**. This optional rule lets computer opponents privately approach you about drilling land, a sale to pay a bill, or a discount if **Pipeline agreements** is enabled. The host can set 15–120 seconds for the whole negotiation and limit approaches to once every 1–4 rounds per player. The defaults are 45 seconds and once per round. An accepted counteroffer is binding. Letting an offer expire leaves your property and money alone. See the [computer trading rules](docs/EXPANDED_ENGINE.md#computer-offers).

During play, **Settings → Receive computer offers** controls future offers to your seat for this game. **History → Turn log → Computer offers** shows your last eight outcomes and the prices you exchanged. Agreed transactions appear in the public history. Private counters stay between the two parties.

Open **Settings** to compare the frontend loaded on your device with the live server. If the server cannot be reached or the versions differ, use **Check server again**. A refresh can wait until after your game.

## Geological surveys

Oil Tycoon enables surveys by default. In Sandbox, turn on **Experimental modules → Geological surveys**. A **Geological discovery** Wildcat lets you choose one eligible plot you own or one that's still for sale. Select **Survey plot … free** to see the private result, then press **Continue**. You draw again even if you skip or no plot qualifies. A survey leaves vacant land available to everyone.

During an optional land purchase, select a vacant plot and choose **Survey plot** to get a private reading before deciding whether to buy. The default fee is $2,500. You can also order a survey from **Properties** during your regular turn. Check **Properties → Private surveys** to reread reports. Each company gets one reading per plot, including free discoveries. You need at least four open sites. A stronger signal can still lead to dry holes, and a weaker one can still hide oil.

## Pipeline agreements and regional refineries

Under **Experimental modules** in Oil Tycoon or Custom Sandbox, enable either option. Open **Pipelines** during play to negotiate an existing route or build on a connected plot. Review the projected payments and any neighbouring plots that would also benefit. See [worked examples and rules](docs/EXPANDED_ENGINE.md#pipeline-agreements-and-regional-refineries).

## Trading a whole portfolio

Choose **Oil Tycoon** or **Custom Sandbox** and turn on **Experimental modules → Portfolio acquisitions** before starting. Open **Properties → Private trade**, pick a buyer or seller and choose **All properties**. Review the wells and projected pipeline payments before setting one total price. The seller remains in the game with no land.

## Playing together

In solo play, **Settings → Back to home** keeps your save. **Settings → End solo game** asks for confirmation and permanently discards the unfinished game without recording a result.

- **Pass & play** starts a guest game for two people up to the configured capacity on one device. Hand it to the person named on the screen. Only that seat’s balance, ledger and private offers are revealed after **I’m ready**. The auction timer starts on acceptance.
- Choose each computer’s **personality** independently from its difficulty, in solo setup or in a hosted lobby. Classic keeps the familiar behavior, Aggressive drills more and bids higher, Conservative protects cash and Strategic looks for pipeline opportunities.
- Choose **Replay game** in the results of a new game. Play at 1×, 2× or 4×, scrub the timeline or jump to a turn. If you linked your seat to an account, open **Account & history → Games** to replay it later. **Friends → Stats & ranks** includes drilling results, win rate and income.
- Open **Settings → Install King Oil** on HTTPS or localhost. The installed site can open the rulebook offline. For a game without internet, use the [offline edition](docs/OFFLINE.md). Run `pnpm pack:offline` to build it in `dist/` with a private local server.
- The 3D board uses directional shadows for pieces, pipelines and the rig. Enable **Lower graphics quality** to skip the shadow map.

## TV and account features

1. Choose **Host game → Share TV**. On a second screen, scan the watch QR or open **Watch** and enter the eight-character TV code. While the lobby has room, the watching TV shows **Scan to join the game**. Players can scan the QR on their phones or enter the six-character player code. Select **Enlarge QR code** to scan from across the room. Displays follow the game without using a seat. Solo games stay private.
2. Tap or click once to enable browser audio. Listen for the opening spinner, deed stamp, cash, drilling, oil strikes, dry well air release, fire and auction gavel. **Mute** affects just this device. For a shared room, leave sound on at the TV and mute the phones.
3. Sign in and open **Account & history → Friends → Edit profile** to save a name, company and logo. Exchange friend codes, accept the request, then invite a friend from an open lobby. See [friends and statistics](docs/SOCIAL.md) for privacy choices and **Stats & ranks**.
4. To switch phones, sign in on the original player device first. On the new device sign in to that account, then select **Games → Resume here → Move seat**. This disconnects the previous controller. Guest recovery still needs the original browser.

Read [account setup](docs/ACCOUNTS.md) for email and password recovery. [Google sign-in and Steam discovery](docs/PROVIDERS.md) require separate, optional server configuration.

## Play solo

1. Choose **Play solo** on a computer or phone. Pick a colour, one or more opponents within the selected capacity and a level for each. Choose **Fast** for shorter computer turns. Press **Start solo game**.
2. Watch the first-buyer draw. When your turn comes, select a vacant property on the map or the 3D board. Check the price and confirm the purchase. On a phone, tap **3D** to keep the board above the cards and controls. Tap a site to preview it and confirm below the board. Tap **2D** for the larger controls.
3. Press **Continue** after your own results. Computers confirm theirs automatically. Use **Fast bots** to change their speed or **Pause** to freeze play, including a live auction. To resume, use the same address and browser profile.

Easy picks from legal moves at random and bids conservatively. Medium seeks larger properties and productive wells. Hard also budgets for pipeline bills and evaluates likely returns on property deals. You can offer trades at all three difficulty levels. They see only information available to their seat.

## Try the new controls

- Choose **Drilling odds** separately from the computer levels. Hard (Original) starts at 45.5%, Medium at 51.7% and Easy at 57.7%. The percentage estimates the chance of finding oil at a random remaining site. It updates as public results come in.
- Watch a computer play or choose **Skip computers** to move the table to the next human decision. Open **History** to see purchases, payments and drill results. **Finish your turn** includes a recap.
- Check the Bank or inspect a plot under **Properties** while you wait. Tap the banner to return when your turn arrives. Turn alerts can vibrate on supported phones. Drilling remembers the previous plot while it has open sites.
- By default an auction gives each human bidder 15 seconds in sequence before the computers respond. Passing or running out of time withdraws that player for this plot.
- A host can enable the five-minute inactivity limit for games starting with two or more people. In that mode, any player can pause. Missing a turn costs $10,000 and forfeits the rest of the turn. This option is off by default.
- Guest play needs no account. Open **Account & history** at home or in Settings during play to save your placing. For development without email, use a fictional address and disposable password on localhost or the private HTTPS preview. See [accounts and email setup](docs/ACCOUNTS.md).

## Start in VS Code on Windows

Extract the ZIP to a new folder. Choose **File → Open Folder** in VS Code and select the inner `King-Oil` folder containing `package.json`. Use **Terminal → New Terminal**. Install Node.js 24 first and restart VS Code if it was already open.

```powershell
node --version
npm.cmd install -g pnpm@11.25.0
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
pnpm.cmd start
```

If pnpm 11.25.0 is already installed, skip the second command. The .cmd forms work in both PowerShell and Command Prompt. On macOS or Linux, use the same commands without .cmd. An internet connection is needed for the initial package install. Leave the terminal open. Use Ctrl+C to stop and `pnpm.cmd start` to resume. Run `pnpm.cmd dev` to rebuild and start after edits.

## Host a shared game locally

1. Open **http://localhost:3000** in a WebGL 2 browser. Use **Settings** to choose public or private cash before hosting. Select **Host game**.
2. Connect phones or separate desktop browser profiles to the same trusted Wi-Fi. Use **Add computer** on the host screen to fill any spare seats. You need at least two seats and one person. Classic supports four seats and expansion setups support up to twelve. Change computer difficulty or remove seats before starting. Each phone scans the QR or opens the TV's displayed address, selects **Join game** and enters the six characters. Pick distinct names and colours. For a one-computer rehearsal use separate browser profiles for each role.
3. Everyone with a phone taps **I’m ready**. The first human who joined can tap **Start game** on their phone. The TV host can also start. The spinner selects the first buyer. If a computer wins, it continues automatically. Otherwise only the selected person can tap **Continue**. Buy one property apiece, proceeding clockwise.
4. The highest unique purchase starts regular play. Acknowledge any pipeline payments, draw a Wildcat, collect the award and declare your drill count. A fire card replaces these normal actions. Open **Rules** for advice about the current step.
5. Pick a site and check the preview on the TV. Confirm the drill. After your animation only your phone can tap **Continue**. Local animation settings and reconnecting cannot acknowledge a result. If enabled, a turn limit or inactivity deadline can also end the turn. Complete all declared drills, then buy land if offered or end the turn.
6. Use **Properties** to negotiate, **Pipelines** to place lines and **Bank** to check payments. At game end, explore the report using its timeline, player filters and table.

Drag to orbit, right-drag to pan, scroll or pinch to zoom, and double-tap to focus. Use the camera bar for overhead or reset. A 2D board is available when WebGL cannot start. Phone controllers use the matching lightweight map.

## Network and saves

The server listens on port 3000. Check **http://localhost:3000/health** if necessary. If a VPN or multiple adapters confuse the QR address, open the TV at the computer's Wi-Fi IPv4 address on port 3000 and host again. Allow the app on trusted private networks only. Do not forward its port to the internet.

The default database is `.local/king.sqlite`. Browser profiles retain a recovery key for their latest room on that exact origin. Keep the same browser, address and port to resume. A lost active phone must reconnect using its saved browser profile. Room codes cannot override a hold.

Keep the old installation when upgrading from Milestone 1. For an existing game, stop the old server and preserve its database and any WAL/SHM sidecars or use the [online backup](docs/SERVER.md). Copy the save into the new installation's `.local` folder before starting. An imported practice session retains its cash, land and wells. Regular play resumes at a fresh draw. A new folder with no save starts cleanly.

## Development and checks

```sh
node King-Oil-Discs.mjs
pnpm audit:map
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

See [test results](docs/TESTING.md) for browser options, test fixtures and remaining physical checks. The local audit generates `.local/overlay.html`. Viewing the photo behind its socket numbers requires the original checkout with `refs/01-board.webp`. The standalone ZIP excludes the raw references and does not need them for the game or tests.

## Project guide

- [Status](DEVELOPMENT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Rules and decisions](docs/GAME_DESIGN.md) and [calibration](docs/CALIBRATION.md)
- [Architecture](docs/ARCHITECTURE.md), [server and backups](docs/SERVER.md) and [security](docs/SECURITY.md)
- [Same-origin deployment](docs/DEPLOYMENT.md) and [changelog](CHANGELOG.md)
