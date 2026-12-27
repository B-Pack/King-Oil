# Expansion rules in play

[Setup and inventory](EXPANSION.md) describes how the table is sized. The [Classic rules](GAME_DESIGN.md) still govern drilling, fire, trades, pipeline rates and scoring values. The following decisions apply to expansion tables.

## Money and turn order

The engine validates setup at room creation, then computes the actual board, money supply and deck when 2–12 companies start. Players and computers share the seat limit. At least one seat must be human. Legacy games without a setup retain their four-seat limit and original deck.

The bank initially holds enough for the configured capacity. Joining, leaving and rejoining move the starting balance between the company and bank. On Start, the bank retires any excess capacity funding in a single opening entry. From then on, the bank and all company cash balances sum to the locked supply. Every transfer has two postings. An award larger than the bank pays only the remaining cash. The score includes the shortfall separately.

Opening land selection precedes the first round. If the optional inactivity penalty bankrupts an opening buyer, settle the auction before resuming opening choices. Winning a lot counts as a holding for a company still waiting to choose. If everyone skips, the first seat in the draw order begins. A zero-reserve bank can receive opening land payments. If it remains empty after opening choices, score immediately.

## When scoring happens

The last solvent company wins immediately. Bank exhaustion ends play in every mode, including a race to a target. Net worth is cash plus unpaid bank awards, printed land value, $4,000 per producing well and $25,000 per retained outgoing pipeline. Idle lines count. Tied leaders share first place. Eliminated companies follow in reverse exit order.

| Host choice | Decision |
| --- | --- |
| Classic or last solvent company | Continue until one company remains or the bank empties. On bank exhaustion, compare net worth. |
| Round limit | Compare net worth once everyone has had their turn in the final round. |
| Time limit | Start the match clock on the first regular turn. At or after the limit, finish the current round and compare net worth. |
| Net worth target | Compare solvent companies at the first settled result that reaches the target. |
| Production target | Count currently producing wells on owned properties. At the first settled result reaching the target, rank by that count. |

The engine saves the companies still due a turn this round. A forfeited turn counts. Bankruptcy cannot give another company an extra turn. The final round includes outstanding debts, fire losses and every bankruptcy lot. Scoring precedes the next turn’s pipeline charges.

A target can end play mid-turn. For example, a discovery counts after its bill is settled and the reveal is acknowledged. If the driller must sell the property to pay, the buyer now owns its wells. Finish pending invoices and auctions before comparing totals. A timeout can settle a committed result in place of an acknowledgement.

## Deadlines and auctions

The optional human turn clock covers each opening choice after the draw-order reveal and each regular turn. A fresh turn on a shared device starts counting when its recipient accepts the handoff. Reading help, interacting, reconnecting and negotiating a trade cannot renew the budget. Host pause freezes the remaining time on applicable clocks. Match time includes auctions and handoffs. A match limit alone lets players finish the round at their own pace.

At the fixed deadline, the server rejects late actions. It cancels an open offer and skips unplayed drills and optional purchases. Committed sales and discoveries stand. Outstanding bills, fire losses and the no-sites rule still apply. The fixed clock has no timeout fee. The separate five-minute inactivity option, available without a fixed clock, retains its $10,000 penalty. A timeout on an auction result releases the reveal without charging for inactivity.

Each property starts at $500 with no leader. Eligible humans take exclusive bidding turns clockwise from the failed company, followed by computers in the same order. Each bidder has the configured 5–120 seconds. On a shared device the interval begins on handoff. Expiry counts as a pass for this property. A pass is final for the lot.

With maximum bidding enabled, the current bidder can authorize a private limit for this lot in $500 steps within available cash. The first bid is still the next increment. On subsequent turns the engine raises once by $500 or passes if the next bid exceeds the limit. Equal limits follow ordinary turn order. Only the winner pays the final bid. For example, a $5,000 limit with no challenger wins for $500. The next property clears all limits, passes, bids and deadlines. An unsold lot retires with its wells, caps and connecting pipelines.

## Experimental events

Oil boom, oil market crash, regional oil shortage and drilling moratorium apply immediately. After the active player presses Continue, that player draws another Wildcat. These shared effects can chain. The same turn, fixed deadline and obligations remain in force. The next ordinary card determines drilling and purchase permissions. Company events and Fire still replace the regular draw, even when a particular company owes nothing.

A circuit includes the current turn and one turn per other solvent company at draw time. In a four-company game, a boom drawn on turn 5 applies through turn 8. A duplicate effect on the same target refreshes it. Existing effects in saved games keep their recorded expiry.

| Event | Settlement |
| --- | --- |
| Government drilling grant, tax rebate | One payment from the bank, subject to its available cash. |
| Equipment failure, pipeline inspection | Pay a fixed repair bill or the configured amount per owned outgoing line, including idle lines. Normal debt and sale rules apply. |
| Improved drilling technology | Reduce the next drill bill, down to zero. The discount expires on that drill. |
| Oil boom, oil market crash, regional oil shortage | With the market enabled, add the applicable percentage changes per property for one circuit. Apply them only to production royalties and round the total once to whole dollars. |
| Drilling moratorium | Block affected sockets for one circuit. Waive the no-sites fee when the suspension alone prevents drilling. |
| Geological discovery | With surveys enabled, give a free private signal for the first eligible holding. |

Regional effects target the region of the drawer’s first remaining property, falling back to region one for a landless company. Each region contains up to 18 properties. Slashed circles mark suspended unused sites. When only those sites remain, production and any land purchase permission stand, drilling is skipped and there is no $10,000 no-site fine. An unused site elsewhere still requires drilling. A company that had no unused sites owes the ordinary fine. A fixed turn timeout skips optional buying and preserves the waiver. The separate inactivity penalty is unchanged.

A paid survey requires an owned property with at least four open sites and enough cash for the configured price. Each company may receive one survey per property, including free discoveries. For **H** hidden strikes among **N** eligible sites, the probability of a stronger signal is **(H + 1) / (N + 2)**. Even extreme fields can return either signal. Only the property and qualitative reading are saved privately. Surveys create no strike, reveal no individual result and never enter public history as a reading.

## Verification

Run `pnpm exec vitest run packages/engine` from the repository root. Tests cover each supported roster size, a scripted human with eleven computers, save and reload, cash reconciliation, multi-lot bidding, late actions, tied scores, insolvency, overlapping modifiers and private surveys. Headless balance runs use the same transitions and omit intermediate presentation frames.

## Experimental portfolio acquisitions

A portfolio covers all properties of one company, including their wells and outgoing pipelines. The seller keeps its identity, obligations and other cash. The bank is not a party. A company with no land stays in play and can face the normal no-site fine. The usual drill commitment and emergency sale rules apply.

The server takes the plot list from the seller and shares the offer only with the two parties. A counter changes the single total price in $500 increments. The responder must explicitly accept the portfolio. A single-plot acceptance is invalid. Settlement checks ownership and funds again, records one pair of postings with no individual plot number and transfers every property together. Pipeline rights follow their source plots. A line under common ownership goes idle until the endpoints have different owners again. The board replay records every transferred plot.

Computers estimate printed land, productive wells, outgoing lines and net royalty changes from their own projected view. They preserve a cash reserve when buying and account for the no-site fee when selling.

## Pipeline agreements and regional refineries

These independent Oil Tycoon and Sandbox options start off. Hosts can enable either or both. The following prices and effects are experimental. The original deck, pipeline eligibility, site costs and victory valuation remain unchanged.

### Negotiate an existing route

During an ordinary business phase, either endpoint owner can open **Pipelines** and expand an active route. The destination owner pays the source owner a one-time fee in $500 steps. They can counter, decline or withdraw privately. Acceptance transfers the fee immediately. Future bills use a $500 lower rate per producing destination well, regardless of the number of parallel lines. Already issued bills stay fixed.

For example, two wells on a single line normally cost $2,000 per bill. A $3,000 agreement cuts the bill to $1,000. It takes three unchanged bills to recover the fee. Changes in well production affect the savings. Adding or removing a line, transferring either endpoint or bankruptcy of either party ends the discount without a refund. A contract has no separate resale or scoring value.

### Build a regional refinery

Spend $15,000 from **Pipelines** to build on a plot you own with a direct pipeline link in its region. Each consecutive set of 18 plots forms a region, with a possible partial final region. The refinery serves its hub and immediate same-region neighbours in either direction. Even an idle physical line qualifies. The refinery becomes dormant without a qualifying link.

On a production royalty card, each served producing well owned by the drawing company earns an extra $500 from the finite bank after market adjustments. This includes competitors on their own draws. Overlapping coverage counts once. Fire, capped wells, depletion and event draws earn no refining bonus. The refinery follows its land through trades and auctions and disappears on permanent closure. It has no separate scoring value. The extra production payment never increases pipeline invoices.

## Teams and private round planning

Seat order assigns companies cyclically. At a twelve-company table with three per team, seats 1, 5 and 9 form Team 1. The opening draw changes play order but leaves membership intact. Companies retain individual property rights, pipeline invoices, cash, debts, auction rights and bankruptcy. A team wins when all opponents are insolvent. Otherwise, apply the selected end condition to solvent members' combined worth or combined production. Bank exhaustion uses combined worth. Final reports include aggregate scores, with the same place for all teammates including eliminated members. Equal scores across teams count as ties.

When enabled, a solvent active company can voluntarily send one positive multiple of $500 per regular turn to another solvent team member. The server rejects overdraws and transfers during debt collection, auctions, pending offers and reveals. A matching debit and credit conserve the supply. Everyone sees the transfer amount. The private cash setting still hides balances from teammates. When balances are public and transfers enabled, a bot may help the solvent teammate with the largest visible shortfall against pipeline bills plus a $6,000 drill reserve. It rounds the gap up to $500, caps aid at $6,000 and retains at least two maximum drill costs plus its own pipeline bills. Private balances disable automatic gifts. Human gifts remain voluntary. Bots pass if a teammate leads the auction and avoid building new pipelines to teammate plots. Existing lines still bill normally.

After the initial land purchases and before each subsequent regular round, a configured shared deadline allows everyone to prepare concurrently. The first player's pipeline obligations wait for the deadline. Pause freezes the deadline and SQLite preserves it across restarts. No individual turn clock runs during planning. The timed match clock continues unless paused. Pass & Play skips the shared window.

Plans are device-local suggestions. A reload loses the queue. No reservations or automatic transactions occur. Players confirm actions during ordinary turns, with the first legal action in turn order taking priority. The server validates each request against current ownership, funds and card permissions, then settles it normally. Simultaneous execution and automatic conflict settlement remain outside this release.
