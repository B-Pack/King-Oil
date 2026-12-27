# Deployment boundary

After checks pass on main, a changed root package version matching the server creates a server-v tag and explicitly dispatches checks on it. GitHub suppresses push triggers from its workflow token. A conflicting tag stops the job. The verified manifest job leads directly to the reusable deploy workflow. It checks public health and version from the runner, with a second probe from the VPS if needed. Manual deployment remains available.

The owner requested a version bump for the server release workflow. The existing host-managed Cloudflare Tunnel replaces the initial Caddy proposal. Before changing a running service, read the separate infrastructure handoff report and flag any discrepancies. After the server image passes both native checks and the manifest is published, [Deploy server to VPS](../.github/workflows/deploy.yml) runs the host deployment script for the matching version tag. The static site also has a separate publication step.

## Server releases

1. Verify the intended commit and choose a fresh version. A Git tag in the form `server-vX.Y.Z` or `server-vX.Y.Z-rc.N` triggers image publication. Ordinary branches and pull requests run tests with read-only permissions.
2. [GitHub Actions](../.github/workflows/checks.yml) runs the game checks, then builds on native AMD64 and ARM64 Linux runners. Each runner verifies the architecture and runs [the smoke test](../tools/smoke-image.ts) against a disposable loopback container with a read-only root and temporary data. It checks health, origin restrictions, room creation over polling and recovery over WebSocket before pushing the architecture.
3. The final job assembles a versioned manifest from those two builds, checks both platforms and records the digest. The image tag omits the `server-` prefix. Inspect the job summary before cutover. Never replace an existing release tag. Confirm that the host can pull the image with its approved credentials. Keep package visibility unchanged.
4. To repeat the smoke test on a development machine with Docker and the workspace installed, run `docker build -f infrastructure/Dockerfile -t king-oil:candidate .`, then `node --import tsx tools/smoke-image.ts king-oil:candidate`. The test starts and stops only its own disposable container.

## Deployment contract

- Static site at `https://oil.packfam.ca`. Build with `VITE_SERVER_URL=https://oil-api.packfam.ca`, `VITE_SOCKET_PATH=/socket.io/` and `VITE_BASE=/`. For a repository subpath use its matching Vite base. Only the contents of `apps/web/dist` are frontend files. Vite variables are public.
- Backend image `ghcr.io/b-pack/king-oil-server`. Use an approved immutable version tag. Verify the manifest has both linux/arm64 and linux/amd64, then smoke-test the exact image. Build context is the repository root, using `infrastructure/Dockerfile`. The runtime runs as node and requires write permission in the existing data directory.
- `infrastructure/compose.yaml` represents the agreed service, external network, origin list, health check and SQLite volume. Validate the template offline with `KING_OIL_VERSION=0.0.0-review docker compose --env-file infrastructure/.env.example -f infrastructure/compose.yaml config --quiet`. Keep real environment files on the host. Never commit credentials or use a floating image tag.
- The app listens on port 3000 inside the container. The sole host bind is loopback port 3000. The existing tunnel owns HTTPS and public routing. No second listener, Caddy, DNS, OCI, host firewall or tunnel changes. No other host services are in scope.

## Verify v0.5.0

For an authorized deployment, publish all of the production web build, including `sw.js`, `manifest.webmanifest`, `icons/`, `index.html` and `assets/`. Preserve the Pages domain, `.nojekyll` and prior hashed files for open tabs. Avoid long-lived caching of the HTML or service worker. Keep the desktop offline kit out of Pages.

Verify the API version, both image architectures and the site version separately. The new replay tables are created at server startup. Confirm the backup before deploying. Test installation from HTTPS, the offline rulebook after a first visit, a shared-device handoff, and replay access using a completed test game.

## Verify v0.4.1

Check that `server-v0.4.1` points to the reviewed commit and the workflow produced `ghcr.io/b-pack/king-oil-server:v0.4.1`. The version tag triggers publication. A package edit by itself does not. Verify a healthy API and `GET https://oil-api.packfam.ca/version` returning `{"version":"0.4.1"}` to confirm server activation. The Pages HTML carries `<meta name="king-oil-version" content="0.4.1">`. Keep the existing custom domain and HTTPS settings.

The Pages build supports the previous server during the upgrade. On load it checks the response to an anonymous JSON POST to `/account/providers` using the configured API origin. This endpoint supports browser origin checks. Both provider flags may be false. With a missing or unreachable endpoint, the client omits the new logo field when joining or starting solo, hides the watch link and keeps the original account screens. Reload after the API updates to enable the new controls. The deployment retains previous hashed assets for already open tabs. This does not change active rooms or require a change to the server tag.

New tables for watch codes, seat owners, social records and identities are added on startup. No existing history is promoted to a recovery credential. Keep the previous release and a verified backup. [Provider configuration](PROVIDERS.md) is optional. Test account creation, account recovery and each enabled provider against approved test identities before advertising them.

## Upgrade from earlier releases

Run the matching API and web revisions together. Servers from before Milestone 3 lack solo games. Timed decisions and accounts arrived in Milestone 4. An authorized upgrade should start with a verified online database backup. Startup adds account tables and an optional ledger turn column. Preserve the old code and backup for rollback. Do not import development accounts into production.

Guest play continues when the mail service is disabled. For public email registration and recovery, use the [sender setup](ACCOUNTS.md#operator-setup) and verify that the API routes `/account/` with no caching. The Compose template accepts optional server mail variables. Keep credentials out of shared configuration files, CI logs and the browser.

## Release gates for the owner

Confirm the approved handoff and existing service files. Confirm a verified SQLite online backup and the previous known-good version before changing anything. The host backup policy is 14 days. See [server recovery](SERVER.md) for local backup and restore rehearsal.

After an authorized cutover, verify HTTP 200 on the public API health endpoint, a WebSocket handshake and polling fallback from the allowed browser origin, phone recovery and a saved game. If verification fails, use the handoff's rollback procedure with the prior version and compatible database. Escalate tunnel and DNS issues to the owner. No credentials or access instructions belong in this repository.
