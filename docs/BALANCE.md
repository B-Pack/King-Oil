# King Oil balance review · v0.6.0

**Try 30% on a standard-density Expanded table with twelve people.** Keep the Classic deck at 7 of 32. The 30% target brought the first extra purchase forward by 3.40 turns and added 3.77 direct purchases per game. The 50% target brought that purchase forward by 9.82 turns, but added almost ten auction lots and doubled the number of unaffordable buying opportunities. Additional chances did little to shorten games.

To play a comparison, select **Game options → Testing & saved presets → Import a configuration file** and choose [A](balance/presets/A-classic-21.875.json), [B](balance/presets/B-classic-30.json), [C](balance/presets/C-classic-40.json), [D](balance/presets/D-classic-50.json) or [E](balance/presets/E-spacious-30.json). Apply it before opening the table. Choose eleven opponents in solo or fill all twelve seats in a lobby. Smaller tables scale automatically. “Classic” in these file names describes the density. All five use Expanded rules and omit the private seed.

## Paired twelve-company comparison

Each column of results is a mean over seeds 0–99. The opening property choices do not count as additional purchases. All tables used $80,000 per seat, $2,076,000 total, $1,116,000 initially in the bank, a scaled deck, Original geology, regular pipeline and drilling charges, unlimited turns, no events or optional modules, and Classic scoring. A–D used 54 properties and 507 sites. E used 68 properties and 636 sites, rounding 67.5 properties up.

| Case | Land cards | First extra purchase, turn | Extra purchases | Land held at finish | Regular turns | Auction lots | Unaffordable opportunities | Bankruptcies | Bank endings |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A · Original rate | 21/96 · 21.88% | 17.28 | 20.24 | 57.43% | 265.92 | 21.48 | 3.19 | 8.78 | 93% |
| B · Moderate | 29/96 · 30.21% | 13.88 | 24.01 | 64.09% | 261.55 | 25.12 | 3.92 | 8.80 | 92% |
| C · Rapid | 38/96 · 39.58% | 10.04 | 25.33 | 66.67% | 257.68 | 28.10 | 4.93 | 8.66 | 96% |
| D · Land rush | 48/96 · 50% | 7.46 | 29.64 | 74.02% | 261.46 | 31.40 | 6.53 | 8.68 | 93% |
| E · Moderate, Spacious | 29/96 · 30.21% | 13.01 | 24.44 | 51.71% | 267.87 | 23.95 | 3.60 | 8.39 | 96% |

B relative to A had an estimated 95% paired interval of 1.94–4.86 turns earlier for the first purchase, 2.15–5.39 additional purchases and 1.75–5.53 additional lots. Its change in game length ranged from 13.44 turns shorter to 4.70 longer. These exploratory intervals use the mean seed-wise difference ± 1.984 standard errors, without adjustment for multiple comparisons. Diverging actions change later draws and finances.

More than half the land was held together after a purchase in 67, 86, 87, 93 and 50 games respectively. E left more of the board unused and averaged 0.41 fewer bankruptcies than B. Try E with people who want room to expand. B is the better first test of a crowded market. Measure pacing, wait between decisions, meaningful choices and perceived fairness with actual groups. A and D averaged 2,764 and 3,033 actions respectively, including result acknowledgements. The 12-seat turn counts and frequent bank endings warrant testing a round limit alongside unlimited play. The samples do not establish strategic depth or a stable first-player advantage.

## Staged screening

- The [matrix](balance/matrix.csv) spans 2, 4, 6, 8, 10 and 12 seats, all four densities, Tight, Classic and Generous funding, original and scaled deck sizes, and the four target land rates. Three seeds across 576 combinations yielded 1,728 games. Each cell is a screening check. With all other factors equally represented, the three funding levels averaged 138, 147 and 155 turns. Sample a specific matchup more deeply before drawing a conclusion from one cell.
- The [paired comparisons](balance/comparison.csv) add 500 runs. Every group uses the same 100 seed indices, including the Spacious follow-up. The first four tests change only the purchase flags.
- The [event checks](balance/events.csv) use six companies, ten single-event configurations with required dependencies, one paid-survey configuration and then all events together. Each had 100 seeds for 1,200 games. Isolated events averaged 129–141 turns. The combined configuration averaged 157 turns. The combined deck also has more cards, so the effects are confounded with draw composition. Leave these experiments opt-in.
- Across 3,428 runs the checks cover completion, invalid boards, rejected actions, cash reconciliation and deck integrity. The map tests separately verify connectivity and geometry for every supported size.

## Reproduction

With Node 24 and the repository dependencies installed, run from the root. Each command writes numbered JSON and CSV files and both summary formats in the given directory. Use a fresh directory per run. One output row represents one game. Each JSON file also records its scenario.

```sh
pnpm simulate sample 1 .local/smoke
pnpm simulate matrix 3 .local/screen
pnpm simulate comparison 100 .local/paired
pnpm simulate spacious 100 .local/extra 30
pnpm simulate events 100 .local/experiments
KING_OIL_FIRST_SEED=1000 pnpm simulate my-setup.json 1000 .local/detail
```

The first argument may be a JSON export from Game options. This uses the configured capacity as the player count. For a batch of custom scenarios supply an array of objects with `name`, `players`, and the exported `config` object. Optional fields are `styles` (a repeating array), `seconds` (per decision, default 5) and `limit` (maximum actions, default 18,000). Use letters, digits, dots, underscores and hyphens in names. The laboratory uses a dedicated numeric seed sequence starting at zero or `KING_OIL_FIRST_SEED`. It deliberately ignores a private live-room seed in an exported setup. Run the same scenario and seed to reproduce the gameplay. Machine time varies.

The [runner](../tools/simulate.ts) calls the same engine transitions as the server. It omits intermediate presentation frames, network waits and database writes. Each decision uses a seat-limited projection and no hidden outcomes. It skips the expensive public odds recalculation. Six profiles rotate by seed. `random` uses Easy with random affordable purchases and bids, `conservative` protects cash, `land` buys with a $6,000 cushion, `drilling` chooses the legal maximum, `pipeline` uses the strategic computer and can buy surveys, and `balanced` uses the standard Hard policy. They model distinct habits and do not model human negotiation.

## Reading the data

- `cpuMs` is measured elapsed execution time. `estimatedMinutes` uses the scenario clock, including acknowledgements. `waitSeconds` extrapolates mean turn cost over the other starting seats, overstating waits after elimination. None is a measured human duration.
- `firstPurchase` excludes opening choices and auctions. `majority` records the first direct purchase leaving over half the land owned. Averages omit missing crossings. `cashMisses` counts declined opportunities when no available plot was affordable. `purchasedPct` counts currently held land. Retired lots appear as `closedPlots`, separate from available `unowned` land.
- `trend` samples balances and unsold land at round boundaries. `seats` includes turns, opportunities, purchases, strikes, cash, net worth, production, pipeline receipts, outflows (`obligations`) and elimination turns. `failures` counts company bankruptcies. `insolvency` counts bank endings. `retired` counts lines removed from the board. Common ownership can leave an inactive line in place.
- `byCard` tracks frequency and immediate cash postings on the draw. Later charges and modifiers can settle on other actions. `net` estimates each parcel's direct cash contribution from purchases, drilling, line construction and royalties. Production income is spread over producing wells. Parcel estimates exclude transfers, auction prices, resale, depletion and separately settled event values. Positive and negative totals count toward `productivePlots` and `lossPlots`.
- `pipeHHI` and `wealthHHI` sum squared shares of pipeline receipts and final net worth. First position starts the first regular turn. Strategy rates count wins per appearance. Ties count all winners. A `comeback` means that a winner was once in the lower half by solvent cash at a round start from round five onward.

## Team reliability check · v0.6.5

For a separate ten-seed run, export a twelve-seat Tycoon configuration with teams of three, transfers, private planning, a 20-second planning window, agreements, refineries and portfolio trades. Leave the remaining settings at defaults. Run `node --import tsx tools/simulate.ts .local/team65.json 10 .local/team65-out` using that export.

All ten games finished, averaging 288.4 turns and 44.4 rounds. There were zero rejected moves, stalls, invalid boards, money errors or deck errors. These bots make individual decisions and do not coordinate gifts. Compare human teams with and without the planning interval before choosing a default. At this round count, twenty seconds per round adds roughly fifteen minutes to a session.

## Shared Wildcat redraws · v0.6.7

The original event comparison above predates same-turn redraws. A separate smoke run with `pnpm simulate events 3 .local/ev67` completed 36 six-company games across 12 scenarios without stalls, rejected actions, money errors, deck errors or invalid boards. Rerun the larger event comparison before making economic adjustments.

## Team decisions · v0.6.8

Repeated the ten-seed v0.6.5 team check with the new event rules and team-aware bots. Games averaged 277.9 turns and 42 rounds, with zero stalls, rejected actions, invalid boards, money errors or deck errors. The simulator hides balances, so the run covers auction and pipeline choices. Public-balance aid is verified separately in bot tests. These results cannot isolate the effect of any one rule change.

## v0.6.10 Wildcat and timing check

`pnpm simulate events 3 .local/ev610` completed 36 six-company games in 12 scenarios. No stalls, rejected actions, invalid boards, deck errors or money conservation errors were recorded. The combined scenario averaged 148.67 turns over three seeds. This is a regression check only. Finance is optional and the simulations do not model borrowing. Use a larger sample before changing event frequencies or prices.

### v0.6.11 discovery and settlement check

The headless runner now gives a pending Geological discovery to the normal computer decision function. The computer prefers one of its eligible properties and otherwise surveys eligible vacant land. Pipeline invoices remain separate ledger entries even though one acknowledgement covers the whole statement. These changes can alter random draws and action counts relative to earlier simulations.

`pnpm simulate events 3 .local/add22-discovery` completed 36 games across 12 six-company scenarios with no stalls, rejected actions, invalid boards, money discrepancies or deck errors. This small run checks execution only. It does not revise the historical balancing recommendations above.

### v0.7.0 mixed negotiations

Run `pnpm simulate negotiators 20 .local/v070-mixed` for seeds 0–19. The Sandbox scenarios enable computer offers and pipeline agreements. Alternating seats are actual computer opponents and scripted human players. Both decide from their own filtered view using the existing rotating strategy mix. The script budgets five simulated seconds per action.

| Companies | Games | Sales to cover debt | Land bids | Rate proposals | Accepted deals of all kinds |
| --- | --- | --- | --- | --- | --- |
| 2 | 20 | 9 | 3 | 2 | 5 |
| 6 | 20 | 42 | 50 | 63 | 47 |
| 12 | 20 | 126 | 129 | 125 | 112 |

All 60 games completed. No actions were rejected and no invalid boards, deck errors or cash discrepancies were recorded. Scripted players accepted 164 of 549 approaches. These results establish that the mixed games progressed. They cannot predict how often people will want offers or how much time they need. Test the one-approach-per-round limit with people before increasing frequency. A separate slow-response regression checks expiry.

### v0.7.1 offer pacing

Reproduce with `pnpm simulate offer-pacing 100 .local/v071-pacing-review`. We used seeds 0–24 and 25–99 in separate runs for each interval. Each game had six scripted people and six computers, the same Sandbox rules, pipeline agreements and a 45-second negotiation clock. Every action took five simulated seconds. The interval is the minimum number of rounds between computer approaches to a given person. Repeated approaches from the same computer are at least three rounds apart in every case.

| Interval | Games | Proposals | Offers per 100 turns | Completed deals | Turns |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 round | 100 | 2,059 | 7.80 | 553 | 26,394 |
| 2 rounds | 100 | 1,873 | 7.07 | 508 | 26,480 |
| 3 rounds | 100 | 1,567 | 6.00 | 451 | 26,136 |
| 4 rounds | 100 | 1,415 | 5.26 | 396 | 26,917 |

All games finished with no rejected moves, invalid boards, money discrepancies or deck errors. Rates divide total proposals by total regular turns across the full batch. See the [CSV breakdown](balance/offer-pacing.csv) for emergency sales, land bids and rate proposals.

**Try three rounds if a busy table finds offers distracting.** In this sample the rate dropped by 23% compared with the default. Four rounds reduced it by 33%, but the number of agreed deals also fell from 553 to 396 over 100 games. One player can turn off approaches independently. Keep the one-round default for now. Changing a proposal changes later decisions and can change game length. Scripted responses all arrived before expiry, so this study cannot recommend a human reading time.

## Computer investments · v0.7.4

We replayed seeds 0–99 at six and twelve seats on both v0.7.3 and v0.7.4, for 400 games. Half the seats are computers and half scripted players. The six simulation profiles rotate by seed. Sandbox uses standard density, a scaled deck, a 30% purchase target, computer offers, agreements and refineries. See the [per-game averages and reliability totals](balance/investment.csv). A turn is one company's opportunity. The simulation does not measure human reading time.

| Seats | Version | Turns | First bankruptcy at turn | Bankruptcies | Pipelines built | Refineries built |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 6 | 0.7.3 | 139.61 | 51.72 | 4.25 | 9.63 | 2.52 |
| 6 | 0.7.4 | 144.71 | 54.19 | 4.12 | 8.92 | 1.52 |
| 12 | 0.7.3 | 258.78 | 86.88 | 8.75 | 26.35 | 6.14 |
| 12 | 0.7.4 | 264.94 | 88.53 | 8.71 | 24.82 | 3.94 |

Computers were more selective about refineries. Tables built about 40% fewer at six seats and 36% fewer at twelve. This counts construction decisions and does not establish a return on investment. The first bankruptcy occurred 2.47 turns later at six seats and 1.65 turns later at twelve. Only the six-seat estimate clearly separated from zero in this sample.

Every game finished with zero rejected actions, invalid fields, deck errors or money discrepancies. Bankruptcy averages fell slightly, but the change is small relative to variation across seeds. Approximate 95% intervals for the paired differences in bankruptcies per game are −0.30 to +0.04 at six seats and −0.31 to +0.23 at twelve. These use the mean difference plus or minus 1.96 sample standard errors. First bankruptcy is averaged over games with an elimination. Turn counts increased by five to six on average. Neither table size gives strong evidence of a change in game length.

**Recommendation.** Keep economic and card settings unchanged. Review actual choices on a table with several connected producers. Watch for a computer protecting its final open plot in a rescue sale, refusing an investment that cannot pay back before the last round, and avoiding a refinery that mostly benefits a competitor. Larger team and custom-deck studies would help establish how often these choices benefit the company.

Reproduce with `pnpm simulate investment 100 .local/investment-review`. For the earlier engine, run the same v0.7.4 simulation script from a separate v0.7.3 checkout, placing it one directory below the root so its relative imports load that checkout's engine. The earlier runner lacked the refinery counter. Repeating the earlier runs with that counter matched all 200 original records after excluding CPU time and the new count. The main comparison used seeds 0–24 and 25–99 in separate batches with the same setup. No game rule or deck weight was changed from these results.
