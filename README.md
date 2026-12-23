# King Oil · Milestone 1

A local two-player practice game. Host a 3D table in one browser and use two phones to buy properties and drill. The measured board has 18 properties and 169 playable sockets. The supplied three-disc simulation runs on the server. Its probabilities remain provisional.

## Run on your own computer

Use Node.js 24 and pnpm 11.25.0. If pnpm is missing, install the pinned version with `npm install --global pnpm@11.25.0`. From the folder containing this file run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

This serves the built frontend and Socket.IO together. Open **http://localhost:3000** on the computer. Check **http://localhost:3000/health** if the page does not open. For the next session, `pnpm start` is sufficient unless the frontend changed. `pnpm dev` builds once and starts the same server.

## Play through the review

1. Connect the TV computer and both phones to one trusted Wi-Fi network. Select **Host game** on the computer. For private cash, turn off **Public cash in new games** in Settings before hosting.
2. Scan the QR with each phone. Alternatively, open the address under the code in a browser, select **Join game**, and enter the six characters. Use different names and colours. Tap **I’m ready** on both phones and **Start game** on the TV.
3. In seat order, choose a property and confirm the price. For a repeatable turn order, have the first player buy plot 1 for $12,000 and the second buy plot 10 for $10,000. The higher purchase drills first.
4. Select a numbered site on the first phone. Check the matching TV highlight. Cancel to change the choice or tap **Confirm drill**. The rig reveals the bands and price, a permanent derrick or cap remains, and the other player takes over. The bill varies with the secret settings.
5. Check **Bank**, refresh either phone, then stop the server with Ctrl+C. Run `pnpm start` from the same folder. Leave the browsers open for automatic reconnect or use **Resume** in the same browser profile. The default save is `.local/king.sqlite`.

The room remembers the last session in each browser profile. To rehearse without phones, use three separate profiles or browsers. Incognito tabs in the same private session can share storage. If a VPN or multiple network adapters give the wrong QR address, open the TV directly at the computer's Wi-Fi IPv4 address on port 3000, then host again. The phones must be able to reach that computer. Do not forward this port to the internet.

## Camera and controls

Drag to orbit, right-drag to pan, scroll or pinch to zoom, double-tap to focus, and use the camera bar for overhead or reset. Select a property to inspect it. Settings include sound, motion, speed and graphics. WebGL 2 enables the full table. Phones use a separate SVG map unless a board is requested.

## Tests

```sh
node King-Oil-Discs.mjs
pnpm audit:map
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

The browser test starts its own temporary database and server on port 36821. It uses system Chromium if present at `/usr/bin/chromium`, otherwise Playwright Chromium. `CHROMIUM_PATH` overrides this. In an environment that proxies private network addresses, use `E2E_LOOPBACK=1 pnpm test:e2e` to validate the decoded link with Node and open the same hash route on loopback in Chromium. To pause the TV clock briefly for a reproducible close-up, set `HOLD_FRAME=1`. The server and phone clocks run normally. Set `REVIEW_ROUNDS=1` to play extra turns in search of all four results. Screens are saved under `test-results/screens` or `CAPTURE_DIR`.

Open `.local/overlay.html` after the audit to compare measured IDs with the original photo. The overlay requires the owner's local `refs/01-board.webp`. The standalone release ZIP excludes the original references. The game, audit and tests run without them.

## Project guide

- [Development status](DEVELOPMENT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Rules and decisions](docs/GAME_DESIGN.md) and [disc calibration](docs/CALIBRATION.md)
- [Architecture](docs/ARCHITECTURE.md), [server settings and backups](docs/SERVER.md), [security](docs/SECURITY.md)
- [Future deployment boundary](docs/DEPLOYMENT.md) and [test results](docs/TESTING.md)

This milestone deliberately uses one drill per turn. The Wildcat deck, full cash rules, trading, fire, pipelines, auctions and scoring are scheduled for the next milestone after visual review.
