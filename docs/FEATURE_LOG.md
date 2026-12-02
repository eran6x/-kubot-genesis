# MVP scope and open decisions

| Area | Implemented subset | Follow-up |
| --- | --- | --- |
| Construction | Five mapped sites, fixed terrain capacity, 100 CR site construction cost, 20 CR per player-deployed Pod or replica, and build time. Undo restores the last design edit. | Tune cost and delays from playtests. |
| Kubernetes | One namespace and container per Pod, CPU/memory requests, CPU production limiting, Recreate template updates, HTTP probes, one refinery Service and one CPU HPA. | Memory OOM simulation, rolling updates, storage, PDB and advanced placement are outside this release. |
| Production | Ready mining robots provide ore. Platform capacity supplies power. The built-in refinery consumes routed ore to produce water. | More elaborate resource networks and terrain simulation are later features. |
| Trials | Five authored scenarios, reproducible selection, fixed-step sampling, three replay tiers. Engineer and Architect increase pressure and compress outage grace. | Tune demand, recovery periods, reward increments and hint pacing with newcomers. |
| Campaign | Three explicit decade jumps, authored Chronicle editions, permanent lake and vegetation growth, repeatable blueprint declarations and incremental replay rewards. | Deep settlement growth, additional ages and Europa are later work. |
| Persistence | Three named IndexedDB slots, autosave and versioned JSON. Save records a seed and ordered inputs with compressed tick runs. Named saves during trials use the pre-trial checkpoint. | Very long histories take longer to reconstruct. JSON imports have a 2 MB file cap and a 100,000-step replay budget. |
| Presentation | Original pixel primitives, local two-layer synth, optional HUD, field manual, keyboard operation, large text and system reduced-motion support. | Production artwork, recorded voice and additional music await review. |
| Human validation | Owner review and novice protocol in PLAYTEST.md. | Capture real sessions and prioritise observed friction. |

Multiplayer, accounts, cloud saves, real cluster access, runtime AI and external agents remain outside the local game.

| Visual feedback requested | Implemented in current interface | Fine-grain Mars texture, factory platforms with visible pod occupancy, capacity tint and disabled full sites, resource icons and readouts, map selection highlighting, self-dismissing readiness/event notices, refinery sprite, allocatable CPU/memory HUD reference, and instruction panel outside the map. Tile and machine primitives live in `src/game/`. |
| Visual polish | Follow-up | Replace original pixel primitives with reviewed production artwork and run a visual playtest at common desktop and laptop sizes. |
