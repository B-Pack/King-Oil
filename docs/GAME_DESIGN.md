# Game rules and design decisions

## Setup and confirmations

Two to four companies play in seat order. At a hosted table, each human must be connected and ready. Computers are ready on entry. The TV host and first remaining human may start. Only the host can change the lobby, pause or resume a shared game. The server chooses a uniformly random seat once. All screens animate a wheel towards that seat using the same timestamp. This replaces the fixed initial buyer from Milestone 1.

Buy clockwise from the winner. The first regular turn goes to the highest uniquely priced purchase. If no price is unique, draw among the highest tied players. Turns continue clockwise around solvent seats.

Each gameplay reveal is committed with a pending acknowledgement. An active human must press Continue on their own device. This includes the initial draw, property purchases, cards, each drill, fire and line loss, charges, sales and auction results. During the result of a sale the active turn owner confirms. After an auction the winning bidder confirms, or the next solvent player confirms an unbid retirement. Leaving the table, fast playback, reduced motion, local skip and elapsed time cannot release a result. A paused table cannot accept Continue. Cosmetic camera moves and the introductory disc spin do not change the turn.

## Solo play and computer opponents

One human can start a private solo game against one to three computers without a second screen. The default opponent is Medium. A hosted table can mix people and computers up to four seats, with at least one human. Computers take the first available colour in white, yellow, blue, red order and an unused name. A host can change difficulty or remove a seat in the lobby. The normal allocation and refund rules apply. The spinner, starting property rule, Wildcat deck, drilling costs, auction deadlines and victory conditions are identical for all players.

| Level | Choices from the same visible position |
|---|---|
| Easy | Random legal plots, drill counts and sites. Conservative bids, capped at half the computer's valuation. |
| Medium | Prefers larger plots, concentrates wells, normally commits one or two drills, and targets productive neighbours with pipelines. |
| Hard | Budgets for upcoming pipeline charges, considers royalty income and how a sale would change routes, and weighs well support thresholds and nearby competitors. |

A computer can accept or decline a player's offer. Medium and Hard can counter near their valuations. Computers do not initiate trade negotiations. A computer unable to pay a mandatory bill declares bankruptcy. A person in debt can still negotiate an emergency sale with a computer. Computers bid in $500 increments or pass, never bid against themselves, and acknowledge only their own awards.

The solo player or shared host can change the computer pace at any time during play. The computer waits 3.5 seconds on its opening draw. It allows 5.8 seconds for a normal drill or 2.3 seconds with Fast bots enabled. Human Continue, the separate local drill preference and the auction clock remain independent. Pause freezes the auction clock. Disconnecting alone stops computer decisions when the room empties but leaves an unpaused auction deadline in effect.

## Money and Wildcat

- The bank opens with $692,000 and allocates $80,000 per seat. Before land sales it holds $532,000, $452,000 or $372,000. Cash uses whole dollars. Transfers debit and credit equal amounts. Opening inventory and starting hands are tested against each denomination in the brief. The bank tracks dollars without making physical change.
- Settle all gross pipeline charges before drawing. Draw without replacement from 25 royalty cards, five depletion cards and two fires. Shuffle the inventory again only after exhaustion. The exact combinations in the supplied brief are tested. The full physical inventory needs independent confirmation.
- Royalties pay per producing well across all owned land. Depletion pays $500 once, even with no wells. Fire replaces normal actions. Both fire cards use the photographed thresholds. Lose zero wells at zero, one at 1–5, two at 6–10 and three at 11 or more. Choose specific wells, permanently cap them, then choose any unsupported lines to remove per origin plot.
- Declare one through the lesser of the card maximum and available sites. A declaration binds the whole turn. Select sites individually across properties. When no sites remain on a normal turn, pay $10,000 instead of drilling. Buy up to one vacant property only when the card permits. End the turn explicitly.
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

Bankruptcy returns remaining cash to the bank without an additional creditor payment. With a single solvent player the game ends immediately. Otherwise auction each property separately in acquisition order. Solvent players may bid the exact next $500 increment or pass for that lot. No automatic opening bid. The leader cannot raise or pass. Each lot begins with a 30-second deadline and gains five seconds on a bid during its final five seconds. All remaining challengers passing closes a lot early. The clock pauses with the host. Only the winner pays. Retire an unbid parcel permanently and remove its pieces and related connections. The next opening bid resets to $500.

When the bank runs out, credit only actual available cash. Add the remaining entitlement to the score separately. Compare solvent companies on cash, unpaid award, printed land value, $4,000 per producing well and $25,000 per retained outgoing line. Exact final ties share victory. A cash-poor last solvent company wins regardless of value. The postgame report tracks action order within turns and stops each eliminated company's line at exit. Net worth includes cash, assets and any unpaid bank award. The drilling chart counts attempts through the selected action for the original driller. A fire, sale or retirement cannot erase a recorded attempt.

## Physical uncertainties

The rim, insert, farm artwork and pieces are procedural interpretations of the supplied photos. Physical calliper measurements are unavailable. The model follows the upright plunger's band order. It uses the unchanged supplied proposal-1 disc simulation, never a guarantee of a strike. See the [measured survey and distribution](CALIBRATION.md). To calibrate from a physical copy, hold two discs fixed, move one index at a time, record actual exposures at known sites and mark masked readings unknown. Validate each replacement against separate settings and preserve the previous version for old saves.
