# Extended fields

## Twelve companies

New games with exactly 12 occupied seats use a randomized field surrounded by green ridges. A manual 18-property selection keeps the original map. Smaller tables and older saves keep their existing layouts. At standard density the board has 54 properties and 507 sockets.

The server assigns a public terrain number at start. Clients, bots and replays reconstruct the same parcels from that number and property count. Virtual neighbours trim the perimeter. The generator clips each parcel to its nearest centre, reserves room for markers and sockets, and discards borders shorter than 60 drawing units for pipeline placement. It checks for a connected graph with at least two neighbours per parcel and falls back to evenly spaced centres after eight failed attempts. This is an artistic expansion of the supplied board. Hole identity and underground disc positions remain independent of the terrain.

## Shared geometry

A room or replay carries a public property count. `boardFor` reconstructs the same immutable map for clients and server. Missing and 18-plot sizes return the original measured objects. Other sizes from 7 to 81 are new connected fields. Each complete 18-plot region repeats the surveyed property inventory and ring/slot pairs exactly once. A partial region uses the first templates in order. A plot's original sockets are sorted into three nearby rows. Their IDs are local to this layout. Exact photographed distances, the circular rim and the original centre housing belong to the Classic map.

Adjacent parcels share their complete edge endpoints. Each has three candidate bars across the border with tips inside both parcels. The renderer reuses the game geometry for map picks, drill previews, replay and pipe highlights. The expanded insert is triangulated around the sites. Repeated pieces are instanced. Property markers use numbers alongside colours.

Use the owner filter to find land or a specific company. Jump to a numbered property and reset for the entire field. On the 2D map drag to pan, zoom with the controls or keyboard, and tap a property to examine its wells. Use orbit, pan, pinch or wheel zoom, focus and overhead controls in 3D. Board navigation leaves the current decision on the server.

The map tests cover connectivity, containment, site IDs and valid crossings across all sizes. The renderer tests cover extreme navigation, mesh and SVG alignment, replay and filtering. Test high-resolution and older mobile devices separately. Chromium software rendering does not establish a hardware frame rate.
