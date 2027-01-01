# Extended fields

## Twelve companies

Auto uses a randomized field surrounded by green ridges at exactly 12 occupied seats. Choose Odd-shaped or Rectangular to override the layout for other expanded fields. Exactly 18 properties always uses the measured Classic board, including at four seats with standard density. Older saves keep their parcel boundaries and site identities. At standard density the board has 54 properties and 507 sockets.

Game options shows a sample layout. The server assigns a public terrain number when creating a new table. The lobby previews the actual layout for the current roster with a minimum of two seats. Start locks this field. Clients, bots and replays reconstruct the same parcels from that number and property count. Virtual neighbours trim the perimeter. The generator clips each parcel to its nearest centre, reserves room for markers and sockets, and accepts each shared border for pipelines. The original quality check still looks for two neighbours per parcel and a connected graph using borders of at least 60 drawing units. It falls back to evenly spaced centres after eight failed attempts. This preserves the field selected by a saved terrain number. Shorter borders also support up to three crossings. Spacing contracts to fit the edge and bar lengths shrink as needed to keep both tips inside their respective parcels. Corner contacts alone never qualify. This is an artistic expansion of the supplied board. Hole identity and underground disc positions remain independent of the terrain.

## Scattered wells in v0.9.1

Odd-shaped fields use the whole parcel, including open ground beside and above the price and ownership markers. Each plot samples 208 locations from its bounding box using the public terrain seed. Reject points inside the marker areas or closer than 22 units to an edge. Start with a safe position for each well and make two passes, moving each well to the candidate farthest from its nearest neighbour while maintaining at least 40 units between centres. This bounded search accommodates even the smallest twelve-hole parcels. Number the resulting points roughly north to south and west to east so nearby numbers tend to stay together.

The larger invisible hit areas on the 3D and fallback boards have a radius of 20 drawing units. A focused phone map can use up to 30 units, limited to half the distance to its nearest neighbour, including spent sites. A tap previews a site. The player still confirms before drilling.

Classic and rectangular fields retain their v0.9.0 coordinates. Expanded saves and replays use the current display positions for the same site IDs and underground assignments.

## Well spacing in v0.9.0

On generated fields, short rows use more of the parcel width. Rectangular boards keep well centres at least 38 drawing units apart. Odd-shaped fields start with 40 units between sites and try twelve seeded adjustments per site. Each candidate must leave the label strip clear, stay at least 22 units inside the convex boundary and preserve the 40-unit minimum. The most separated eligible candidate wins.

Only the displayed positions change. A saved strike still refers to the same site ID, plot, geological region, ring and slot. The 18-property map retains the photographed positions.

## Shared geometry

A room or replay carries a public property count. `boardFor` reconstructs the same immutable map for clients and server. Missing and 18-plot sizes return the original measured objects. Other sizes from 7 to 81 are new connected fields. Each complete 18-plot region repeats the surveyed property inventory and ring/slot pairs exactly once. A partial region uses the first templates in order. A plot's original sockets are sorted into three nearby rows. Their IDs are local to this layout. Exact photographed distances, the circular rim and the original centre housing belong to the Classic map.

Adjacent parcels share their complete edge endpoints. Each has three candidate bars across the border with tips inside both parcels. The renderer reuses the game geometry for map picks, drill previews, replay and pipe highlights. The expanded insert is triangulated around the sites. Repeated pieces are instanced. Property markers use numbers alongside colours.

Use the owner filter to find land or a specific company. Jump to a numbered property and reset for the entire field. On the 2D map drag to pan, zoom with the controls or keyboard, and tap a property to examine its wells. Use orbit, pan, pinch or wheel zoom, focus and overhead controls in 3D. Board navigation leaves the current decision on the server.

The map tests cover connectivity, containment, site IDs and valid crossings across all sizes. The renderer tests cover extreme navigation, mesh and SVG alignment, replay and filtering. Test high-resolution and older mobile devices separately. Chromium software rendering does not establish a hardware frame rate.

## Field overview

Open **Overview** above the expanded ownership or land purchase map, or in **Find land** on the 3D board. A TV can inspect every company. A player also gets **My land**. Plot numbers and selectable company names accompany the ownership colours. The next and previous buttons cycle through matching numbers. The number selector works with a keyboard.

List price is the printed amount, independent of any auction bid or negotiated offer. Undrilled counts unused sockets, including any temporarily suspended by a moratorium. Producing excludes dry and fire-capped sites. Pipelines counts physical connections in both directions, including parallel and idle lines. A refinery and a regional drilling suspension are labelled separately.

**View plot** shows the entire plot and restores all owners to the underlying map. **Show whole board** clears the zoom. Closing without jumping leaves the previous view and filter untouched. Looking around never selects a drilling site, sends a preview or places an order. The viewer can keep comparing land during other companies' moves. The panel closes for a new local turn, auction bid or incoming offer. Opening it does not pause the game.

## Recent moves

During live play, open **Recent moves** from the expanded map tools. The map always shows current ownership. Bright plots have matching changes and a gold circle marks your selection. Tap one to read its most recent matching entry. Use the arrows or turn list to go further back. **Latest** jumps to the newest matching move.

- **Since my last turn** starts after your last recorded regular turn and includes changes on the current turn. Bidding or accepting a trade during another player's turn does not start a new turn for this filter. **All recent turns** uses the activity still available on your device. This is also the default on TV and before your first recorded turn.
- Filter by **On my land**, drilling, property deals and closures, pipelines and refineries, or fires. A pipeline touching your current land counts even if another company built it. Other plots affected by the selected move have gold borders. Choose a plot number to inspect either end or another affected plot.
- **View well** centres a recorded drill site that still exists. If that strike is gone, **View plot** takes you to the parcel. **Back to live** clears inspection and shows the full field. Closing the dialog with × leaves the camera where it was.
- Inspection never pauses a timer or changes a purchase, bid or drilling choice. The dialog yields when your turn or auction decision arrives. For payments and other activity, open **History**.

### Catching up during play

While you read a move, each new matching change adds one to the gold counter. Two drills on the same property count twice. A single pipeline connecting two properties counts once. Tap the counter to read the next one in order, including when you are looking at a well or plot outside the panel. Picking a later move catches up through that point. **Latest** goes straight to the newest match. Stepping back through older entries keeps your progress.

**Follow live** automatically shows the newest matching change, including on a watch screen. It only changes the selection in Recent moves. Tap **Following** to stop, or select any move or plot. Changing the period or type starts a fresh review at the latest match. A jump to the board stops following and keeps the filter. **Back to live** ends the review. The count only covers activity still available in this view. Nothing carries over to a new device or another player's turn on a shared device.

With a review button focused, use Left for an older entry, Right for a newer one and Home for the latest. Escape closes the panel. Dropdowns keep their own keyboard controls.

## Display preferences

Zoom in and drag on the property overview or an individual plot. Use the reset button to see all the wells again. Each seat and TV remembers its camera and zoom on this browser for that room and field. Automatic drill and startup close-ups are temporary. Settings offers larger type and larger high-contrast markers. Home settings supply defaults, and changes made during play are local to that seat. Clearing browser storage removes these preferences.
