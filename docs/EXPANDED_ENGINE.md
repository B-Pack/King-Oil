# Expansion rules in play

[Setup and inventory](EXPANSION.md) describes how the table is sized. The [Classic rules](GAME_DESIGN.md) still govern drilling, fire, trades, pipeline rates and scoring values. The following decisions apply to expansion tables.

## Money and turn order

The engine validates setup at room creation, then computes the actual board, money supply and deck when 2–12 companies start. Players and computers share the seat limit. At least one seat must be human. Legacy games without a setup retain their four-seat limit and original deck.

The host may revise setup until play starts. A capacity reduction cannot evict companies or leave an all-computer lobby with no space for a person. To change starting cash, the engine first returns any excess player cash, adjusts the provisional supply through an opening entry, then allocates any increases. Existing ledger history remains intact. Everyone sees the updated rules before confirming readiness again.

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

The optional human turn clock covers each opening choice after the draw-order reveal and each regular turn. A fresh turn on a shared device starts counting when its recipient accepts the handoff. Reading help, interacting, reconnecting and negotiating a voluntary trade cannot renew the budget. During a debt sale the turn timer stops until acceptance, decline or withdrawal, including any counteroffers. Another seated player on a separate controller can select **Pause timer**. Any other active participant except the company taking its turn can resume that timer. Players can still act while the timer is stopped. Overlapping reasons count once. A full host pause freezes the remaining time on applicable clocks. Match time includes auctions and handoffs. A match limit alone lets players finish the round at their own pace.

At the fixed deadline, the server rejects late actions. It cancels an open offer and skips unplayed drills and optional purchases. Committed sales and discoveries stand. Outstanding bills, fire losses and the no-sites rule still apply. The fixed clock has no timeout fee. The separate five-minute inactivity option, available without a fixed clock, retains its $10,000 penalty. A timeout on an auction result releases the reveal without charging for inactivity.

Each property starts at $500 with no leader. Eligible humans take exclusive bidding turns clockwise from the failed company, followed by computers in the same order. Each bidder has the configured 5–120 seconds. On a shared device the interval begins on handoff. Expiry counts as a pass for this property. A pass is final for the lot.

With maximum bidding enabled, any eligible bidder can set a private limit for this lot in $500 steps within available cash. Setting one out of turn, including while leading, does not change the price, bidding order or current timer. The first bid is still the next increment. On subsequent turns the engine raises once by $500 or passes if the next bid exceeds the limit. Equal limits follow ordinary turn order. Only the winner pays the final bid. For example, a $5,000 limit with no challenger wins for $500. The next property clears all limits, passes, bids and deadlines. An unsold lot retires with its wells, caps and connecting pipelines.

## Turn counters and report time

The table displays the round and position within it. One turn is one company's regular play. Opening choices and auction bids do not advance either counter. At an eight-company table game turn 9 begins round 2 with turn 1 of 8. A circuit includes the current turn and can cross a round boundary.

The report records elapsed time from Start to final settlement, including pauses. Each company's turn time counts the elapsed time in its regular turns, including negotiations and timer-only pauses while play remains open. Setup, full game pauses, simultaneous planning and auctions count toward the whole game only. Earlier games without saved timestamps omit these totals. Tap any graph to enlarge it, choose a company and inspect the action timeline or jump to the last recorded action on a given turn.

## Experimental events

All nine events other than Pipeline inspection allow another Wildcat on the same turn. Press Continue and pay any outstanding Equipment failure bill first. Redraws can chain. The same turn, fixed deadline and obligations remain in force. The next ordinary card determines drilling and purchase permissions. Pipeline inspection ends the draw even with no lines. Classic cards and fire resolve as before. No purchase is offered when every plot is owned or retired.

A circuit includes the current turn and one turn per other solvent company at draw time. In a four-company game, a boom drawn on turn 5 applies through turn 8. A duplicate effect on the same target refreshes it. Existing effects in saved games keep their recorded expiry.

| Event | Settlement |
| --- | --- |
| Government drilling grant, tax rebate | One payment from the bank, subject to its available cash. |
| Equipment failure, pipeline inspection | Pay a fixed repair bill or the configured amount per owned outgoing line, including idle lines. Normal debt and sale rules apply. |
| Improved drilling technology | Reduce the next drill bill, down to zero. The discount expires on that drill. |
| Oil boom, oil market crash, regional oil shortage | With the market enabled, add the applicable percentage changes per property for one circuit. Apply them only to production royalties and round the total once to whole dollars. |
| Drilling moratorium | Block affected sockets for one circuit. Waive the no-sites fee when the suspension alone prevents drilling. |
| Geological discovery | With surveys enabled, choose one eligible owned or vacant plot for a free private signal. |

Regional effects target the region of the drawer’s first remaining property, falling back to region one for a landless company. Each region contains up to 18 properties. Slashed circles mark suspended unused sites. When only those sites remain, production and any land purchase permission stand, drilling is skipped and there is no $10,000 no-site fine. An unused site elsewhere still requires drilling. A company that had no unused sites owes the ordinary fine. A fixed turn timeout skips optional buying and preserves the waiver. The separate inactivity penalty is unchanged.

Geological discovery lets the drawer pick one eligible property they own or one still for sale. Use the selector or tap the plot on the 3D board, then confirm the free survey. The signal appears privately below the card. A vacant plot stays available to everyone and buying still requires a purchase opportunity. Continue after the reading, skip the survey or continue when no plot qualifies. All three paths allow another draw on this turn.

During an optional land purchase, the selected plot shows its previous reading or offers an eligible survey at the configured price. Payment and purchase are separate commands. The fee is spent even if the player declines the land. A player can review saved reports and order surveys in Properties. Opening picks, auctions, suspended drilling sites and outstanding mandatory payments are excluded.

A paid survey requires your own property or a vacant, non-retired property with at least four open sites and enough cash for the configured price. Each company may receive one survey per property, including free discoveries. For **H** hidden strikes among **N** eligible sites, the probability of a stronger signal is **(H + 1) / (N + 2)**. Even extreme fields can return either signal. Each private report stores the property, qualitative reading and, for new readings, the price or discovery time. Surveys create no strike, reveal no individual result and never enter public history as a reading.

## Verification

Run `pnpm exec vitest run packages/engine` from the repository root. Tests cover each supported roster size, a scripted human with eleven computers, save and reload, cash reconciliation, multi-lot bidding, late actions, tied scores, insolvency, overlapping modifiers and private surveys. Headless balance runs use the same transitions and omit intermediate presentation frames.

## Experimental portfolio acquisitions

A portfolio covers all properties of one company, including their wells and outgoing pipelines. The seller keeps its identity, obligations and other cash. The bank is not a party. A company with no land stays in play and can face the normal no-site fine. The usual drill commitment and emergency sale rules apply.

The server takes the plot list from the seller and shares the offer only with the two parties. A counter changes the single total price in $500 increments. The responder must explicitly accept the portfolio. A single-plot acceptance is invalid. Settlement checks ownership and funds again, records one pair of postings with no individual plot number and transfers every property together. Pipeline rights follow their source plots. A line under common ownership goes idle until the endpoints have different owners again. The board replay records every transferred plot.

Computers estimate printed land, productive wells, outgoing lines and net royalty changes from their own projected view. They preserve a cash reserve when buying and account for the no-site fee when selling.

## Computer offers

Enable **Computer offers** under **Gameplay** on an Expanded, Oil Tycoon or Sandbox table with computers. It defaults to off. Classic and earlier saves retain their existing trade responses. Computers initiate only with connected, solvent human opponents. By default a player can receive one approach per round. The host can increase **Limit per player** to once every two, three or four rounds. Every computer shares this limit for each recipient. The same opponent must wait at least three rounds between openings. For example, with an interval of two, a player approached in round 4 can hear from a different opponent in round 6 or the original one in round 7. An interval of four pushes both to round 8. Declined and expired proposals also count. Each computer can open only one negotiation per turn. **Skip computers** suppresses new approaches while it runs.

- **Buy drilling land.** After drilling and investment decisions, a computer low on sites can offer to buy a plot with three or more usable sites from an opponent with at least two plots. Aggressive companies start looking with four or fewer sites, conservative companies wait until they run out, and other companies start at two. The offer is capped at the computer’s valuation and available budget. Check which pipelines would change hands before selling.
- **Sell to pay a bill.** A computer in debt can try to sell one plot before bankruptcy. It first considers cheaper holdings. The asking price is about 85% of printed land plus the scoring value of producing wells and outgoing lines, raised to cover the shortfall including outstanding pipeline bills. It skips offers above the asset value. Counters must cover the shortfall and about 70% of asset value. Prices use $500 steps. Private balances are unknown to the seller. If the deal fails and cash is still short, bankruptcy proceeds.
- **Negotiate a pipeline discount.** With Pipeline agreements enabled, Medium and Hard computers may offer two bills’ worth of savings upfront for a lower rate. For three producing wells the $500 discount saves $1,500 per bill, so the offer is $3,000. Only active routes without a contract qualify. The ordinary ownership and line-count rules still apply.

One timer covers the whole exchange. **Seconds to negotiate** defaults to 45 and accepts whole seconds from 15 to 120. A counter commits the sender if accepted. The computer can accept, decline or return a final price. A final offer can only be accepted or declined by the recipient. A table pause freezes the clock. Opening help, switching tabs, disconnecting or reloading does not renew it. Expiry cancels the offer with no payment, transfer or inactivity fine. The computer resumes its own turn. Player-initiated offers retain their existing timing.

**Settings → Receive computer offers** changes only your seat for the current game. Switch it off to stop new approaches. An open offer still needs a reply or will expire. You can still initiate trades and receive offers from people. Turning it back on preserves existing waiting periods.

During a counteroffer you can compare the original amount, your counter and any final amount. Open **History → Computer offers** to see up to eight closed computer negotiations, newest first. A withdrawal cancels your outstanding counter. Declining rejects someone else's price. Only an agreement transfers funds. Other players can see settled transactions in the regular log. They cannot see unsuccessful prices or your private history.

## Pipeline statements and auction bids

At turn start the destination owner sees a single statement of all positive pipeline bills, grouped by ordered pair of plots. Each row shows the recipient, route, number of lines, rate per well, producing wells and amount. Payments are automatic in route order. The first bill that exceeds cash stops settlement. Review paid, due and pending amounts before selling land. Paying the overdue bill resumes settlement. A sale cannot change bills already due this turn. Press Continue once on the settled statement. Optional bank interest remains a separate earlier payment.

During a bankruptcy auction, compare current pipeline receipts and payments with the smaller green totals if you win. A positive change under **To pay** increases expenses. These are gross amounts at today's production. Receipts arrive on other companies’ turns and cannot fund your bid in advance. Acquiring both ends of a line idles it, and a change of owner ends any negotiated discount on that route.

## Pipeline agreements and regional refineries

These independent Oil Tycoon and Sandbox options start off. Hosts can enable either or both. The following prices and effects are experimental. The original deck, pipeline eligibility, site costs and victory valuation remain unchanged.

### Negotiate an existing route

During an ordinary business phase, either endpoint owner can open **Pipelines** and expand an active route. The destination owner pays the source owner a one-time fee in $500 steps. They can counter, decline or withdraw privately. Acceptance transfers the fee immediately. Future bills use a $500 lower rate per producing destination well, regardless of the number of parallel lines. Already issued bills stay fixed.

For example, two wells on a single line normally cost $2,000 per bill. A $3,000 agreement cuts the bill to $1,000. It takes three unchanged bills to recover the fee. Changes in well production affect the savings. Adding or removing a line, transferring either endpoint or bankruptcy of either party ends the discount without a refund. A contract has no separate resale or scoring value.

### Build a regional refinery

Spend $15,000 from **Pipelines** to build on a plot you own with a direct pipeline link in its region. Each consecutive set of 18 plots forms a region, with a possible partial final region. The refinery serves its hub and immediate same-region neighbours in either direction. Even an idle physical line qualifies. The refinery becomes dormant without a qualifying link.

On a production royalty card, each served producing well owned by the drawing company earns an extra $500 from the finite bank after market adjustments. This includes competitors on their own draws. Overlapping coverage counts once. Fire, capped wells, depletion and event draws earn no refining bonus. The refinery follows its land through trades and auctions and disappears on permanent closure. It has no separate scoring value. The extra production payment never increases pipeline invoices.

Late in a game, compare connected plots by **newly covered producing wells you own**. Two wells add $1,000 per production royalty draw and need 15 of your draws to recover $15,000. Ten add $5,000 and need three. A fourth would put you $5,000 ahead if production holds and the bank can pay. Parallel pipes to the same neighbour add no coverage. The preview excludes the cost of any extra lines, shows competitors’ benefits separately and assumes unchanged output. Consider how many royalty draws you might still get before the game ends.

## Teams and private round planning

Seat order assigns companies cyclically. At a twelve-company table with three per team, seats 1, 5 and 9 form Team 1. The opening draw changes play order but leaves membership intact. Companies retain individual property rights, pipeline invoices, cash, debts, auction rights and bankruptcy. A team wins when all opponents are insolvent. Otherwise, apply the selected end condition to solvent members' combined worth or combined production. Bank exhaustion uses combined worth. Final reports include aggregate scores, with the same place for all teammates including eliminated members. Equal scores across teams count as ties.

When enabled, a solvent active company can voluntarily send one positive multiple of $500 per regular turn to another solvent team member. The server rejects overdraws and transfers during debt collection, auctions, pending offers and reveals. A matching debit and credit conserve the supply. Everyone sees the transfer amount. The private cash setting still hides balances from teammates. When balances are public and transfers enabled, a bot may help the solvent teammate with the largest visible shortfall against pipeline bills plus a $6,000 drill reserve. It rounds the gap up to $500, caps aid at $6,000 and retains at least two maximum drill costs plus its own pipeline bills. Private balances disable automatic gifts. Human gifts remain voluntary. Bots pass if a teammate leads the auction and avoid building new pipelines to teammate plots. Existing lines still bill normally.

After the initial land purchases and before each subsequent regular round, a configured shared deadline allows everyone to prepare concurrently. The first player's pipeline obligations wait for the deadline. Pause freezes the deadline and SQLite preserves it across restarts. No individual turn clock runs during planning. The timed match clock continues unless paused. Pass & Play skips the shared window.

Plans are device-local suggestions. A reload loses the queue. No reservations or automatic transactions occur. Players confirm actions during ordinary turns, with the first legal action in turn order taking priority. The server validates each request against current ownership, funds and card permissions, then settles it normally. Simultaneous execution and automatic conflict settlement remain outside this release.

## Finance and recovery · experimental

Enable **Loans, gifts and bankruptcy recovery** under Gameplay on a non-Classic table. The optional `finance` field defaults to off in older saves. These are review defaults for the owner, defined in `packages/config/src/rules.ts`.

- Use **Bank** to borrow in $500 steps, up to available bank cash. Your next turn opens with interest on total outstanding bank principal. The first $10,000 tier costs 10% per turn. Each further $10,000 tier adds one percentage point to the whole balance up to 25%. A $15,000 balance therefore costs $1,650. Interest rounds to dollars like market awards. Repay principal separately in $500 steps. Loans decrease borrower net worth and create equal player receivables where applicable. Drawing down the entire reserve can trigger the normal bank ending.
- A gift moves cash immediately. A player loan is interest-free and requires acceptance by the recipient. Until acceptance the offer can be withdrawn and reserves no funds. The server rechecks cash at acceptance. Players can also send emergency help off-turn to someone with a bill or in recovery. Computer strategies do not initiate or accept credit. Bankruptcy clears the failed company's outstanding loans and offers on both sides.
- Bankrupt companies return excess cash or receive a bank top-up to $15,000. If the bank cannot cover this, the unpaid portion is recorded and bank insolvency ends play. This exception protects the finite supply. Last solvent company or team still wins immediately.
- While play continues, wait for the lots to settle. From **Bank**, a spectator can buy back in on vacant land, accept help or request a bank loan. One server d20 per round succeeds on 11–20. A successful bailout or loan immediately restores company status. The next regular turn comes in the following round. A shared device can act only for its current seat, so independent off-turn controls and spectator rolls require separate controllers.

## Drilling settlement

A committed strike saves its actual cost and settlement deadline with the reveal. At animation completion the server posts the debit or opens the outstanding bill. Early Continue after a skipped reveal and a turn forfeit also settle the same bill once. The timer cannot acknowledge a human result. An older save with a revealed drill and no pending deadline has already been charged.
