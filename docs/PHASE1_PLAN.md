# KUBOT: Genesis — Phase 1 Game Design & Implementation Plan

**Revision:** 1.0 · 2 December 2026  
**Status:** Build brief for local Codex development; untested gameplay parameters are hypotheses.  
**Predecessor:** `kubernetes_space_adventure_software_design_document.md`, revision 2, 1 December 2026. Preserve it as historical reference. This plan supersedes its space-station theme, campaign and interaction assumptions where they conflict; retain the compatible simulation architecture.  
**Target:** Desktop browser, local development, single-player, no backend or live Kubernetes cluster.

> You don't build the world. You build the systems that build the world.

## 1. Product vision and design contract

KUBOT: Genesis is an automation-driven civilisation builder for young adults. The player is appointed by their species to oversee a thousand-year terraforming project on Mars. Starting with a modest autonomous robotic outpost, the player develops production systems, creates a habitable environment, introduces life and ultimately establishes a self-sustaining civilisation. Kubernetes is the real technology used as the educational language for declarative automation. The fictional physical world makes its concepts tangible.

The builder's reward is visible transformation, not maintaining a dashboard or minimising expenditure for its own sake. Automation frees the player to create at a higher level of complexity. Failure produces information; successful engineering produces something worth protecting.

### Confirmed creative decisions

- Mars campaign first; Europa is an expansion, not Phase 1.
- Four long-term ages: Machine Age → Terraforming → Life → Civilisation. A 1,000-year narrative horizon, not 1,000 individually simulated years or a promise of realistic terraforming.
- Colony itself is the protagonist; KUBI (official designation K4) is a six-wheeled Mars Rover-inspired autonomous companion, not a humanoid or controllable avatar. Commanding, deep voice if voiced; dry humour; scripted mentoring initially.
- Fixed top-down 2D perspective (pan/zoom without changing perspective permitted); optional engineering HUD. Simple usable tiles with properties; no physics.
- Untimed first-use tutorials and player-paced construction; player explicitly starts a timed resilience trial when ready. Retain DESIGN → DEPLOY → SURVIVE → EVOLVE. The earlier 30-second design proposal is now an optional later challenge modifier, never a default requirement.
- Tactile old-school pixel art, chunky levers and lamps, retro space-industrial machinery panels, 16-bit music and effects. Original art/audio only; no copied franchise assets. Music evolves with the civilisation.
- Help toggle opens a tractor-feed printed manual explaining the selected control panel. No required YAML editing; valid real command/manifest representations are visible.
- Simple construction credits and constrained capacity. No accounting grind. Mission rewards feature trophies, titles, credits, surprises and unlocks, with optional engineering debrief.
- After victory and explicit Advance, player enters suspended animation. Returns years later on routine inspection or crisis alert; colony grows from its prior state. No real-world offline simulation.
- The Martian Chronicle is a sensational tabloid front page with actionable news plus harmless comic stories.
- Save/load with old-school named save slots; Blueprint Library in MVP. Higher difficulty replay with improved rewards; no destructive replay of main campaign.
- External AI agents, MCP and real host/cluster commands are deferred. Player must learn rather than outsource the game.

### Design hypotheses to test, not locked decisions

Top-down grid (rather than isometric), first five missions, exact initial budgets, timing, terrain modifiers, availability thresholds, difficulty multipliers, save format and HUD layout below are proposed defaults. Make them data-driven. Do not build all four ages before the first vertical slice is fun.

## 2. Scope and definition of MVP

**Phase 1A (first playable vertical slice):** one small Mars region, one bare Pod and one Deployment tutorial, two infrastructure nodes, a simple production demand, deterministic Pod failure trial, K4 hints, console, pass/fail, retry and persistence. Placeholder original pixel primitives are acceptable. Prove the loop before polishing.

**Phase 1B (complete MVP):** five missions, one map, three scheduled narrative jumps, minerals/energy/water, visible first lake and vegetation, limited node types and terrain, Services, resource requests/limits, probes, scaling and HPA, one reusable Blueprint Library, named saves, tabloid news, gamified victory, replay tiers, layered audio. Persistent storage is introduced only as a narrowly scoped optional late-MVP mission or extension if the core is stable; do not pretend storage support exists earlier. Advanced scheduling can use one simple node selector/topology-spread lesson after core scheduling works. Cordon/drain and PDB can be deferred if the slice is not yet fun; no controls for unimplemented features.

**Non-goals:** full city/population simulation, realistic planetary science, dynamic 3D camera, physics, vehicles controlled by player, crafting inventory trees, online accounts, cloud saves, multiplayer, real Kubernetes or kubectl execution, arbitrary scripts, model/API calls, agent autonomy, external MCP, paid monetisation, Europa, sophisticated storage/CNI/Ingress/RBAC/StatefulSets/DaemonSets, elaborate voice acting. Record all in backlog rather than silently expand scope.

**Exit criterion:** a new player can finish the five-mission arc using only the visual game, explain the difference between a bare Pod and a Deployment, identify why a Service uses ready endpoints, and voluntarily retry a challenge to improve it. A developer can run locally without credentials, test deterministically, and save/load without losing progress.

## 3. Narrative and campaign

Opening: "Commander. Your species has entrusted you with a thousand-year commission. Mars will not become a living world in one lifetime. It will become one across yours." K4 boots beside a landing platform. The player starts with an existing primitive outpost; the long project is broken into tours of duty. Each completed trial opens a choice to remain in construction or enter suspended animation. A new tour starts when the player wakes; crisis is never triggered by leaving the browser closed.

| Age | Visible milestone | Learning arc | Phase |
|---|---|---|---|
| Machine | Operational mining and processing | Pods, Nodes, controllers, scheduling | MVP |
| Terraforming | First lake and experimental vegetation | Services, readiness, capacity, HPA | MVP opening |
| Life | Farms, forests, habitats | dependencies, storage, advanced scaling | Later |
| Civilisation | Connected self-sustaining cities | topology, safe upgrades, isolation | Later |

The MVP represents only a tiny fraction of the 1,000-year timeline. Suggested narrative years 0, 10, 20, 30; the year labels are fictional elapsed campaign years, not actual Earth/Mars scientific projections.

## 4. Mission state machine and player agency

```
BRIEFING → (optional TUTORIAL) → DESIGN / LIVE RECONCILIATION
    → READINESS REVIEW → [player starts trial] → DEPLOY / SETTLE
    → SURVIVE → RESULT (WIN or FAIL)
WIN → EVOLVE / CLAIM → DESIGN (stay) OR ADVANCE → SUSPENDED → AWAKEN → BRIEFING
FAIL → DEBRIEF → RETRY (restore pre-trial snapshot) OR RETURN TO DESIGN
REPLAY → isolated historical scenario → RESULT → return to current campaign
```

DESIGN runs the simulation and permits unrestricted time to learn. Player may pause or accelerate design; controls remain understandable. DEPLOY is a short optional visible stabilisation step (default up to 10 sim seconds); pending work is not teleported or marked ready. SURVIVE has a fixed simulation-time duration, visible countdown, clear goals and configurable pause/speed rules. Evolve includes rewards, cosmetic discoveries, optional debrief, and explicit decision to advance. No automatic jump.

| Action | Design | Survival |
|---|---|---|
| Inspect, diagnostics, help | yes | yes |
| Create/delete supported workloads; change replicas | yes | yes |
| Connect Services; change configuration and supported probes/limits/HPA | yes | yes |
| Construct capacity | yes | limited by remaining allowance and build delay |
| Move physical platforms | yes, only empty or after evacuation | no |
| Attach/request storage; cordon/drain | if feature unlocked | if feature unlocked |
| Buy major technology upgrades | yes, unlocked only | no |
| Undo | design-only, scoped configuration revert/checkpoint | no time reversal |
| Drag Pods between nodes / manually repair every robot | no | no |
| Pause | yes | Explorer yes, higher tiers configurable |

All actions use the same validated command pipeline. Show disabled controls with reason where useful. Avoid fast-click mechanics, paid-per-command costs, arbitrary direct resource creation, instantaneous emergency construction, and unlimited capacity. Live operations are legitimate; reward autonomous recovery without penalising correct interventions merely for being manual.

## 5. Steady-state readiness: the airlock before a trial

Readiness is a teaching aid and reliable trial entry condition, not a guarantee of success. Distinguish structural blockers from risk warnings. A colony can be healthy now but fragile under a future disruption. The player may accept risks explicitly; the game does not auto-solve them.

### Readiness model

Evaluate each check from immutable simulation snapshots, not UI booleans. Each has stable ID, severity (PASS/WARN/BLOCK), evidence, related object IDs, hint ID, and last-change sim tick. Only unlocked concepts appear. No hidden randomness or countdown during reading. Recompute on relevant state change or tick. Display a concise summary plus expandable details.

| Check | Pass / evidence | Warning | Block |
|---|---|---|---|
| Mission setup | required tutorial and objective available | optional milestone not attempted | missing required objective or no valid mission |
| Infrastructure | at least one schedulable Ready node for required work | low spare capacity, concentration | no usable node for required work |
| Required workloads | required minimum ready count present | desired > ready, optional Pending, transient rollout | required minimum absent |
| Production | required service delivers baseline demand | marginal headroom | essential baseline not met |
| Traffic | required paths reach ready endpoints | one endpoint, poor redundancy | required path unavailable |
| Placement | schedulable with correct requests/constraints | all replicas in one failure domain | required work cannot be placed |
| Storage (if unlocked) | bound claim and usable mount | limited alternate eligible nodes | required data unavailable |
| Automation (if unlocked) | relevant configured controller/probe present | unmanaged critical Pod, absent probe/HPA | only if explicit mission prerequisite |
| Budget | no overspend | little emergency allowance left | illegal overspend / transaction unresolved |
| Stability | baseline sustained for window | metrics trending toward limit | baseline not yet sustained |

Suggested stability window: five consecutive simulation seconds with required service throughput ≥ baseline and required ready minima met. Reset the window only when required conditions fail, not every unrelated action. Readiness is separate from survivor success. Block only invalid or impossible-to-start states for the selected scenario; a tutorial teaching failed startup can override specific checks in its mission data. Risk warnings remain nonblocking, including single-node setups where the trial is intentionally about discovering failure. K4 says why, not how to win unless player asks.

### Suggested HUD

Large central "READY FOR TRIAL" lamp (label + icon + colour). Show a few concrete indicators: required production, ready/desired counts, available node capacity, route health, and mission allowance. Optional "Stress preview" reveals threat category and at-risk services, not exact future RNG events. Select warning to focus object; help opens a manual entry. Provide Start Trial, Keep Building, and Learn More. Start Trial records snapshot and initial RNG seed before any trial events. On warnings, one compact risk acknowledgement, not repetitive modal interruptions.

### Readiness acceptance examples

1. Required Deployment has 2/2 ready and delivers demand for five ticks: eligible.
2. One additional desired replica is Pending while two meet minimum: warning, may start.
3. Water required but Service has zero ready endpoints: block with link to relevant service.
4. All replicas on same node: warning only; deliberately fragile builds can be tested.
5. After a brief shortage, stability window resets and becomes green after recovery.
6. Start does not spend credits or introduce a hidden extra replica. It snapshots exact state.

## 6. Resilience trial design

A mission is a reproducible chaos experiment with an intelligible objective. Use scripted threat beats for learning and seeded jitter for replay. Failure injection is confined to simulated objects. No real attacks, commands or network activity.

### Trial lifecycle

- Briefing reveals relevant threat categories and output target. Tutorial provides a safe practice sandbox before the timed trial if concept is new.
- Start captures full pre-trial state (including allowance, objects, terrain, controller timers, seed, blueprint references), creates trial ID, locks tier, starts countdown after deploy phase.
- Scheduler and controllers continue at fixed ticks, metrics sample consistently, chaos applies through simulation event queue. Render traffic, fabrication, restart and readiness transitions distinctly.
- Player may intervene using allowed controls; no automatic K4 changes. Countdown uses simulation time and freezes on allowed pause or tab suspension. Cap catch-up; do not punish backgrounded tabs.
- Win when duration elapses AND all mission objectives meet configured thresholds. Fail early only for explicit irrecoverable rules or sustained critical shortage beyond grace; optional retry is immediate from original snapshot with no loss. Avoid sudden loss on one missed tick.
- Results provide celebratory rewards or informative failure narrative; show timeline of causal events in optional debrief.

### Measurement (initial defaults)

Let `demand(t)` and `delivered(t)` be nonnegative per-tick fictional production/service units. Count on trial ticks only; exclude design/deploy. Aggregate required chains separately to prevent an abundant service masking a critical shortage.

- Demand satisfaction = sum(min(delivered, demand)) / sum(demand); exclude zero-demand ticks from denominator. If a required mission never has demand, mark invalid mission configuration rather than awarding a perfect score.
- Availability = fraction of ticks meeting the mission's required service threshold, e.g. delivered ≥ 80% of requested units. Clearly distinguish from demand satisfaction and real-world SLA measurements.
- Longest outage = maximum consecutive time below minimum threshold. A mission may allow short recovery windows.
- Recovery time = time from a tagged failure until affected required service meets its baseline again for a configured stability window; track overlapping failures explicitly, or report aggregate episode rather than inventing separate causality.
- Autonomous recovery achievement = tagged incident resolves without player mutating affected resources during the incident; if uncertain, label metric conservatively. Player inspection does not count as intervention.
- Cost = paid construction/upgrade transactions, not per-command cost. Separate final remaining credits from maximum capacity and operational efficiency.

Example default trial: 90s, ≥90% demand satisfaction, ≥85% availability, no outage >20s, no overspend, and at least one tagged automatic replacement. These are playtest numbers, not real Kubernetes defaults. Keep all thresholds editable in content. The first lesson may instead be solely about seeing reconciliation occur.

### Hazard types and counterplay

| Hazard | Simulated effect | Learn | Notes |
|---|---|---|---|
| Robot breakdown | Pod deletion | Deployment / ReplicaSet | bare Pod stays gone; managed Pod recreated |
| Frozen process | container alive but stuck | liveness | kubelet restarts container, not necessarily Pod |
| Bad service response | running container unready | readiness | excluded from Service endpoints under normal settings |
| Demand surge | request arrival / CPU utilisation rises | HPA | scales desired replicas; never creates node capacity |
| Solar dust | reduced allocatable game energy / CPU capacity | placement, limits | model capacity explicitly, don't randomly kill pods invisibly |
| Platform offline | node Ready false; delayed eviction/replacement | spare capacity / placement | compress documented timing in-game and label it |
| Storage unavailable (later) | eligible topology changes | PVC/PV | only if storage lesson implemented |

Keep failures explainable: visible cause, event log entry, consequences, recovery animation and optional plain-language K4 hint. Do not combine unfamiliar concepts in first-use trials. Later tiers combine known failure classes and change constraints. Use a deterministic seed for retries to encourage experimentation; optional reroll after victory for challenge variety.

### Example mission script: The Red Silence

Story: dust storm approaches; mining must continue before construction of water refinery. Design allowance 500 CR. Starting layout two platforms, 2 managed mining replicas (illustrative). Timeline trial duration 90s: t=15s delete one managed Pod; t=40s demand increases; t=60s one tagged platform becomes NotReady. Exact node selection is seeded and documented in debrief. First-use version omits latter two events if not taught. Multiple solutions: spare capacity, extra replicas, spread across nodes, legal emergency provisioning. No single prescribed solution. Victory reward unlocks water technology.

## 7. Persistent world and suspended animation

After a successful mission, the player can continue building or choose Advance. Confirm the year jump and show an animated cryopod / transmission sequence (skippable). Use bounded aggregate growth, not per-tick simulation of a decade. World retains buildings, placement, production templates, blueprints, earned tech, achievements, and decisions.

Proposed model: `growth = baselineGrowth * performanceFactor * eventModifier`, bounded per chapter and by available land/production. For MVP, population is an abstract settlement potential, not individual agents. Stable output builds an environmental progress meter; water growth gradually reveals lake tiles, then greenery. Growth is monotonic for major unlocked achievements unless a specifically communicated scenario says otherwise; crises can temporarily reduce production, not delete years of work. Use deterministic event seed derived from campaign seed and jump index; save generated news and event effects so reload does not reroll.

On waking, show year, prior vs current colony state, one or two actual changes and humour. New demand creates next engineering objective. Ensure a minimum legal route to recovery via allowance or existing capacity. Never spawn an impossible campaign because of earlier success. Limit active crises per jump; tune with playtests. No wall clock dependency.

### The Martian Chronicle

Tabloid style: oversized condensed headline, exaggerated photo illustration, black/red/cream print palette, punchy subheads, date/year, torn-paper/halftone pixel motif, boxed important story. Example: **MARS BABY BOOM! WATER WORKS FEEL THE HEAT!** Subhead: demand +40%; **DUST OF THE CENTURY!** solar capacity −25%; **ROVER REFUSES MAYORAL DEBATE, CITING FIRMWARE UPDATE.** Mark actionable stories with icon and exact effect; harmless flavour stories must never masquerade as game state changes. Clicking actionable headline focuses related system. K4 summarises in a sentence. Persist edition and allow rereading. No generated network content or LLM dependency.

## 8. World canvas and art direction

Top-down fixed perspective, 32px logical tiles proposed, initial 24×18 map, pixel-perfect integer scaling where possible, camera pan/zoom with bounded map, no physics. Pixel sprite placeholders built from original shapes; use a palette for Mars rust, cream metal, solar blue and greenery. World HUD remains readable at desktop and laptop sizes. Construction preview highlights tile eligibility and bonus. Tile properties: `buildable`, `resourceKind`, `sunlightModifier`, `productionModifier`, `regionId`; no real terrain physics.

| Tile | Game property (proposed) |
|---|---|
| Plains | default construction |
| Exposed highland | solar capacity bonus |
| Shadowed crater | reduced solar capacity |
| Ice | extraction bonus / placement requirement |
| Mineral | mining bonus / placement requirement |
| Rocky | increased cost or blocked, never hidden |
| Green / lake | reward terrain transformation; later production |

Player places physical Node platforms, power infrastructure, storage sites and cosmetic features. Deployment blueprint is a declaration, not a permanently fixed machine. Pods are scheduled onto eligible nodes. Show placement crane / rover delivery animation. Resource-specific workloads use unlocked node labels/selectors (e.g. `terrain=ice`) where needed, not manual pod dragging. Region labels can later model topology; distance and physical pipes are visual only unless explicit game rules say otherwise. Do not imply Kubernetes Services automatically create physical pipelines.

K4 is a persistent rover with antenna, camera eyes, tracks/wheels and a distinctive radio portrait. Cosmetic autonomous roaming is optional, never blocks gameplay. World health visible via lamps, motion, terrain and ambient sound. Engineering HUD overlays actual objects, endpoints, dependency links, requests/capacity and status, not fabricated topology. Include toggles for animation reduction, colour-independent status icons, text scale, keyboard-accessible controls, mute/volume.

## 9. Machinery Control Panel & help

Click a machine or production facility to open a big tactile retro panel (React overlay). Use pixel frames, rivets, rotary controls, chunky toggles, physical levers, seven-segment-style counters and coloured lamps with labels/icons. Do not copy Star Wars franchise assets. Keep actionable labels in accessible, legible fonts. Controls have keyboard equivalents, focus and tooltips. Audible clicks, relay sounds, fabrication hum and restrained alarms. Avoid excessive flashing.

Panel sections: identity / owner, desired vs ready count, status lamps, capacity, automation controls, connection ports, diagnostics, command/manifest tabs. Open a Pod panel for local inspect/restart/delete; open owning Deployment panel for replicas, template settings, health and autoscaling. Display relevant controls only once unlocked; explain disabled states. HPA on means desired replicas are controller-managed, so manual scale control is disabled or requires explicitly disabling HPA. Make config change confirmation concise: preview effect, apply atomically, animate actual controller reconciliation; no optimistic fake ready count.

**Tractor-feed manual:** persistent Help toggle (default on during first tutorial, user preference saved) reveals a paper sheet with perforated edges, monospace dot-matrix-inspired print, short operating instructions, real Kubernetes name, one example, symptom and common mistake. Optional text animation is skippable and accessible. No modal blocking during survival. Context-sensitive manual entry per panel/control. K4 hint escalates Observation → Diagnostic clue → Teaching explanation; no automatic implementation. Provide help/diagnostic use without scoring punishment in learning mode.

**Command Frame:** commands and simulated stdout/stderr use realistic formatting. Separate game narration visually from tool output. Real YAML manifest view shows `spec` vs `status`, highlights changes; no mandatory typing. Only show `kubectl` commands corresponding to real Kubernetes actions. Physical building, buying credits, time travel and cosmetics are game actions, not invented kubectl verbs. Never execute a host command or store real credentials. Validate manifests using simulated subset and label unsupported features.

## 10. Economy, rewards and replay

Separate temporary mission construction allowance from durable campaign credits. A failed trial restores pre-trial allowance and does not drain campaign credits; design purchases already committed before snapshot persist in retry. Offer a return-to-design checkpoint to revise purchases via bounded refunds (proposed full refund for uncommitted design builds). No charges for reading logs, scaling or configuring policies; capacity is the natural limiting resource. New infrastructure has a clear one-time cost and build delay. Credits purchase world capacity/cosmetics; core educational capabilities unlock via progress, not gambling or grind.

Initial example: small platform 250 CR, capacity upgrade 150 CR, water template unlock earned, emergency build delay 12s. Tune using mission config; never hard-code economy in UI. Victory sequence: short fanfare, large title, credit counter, achievement icons, one unlock or surprise discovery, visual before/after, Continue / Engineering Debrief. Surprise rewards are deterministic cosmetic/flavour or bounded bonuses, not paid loot boxes.

Achievement examples: Firstborn (first Pod); Phoenix (managed replacement); Unbreakable (node disruption survived); Hands Off (trial completed without mutation); Genesis (first lake); Architect (reliable chained production). Reward once via ledger keyed by mission/tier/achievement. No extra money from repeated reload.

Replay tiers proposed: Explorer 1×, Engineer 1.5×, Architect 2×; reserve Genesis tier for later. Full base reward once; higher tier awards incremental difference from best already-paid tier (e.g. 350 → 700 total, not repeated unlimited payouts). Replay from historical checkpoint in isolated state; main campaign unaffected except validated reward ledger and achievement updates. Cosmetic repeat rewards and records allowed. Difficulty adds meaningful combined failures and constraints, not simply faster destruction. Pause option accessibility; avoid mandatory reflexes.

## 11. Blueprint Library (MVP)

A blueprint is a reusable declaration/template, not a clone of live state. Save a named version from a selected Deployment + optional Service and supported config/probe/resource settings. Store stable ID, name, description, tags, version, created campaign year, source template and required capabilities. Strip runtime fields (`status`, uid, resourceVersion, generated names, events, nodeName, live volumes, secrets). Never export actual credential values. If optional storage supported, save only a claim template, not a live volume or data. Import/export versioned JSON optional after local reuse works.

Flow: open panel → Save Blueprint → name and summary → Library grid with pixel icons → inspect preview → choose target name/location constraints → validate required features/capacity and name collisions → apply through standard pipeline → scheduler places. No bypass of budget, unlocks or validation. Blueprint can be cloned into a new version; existing deployed workloads are unchanged until explicit application. Initial scope: single Deployment and optional Service, no graph designer. Acceptance: saved settings survive reload; apply generates distinct resources; no runtime IDs reused; invalid name, locked feature, incompatible storage fail safely; applying blueprint is visibly equivalent to normal UI actions.

## 12. Persistence, audio and accessibility

Use IndexedDB for save slots and historical checkpoints (a simple storage adapter; in-memory test double). Versioned save envelope with schema version, game version, timestamp, campaign seed, sim tick, PRNG state, mission phase, current object store, controller state/timers, event queue, terrain, credits, reward ledger, achievements, blueprint library, unlocked tech, tutorial state, preferences, historical checkpoint references. Store references without recursively embedding checkpoints. Save atomically; validate on load and preserve previous known-good save on failure. Initial three named slots, autosave on victory/advance, manual save in design; active survival save only after deterministic resume is verified, otherwise explicitly disable and offer pre-trial checkpoint. Export/import JSON with schema validation and size cap; corrupted/unknown-version files fail without overwriting. Never advance colony on reload. Warn before replacing slot. Audio preference stored independently.

Use original local synth/chiptune loops or licensed assets, no paid assets needed. Start one base loop with optional energy/industry/water layers; crossfade at musical boundaries; avoid restarting every tick. Health affects arrangement gently, not abrupt distracting changes. Distinct failure and recovery chimes, UI switch clicks, mission fanfare. Browser audio unlock on user gesture. K4 text first, deep voice backlog. Captions and status icons make audio nonessential.

## 13. Technical design (retain compatible original SDD)

- TypeScript strict, Vite, React, Phaser 3, Zod, yaml, Vitest. Node.js LTS compatible with installed Vite; use npm lockfile and pin installed dependency versions. Playwright for browser smoke tests (proposed). No live API or shell execution. All app functionality is client-side. Development tools may install npm dependencies; runtime no external services.
- Pure headless simulation separate from React/Phaser; deterministic fixed-step clock (proposed 1s reconciliation tick with render interpolation), seeded PRNG only. One API store, validated object schemas, resourceVersion, ownerReferences, label selectors and watch-like events. UI is read-only observer; single command pipeline validates phase, permissions, unlocks, budget, schema and invariants, commits atomically, records command/result, then controllers reconcile. No state mutation by rendering.
- Node capacity, Pods/container status, Deployment/ReplicaSet ownership, scheduling by resource requests and constraints; Services resolve ready matching endpoints; health probes and HPA semantics. Status not conflated with Pod phase. A bare Pod deleted is not recreated. Controller creates replacement Pods; scheduler assigns pending Pods, kubelet starts containers. HPA changes desired replicas from utilisation relative to requests; absent requests means metrics unavailable. Node failure recovery uses explicit shortened timers labelled as simulation. No claim to exact Kubernetes implementation. Current docs consulted during implementation if needed; original SDD covers baseline object shapes and lessons.
- Fictional game layer maps healthy processing throughput to production, demand, terrain progression and rewards. It reads sim state and emits legal game actions; it cannot forge Kubernetes status. Distinguish physical construction and simulated API actions in logs.
- Tick order deterministic: apply queued commands → update scheduled hazard effects → node lifecycle → deployment/replicaset → scheduling → kubelet/probes → endpoint reconciliation → metrics/production → HPA → readiness/objectives → event recording. Document one-tick delays and ordering, allow controllers to converge over ticks. Keep ID allocation deterministic; use stable sorting. No `Date.now()` or `Math.random()` inside simulation; wall-clock only for metadata/presentation.

Proposed layout:

```
AGENTS.md
README.md
docs/PHASE1_PLAN.md
 docs/archive/kubernetes_space_adventure_software_design_document.md
 docs/PROGRESS.md
 docs/FEATURE_LOG.md
src/sim/{api,kinds,controllers,commands,kubectl,clock,chaos,metrics}/
src/game/{scenes,tiles,sprites,viewModels}/
src/campaign/{missions,readiness,trials,progression,economy,rewards,news}/
src/persistence/
src/blueprints/
src/ui/{hud,panels,manual,commandFrame,results,archive}/
src/audio/
content/{missions,tiles,templates,manual,news}/
tests/{unit,scenario,e2e}/
```

Whitespace in the tree is illustrative; all `docs/` paths are under the same directory. Use stable typed actions such as `createDeployment`, `scaleDeployment`, `deletePod`, `createService`, `setProbes`, `setResources`, `configureHpa`, `buildPlatform`, `saveBlueprint`, `applyBlueprint`, `startTrial`, `advanceYear`; game actions do not produce fake Kubernetes commands. Mission schema includes ID, version, age/year, brief, unlocks, seed, allowed actions, starting conditions or campaign constraints, trial duration, stability window, hazard script, demand schedule, objectives, difficulty overrides, rewards, news pool, hints. Validate at startup; unknown features fail content loading. Prefer typed objective predicates over arbitrary executable scripts in data.

## 14. Initial campaign content (proposed defaults)

| Mission | Tutorial and creation | Trial | Reward / next |
|---|---|---|---|
| 1. First Contact | Activate mining Pod; inspect, delete, recreate; build platform | 45s; single known breakdown, manual recovery acceptable | first production; unlock Deployment |
| 2. The Awakening | Declare 2–3 miners, see scheduler and ReplicaSet | 60s; delete managed Pod; required auto recovery | Phoenix; advance year 10; Blueprint Library |
| 3. The First Drop | Connect extraction/refinery with Service; use reusable blueprint | 90s; one Pod failure, continuous demand | water unlock; advance year 20 |
| 4. The Red Silence | Learn requests/limits, probes, scale; diagnose unready machine | 120s; frozen process and readiness failure, staged | resilient production; advance year 30 |
| 5. Genesis | Learn HPA and spare capacity; expand lake | 180s; demand surge and known node disruption (teach before trial) | first lake and vegetation; title, end of MVP |

Each first-use lesson runs untimed, in reversible practice state; demonstrate via action and observation, not quiz gates. If node failure or HPA is not ready by milestone, substitute a previously taught hazard and record scope cut. Additional PV/PVC mission is stretch, not blocker. Timeline jumps only after player advances; no forced intermission after replay. Mission tuning parameters editable in content; default Explorer permits pause.

## 15. Implementation milestones and acceptance gates

**M0 — bootstrap and contract**
- Inspect existing repo first; if empty, scaffold Vite React TS, install dependencies, scripts, lockfile, lint/typecheck, test/build, README, progress/backlog. No global installs required for game.
- Minimal pixel canvas + HUD starts locally. Unit test harness passes. Record environment versions and setup commands. Gate: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` (non-watch), `npm run build` pass; browser opens without error. Set a script `test:e2e` when browser tests added.

**M1 — deterministic simulation**
- API store, commands, clock/PRNG, Node/Pod/Deployment/ReplicaSet, resource requests, scheduler, kubelet, events and command formatting. Test bare deletion vs replacement, Pending from resource shortage, owner refs, status derivation, deterministic IDs/seeds. Gate: two executions of same inputs/seed give equal canonical snapshots; invalid commands do not mutate state or credits.

**M2 — playable construction and tactile panel**
- One map, tile metadata, node placement, capacity budget, pixel robots, scheduling/recovery animation, optional HUD, console, K4 text, manual panel. Tutorial M1/M2 content. Gate: mouse/keyboard complete bare Pod → managed replicas; no manual pod drag; help is readable; same actions yield expected manifests. No production art needed.

**M3 — readiness and first trial (Phase 1A gate)**
- Readiness rules, stability window, checkpoint, seeded hazard queue, trial clock, objective sampling, result, retry. Use first two missions. Basic save/load. Gate: fragile layout is eligible with warning; failed trial restored exactly; good configuration survives; paused timer freezes; no duplicate rewards; same seed gives same events. Ask owner to play two missions before expanding. If not enjoyable, iterate rather than add content.

**M4 — production, Services, blueprints**
- Mining/water chain, label selector/endpoints, actual throughput, reusable library, proper unlocks, physical terrain reward. Gate: unready endpoints receive no new traffic; downstream production suffers if required path missing; blueprint reapplies without runtime IDs or bypass; visible lake progress.

**M5 — campaign and persistence**
- Suspended animation, decade jump, growth, tabloid, five missions, reward ledger, named saves, versioned checkpoints, replay isolation, export/import. Gate: no offline advancement; no reroll after reload; duplicate rewards rejected; replay returns to unchanged current colony (except ledger); corrupted saves handled; jump explicitly confirmed.

**M6 — richer automation and presentation**
- Requests/limits, probes, HPA, node loss, difficulty modifiers, layered music, accessibility, final mission. Gate: liveness restarts container; readiness changes endpoints; HPA modifies desired count without exceeding capacity; node loss produces explained delay; resource constraints prevent impossible scheduling; no unavailable controls. Scope cut advanced features if needed.

**M7 — playtest and release candidate**
- Run all checks, browser smoke tests, keyboard/audio/accessibility review, deterministic scenario regression and save migration tests. Test with 3–5 young adults who have never used Kubernetes (with appropriate consent). Measure first success time, hint usage, retries, confusion, voluntary replay, comprehension via explain-back. Targets are hypotheses: tutorial completed without teacher intervention, first success within 10–20 minutes, most can explain desired vs observed state, some voluntarily retry. Capture feedback, prioritise friction, adjust data not core architecture where possible.

### Cross-cutting tests

- Boundary cases: zero demand, zero nodes, pending replica, concurrent failures, maximum capacity, invalid tile, overspend, invalid blueprint, unsupported save version, aborted trial, browser tab hidden, repeated reward claim.
- Integration: user places node, creates Deployment, sees scheduler placement, starts eligible trial, automatic replacement, reward, advance, news, reload, replay. Verify console strings and manifest shape against representative real Kubernetes syntax; never invoke real kubectl.
- UI test: no console errors; controls have accessible names, focus, disabled explanation; lamp meaning not colour alone; reduced motion; audio muted persists; all help can close; small desktop viewport usable.

## 16. Codex local workflow

Use the project folder as the VS Code workspace and source of truth. Place this file at `docs/PHASE1_PLAN.md`, original SDD under `docs/archive/`, root `AGENTS.md` with working rules, `docs/PROGRESS.md` and `docs/FEATURE_LOG.md`. If the project already exists, inspect it; do not overwrite, reset or re-scaffold blindly. No Git push, cloud deployment, credentials or unrelated edits unless requested. Use separate commits per approved milestone; run checks and review diffs. Prefer small vertical slices over generating all future features.

Suggested scripts after M0: `npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e` when available. Ensure `npm test` exits (Vitest run). Keep local dev server on localhost. No Docker, Kubernetes, database or AI API key required for game. Codex may use its own configured model service; local execution does not mean model inference is local.

### First Codex task (paste verbatim)

Read AGENTS.md, docs/PHASE1_PLAN.md and the archived original SDD if present. Inspect the repository and installed tooling. Implement M0 only, preserving any existing work. Establish compatible TypeScript/Vite/React/Phaser/Zod/yaml/Vitest project, a minimal fixed-view Mars canvas and optional HUD shell, validation scripts and one smoke/unit test. Do not implement later milestones or introduce any backend, MCP, live Kubernetes, real kubectl or external AI service. Use original placeholder graphics. Run the available checks, fix failures, report commands and outcomes, and update docs/PROGRESS.md and docs/FEATURE_LOG.md with actual decisions/blockers. Stop at M0 acceptance gate for my review; do not commit or push without my approval.

### Subsequent task pattern

Read AGENTS.md, Phase 1 plan and progress. Implement only the next approved milestone. First inspect prior work; list acceptance criteria and relevant tests; preserve validated behaviour. Add tests with the change, run all available quality checks, fix failures and update progress with evidence. Report scope changes and stop at the milestone gate. No unrelated refactors or speculative backlog implementation.

## 17. Feature log / open decisions

Deferred: Europa; all later ages and detailed populations; externally connected AI/MCP with Observer/Copilot/Autonomous tiers and learning safeguards; live LLM companion; deep voice recordings; cloud sync and accounts; online leaderboards; multiplayer; expanded blueprint graph; advanced storage, topology, rollouts/PDB; deeper art and sound; accessibility improvements beyond baseline; scientific terraforming simulation.

Open playtest decisions: exact duration/grace/thresholds; whether phase 1A needs two or three nodes; top-down tile size; whether paid emergency builds are worth keeping; number of help hints; difficulty and economy balance; reward pacing; time jump cadence; whether HPA and node failure fit Phase 1B; technical HUD default. Do not treat proposed figures as user-approved final balance.

**Immediate next step:** build M0 and M1, then M2/M3 to establish first playable loop. Stop and personally play it before building the rest. The first lake, not a complete civilisation, is the Phase 1 finish line.
