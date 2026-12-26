# King Oil expansion · v1 settings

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
