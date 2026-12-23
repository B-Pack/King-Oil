# King Oil

Read King-Oil-Codex-Update.md in full first. Preserve the supplied disc module, photos and existing work. Use photos only as local modelling inputs. Never include them in a new commit, build or image. Never deploy, publish or change external infrastructure without explicit permission.

- Work from the root with Node 24 and pnpm. Use strict TypeScript. Run pnpm check, pnpm build, pnpm test:e2e and pnpm audit:map for release checks.
- Keep domain decisions in packages/engine, static rules and normalized board geometry in packages/config, and the public contract in packages/protocol. Neither the engine nor the server belongs in the web import graph. Only the server loads the supplied module during play.
- Authorize and validate on the server. Persist the snapshot, idempotency result and financial records together before broadcasting a role-filtered snapshot. Never leak secrets into browser files, codes, logs or URLs.
- Use one map on TV and phone. Do not reassign a photographed hole to meet a quota. Document approximations in docs/GAME_DESIGN.md and design changes in docs/ARCHITECTURE.md. Record progress, checks and next actions in DEVELOPMENT_STATUS.md after each milestone. The owner has approved milestone 2. Preserve the milestone-1 branch and require active phone confirmation after every gameplay reveal.
