# M0 bootstrap

Passed the M0 acceptance gate and awaiting owner review. Initial inspection found only the repository instructions, Phase 1 plan and archived station specification. Node 26.8.1, npm 11.19.0 and Google Chrome are installed locally.

## Architecture decisions

Phase 1 section 15 determines milestone order. The archive starts with simulation and proposes a freeform orbital station. M0 uses a fixed top-down Mars view and postpones the simulation to M1. The HUD owns presentation state only. Future controllers will consume validated commands and publish snapshots to both renderers. Physical construction belongs to the game layer. Neither the scene nor the HUD assigns Pods, sets readiness or executes commands.

The historical kind registry example also embeds sprite factories in a core kind descriptor. When kinds arrive, register their views on the presentation side to keep the simulation importable in headless tests.

## Files and verification

Added npm manifest and lockfile, TypeScript/Vite/ESLint/Vitest/Playwright configuration, HTML entry, README and ignore rules. The React HUD is in `src/main.tsx` with layout in `src/style.css`. The fixed-view scene and pixel mask are under `src/game/`. Added the unit and Chrome smoke tests under `tests/` and the two milestone logs under `docs/`.

- `npm ci` and `npm ci --offline` both succeeded (offline run used the populated npm cache).
- `npm run typecheck` and `npm run lint` passed.
- `npm test` passed one non-watch Vitest test of sprite geometry and palette coverage.
- `npm run build` passed. Vite reported a large JS chunk (403 kB gzip, including Phaser).
- `npm run test:e2e` passed one Chrome test. It sampled a rendered lander pixel, hid and restored the HUD using the keyboard, and checked for page and console errors. Localhost binding required sandbox approval.
- Vite uses its native TSX transform after an optional React plugin installation encountered an unavailable Babel dependency. npm reported ESLint 9 end of support and install-script notices for esbuild/fsevents. These did not prevent clean installation or verification.

Setup and local run commands are in the README. Next gate after approval is M1 deterministic simulation.

## M1 deterministic simulation

Passed the M1 acceptance gate. The headless entry point is `createSimulation` in `src/sim/simulation.ts`. It takes a seed, starting credits and ordered Ready nodes. `apply` validates one command and commits it synchronously between ticks. `advance` steps one simulated second. `snapshot` returns a detached copy of the object store, counters, PRNG state, command history and events.

The M1 subset supports one namespace, one container per Pod, integer millicore and MiB requests, static Ready nodes, and one ReplicaSet per Deployment. Each tick reconciles desired replicas, reserves resources for existing bindings, places waiting Pods in creation order on the first node with room, starts previously bound containers, then updates observed counts. Startup takes one tick after binding. A managed replacement receives a fresh UID. Commands are free. Create operations expose their YAML as simulated stdin. Scale and delete expose corresponding kubectl text. The browser shell remains at M0 until M2 connects it to this API.

Added `src/sim/contracts.ts` for input validation, resource shapes and command formatting, and `tests/scenario/simulation.test.ts` for gate coverage. Updated the feature log.

Verification passed: `npm test` (7 tests, including byte-identical replay and whole-snapshot rejection checks), `npm run lint`, `npm run build` (includes strict typecheck) and `npm run test:e2e` (1 Chrome shell smoke test). The existing Phaser bundle-size warning persists. Next milestone after review is M2, playable construction and the tactile panel.


## Economy adjustment

Reduced platform construction from 150 to 100 CR. Player-created bare Pods and Deployment replicas cost 20 CR each. Scaling or template configuration charges only newly desired replicas, blueprint application charges each replica, and scale-down/deletion does not refund credits. Mission allowances reset with each chapter. Failed affordability checks happen before mutation. Verified with 16 Vitest tests, strict typecheck, lint and production build.

## Interface clarity follow-up

Moved the TOUR / mission instruction panel into normal document flow above the map, so it no longer overlays the canvas or header. Increased contrast on the Wake report's Resume inspection button. Added a HUD node-capacity reference showing CPU and memory requests used against each node's allocatable totals, plus pod occupancy/capacity on map labels. Added a distinct refinery factory sprite and map label from the first refinery mission onward.

Files changed: `src/main.tsx`, `src/style.css`, and `src/game/MarsScene.ts`.

Verification passed: `npm run typecheck`, `npm run lint`, `npm test` (17 tests), and `npm run build`. Build reports existing Zod annotation and large Phaser chunk warnings. Browser visual verification was not run.
