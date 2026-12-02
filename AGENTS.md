# KUBOT: Genesis — repository instructions

Read `docs/PHASE1_PLAN.md` and `docs/PROGRESS.md` (if present) before editing. Historical SDD in `docs/archive/` is background; Phase 1 plan takes precedence for game design. Implement only the milestone explicitly requested. Do not silently expand scope; record open questions and deferred features in `docs/FEATURE_LOG.md`.

- Preserve existing work; inspect git status and project structure first. Never reset or delete unrelated files, push, deploy, or commit without user approval.
- Local, single-player browser game only. No backend, real Kubernetes, host kubectl execution, arbitrary scripts, external agent/MCP or runtime AI API. Never require real credentials. Use original placeholder pixel art/audio until assets approved.
- TypeScript strict; keep simulation headless and deterministic, separate from Phaser/React. One validated command pipeline; renderer read-only; all randomness seeded; no wall-clock time in sim logic. Real Kubernetes object semantics and command formatting within explicitly documented subset; distinguish game actions from kubectl commands.
- Preserve user-paced design, explicit stress test, retries, save/load, blueprint library, and accessibility. Never manually drag pods to nodes or fake ready counts. Use data-driven mission parameters rather than hard-coding balance.
- Add or update unit/scenario tests for changed behavior. Run available lint, typecheck, non-watch tests, build and relevant browser tests; fix failures or report exact blockers. Do not claim verification not performed.
- Update `docs/PROGRESS.md`: milestone status, files changed, decisions, commands/results, known issues, next milestone. Update `docs/FEATURE_LOG.md` for scope cuts and future features. Stop at requested acceptance gate for human review.
