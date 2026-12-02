# KUBOT: Genesis

Build a mining outpost on Mars and keep it operating through five resilience trials. Each tour introduces a Kubernetes concept, from a single Pod to an autoscaled refinery crew. The final tour grows the colony's first lake and vegetation.

## Run locally

Use Node 22.12+ and npm. Run `npm ci`, then `npm run dev` and open the localhost address printed by Vite. The browser runs the entire game using local assets.

Launch a scout Pod in **First Contact**. Open the field manual for K4's instructions, inspect machines on the map or through the object selector, and start the trial when you're ready. The design phase is untimed. Use the clock to pause, step a second or speed up. Each trial can be retried from its original checkpoint.

**Archive and settings** contains three named save slots, a victory/advance autosave, JSON import/export, difficulty replays and sound controls. Load a slot explicitly after reopening the game. Trials save their pre-trial checkpoint. Replay progress is isolated from the main colony and a higher tier pays its reward difference once.

## Verify

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. With Google Chrome installed, `npm run test:e2e` starts a temporary local server and exercises the UI, keyboard and persistence.

React renders controls and Phaser draws the map. The campaign validates player actions, executes scripted hazards and advances the headless simulator in fixed ticks. Mission parameters live in `src/campaign/content.ts`. Version 1 saves reconstruct state by replaying validated commands and tick counts from the campaign seed.

See [implementation and checks](docs/PROGRESS.md), [scope decisions](docs/FEATURE_LOG.md) and the [release playtest](docs/PLAYTEST.md).
