# Same-origin deployment · v0.8.3

One container serves the game page, assets, accounts, health, version and Socket.IO at **https://oil.packfam.ca**. The existing host tunnel terminates TLS and connects to `http://127.0.0.1:3000`. Hash routes stay in the browser. The release needs no Pages publish, build-time server address, new public ports or second web server. Keep the `gh-pages` branch for rollback.

**Before merging v0.8.3**, complete the one-time preparation below. A main version bump already triggers automated tagging after tests. The owner controls release by merging. Do not push a second tag.

## One-time preparation before merge

1. Keep the current site and API routes live. Record the current proxied CNAME target, both tunnel configurations, the last healthy image and the existing host Compose configuration. Preserve all unrelated tunnel entries, their order and the final catch-all. Check the host-managed deploy script still performs the online SQLite backup, health check and rollback. Use the existing backup tool and verify the backup before replacing a container. Never copy a live SQLite file. Keep the current data mount and 14-day retention.
2. Prepare the **private simulation mount** on cobbleverse-a1. The old server image supplied the module internally. Starting with this release it is excluded from the Docker build context and image. Use the trusted, unchanged file already on the host or extract it once from the running v0.8.2 container as the host administrator. If the destination already exists, verify it instead of overwriting it. The host directory must allow the deploy account to check the file size. Only the container UID needs read access to the file.

   ```sh
   set -eu
   target=/opt/king-oil/config/King-Oil-Discs.mjs
   test ! -e "$target"
   docker cp king-oil-server:/app/King-Oil-Discs.mjs "$target"
   chown 1000:king-oil "$target"
   chmod 0400 "$target"
   sha256sum "$target"
   ```

   Compare the checksum with the trusted release checkout. In the **host** file `/opt/king-oil/config/docker-compose.yml`, add just the read-only bind from [the template](../infrastructure/compose.yaml) to the existing server volumes. Keep `create_host_path: false`. Validate with `docker compose -f /opt/king-oil/config/docker-compose.yml config --quiet`. A missing file or target blocks the v0.8.3 deployment before replacement. Updating the repository template alone cannot modify the host file.
3. In Google Cloud Console, add `https://oil.packfam.ca/account/providers/google/callback` as an authorized redirect URI on the **existing** Web client. Keep the old URI during rollback. Use the same client ID, secret and scopes. [Google setup](PROVIDERS.md#enabling-google-on-the-hosted-game) explains the exact match. If Steam is enabled, verify its callback on the new origin too.
4. Keep `PUBLIC_WEB_URL=https://oil.packfam.ca`, `ALLOWED_ORIGINS=https://oil.packfam.ca`, `SOCKET_PATH=/socket.io/` and `DATABASE_PATH=/app/data/king-oil.sqlite`. Leave the private mail and OAuth settings alone. Plan to set the non-secret `PUBLIC_API_URL=https://oil.packfam.ca` **at cutover**. The old Pages bundle expects the old callback origin until then. Schedule a short switching window for authentication and ask players to reload after the switch. No account or game migrations are required.
5. Stage the `oil.packfam.ca` hostname on the remote-managed **cobble-tunnel** with service `http://127.0.0.1:3000`, preserving the old API rule. Do not move live DNS until the combined image passes checks. If the dashboard will also change DNS automatically, wait until cutover to add the hostname. For cache bypass or redirect rules use the Cloudflare dashboard with an authorized operator. The existing API token lacks Rulesets permission. Bypass cache on this hostname for `/socket.io/`, `/account/`, `/health` and `/version`. Revalidate `/`, `/index.html`, the manifest and `/sw.js`. Never cache callback queries or account responses.

## Release process

1. Bump root, web, server and the example image tag together, even for a frontend-only change. Review a PR. [Checks](../.github/workflows/checks.yml) run the game suite and build disposable native AMD64 and ARM64 candidates on PRs without publishing them.
2. After the owner merges and main passes, the existing workflow creates `server-vX.Y.Z` and dispatches checks on that tag. Each native runner builds the root web app with `pnpm build:release`, which explicitly empties `VITE_SERVER_URL`, selects `VITE_BASE=/` and `VITE_SOCKET_PATH=/socket.io/`. The Dockerfile copies the allowlisted build output to `/app/apps/web/dist`. The [smoke test](../tools/smoke-image.ts) compares the served files with the build, checks versions, health, origin enforcement, room creation, join, solo and reconnect. Only tested architectures can publish.
3. The manifest job verifies both platforms at `ghcr.io/b-pack/king-oil-server:vX.Y.Z`. [Deploy](../.github/workflows/deploy.yml) invokes the existing host `deploy.sh` for that immutable version. Confirm the database backup and container health. The workflow probes public health and version from the runner with VPS fallback. Only v0.8.3 can also verify against the old API route while DNS still serves Pages. That warning means the public switch remains outstanding.
4. For later releases, verify the single public origin below. A fresh page gets the matching frontend and server in one deployment. Open tabs can still hold older code. Reload to update the app without clearing browser storage or room credentials.

## One-time traffic switch after the combined image is healthy

1. On the host, check `curl -fsS http://127.0.0.1:3000/health`, `/version` and `/`. Confirm the web metadata and server version are both 0.8.3 before switching. Keep the old API running for cached clients.
2. Activate the prepared `PUBLIC_API_URL` in the host service and recreate only the King Oil container with the approved release and backup procedure. Confirm loopback health again. In Cloudflare change only the existing proxied `oil.packfam.ca` CNAME from the gmktec tunnel to the verified cobble tunnel target (the same target as the current API record). Keep the public Host header intact. Purge the old HTML, manifest and worker for this hostname. Verify the public site immediately.
3. Update any hard-coded health probe on the host, including in `/opt/king-oil/scripts/deploy.sh`, to use the new public origin before retiring the old one. Confirm backup, health and rollback checks remain active. Once old sessions have reloaded and public checks pass, remove only the obsolete gmktec Pages ingress and retire the old API DNS and ingress. Do not redirect WebSocket, account POST or OAuth callback traffic. Remove the old Google callback registration after the rollback window. Keep both tunnels and unrelated services intact.

## Acceptance and rollback

```sh
base=https://oil.packfam.ca
curl -fsS "$base/health"
curl -fsS "$base/version"
curl -fsS "$base/" | grep king-oil-version
curl -fsS "$base/manifest.webmanifest" | jq .name
curl -fsS -H "Origin: $base" "$base/socket.io/?EIO=4&transport=polling"
```

Expect healthy JSON, the approved version in both responses, King Oil in the manifest and a polling handshake. Test Host, Join by QR and Solo on desktop and iOS Safari and Brave. Verify WebSocket upgrade, polling fallback, audio, installation, worker update, sign-in and resuming a saved room. In Settings verify both versions. No game request should go to the retired hostname.

If verification fails, keep or restore the previous CNAME and tunnel rules, old callback origin and known-good image through the host rollback procedure. Verify the old public health endpoint and reload the previous web app. Preserve the database. Restore a verified backup only if recovery requires it. See [server recovery](SERVER.md). Do not restore unrelated tunnel configuration or overwrite changes made by other operators.

## Local release rehearsal

Run on Linux with Node 24, pnpm and Docker at the repository root.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm test:e2e
pnpm audit:map
pnpm build:release
docker build -f infrastructure/Dockerfile -t king-oil:candidate .
node --import tsx tools/smoke-image.ts king-oil:candidate
docker compose --env-file infrastructure/.env.example -f infrastructure/compose.yaml config --quiet
```

The regular build also exercises portable subpath hosting. The release build targets the site root. The smoke test mounts the local private module read-only, uses temporary data, connects only to loopback and stops its own container. The module must be readable by UID 1000. Never include it, photographs, account secrets, backups or the offline kit in the image.
