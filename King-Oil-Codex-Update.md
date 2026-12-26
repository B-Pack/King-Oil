# King Oil | Complete Codex build brief
22 December 2026 · Use this document as the project specification. It supersedes earlier prompts and Prairie Empire concept screens.

## Configurable expansion addendum · v0.6.0

The following requirements extend the original brief below. Classic remains the default with 2–4 seats, 18 plots, 169 sockets, the original economy, 32 cards and established victory rules. Expanded, Oil Tycoon and Custom Sandbox use the same server engine with 2–12 seats. Support solo, hosted, phone, desktop and pass-and-play tables. Never disclose the deck order, regional settings, private bids, survey readings or other companies’ private finances to unauthorized seats.

The [inventory, defaults, allocation and setup rules](docs/EXPANSION.md), [field design](docs/EXPANDED_BOARD.md) and [settlement and event rules](docs/EXPANDED_ENGINE.md) specify these modes. Derive the field, funding and draw pile from the starting roster. Lock them at start. Retain server validation on every action, including queued intentions. Offer persistent, optional help and a current table summary on both layouts. Help never extends a timer. The [playtesting method](docs/BALANCE.md) and [verification report](docs/TESTING.md) cover expanded behavior. Future modules remain unavailable until their dependencies and tests are complete.

## Original build brief

Build a browser-based 3D tabletop adaptation using the supplied King Oil materials, with a TV board and smartphone controllers for 2–4 players. Start by inspecting the repository and AGENTS.md. Preserve existing work. Implement milestone 1, run the checks and present a playable local build with screenshots for visual review before expanding. Keep production deployment separate until authorized. Use the supplied module unchanged as a baseline. Log any rule decisions in docs/GAME_DESIGN.md. Owner-confirmed rules here take priority over sample UI, images and external summaries.

## Reference pack

All files below are in refs/ with the .webp extension. Keep originals outside the public bundle and public Git history. Use them as modelling inputs. Do not publish raw photos, private data or secrets.

| Files | Use |
|---|---|
| 01-board, 02-insert | Primary overhead map and unobstructed outline. Derive borders, sockets, railroad, farms and lakes from 01. Cross-check shapes with 02. |
| 05-rig, 08-stem | Upright plunger colours and dimensions, extended probe and moulding |
| 06-pieces, 07-table | Relative scale, short pipes, solid derricks, caps, sheds, player colours and board height |
| 13-top, 12-centre, 11-bottom | Individual discs in stack order. Angled images are qualitative references |
| 09-window | Green housing and visible disc edges |
| 03-wildcat, 04-money, 10-rulebook | Card layout and fire thresholds, cash inventory, booklet typography |

## Board and presentation

Recreate a physical 1974 tabletop on warm wood. Use genuine 3D geometry with the irregular dark green moulded rim, raised green central KING OIL housing, muted printed farmland, heavy boundaries and recessed sockets. Keep the surface nearly flat. Use original numeric labels, prices and small coloured plastic pieces. Avoid later industrial pumpjacks and large landscape scenery. Cream stock and muted blue print for cards. Red, blue, yellow and white players with symbols and high contrast outlines. Keep TV controls sparse, showing active player, phase, bank, public player summaries and recent events. Offer public/private cash visibility.

Rectify the overhead view using the disc centre and rim as guides. Maintain a single normalized map with property polygons, stable hole IDs, XY coordinates, ring and slot, shared border segments and pipeline anchors. Reuse it in the 3D board and phone SVG. Derive adjacency only from shared edges. Provide an overlay showing numbered sockets against 01 and report mismatches, ambiguous boundaries or excessive snap errors. Never silently move a socket to another parcel to fill a quota.

| Plot | Holes | Plot | Holes | Plot | Holes |
|---|---:|---|---:|---|---:|
| 1 | 12 | 7 | 8 | 13 | 8 |
| 2 | 8 | 8 | 8 | 14 | 10 |
| 3 | 9 | 9 | 10 | 15 | 8 |
| 4 | 11 | 10 | 10 | 16 | 8 |
| 5 | 9 | 11 | 9 | 17 | 12 |
| 6 | 9 | 12 | 8 | 18 | 12 |

Source is the photographed price labels divided by $1,000. Validate 18 plots, 169 unique playable sockets and $169,000 total printed value. A shed marks ownership until drilling starts. Each hole changes from open to producing or capped. Fire can turn producing into capped. Never drill a used hole again.

Use orbit, bounded zoom, pan, overhead/reset, double-tap focus and a manual camera override. Distinguish drags from selection. Before play show three rotating disc edges with clicks, then lock. Keep visuals independent of actual secret settings. For drilling, highlight the chosen hole, approach, seat the rig, animate plunger and three bars, show oil or dust, reveal cost, replace with permanent piece and return. Aim for five seconds with skip, fast, reduced-motion and mute. Animate placement, fires, pipeline payments, auction ownership swaps and retirement. Avoid camera motion while someone is selecting. No transaction depends on completion of an animation.

## Underground engine

King-Oil-Discs.mjs is Node ESM and imports node:crypto. Keep server-side and exclude it from client builds. Version proposal-1 is an approximation based on the supplied three disc photos. It uses fixed clustered patterns on seven rings of 48 slots, with 42/40/36 openings per ring from top to bottom. Each disc rotates independently in 12 steps of four slots (30 degrees). Do not regenerate the patterns for each game.

- Call newSettings() once at creation. Persist settings, version and map revision privately. Keep previous versions available to saved games.
- Validate ownership and site availability, then look up coordinates on the server. Call drill({ring,slot}, settings) and costs[result]. Ring 0 is innermost, slot 0 north, clockwise. Reject invalid indices. Never accept coordinates or outcome from a phone.
- A solid stop on top, centre or bottom gives shallow, medium or deep respectively. Passing all three is dry. The same site and settings always return the same result.
- Run node King-Oil-Discs.mjs. Full-grid baseline across 336 candidate positions and 1,728 configurations is 580,608 evaluations, 1,728 distinct maps, 12.50% shallow, 14.58% medium, 18.23% deep, 54.69% dry and $5,208.33 average cost.
- Run audit(sites) on the actual 169 distinct playable coordinates (292,032 evaluations). Report distinct maps, dry range, mean cost, outcome proportions and per-plot chances of reaching 4/5/6 wells. Compare with baseline without forcing equality. No guaranteed strikes. If calibration fails, retain physical positions and document the mapping issue. Never claim verified original probabilities.

## Game rules

Use whole dollar integers. Supply is 46 × $500, 39 × $1,000, 34 × $5,000 and 46 × $10,000. Starting hand per player is 4, 8, 4 and 5 bills respectively. Money supply $692,000. Starting cash $80,000 each. Before land purchases bank holds $532,000/$452,000/$372,000 for 2/3/4 players.

1. Each player chooses and pays for one vacant property in seat order. Printed price equals all initial holes × $1,000. Highest starting purchase goes first, using next highest if tied. Proposed fallback if unresolved is random among tied seats. Continue clockwise.
2. Settle pipeline debts before drawing, even on a skipped turn. Never offset future receipts. Allow eligible pipe purchases anytime during own turn, including immediately after a qualifying discovery, without interrupting mandatory settlement.
3. Draw a Wildcat. Resolve top to bottom. Bank pays rate × producing wells across all plots regardless of depth. Depletion pays $500 total even with zero wells. Fire replaces the normal card sequence.
4. Declare a binding number from one through the card maximum before revealing any results. May distribute drills across owned plots and choose the next site after each result. Limit declaration to open sites. With none, pay $10,000 each applicable turn and proceed to property permission. Allow a player under $6,000 to risk drilling. Resolve actual bill before deciding bankruptcy.
5. Three exposed bands (blue/red/yellow) mean shallow $2,000. Two (blue/red) mean medium $4,000. Blue alone means deep $6,000. Zero means dry $6,000. Charge bank expense to player. Place a coloured solid derrick on any strike and a ribbed cap on dry holes.
6. If permitted, optionally buy one available property after drilling. Complete turn. Independently support negotiated player sales, even developed plots, with private offer, counter, acceptance and atomic revalidation. No loans or mortgages.
7. Fire counts producing wells before losses. At zero lose none. At 1–5 lose one, 6–10 lose two, 11+ lose three. Owner chooses victims across properties and chooses excess pipelines to remove when support falls. Cap permanently. No normal drilling or land purchase. Both cards use the visible schedule as a working assumption.
8. Offer legal sale to raise funds before final inability to pay. On bankruptcy eliminate player, send remaining cash to bank, no creditor payout. Auction as below. Last solvent player wins immediately. If bank empties, stop and score cash + unpaid bank entitlement + printed land value + $4,000 per producing well + $25,000 per pipeline. Highest wins. Record shortfall separately, never create cash.

### Wildcat inventory

Shuffle 32 cards privately without replacement and reshuffle after exhaustion. Persist order and cursor. Each list below gives one maximum drill count per card. A dash means zero cards. Verify full inventory against physical deck if available. Photo 03 shows only part of it.

| Royalty | No property purchase | One optional property |
|---|---|---|
| $500 | 2,2,2,3,4 | 2,3,4 |
| $1,000 | — | 1,2,3 |
| $2,000 | 2,3,3,4,4 | 1 |
| $3,000 | 1,2,3,4 | — |
| $4,000 | 1,2,3,4 | — |

25 royalty cards plus five depletion cards (one drill, no purchase) and two fire cards. Reject illegal digital actions before committing changes.

## Auctions

Freeze regular turns. Transfer remaining bankrupt cash to the bank. Auction each property separately with its wells, caps and pipeline connections intact. Every lot begins with no leader and a single opening action of $500. No reserve or automatic bid. Subsequent bids go up by $500. Show the leader, next legal bid, pass button and available funds. Reject stale, unaffordable, self-outbidding or eliminated-player bids on the server. Persist lot and deadline. Only the winner pays the bank, once. Unbid lots close permanently, remove pieces and related connections. Restore the $500 opening action for each lot.

Preview the bidder's incoming and outgoing amounts after ownership changes, including any lines made idle. Recalculate both endpoints and publish updated ledgers in the same transaction as the sale.

## Pipeline placement and payments

Use the common map geometry for both screens. Pick a point along an actual shared boundary away from vertices and sockets. Place one short straight player-coloured plastic bar perpendicular to that edge, each tip slightly inside its respective parcel. Validate both endpoints. Offset parallel bars along the edge. No elbows, routing between wells or corner-only adjacency. Preserve origin and destination IDs.

Charge $25,000 each. Four, five or six producing wells on one property support one, two or three outgoing lines respectively. No reverse route. Group by ordered property pair. For one, two or three lines charge $1,000, $3,000 or $5,000 per producing well on the destination, respectively. Pay before the debtor draws. Never net against expected receipts.

When both endpoints have the same owner, immediately stop charges and receipts. Fade over 450 ms to 30% opacity, stop flow effects and label Idle · same owner · $0. Reduced motion jumps to final state. Keep the piece and direction. Proposed default pending confirmation: reactivate if ownership separates and the line still exists. Fire removal is distinct from idle status.

## Illustrated rules

Phone header → Rules. TV Settings → Rulebook. Open locally over the current view without clearing a selection or changing turns. Keep live auction alerts visible. Use cream stock, blue ink, large text and accessible inline SVG diagrams. Offer topic search, previous/next and contextual links. Use the same rules configuration as the server.

| Page | Mini diagram and example |
|---|---|
| Setup | $692,000 total, $80,000 per player, four players leave $372,000 before land sales |
| Land | Eight selectable sockets = $8,000. Distinguish open, producing and capped |
| Turn | Pay pipelines → draw → collect → declare → drill → optional land. Allow eligible pipeline purchases throughout own turn |
| Drilling | Three, two, one or zero exposed bands. Shallow $2,000, medium $4,000, deep or dry $6,000. Split declared drills across holdings |
| Wildcat and fire | Card sections. At 1–5, 6–10, 11+ producing wells cap 1, 2, 3 respectively. Remove unsupported lines |
| Pipelines | Two parallel bars across one border into three wells cost the recipient $9,000 on their turn. Fade both for common ownership |
| Trading and bankruptcy | Show a negotiated sale and a separate $500 → $1,000 auction. Unsold property closes |
| Winning | Last solvent player or bank exhaustion. Show a worked scoring example |

## Bank and postgame

Persist ordered events with game ID, action ID, turn, sequence, category, participant, counterparty, property IDs, signed amount and resulting balance. Record both sides once atomically. Seed opening balances. Include all purchases, sales, auctions, drills, fees, bank royalties, player payments and bankruptcy sweeps. Track unpaid bank awards separately. Reconnect from committed records. Never send another player's private ledger during play.

Phone Bank shows current cash, cash trend, income, expenses, filters and newest-first running history through the latest action. Keep future obligations and receipts separate. Tap a pipeline row for its calculation and map highlight.

At game end unlock a shared dashboard on TV and phones. Align panels by turn, preserve action order inside turns and allow scrubbing, player filtering and accessible table view. Use red, blue, yellow and white with distinct line patterns and labels. Mark bankruptcy and auction wins. Stop eliminated players' lines at exit. Save final snapshots before closing the room.

- Cash held by each player over time.
- Asset value = printed property prices + $4,000 per producing well + $25,000 per owned pipeline. Show raw counts of plots, wells and lines separately. Proposed scoring includes retained idle lines.
- Cumulative pipeline receipts less payments, with a visible zero line.
- Final scoring breakdown including unpaid bank awards on bank exhaustion. Preserve the last-solvent victory rule.

## Physical references and uncertainty

Model the supplied tapered dark X-braced rig, moving three-band plunger, small solid player derricks, ribbed caps and sheds. Follow the upright photo for blue, red, yellow top to bottom. Show a short oil burst beside the gauge without hiding the stem. The second photo has a different band order.

BoardGameGeek describes three discs with 12 indexed positions each and a dry result when all three pass the plunger. Treat the uploaded black disc as the top layer per owner. Preserve 18 properties and check the 169 price-derived socket assignments against the actual board before freezing coordinates. Do not infer exact middle/bottom patterns or probabilities from one photograph. Keep per-layer maps replaceable and mark simulated data as provisional. Persist private settings through reconnects. Never send unrevealed outcomes to clients.

Calibration test with a physical copy: hold two discs fixed, advance one click at a time and record exposed band counts at identified sockets. A lower layer can only be observed where upper layers pass. Mark masked readings unknown. Compare predicted readings with independent settings.

References: https://boardgamegeek.com/boardgame/2608/king-oil and user-supplied images. Video lead https://www.youtube.com/watch?v=RqMiRNHCZoU was not independently viewable.

## Release checks

Test simultaneous $500 bids, duplicate settlement, no bids, second lot reset, server restart during auction, zero charges after common ownership, separate originating plots, mobile rulebook during bidding, ledger privacy after reconnect, and reconciliation of chart balances with the $692,000 cash supply.

## Screens and interaction

- Home offers Host, Join, Resume, Pass-and-play, How to Play and Settings. Guest sign-in supports name, company, colour, logo and secure seat recovery. No mandatory accounts. Host controls capacity, visibility, sound, animation speed and optional rule variants. Default to the finite-bank game without a round limit.
- Create a six-character random room code and a locally generated QR pointing to /#/join/CODE. Permit manual entry. Show connection, ready state, host start, remove and pause. Support a host who also displays the board, independent players, spectators and multiple synchronized TVs across households. A remote player can open a board separately.
- Phone tabs cover Company, Wildcat, Drilling, Properties, Pipelines and Bank. Persistent Rules and connection buttons. Show available actions, explain disabled actions, confirm spending, announce turn with optional vibration. Large portrait touch targets and iPhone safe areas. Avoid 3D bundle on phone unless requested.
- Preview on phone highlights the same plot or site on every TV. Clear on cancel or timeout. No previews reveal outcomes. Display remaining committed drills. Interrupt with actionable fire and auction screens. During an auction show lot number, plot, wells, caps, open holes, obligations, income, bid and countdown. Suggested default 30 seconds with a five-second extension for bids in final five seconds. Never auto-bid. Host retains pause and resume controls.
- Bank includes income and expenses by category, transaction filters and running balances. At game end add net worth over time and a stacked drilling outcome chart. Optional awards include most producing wells, pipeline income, best discovery rate with attempt count, dry holes, fire losses, spending, recovery from lowest balance and auction wins. Keep awards separate from victory. Allow postgame replay from the log.

## Engineering and deployment

Use a pnpm TypeScript workspace. apps/web uses Vite, React, hash routing, Zustand, Three.js, React Three Fiber and Drei. apps/server uses Node, Socket.IO, SQLite and schema validation. packages/engine is pure, independent of the renderer and transport. Separate public types/protocol, config and server-only randomization. infrastructure holds Compose, Caddy and example environment settings. Keep docs, tests, AGENTS.md, README, roadmap, deployment, security and changelog current.

Server validates every action, seat, phase, target, funds and revision. Use unique command IDs, monotonic revisions, per-room serialization and atomic snapshot/event/ledger updates. Retry returns original result. Broadcast after commit. Public TV, private seat and authoritative data are distinct. Never send future cards, masks, settings or session credentials to displays. Secure host and seat credentials separately from invitation codes. Avoid credentials in URLs and logs. Allowlist origins, validate payloads, rate-limit, expire rooms and handle disconnects. Rejoin after phone lock, browser refresh and server restart with latest authorized snapshot. Use server deadlines, pausable timers, animation timeout and optional host recovery. Persist backups and document restoration.

Client commands cover create/join/ready/start, reconnect, previews, declaration, drilling, purchase, pipeline, fire choices, trading, bidding/pass, end turn, pause/resume. Responses include accepted/rejected status, current revision, role-filtered snapshots, animations and final results.

GitHub Actions runs lint, strict types, Vitest, Playwright and production builds. Deploy static frontend to GitHub Pages with proposed custom domain oil.packfam.ca and correct Vite base for custom or repository paths. Build linux/arm64 and linux/amd64 server images for GHCR. Oracle VPS runs Ubuntu, Docker Compose, Caddy HTTPS and Socket.IO at oil-api.packfam.ca. Keep app port 3000 internal, expose 80/443, restrict admin access. Document Cloudflare DNS, OCI and host firewall, /health, SQLite volume, backup, rollback and environment variables. Check for existing services before changes. No automatic production activation. No secrets or raw references in Pages artifacts.

Target 60 fps desktop and 30 fps supported mobile. Support 1080p and 4K TV, Safari and Chrome. Instance repeated pieces, limit shadows and pixel ratio, dispose resources, offer graphics quality and WebGL fallback. Use original procedural models with optional optimized GLB replacements.

## Delivery milestones

1. Local vertical slice. One host TV, two independent phone clients, QR join, ready, original-style board and matched phone map. Demonstrate one synchronized confirmed drill with cost, three-band result, saved balance, next turn, phone reconnect and server restart. Clearly label sample sites or test fixtures. Include setup commands, screenshots, test results and unresolved items. Stop for visual review.
2. Finish calibrated board, all rules, finite cash, trades, auctions, pipelines, fire, rulebook, bank history and postgame report. Test complete games and release checks above. Validate deck count, starting bank, lost connection during settlement and both endings.
3. Verify two simultaneous displays and four independent phones, including remote sessions. Test privacy, layout, touch selection, keyboard navigation, reload, reduced motion and backup restore. Prepare authorized deployment.
4. Later options include local offline pass-and-play with cached assets, single-player and easy/medium/hard bots using only player-visible information, installable phone app, historic scores and replays. Keep these outside milestone 1.

## Source notes

[Game listing and community inventory](https://boardgamegeek.com/boardgame/2608/king-oil) · [Rule transcription](https://www.rulespal.com/king-oil/rulebook). Supplied photographs and owner confirmations govern this build. Do not assume the approximate disc patterns, auction timer, idle reactivation, idle scoring or unresolved ties are verified physical rules.
