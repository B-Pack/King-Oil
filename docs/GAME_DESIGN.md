# Game rules and design decisions

The original decisions below apply to Classic. See the [inventory audit](EXPANSION.md), [regional fields](EXPANDED_BOARD.md) and [expanded settlement rules](EXPANDED_ENGINE.md) for v0.6.1. On twelve-seat fields, generated green ridges and irregular boundaries approximate the original visual style. The public terrain number is retained on reload and replay. Common ownership still suspends royalties until separation. Partial photographs cannot verify both fire cards independently. The digital geological templates approximate the supplied mechanics.

## Financial reports and pipeline tools · v0.9.9

### Reading the accounts

Cash includes transfers. Profit counts operating receipts less spending, including land, construction, interest, drilling and fines. Starting funds, principal, gifts and bankruptcy transfers are excluded. The recent window covers the current table turn and up to four preceding turns. Net worth uses the scoring values including unpaid bank awards. ROI divides profit by expenses. The display shows a dash when there are no expenses.

Each plot report covers your own payments across ownership periods. Buying land and installing a line count as costs when paid. Sale proceeds count as income. Survey costs stay with the company. If one portfolio price covers multiple plots or an old save lacks production detail, known amounts are marked partial and plot rankings and ROI are withheld. The company ledger still works.

### Planning and risk

Construction runs from the line owner's plot to the paying plot. Money moves in the opposite direction. The original payment calculation uses the billed wells and the combined per-well rate for all parallel lines. A second line can replace a discounted rate. For example, moving from $1,000 to $3,000 per well on four wells adds $8,000 per payment. The $25,000 cost takes four such payments to recover. Only the current production estimate counts for projected totals. The slider explores hypothetical additional wells. Refinery effects are separate and depend on eligible neighbouring plots.

Auction projections use the next bid, or your standing bid if you lead. Cash after bills subtracts one full set of projected pipeline charges with no credit for future receipts. A common owner makes a line idle until ownership separates. This preserves existing rules. Production history covers all prior owners and cannot predict the next strike.

Contextual hints compare cash to gross pipeline bills and bank interest. **Low reserves** means less than a dry-hole cushion. **At risk** means bills would leave less than that cushion. **Critical** flags a projected shortfall or an unaffordable required fine. **Bankruptcy imminent** signals an outstanding debt that exceeds cash. Raising money can still prevent bankruptcy. Muting hints never suppresses a mandatory decision.

### Company awards

| Award | Measure |
|---|---|
| Oil Baron | Producing wells at close |
| Cash King | Cash at close |
| Pipeline Tycoon | Gross pipeline payments received |
| Smart Investor | Best complete individual plot ROI with recorded expenses |
| Dust Collector | Dry holes drilled, credited to the driller |
| Unlucky Operator | Producing wells lost to fire, credited to the owner at the time |
| Comeback King | Closing cash above the company's lowest recorded cash balance |
| Land Mogul | Plot acquisitions, including trades and auctions |

Ties share the award. Empty categories are omitted. The standings and victory condition are unchanged.

## Scattered sites · v0.9.1

[Odd-shaped fields](EXPANDED_BOARD.md#scattered-wells-in-v091) use irregular spacing to make drilling sites easier to distinguish. Only display coordinates and touch targets change. Each site's price contribution, owner, geology and drilling eligibility stay the same. The music briefly softens during important cues so bids and discoveries remain audible.

## Board and audio · v0.9.0

[Expanded well spacing](EXPANDED_BOARD.md#well-spacing-in-v090) makes adjacent sites easier to distinguish. All gameplay distances and rewards still use the existing rules. A quiet [Western soundtrack](ARCHITECTURE.md#background-music) plays at the table. Companion phones and secondary displays start with music off to avoid overlapping copies. Each device can choose its own mix.

## Computer investments · v0.7.4

Computer players use the same published settings, visible investments and board information as a person in that seat. The strategy does not inspect deck order or hidden wells. It estimates the frequency and average payout of production cards from the configured inventory, excluding events that allow a redraw. Temporary market moves and future drilling are uncertain and are excluded from this estimate.

- A refinery adds $500 per newly covered producing well on a production card. A hub serving ten previously uncovered company wells earns an estimated $3,906 per regular turn with the Classic inventory of 25 production cards in 32. Four such turns can recover $15,000 in expectation. Two remaining rounds are too few. Overlaps pay nothing extra. Allied wells benefit the team. Newly covered rival wells reduce the appeal of construction.
- Computers compare that estimate with the extra income from each legal pipeline. A new parallel line can end a discount. Existing receipts are subtracted from the resulting rate. A pipeline retains its purchase value for scoring, so most styles accept a partial recovery in cash. Conservative players require projected receipts to cover the price.
- Construction looks ahead at most five turns for Conservative, eight for Classic, nine for Strategic and ten for Aggressive. The estimate shortens as the bank runs down or a configured final round approaches. It does not predict how quickly people will play a timed match. These are strategy choices, not new financial rules.
- The spending limit protects gross pipeline bills, bank interest where applicable and a drilling reserve. Construction also protects two additional maximum drill costs for Hard and the fine on an exhausted field. Even Easy chooses a random drill count within the funded range, subject to the required minimum. Debt can still arise from mandatory costs or changes on other turns.
- Portfolio valuations count each field’s projected production and the entire portfolio’s net change in pipeline cash flow. When computer offers are enabled, Medium and Hard prefer emergency sales that preserve production and the last available drilling sites while covering the unpaid statement.

## Reviewing the field · v0.7.3

History counts distinct plots touched by drilling, land purchases, accepted trades, auctions, closures, capping, line changes, refineries and accepted rate agreements. Payments may link to a route but do not count as new construction. The gold dashed outline and accompanying text distinguish review from the solid current selection. Reviewing is local and cannot confirm a move. A player can return directly to the active decision from the banner. The final ten seconds of a running turn and the last minute of inactivity have separate active-player alerts. Auctions retain their own clock.

## Setup and confirmations

Two to four companies play in seat order. At a hosted table, each human must be connected and ready. Computers are ready on entry. The TV host and first remaining human may start. The host manages the lobby. Only the host can pause or resume a shared game unless the inactivity rule is enabled. The server chooses a uniformly random seat once. All screens animate a wheel towards that seat using the same timestamp. This replaces the fixed initial buyer from Milestone 1.

Buy clockwise from the winner. The first regular turn goes to the highest uniquely priced purchase. If no price is unique, draw among the highest tied players. Turns continue clockwise around solvent seats.

Each gameplay reveal is committed with a pending acknowledgement. An active human must press Continue on their own device. This includes the initial draw, property purchases, cards, each drill, fire and line loss, charges, sales and auction results. During the result of a sale the active turn owner confirms. After an auction the winning bidder confirms, or the next solvent player confirms an unbid retirement. Fast playback, reduced motion, local skip and disconnecting cannot release a result. The separate opt-in inactivity rule can forfeit a turn. A paused table cannot accept Continue. Cosmetic camera moves and the introductory disc spin do not change the turn.

## Solo play and computer opponents

One human can start a private solo game against one to three computers without a second screen. The default opponent is Medium. A hosted table can mix people and computers up to four seats, with at least one human. Computers take the first available colour in white, yellow, blue, red order and an unused name. A host can change difficulty or remove a seat in the lobby. The normal allocation and refund rules apply. The spinner, starting property rule, Wildcat deck, drilling costs, auction deadlines and victory conditions are identical for all players.

| Level | Choices from the same visible position |
|---|---|
| Easy | Random legal plots, drill counts and sites. Conservative bids, capped at half the computer's valuation. |
| Medium | Prefers larger plots, concentrates wells, normally commits one or two drills, and targets productive neighbours with pipelines. |
| Hard | Budgets for upcoming pipeline charges, considers royalty income and how a sale would change routes, and weighs well support thresholds and nearby competitors. |

A computer can accept or decline a player's offer. Medium and Hard can counter near their valuations. By default, computers respond to player offers and declare bankruptcy if they cannot pay a mandatory bill. The optional [computer offers](EXPANDED_ENGINE.md#computer-offers) setting lets a computer open negotiations, including a possible emergency sale before bankruptcy. A person in debt can still negotiate an emergency sale with a computer. Computers bid in $500 increments or pass, never bid against themselves, and acknowledge only their own awards.

The solo player or shared host can change the computer pace at any time during play. Normal gives each computer decision and result at least three seconds, including bids and trades. The computer waits 3.5 seconds on its opening draw. It allows 5.8 seconds for a normal drill or 2.3 seconds with Fast bots enabled. Human Continue, the separate local drill preference and the auction clock remain independent. Pause freezes the auction clock. Disconnecting alone stops computer decisions when the room empties but leaves an unpaused auction deadline in effect.

**Skip computers** speeds up the whole table until human play, a pending offer, an auction or game end. It never submits a human decision. History retains the current turn plus one turn per seated company, with a minimum of five previous turns. By default it shows what happened after your previous regular turn, including bills posted at the start of this turn. Participating in an auction or trade on someone else's turn does not reset the recap. My cash totals only settled transfers involving your seat. Board counts include every company. A land deal is one paid purchase, auction win or trade, even for a portfolio. An unpaid bill is still outstanding and does not count as a transfer. The trade policy prices land using remaining sites, production, cash reserves, existing and potential pipeline income, nearby competitors and how much the bank can still pay. A computer may decline a bad deal outright.

## Drilling odds

The host or solo player sets the board before the opening draw, independently of computer skill. Hard (Original) uses the supplied simulation unchanged. Medium and Easy add four and eight evenly distributed stops per bottom ring respectively. They turn some dry results into deep oil at the same $6,000 cost. Shallow and medium results stay the same. Existing saves default to Hard.

The initial oil chances across the 169 playable sites are 45.5% on Hard, 51.7% on Medium and 57.7% on Easy. For each update, consider the 1,728 possible disc settings compatible with the publicly revealed oil and dry results. Average over every remaining open site across all compatible settings. Retired plots and drilled sites cannot be picked again. Fire leaves the original discovery in the evidence. The display gives a board-wide estimate rounded to one decimal place. An individual site may have different odds.

## Inactivity

The limit defaults to off. It activates only at a shared table that starts with two or more humans. Any player can pause or resume in that mode. Pause freezes both clocks. A human gets five minutes from the start of their decision or most recent accepted game action. Browsing, previews and reconnects do not reset the clock.

If time runs out, the server cancels open negotiations, settles mandatory bills and charges $10,000, then advances. Insufficient funds cause bankruptcy. An opening purchase can be missed. The player keeps already committed results. No optional purchase or drilling is performed. Pending fire losses use site order and remove the newest unsupported lines. Between-lot confirmation and a depleted bank can advance without a turn penalty. Bidding has its own clock.

## Money and Wildcat

- The bank opens with $692,000 and allocates $80,000 per seat. Before land sales it holds $532,000, $452,000 or $372,000. Cash uses whole dollars. Transfers debit and credit equal amounts. Opening inventory and starting hands are tested against each denomination in the brief. The bank tracks dollars without making physical change.
- Settle all gross pipeline charges before drawing. Draw without replacement from 25 royalty cards, five depletion cards and two fires. Shuffle the inventory again only after exhaustion. The exact combinations in the supplied brief are tested. The full physical inventory needs independent confirmation.
- Royalties pay per producing well across all owned land. Depletion pays $500 once, even with no wells. Fire replaces normal actions. Both fire cards use the photographed thresholds. Lose zero wells at zero, one at 1–5, two at 6–10 and three at 11 or more. Choose specific wells, permanently cap them, then choose any unsupported lines to remove per origin plot.
- Declare one through the lesser of the card maximum and available sites. A declaration binds the whole turn. Select sites individually across properties. When no sites remain on a normal turn, the player sees the minimum-drill warning, selects **Pay fine** and confirms the $10,000 result. A shortfall goes to debt settlement. Buy up to one vacant property only when the card permits. End the turn explicitly.
- Confirmed drills commit the outcome and the actual bill. A low balance is allowed. If the bill cannot be paid, the site is still used and the full invoice remains due. The player can raise cash by legal sales, then pay in full, or declare bankruptcy if still unable. A regular sale cannot break a drill commitment. An emergency sale can reduce the outstanding count to the remaining physical sites as a last resort. This exception is provisional.

| Result | Exposed bands from top | Cost | Piece |
|---|---|---:|---|
| Shallow | Blue, red, yellow | $2,000 | Derrick |
| Medium | Blue, red | $4,000 | Derrick |
| Deep | Blue | $6,000 | Derrick |
| Dry | None | $6,000 | Ribbed cap |

## Land, pipes and sales

The shared map uses all 169 photographed centres and 18 printed prices. A field shed marks an undrilled holding. Wells, caps and pipeline rights follow land ownership. A cap never becomes an open site. The original driller remains recorded separately.

Buy a $25,000 pipeline on your turn before the card, during declaration or drilling, right after an acknowledged discovery or before ending. Complete mandatory choices and invoices first. Four, five or six producing wells on the same property support one, two or three outgoing lines respectively. Only a shared edge into another owner's plot qualifies. Reverse routing is blocked. One, two or three parallel bars on the same ordered pair pay $1,000, $3,000 or $5,000 per destination well respectively. Separate starting properties never combine rates.

Gross invoices are fixed when the debtor enters a turn. No future receipts offset them. When a sale puts both endpoints under common ownership the retained line idles at $0. New ownership immediately changes future invoices. A bill already incurred stays due. Separating owners reactivates the line. Idle lines score. These two assumptions should be checked against a physical game.

The active player can privately offer to buy or sell one property for a positive multiple of $500. The other party may counter or accept. Either may withdraw. Public events disclose only closed sales. During insolvency the debtor can only sell. No loan, mortgage, purchase on credit or automatic confiscation is permitted.

## Bankruptcy, auctions and victory

Bankruptcy returns remaining cash to the bank without an additional creditor payment. With a single solvent player the game ends immediately. Otherwise auction each property separately in acquisition order. Solvent players may bid the exact next $500 increment or pass for that lot. No automatic opening bid. The leader cannot raise or pass. Each eligible human gets an exclusive 15 seconds, clockwise from the failed company. Computers follow the human bidders. The cycle repeats, skipping the leader. Passing or timing out removes the bidder for that plot. Once no challenger remains the lot closes. Pause freezes the clock. A saved auction using the earlier shared clock finishes that lot under its existing deadline. Only the winner pays. Retire an unbid parcel permanently and remove its pieces and related connections. The next opening bid resets to $500.

When the bank runs out, credit only actual available cash. Add the remaining entitlement to the score separately. Compare solvent companies on cash, unpaid award, printed land value, $4,000 per producing well and $25,000 per retained outgoing line. Exact ties share a place, including first. Bankrupt companies follow solvent companies in reverse elimination order. A cash-poor last solvent company wins regardless of value. The postgame report tracks action order within turns and stops each eliminated company's line at exit. Net worth includes cash, assets and any unpaid bank award. The drilling chart counts attempts through the selected action for the original driller. A fire, sale or retirement cannot erase a recorded attempt.

## Physical uncertainties

The rim, insert, farm artwork and pieces are procedural interpretations of the supplied photos. Physical calliper measurements are unavailable. The model follows the upright plunger's band order. It uses the unchanged supplied proposal-1 disc simulation, never a guarantee of a strike. See the [measured survey and distribution](CALIBRATION.md). To calibrate from a physical copy, hold two discs fixed, move one index at a time, record actual exposures at known sites and mark masked readings unknown. Validate each replacement against separate settings and preserve the previous version for old saves.

## Shared tables and game review

Pass & play assumes people who trust each other with the same device. The handoff prevents accidental disclosure. A player can accept the next seat without a PIN. Names and colours are unique. The first draw, purchases, drilling and the end of each result use the ordinary rules. Offers and counteroffers go to the other party. An auction pauses between bidders and gives the recipient the full 15 seconds once they accept the device. The optional multiplayer inactivity penalty is disabled for this mode.

A computer’s difficulty controls planning. Its optional personality adjusts how it spends money and chooses plots. Classic is the default for old saves. Conservative limits drilling to one attempt and discounts bids. Aggressive increases the bid budget and drilling pace. Strategic values nearby pipeline targets and profitable connections. All use the same public geology and their own projected seat information.

Replay follows recorded events on a read-only map. Statistics credit the original driller for every discovery, including wells later sold or capped. Lifetime income includes card proceeds, pipeline payments and sale receipts. Starting funds and asset values do not count. The stats screen displays how many completed games have detailed tracking.
