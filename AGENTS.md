# King Oil

Read King-Oil-Codex-Update.md in full first. Preserve the supplied disc module, photos and existing work. Use photos only as local modelling inputs. Never include them in a new commit, build or image. Never deploy, publish or change external infrastructure without explicit permission.

- Work from the root with Node 24 and pnpm. Use strict TypeScript. Run pnpm check, pnpm build, pnpm test:e2e and pnpm audit:map for release checks.
- Keep domain decisions in packages/engine, static rules and normalized board geometry in packages/config, and the public contract in packages/protocol. Neither the engine nor the server belongs in the web import graph. Only the server loads the supplied module during play.
- Authorize and validate on the server. Persist the snapshot, idempotency result and financial records together before broadcasting a role-filtered snapshot. Never leak secrets into browser files, codes, logs or URLs.
- Use one map on TV and phone. Do not reassign a photographed hole to meet a quota. Document approximations in docs/GAME_DESIGN.md and design changes in docs/ARCHITECTURE.md. Record progress, checks and next actions in DEVELOPMENT_STATUS.md after each milestone. The owner requested solo and mixed tables for Milestone 3. Preserve earlier releases. Only the active human can confirm their own reveals. Preserve the separate opt-in inactivity forfeiture and exclusive auction turns. Keep account sessions separate from game credentials. Never send real email from tests. Computers must act through the normal server command path using only their own projected view. Never give them credentials or let them take over a human seat.

Keep host, human, computer and spectator authority separate. Old history entries confer no control. Test transfers and revocation with a disposable database. Use simulated email and provider responses in tests. Keep linked identities and friend records out of game projections. Tie sound to committed activity and honor mute. For releases, align root, web and server versions with the image tag and check both native image jobs. Never publish an unrequested tag or change production secrets.

For expansion changes, read docs/EXPANSION.md and docs/EXPANDED_ENGINE.md. Preserve the Classic path for missing setups. Use boardFor(room) for live and replay geometry. Keep seeds, geological rotations, private signals and maximum bids out of shared projections. Reproduce balance findings with a separate output folder using docs/BALANCE.md and update the review report when changing the model.

For completed repository changes, push the working branch and open or update a GitHub pull request against main. Leave merging and deployment to the owner unless expressly requested.
