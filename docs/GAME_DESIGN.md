# Rules and design decisions

## Scope of the local review

- One TV hosts two independent controllers. A player enters a name and picks a colour and symbol. A room code admits a new player while the lobby has space. Ready seats must be online to start. Use separate browser profiles when testing on one machine.
- The bank begins with $692,000. Each seat gets $80,000 on joining. Removing a seat before play returns its cash. After both join, the bank holds $532,000. Each player must buy one vacant property in seat order. One site is worth $1,000 in the printed price.
- The larger purchase drills first. A tie is resolved by a server-side random choice between the two players. This is a provisional rule until the full starting-order rule is verified.
- For the review, players alternate one confirmed drill per turn. There is no deck or artificial guaranteed strike. The practice session ends before a turn where the next player has no remaining sockets or less than $6,000. No winner is declared. In the full game low cash permits a risk, with sale and bankruptcy handled after the actual bill.
- A preview is reversible, costs nothing and expires on the server after 15 seconds. The phone can retain its local choice until confirmation or cancellation. The server rechecks every purchase and drill. A camera move, skip or timeout cannot change a transaction.
- Money uses integer dollars. Each land purchase or drill debits one player and credits the bank in one transaction. The current player's shown bank history is reconstructed from their opening balance, land and committed drills. Full ledger browsing, charts and private trading are future work.
- Cash visibility is chosen in Settings before hosting. Public is the default. Private mode withholds individual balances on the TV and other controllers. The public transaction amounts still permit a player to infer them.

| Outcome | Bands visible from top | Charge | Piece |
|---|---|---:|---|
| Shallow | Blue, red, yellow | $2,000 | Derrick |
| Medium | Blue, red | $4,000 | Derrick |
| Deep | Blue | $6,000 | Derrick |
| Dry | None | $6,000 | Ribbed cap |

## Modelling

Measurements from the overhead photo supply all socket centres, prices, border vertices and the outline of the printed insert. The insert-only photo helps interpret the edge and the central cutout. The second rig view disagrees on band order, so the model follows the upright photo. The shell, title cap, relief, terrain printing, lettering, wood and pieces are procedural interpretations. No source photo is used as a texture. Board dimensions are relative, without physical calliper measurements.

The disc edges rotate cosmetically on lobby entry. The authoritative server samples the unchanged proposal-1 settings at creation. A drill submits a stable site ID. Only after validation does the server resolve the surveyed location and call the supplied drill and costs functions. The ring projection and results are documented in [Calibration](CALIBRATION.md). A physical-copy test should advance one disc at a time, mark readings masked by higher discs as unknown, and use separate settings to validate any new mask.

The default drill duration is five seconds. The visual timeline starts at the committed server timestamp and displays the result at halfway. The rig approaches, seats, depresses and lifts. Local skips, faster playback, reduced motion, manual camera input and slow frames can change what individual viewers see. All clients use the same stored result. Short animation durations and device settings are local accessibility choices.

## Deferred decisions

Milestone 2 implements the remaining rules from King-Oil-Codex-Update.md. Verify the full Wildcat inventory, both fire cards, tie handling, idle pipe scoring and reactivation, and auction timing before claiming parity with a physical copy. Preserve this review save format or write a versioned migration.
