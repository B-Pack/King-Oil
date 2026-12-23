# Local architecture

One Node process owns Socket.IO and a static Vite build on the same origin. SQLite stores rooms and command receipts. Use synchronous serialized mutations and one transaction per accepted durable command. A full, allowlisted snapshot follows commit. Indicators of connectivity and short-lived previews are ephemeral. Secret disc settings stay on the server and are sampled once at room creation.

The pure engine receives outcomes from the adapter after target validation. The web app imports only the protocol and configuration. Site IDs reference the same normalized map on both screens. R3F uses the XZ plane with north towards negative Z. Phone SVG uses north up. Board extent is 0 to 1000 on each axis with centre (500, 500). Stable edges identify future pipeline routes.

A six-character code invites a phone. A different random capability authenticates each seat and the host. Browsers store their own recovery credential locally, outside the URL. Joining or reconnecting returns the current authorized view. A server timestamp on each drill drives all visual effects. Settlement and the turn advance are independent of rendering.

## Components

| Location | Responsibility |
|---|---|
| `packages/config/src/survey.ts` | Measured centres in source-photo space, grouped by property |
| `packages/config/src/map.ts` | Projection, stable IDs, common borders, anchors, containment and prices |
| `packages/protocol` | Public snapshot and Socket.IO event types, with no persistence schema |
| `packages/engine` | Pure copy-on-write transition, eligibility and signed financial postings |
| `apps/server/src/wire.ts` | Strict input schemas and explicit public or private projection |
| `apps/server/src/store.ts` | SQLite transactions, room versioning, credential digests, receipt replay and disc lookups |
| `apps/server/src/server.ts` | Socket binding, validation, presence, ephemeral previews and post-commit fan-out |
| `apps/web/src/session.ts` | Zustand store, credential recovery, estimated server clock and idempotent retry |
| `apps/web/src/board` | Lazy Three.js renderer, off-axis TV camera, relief, perforated insert, rig and pieces |
| `apps/web/src/phone` | Independent touch controller, SVG site selection and private balance display |
| `tools/audit.ts` | Offline full-grid and measured-map audit and local overlay |

## A confirmed drill

1. The authenticated phone sends a preview of a legal site. The server validates eligibility, then broadcasts its ID for up to 15 seconds. The host can independently inspect the board without spending.
2. Confirmation sends a unique ID, the last seen revision and a drill intent with one site ID. The server derives room and actor from the authenticated connection. It rejects client-supplied settings, coordinates, costs and outcomes.
3. The store starts a write transaction, checks for a duplicate ID before checking the revision, and calls the engine. The engine validates plot ownership and availability. The server adapter resolves the outcome using the original disc module and the room's persistent settings.
4. The store records the new revision, snapshot, event and two postings. Rollback leaves all four unchanged on failure. The server clears the preview and sends each connected browser its permitted snapshot.
5. The TV and phones compare the stored timestamp with the estimated server clock. The interface advances independently of animation completion. Reconnecting clients see the latest snapshot and any unexpired reveal.

The local design serializes all writes in one Node process. It assumes a single writer and does not coordinate broadcasts or presence across replicas. A future multi-process deployment needs shared ownership of room sequencing and delivery. The HTTP API, client and storage have no deployment dependency on external services for this milestone.
