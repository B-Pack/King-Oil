# Deployment boundary

Milestone 2 runs locally. Nothing automatically publishes Pages, pushes images, connects to a VPS or deploys a container. The infrastructure directory contains review templates. The owner's later access brief replaces the initial Caddy proposal with the existing host-managed Cloudflare Tunnel. Before any future release, obtain explicit deployment authorization and read the separate handoff report. Flag discrepancies and follow that report. It was not supplied for this local milestone.

## Contract for a future build

- Static site at `https://oil.packfam.ca`. Build with `VITE_SERVER_URL=https://oil-api.packfam.ca`, `VITE_SOCKET_PATH=/socket.io/` and `VITE_BASE=/`. For a repository subpath use its matching Vite base. Only the contents of `apps/web/dist` are frontend files. Vite variables are public.
- Backend image `ghcr.io/b-pack/king-oil-server`. Use an approved immutable version tag. Verify the manifest has both linux/arm64 and linux/amd64, then smoke-test the exact image. The review templates do not constitute a published or verified image. Build context is the repository root, using `infrastructure/Dockerfile`. The runtime runs as node and requires write permission in the existing data directory.
- `infrastructure/compose.yaml` represents the agreed service, external network, origin list, health check and SQLite volume. Validate the template offline with `KING_OIL_VERSION=0.0.0-review docker compose --env-file infrastructure/.env.example -f infrastructure/compose.yaml config --quiet`. Keep real environment files on the host. Never commit credentials or use a floating image tag.
- The app listens on port 3000 inside the container. The sole host bind is loopback port 3000. The existing tunnel owns HTTPS and public routing. No second listener, Caddy, DNS, OCI, host firewall or tunnel changes. No other host services are in scope.

## Release gates for the owner

Confirm the approved handoff and existing service files. Check for the temporary service occupying the port. Preserve its files and follow the handoff's replacement sequence only during an authorized cutover. Confirm a verified SQLite online backup and the previous known-good version before changing anything. The host backup policy is 14 days. See [server recovery](SERVER.md) for local backup and restore rehearsal.

After an authorized cutover, verify HTTP 200 on the public API health endpoint, a WebSocket handshake and polling fallback from the allowed browser origin, phone recovery and a saved game. If verification fails, use the handoff's rollback procedure with the prior version and compatible database. Escalate tunnel and DNS issues to the owner. No credentials or access instructions belong in this repository.
