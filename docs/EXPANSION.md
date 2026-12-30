# King Oil expansion · v1 settings

## Finding experimental settings

In Oil Tycoon and Custom Sandbox, **Game options → Gameplay** groups turn timing, auctions, finance and negotiation, then victory. **Experimental modules** follows Gameplay. Set up teams and planning first, then trading and infrastructure, market and surveys, and finally Wildcat events. The market and survey switches control which cards are available. Events are grouped by scope (all companies, one region, individual company) and alphabetized within each group. This order affects only the menu. The card registry, shuffle, saved presets and game rules retain their existing behavior.

## Audit and compatibility

Start from PR #7 (6541166). The measured map and printed labels give 18 properties, 169 holes, $169,000 of land. See [calibration](CALIBRATION.md). The rulebook photo confirms the original 2–4 player count. The owner’s inventory in the build brief and the existing engine agree on $692,000 total, $80,000 starting cash, royalties and the $500 auction opening. Lines under common ownership **go idle** at zero income and reactivate on separation. Keep that documented behavior pending physical confirmation.

The card photo is partial. It shows the three $1,000 land cards, three $500 land cards, five depletion allowances and the lower royalty cards, with fire visible. It cannot independently establish the whole deck. The owner’s schedule in the build brief matches the provisional totals, including the $2,000 one-well land card. This table enumerates **all 32** by payment, drilling limit and permission. Each digit is one card. Repeated digits are copies.

| Receipt | No purchase | One optional purchase |
| --- | --- | --- |
| $500 per producing well | 2 2 2 3 4 | 2 3 4 |
| $1,000 per well | — | 1 2 3 |
| $2,000 per well | 2 3 3 4 4 | 1 |
| $3,000 per well | 1 2 3 4 | — |
| $4,000 per well | 1 2 3 4 | — |
| $500 total depletion | 1 1 1 1 1 | — |
| Fire | Two, no drills or income | — |

Each copy contributes 3.125%. Royalty income occurs on 25 cards (78.125%), depletion on five (15.625%) and fire on two (6.25%). Thirty cards require drilling or the no-sites rule. Maxima 1/2/3/4 occur 9/8/7/6 times and allow 2/2/2/1 purchases respectively. Seven purchases per deck means 21.875%, or one opportunity per 4.57 draws on average. Fire caps a well per five or part thereof up to three. The second fire schedule remains an assumption.

## One configuration path

The v1 wire format is a strict JSON object containing config and an optional private test seed. Presets populate the same GameConfig. A missing setup takes the prior Classic path. Version, limits and cross-field rules are checked in packages/config/src/options.ts on import and again at the server boundary. The host chooses a setup before creating the room. The lobby estimates the table at the current count (at least two). Maximum capacity must be fundable. Actual starting membership locks the field, deck and bank. The opening ledger adjustment returns excess pre-game float before play. All later cash transfers remain paired. Amounts are whole dollars.

Automatic boards round 18 × seats / 4 × density to the nearest property, halves up. Automatic money uses $692,000 × seats / 4 × economy. Classic always uses the original map and money. Royalty amounts, wells, property prices, pipeline charges and auction openings stay fixed. Expansion overrides are marked separately.

Scaled decks contain eight cards per player. Apply largest remainders to drilling maxima (1, 2, 3, 4, fire), then to individual printed variants in each group. Resolve ties in inventory order. Custom quantities replace this allocation. Add enabled experimental events, then round the requested purchase count half up across the final deck. Flip only royalty permissions, spreading changes evenly through the eligible printed order. Fire, depletion and expansion events never gain land sales. Counts and payment/allowance combinations stay fixed. The lobby reports rounding and unreachable targets. Draw without replacement until empty by default. The alternate shuffle option samples with replacement.

Each complete geological region uses the same three physical disc approximations, rotated independently. Public odds weight independently conditioned estimates by unspent sockets and never read a room's rotations. Optional test seeds use separate server-only random streams for regions, actions and computer decisions. A private SQLite namespace makes results repeatable within the same installation without exposing rotations from a public seed. Repeating seeds permits learning from prior games. Use fresh unseeded tables for competitive play. Credentials and invitations always use fresh system randomness.

## Setting up a table

Open **Game options** on the home screen, in solo setup or in pass & play. In a hosted lobby you can also choose **Edit game settings** above the join QR at any time before starting. The dialog opens with that room’s rules. Cancelling leaves everyone ready. Applying changes updates every screen in the same room, keeps existing seats and asks human players to ready up again. Keep enough capacity for everyone seated, including at least one human. Use **General** to change cash visibility. Leaving the seed field blank preserves the existing server settings unless you check **Generate a new random board seed**. Each person joining a hosted game can use a phone or a desktop browser. A player can sign in or use a guest seat. The TV and other viewers do not consume seats. In a hosted lobby, choose the computer seats and check the actual preview before starting. In solo play choose the opponents directly. A local shared game uses human seats.

| Preset | Settings |
| --- | --- |
| Classic | 2–4 seats. Fixed field, money, deck, sequential rules and scoring. |
| Expanded | 2–12 seats. Automatic field, supply and deck. Optional overrides, clocks, planning, maximum bids and scoring. |
| Oil Tycoon | All ten experimental events enabled once each, with market modifiers and surveys on. Adjust individual quantities and values in Game options. |
| Custom Sandbox | Same controls as Tycoon with experiments initially off. Start from a saved configuration or adjust any supported value. |

The default density and economy multiplier is 1. Crowded and Tight use 0.75, Spacious and Generous use 1.25, Frontier and Abundant use 1.5. A manual field has 7–81 properties and at least one per seat. A custom supply and starting cash can be set separately. The summary shows opening funds, actual plots and holes, land per player, realized deck percentages and expected opportunities. Expected opportunities use one draw per company per round while solvent, ignoring replacement cycles cut short by the end of play.

In Cards, choose Custom to change the number of each payment and drilling combination, depletion or fire. Income, drilling and land can occur on the same draw, so category percentages overlap. The land selector independently changes the permission flags. The deck needs at least one drilling card and may contain at most 500 cards. The optional experiments have their own count and value controls. Market changes are 1–90%. See [event explanations and scoring](EXPANDED_ENGINE.md).

### Account presets

While signed in with Google or a password, open **Game options → My presets** before hosting or starting solo play. Hosts can also use **Edit game settings** in the join lobby. Enter a name and choose **Save to account**. On another device, sign in, select the name, review the setup and apply it. A load changes only the draft. Replace or delete a named preset with confirmation. If another device changed it, refresh and review the new version first.

Each account has 24 named slots plus **Last applied settings**. Applying a setup updates that automatic slot unless you clear the checkbox for this application. A rejected lobby edit leaves the slot unchanged. A failed account save does not undo an accepted table change. A missing seed in a lobby edit leaves the live seed private and does not copy it to the library. An explicit seed is included in a saved setup, so protect exported JSON.

To copy a device preset or an existing file, load or import it under **Testing & saved presets**, then name it under **My presets** and select **Save to account**. Signing in does not upload your browser's existing library. Local presets remain available to anyone using that browser.

**Testing & saved presets** stores named versions in this browser, exports JSON and accepts files or pasted JSON. The source of truth for v1 is [GameConfig and GameSetup](../packages/protocol/src/expansion.ts), with strict [validation](../packages/config/src/options.ts). The root object holds `config` with `version: 1` and an optional `seed` beside it. A setup has no room credentials, seat identities, accounts, live board, private surveys or deck order. Roster, individual computer levels, drilling difficulty, cash visibility and the legacy inactivity option are separate room choices. Simulations and diagnostics use the [local command](BALANCE.md) so players cannot inspect the running engine. Unrecognized versions fail without replacing a valid selection. A missing legacy setup preserves the original defaults.

## Player guidance

Rules opens a sheet on phones and a dialog on larger screens. The first introduction can be dismissed immediately or opened again. A timed opening waits until the draw-order reveal is acknowledged. Opening a guide never pauses, restarts or extends a deadline. All rule values and enabled event explanations come from the projected room or public definitions. A controller sees only its own private signals. Mandatory holds, obligations, auction notices and errors work at every assistance level.

Beginner adds expanded explanations, relevant highlights, strategic suggestions and optional purchase confirmations. Standard gives shorter hints and first encounters. Experienced suppresses automatic guidance. Custom allows individual switches and a reset of first encounters. A saved choice takes precedence over host defaults. Preferences are local to the browser, scoped to the seat on a shared device. The [help registry](../apps/web/src/assistance.ts) links the current phase and action to the corresponding rulebook section. It has no access to server state.

When planning is enabled, a player can queue up to six proposed purchases, drills and pipelines in Company. A drill can target a specific site or an owned plot. For a plot plan, **Choose site** opens the normal selector on that plot. Nothing is drilled until a legal site is confirmed. Plans are local, cleared on reload, departure or handoff, and never placed automatically. Each requires explicit confirmation during a legal phase. The server checks the live command under the same permissions, financial limits and revision checks as a manual action.

## Portfolio acquisitions

Oil Tycoon and Sandbox allow the optional v1 setting `portfolios`. It defaults to off, including for imports without this field. Enabling it adds **All properties** to private trades when the seller owns two or more plots. The toggle is independent of the experimental deck. See [settlement rules](EXPANDED_ENGINE.md).

## Experimental infrastructure

The optional v1 booleans `agreements` and `refineries` are independent of events and each other. Only Oil Tycoon and Sandbox accept enabled values. Missing values leave the features disabled for existing saves and imports. See [pipeline terms and regional coverage](EXPANDED_ENGINE.md#pipeline-agreements-and-regional-refineries).

## Teams and planning in v1

Oil Tycoon and Custom Sandbox support three optional fields. Omitting them preserves individual, sequential play.

| Field | Accepted values | Dependency |
| --- | --- | --- |
| teamSize | Integer 2–6 | Both capacity and seated count must split into at least two equal teams |
| teamGifts | Boolean | Enabling requires teamSize |
| planSeconds | Integer 10–90 | Requires planning enabled. Skipped on Pass & Play |

The host sets the existing victory option and target. Team play changes how the engine aggregates scores. See [settlement and privacy](EXPANDED_ENGINE.md#teams-and-private-round-planning).

Each enabled expansion event has a dedicated searchable chapter and a strategy entry. The event registry and constructed deck supply scope, duration, effective quantity and configured value. The field guide also covers enabled mechanics, including trading portfolios, pipeline terms, refineries, team finance and planning. Assistance uses the public room snapshot and the same visible information as the controller.

## Computer negotiations in v1

The optional `computerOffers` flag defaults to false and requires an expanded preset. When enabled, `offerSeconds` accepts an integer from 15 to 120 (default 45) and `offerInterval` accepts an integer from 1 to 4 (default 1). Disabling offers clears these optional overrides. JSON imports reject overrides without the flag. These fields apply to new computer proposals only. Personal preferences and offer receipts are private room data and never exported in a preset. See [computer offers](EXPANDED_ENGINE.md#computer-offers).
