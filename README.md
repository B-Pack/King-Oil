# King Oil · Milestone 3

Play alone against **one to three computers** or mix friends and computer opponents at a shared table with up to four players. The same server runs both modes. SQLite saves the board, private deck, disc positions, transactions and pending decisions. Solo play needs a connection to that server.

## Play solo

1. Choose **Play solo** on a computer or phone. Pick a colour, one to three opponents and a level for each. Choose **Fast** for shorter computer turns. Press **Start solo game**.
2. Watch the first-buyer draw. When your turn comes, select a vacant property on the map or the 3D board. Check the price and confirm the purchase. On a phone, tap **3D** to open the board and **Back to controls** to confirm a selection.
3. Press **Continue** after your own results. Computers confirm theirs automatically. Use **Fast bots** to change their speed or **Pause** to freeze play, including a live auction. To resume, use the same address and browser profile.

Easy picks from legal moves at random and bids conservatively. Medium seeks larger properties and productive wells. Hard also budgets for pipeline bills and evaluates likely returns on property deals. You can offer trades to all three. They see only information available to their seat.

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
2. Connect one to four phones to the same trusted Wi-Fi. Use **Add computer** on the host screen to fill any spare seats. You need two to four seats total and at least one person. Change computer difficulty or remove seats before starting. Each phone scans the QR or opens the TV's displayed address, selects **Join game** and enters the six characters. Pick distinct names and colours. For a one-computer rehearsal use separate browser profiles for each role.
3. Everyone with a phone taps **I’m ready**. The first human who joined can tap **Start game** on their phone. The TV host can also start. The spinner selects the first buyer. If a computer wins, it continues automatically. Otherwise only the selected person can tap **Continue**. Buy one property apiece, proceeding clockwise.
4. The highest unique purchase starts regular play. Acknowledge any pipeline payments, draw a Wildcat, collect the award and declare your drill count. A fire card replaces these normal actions. Open **Rules** for advice about the current step.
5. Pick a site and check the preview on the TV. Confirm the drill. After your animation only your phone can tap **Continue**. Skipping the local animation, waiting, refreshing or restarting the server cannot advance play. Complete all declared drills, then buy land if offered or end the turn.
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
- [Deployment boundary](docs/DEPLOYMENT.md) and [changelog](CHANGELOG.md)
