# MVP scope and open decisions

| Area | Implemented subset | Follow-up |
| --- | --- | --- |
| Construction | Five mapped sites, fixed terrain capacity, construction allowance and build time. Undo restores the last design edit. | Tune cost and delays from playtests. |
| Kubernetes | One namespace and container per Pod, CPU/memory requests, CPU production limiting, Recreate template updates, HTTP probes, one refinery Service and one CPU HPA. | Memory OOM simulation, rolling updates, storage, PDB and advanced placement are outside this release. |
| Production | Ready mining robots provide ore. Platform capacity supplies power. The built-in refinery consumes routed ore to produce water. | More elaborate resource networks and terrain simulation are later features. |
| Trials | Five authored scenarios, reproducible selection, fixed-step sampling, three replay tiers. Engineer and Architect increase pressure and compress outage grace. | Tune demand, recovery periods, reward increments and hint pacing with newcomers. |
| Campaign | Three explicit decade jumps, authored Chronicle editions, permanent lake and vegetation growth, repeatable blueprint declarations and incremental replay rewards. | Deep settlement growth, additional ages and Europa are later work. |
| Persistence | Three named IndexedDB slots, autosave and versioned JSON. Save records a seed and ordered inputs with compressed tick runs. Named saves during trials use the pre-trial checkpoint. | Very long histories take longer to reconstruct. JSON imports have a 2 MB file cap and a 100,000-step replay budget. |
| Presentation | Original pixel primitives, local two-layer synth, optional HUD, field manual, keyboard operation, large text and system reduced-motion support. | Production artwork, recorded voice and additional music await review. |
| Human validation | Owner review and novice protocol in PLAYTEST.md. | Capture real sessions and prioritise observed friction. |

Multiplayer, accounts, cloud saves, real cluster access, runtime AI and external agents remain outside the local game.

| Visual feedback requested | Pending implementation | Fine-grain Mars texture, richer factory platforms with visible robot counts, unavailable/full capacity tint and disabled site controls, elevated button affordances, resource icons and current/available readouts, selection highlighting. Fix mission action naming. Add self-dismissing readiness/event notices and clear next-tour guidance. Tile and machine primitives currently live in `src/game/`. |
