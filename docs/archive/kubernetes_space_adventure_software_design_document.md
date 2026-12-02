# Software Design Document: Kubernetes Space Adventure

> **Revision 2** (2026-12-01). See [§10 Revision Notes](#10-revision-notes) for what changed from v1.

## 1. Executive Summary & Core Vision
**Kubernetes Space Adventure** is an educational 2D real-time strategy game. The player manages, scales and defends a space station that stands in for a distributed infrastructure, while cosmic chaos-engineering hazards attack it. Players work entirely through point-and-click context menus on the station, and every action prints the matching `kubectl` command and its simulated output in a **Command Frame**. Along the way they pick up Kubernetes architecture, declarative state management and `kubectl` syntax, with no live cluster behind the game.

### Core Design Pillars
* **Zero-Backend Simulation:** The client simulates all cluster state, controllers, pod lifecycles, scheduling and traffic routing, using a deterministic, seeded simulation.
* **Tactile Spatial Metaphors:** Abstract cloud-native concepts map to physical space station infrastructure.
* **Point-to-Syntax Bridge:** The player never types commands. They click the canvas or an object, pick an action from a context menu, and the Command Frame at the bottom of the screen prints the `kubectl` command a real cluster would accept, followed by its simulated output. The output uses real `kubectl` formatting. Teaching narration appears on separate, visibly styled lines so it's never mistaken for real tool output.
* **Visible Declarative Control:** Players declare *desired state*, such as "3 replicas" or "500Mi limit", and then watch controllers keep converging on it. Deployments have an on-canvas desired/current counter. Drift triggers alarms and notifications, and the self-healing is animated. The scheduler's placement decisions are animated and explained, not chosen by the player.
* **Inspectable Objects:** Every object has a Manifest view (`kubectl get -o yaml` style), so players connect the visual metaphor to the real API object.

---

## 2. Tech Stack & Architecture

### 2.1 Stack (decided)
| Concern | Choice | Rationale |
| :--- | :--- | :--- |
| Language | TypeScript (strict) | One language across the simulation, canvas and UI. |
| Build / dev server | Vite | Fast HMR. Handles Phaser and React with little config. |
| Canvas rendering | **Phaser 3** | Scenes, camera pan/zoom, tweens for the scheduler and traffic animations, sprite atlases, input. No physics engine needed. |
| HUD / panels | **React** (DOM overlay) | Hypervisor tree, tables, YAML manifest, event log, Command Frame and context menus all need sharp text and rich layout. |
| Schemas & validation | **zod** | One source of truth for runtime validation, TS types (`z.infer`) and generated JSON Schema (`z.toJSONSchema`) for level files and objects. |
| YAML rendering | `yaml` package | Manifest panel and `kubectl apply -f` previews. |
| Tests | Vitest | The simulation core is pure TypeScript and fully unit- and scenario-testable. |

### 2.2 Layered Architecture
```
┌──────────────────────────── React App (DOM) ─────────────────────────────┐
│  Hypervisor (Cluster State │ Event Log │ Manifest)   Context Menu   Toasts │
│  ┌────────────────────── Phaser Game (canvas) ──────────────────────┐    │
│  │  Station map · Nodes · Pods · Bays · Conduits · Traffic packets  │    │
│  └───────────────────────────────────────────────────────────────────┘    │
│  Command Frame (kubectl + stdout + narration)                             │
└───────────────▲──────────────────────────────────────▲───────────────────┘
                │ subscribe (read-only snapshots)       │ dispatch(Command)
┌───────────────┴──────────────────────────────────────┴───────────────────┐
│                     Simulation Core (pure TS, no UI deps)                 │
│  Command pipeline → Admission → API Store (objects + watch) → Controllers │
│  Clock (fixed timestep) · Seeded RNG · Event recorder · Chaos · Traffic   │
└───────────────────────────────────────────────────────────────────────────┘
```

**Rules that keep the design flexible:**
1. **The simulation core has no Phaser or React imports.** It runs headless in tests, and the renderers can be swapped.
2. **One command pipeline.** Every player action becomes a typed `Command` (a discriminated union, e.g. `{ type: 'createDeployment', name, image, replicas }`). The pipeline then:
   1. *Admission* validates the command: is the action unlocked in this level, are the names unique, are the values legal?
   2. The command is applied to the API Store.
   3. A `CommandRecord` is written: the `kubectl` string, simulated stdout/stderr and narration lines, all produced by a pure `formatKubectl(command, result)` function.
   4. Controllers reconcile on later ticks.
3. **Objects follow Kubernetes shapes.** Each object has `apiVersion / kind / metadata / spec / status`. The Manifest panel shows them nearly as-is, and adding a kind follows real Kubernetes patterns. Game-only data (sprite slot, health bar) lives in a separate `game` field that the Manifest view hides.
4. **The API Store mirrors the real apiserver.** It's an in-memory object store keyed by `kind/namespace/name`, with `resourceVersion`, `ownerReferences`, label selectors and a **watch** API. Controllers are *level-triggered reconcilers*: each tick they read the store, compare desired with observed state, and write back through the same API. This mirrors how Kubernetes actually works, which makes it a lesson in itself.
5. **Kind registry.** Adding an entity means registering one module:
   ```ts
   registerKind({
     kind: 'Deployment',
     apiVersion: 'apps/v1',
     schema,            // zod
     controller,        // optional reconciler
     printers,          // kubectl get/describe formatting
     view,              // Phaser sprite factory + React panel renderer
   });
   ```
   This is how the entity progression in §5.4 is delivered one kind at a time.
6. **Deterministic time.** The simulation runs on a fixed timestep that is separate from rendering. The tick rate is configurable; a 1 Hz controller reconcile with a faster traffic/animation step is the starting point. All randomness comes from a seeded PRNG stored in the state, so a level and seed reproduce the same chaos. That makes tests and replays possible and helps debugging. Pause and speed controls come for free.
7. **Renderers are read-only.** Phaser and React subscribe to store snapshots (React through `useSyncExternalStore` with selectors) and never mutate state. Phaser interpolates between ticks for smooth animation.
8. **Phaser and React stay loosely coupled.** Phaser emits UI intents on a small UI bus (`objectClicked {ref, screenX, screenY}`). React renders the context menu at those coordinates and dispatches the resulting `Command`. Clicking an entry in the Hypervisor sends `focusObject {ref}` back to Phaser, which pans the camera to it.

### 2.3 Source Layout
```
src/
  sim/                  # pure TypeScript simulation, no UI imports
    api/                # object schemas (zod), store, watch, selectors
    kinds/              # one folder per kind: schema, controller, printers
    controllers/        # scheduler, kubelet, replicaset, deployment, endpoints, pv-binder, hpa, node-lifecycle
    commands/           # Command union, admission, apply
    kubectl/            # Command → kubectl string, stdout printers, narration
    chaos/              # hazard spawners (seeded)
    traffic/            # packet generation and routing
    level/              # level schema, loader, objective evaluator
    clock.ts  rng.ts  events.ts
  game/                 # Phaser scenes, sprites, view-models
  ui/                   # React: Hypervisor, CommandFrame, ContextMenu, Toasts
  levels/               # level data files (validated by sim/level schema)
tests/                  # Vitest unit + scenario tests against sim/
```

---

## 3. Spatial Metaphors & Game Entities

| Kubernetes Concept | Space Station Metaphor | Visual & Gameplay Behavior |
| :--- | :--- | :--- |
| **Cluster** | Orbital Space Sector | The whole bounded map for a level. |
| **Node (EC2 instance)** | Station Deck Platform | Deck with slots and two gauges, CPU (Solar Power) and Memory (Oxygen/Coolant), drawn from *allocatable* capacity. A cordoned deck shows hazard striping. A `NotReady` deck goes dark. |
| **Pod** | Compute Module | Module docked on a deck. Its status color **and** icon follow the `kubectl` STATUS column (see §5.3). |
| **Scheduler** | Placement Crane | Carries each new module from its fabrication bay to the deck the scheduler picked. Narration explains the choice. A module with no valid deck hovers at the bay (`Pending`). |
| **Deployment** | Fabrication Bay (orbital tier) | Shows `desired / ready` (e.g. `2/3`). When ready drops below desired, the bay sounds an alarm and visibly fabricates a replacement. |
| **ReplicaSet** | Bay Production Line | Shown inside the bay. A rollout or a change to the pod template creates a new line. |
| **Labels / Selectors** | Module Tags / Conduit Filters | Tags on modules. A conduit only attaches to modules whose tags match its filter. |
| **Service (ClusterIP)** | Internal Energy Conduit | Beam routing traffic packets between tiers to *ready* endpoints only. |
| **Service (LoadBalancer)** | Docking Gate | Exposes the frontend to incoming traffic from the Space Gate. |
| **Endpoints / EndpointSlice** | Conduit Taps | Visible taps on each ready module a conduit feeds. They vanish when a module stops being ready. |
| **ConfigMap** | Configuration Core | Plain-text plug-in core. If a pod needs a missing core, the pod shows `CreateContainerConfigError`. |
| **Secret** | Encrypted Data Core | Sealed plug-in core for credentials. Same missing-core failure as a ConfigMap. |
| **PersistentVolumeClaim** | Cryo-Storage Request | Requisition slip attached to the database bay. |
| **PersistentVolume** | Cryo-Storage Tank | Zone-bound tank (EBS semantics, `ReadWriteOnce`). It can only tether to modules on decks in the same zone. |
| **StorageClass** | Cryo Foundry | Builds tanks on demand in the zone where the consuming pod lands (`WaitForFirstConsumer`). |
| **HorizontalPodAutoscaler** | Bay Autopilot | Adjusts the bay's desired count from CPU telemetry. |
| **PodDisruptionBudget** | Minimum Crew Order | Blocks a drain from evicting below the protected count. |
| **Event** | Station Alarm / Notification | `Warning` events raise an alarm on the affected object and a toast. `Normal` events show as quiet notifications. Every event goes to the Event Log. |
| **Chaos Engineering** | Cosmic Hazards | **Chaos Comets:** random pod deletion. **Alien Glitches:** container memory leak or CPU spike. **Solar Flares:** a node goes `NotReady` and Hypervisor telemetry is disrupted. |

---

## 4. Screen Layout & Camera
Proportions below are starting points to tune during playtesting.

### 4.1 Layout (top to bottom)
1. **Hypervisor Panel (top, collapsible):** Semi-transparent tactical overlay with three tabs:
   * *Cluster State:* Tree/table of Nodes → Pods, Deployments → ReplicaSets → Pods, Services → Endpoints, with CPU/memory bars. Clicking a row selects the object and focuses the camera on it.
   * *Event Log:* Scrolling `kubectl get events` style stream (`TYPE`, `REASON`, `OBJECT`, `MESSAGE`).
   * *Manifest:* YAML of the selected object (`kubectl get <kind> <name> -o yaml` style, game fields hidden). Fields that changed in the last action are highlighted briefly, so the declarative effect of each action is visible. Read-only.
   * Collapsing the panel gives its space to the canvas.
2. **Station Canvas (middle):** The playable 2D map.
3. **Command Frame (bottom, persistent):** Green-on-black terminal (`#00FF41` on `#0D0208`) with a short scrollback of recent `CommandRecord`s. Each record contains:
   ```
   $ <kubectl command>
   <real-format stdout/stderr>
   # ⟳ <narration explaining what the cluster is doing>   ← dimmer color, italic
   ```
   It expands on demand for long output (`describe`, `logs`).

### 4.2 Map & Camera
* **No player avatar.** The player acts directly through context menus. The camera is controlled with drag-to-pan, wheel/pinch zoom and the Hypervisor "focus" action, and it is clamped to the map bounds.
* **Bounded map** of about 2× viewport width × 2× canvas height:
  * **Orbital tier (upper):** the Space Gate, Fabrication Bays (Deployments) and the Cryo Foundry.
  * **Deck tier (lower):** Node platforms grouped by availability zone, with storage tanks docked beside them.
  * Conduits (Services) are drawn as beams between tiers.
* Infrastructure is non-colliding. There's no physics; the map is purely visual plus click targets.

---

## 5. Simulation Data Model

### 5.1 Top-Level Simulation State
```ts
interface SimState {
  levelId: string;
  seed: number;
  rngState: number;
  clock: { tick: number; simTimeMs: number; speed: 0 | 1 | 2 | 4 };
  objects: ObjectStore;          // kind → namespace/name → object
  events: K8sEvent[];            // Event objects (also queryable as kind Event)
  commandLog: CommandRecord[];   // what the Command Frame shows
  traffic: { generatedPerSec: number; delivered: number; dropped: number };
  progress: { missionId: string; objectives: Record<string, 'pending' | 'done' | 'failed'> };
}
```

### 5.2 Object Shape
All objects share Kubernetes metadata. The `zod` schemas in `src/sim/kinds/*` are canonical; the JSON Schema for tools and level files is generated from them.

```ts
interface ObjectMeta {
  name: string;
  namespace?: string;                    // 'default' for namespaced kinds
  uid: string;
  resourceVersion: string;
  creationTimestamp: string;             // sim time, ISO-formatted
  deletionTimestamp?: string;            // set → kubectl shows "Terminating"
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  ownerReferences?: { kind: string; name: string; uid: string; controller: true }[];
}

interface K8sObject<Kind extends string, Spec, Status> {
  apiVersion: string;
  kind: Kind;
  metadata: ObjectMeta;
  spec: Spec;
  status: Status;
  game?: { slot?: { x: number; y: number }; health?: number };  // hidden in Manifest
}
```

**Node** (`v1`)
```ts
spec:   { unschedulable?: boolean;                 // true = cordoned
          taints?: Taint[] }                       // introduced in L5
status: { capacity:    { cpu: string; memory: string; pods: string };   // from instance-type table
          allocatable: { cpu: string; memory: string; pods: string };   // capacity − system reserved
          conditions:  { type: 'Ready'; status: 'True' | 'False' | 'Unknown'; reason?: string }[] }
labels: { 'node.kubernetes.io/instance-type': 't3.medium',
          'topology.kubernetes.io/zone': 'us-east-1a' }
```
`kubectl get nodes` STATUS is derived. It reads `Ready`, `NotReady` or `Ready,SchedulingDisabled` when cordoned.

Instance-type table (sim data): `t3.small` 2 vCPU / 2 GiB · `t3.medium` 2 / 4 GiB · `t3.large` 2 / 8 GiB · `m5.large` 2 / 8 GiB · `m5.xlarge` 4 / 16 GiB.

**Pod** (`v1`)
```ts
spec: { nodeName?: string;                         // set by the scheduler, never by the player
        containers: { name: string; image: string;
                      resources?: { requests?: Res; limits?: Res };
                      envFrom?: ({ configMapRef: Ref } | { secretRef: Ref })[];
                      livenessProbe?: Probe; readinessProbe?: Probe }[];
        volumes?: { name: string; persistentVolumeClaim: { claimName: string } }[] }
status: { phase: 'Pending' | 'Running' | 'Succeeded' | 'Failed' | 'Unknown';
          reason?: 'Evicted';
          conditions: { type: 'PodScheduled' | 'Ready'; status: 'True' | 'False'; reason?: string }[];
          containerStatuses: { name: string; ready: boolean; restartCount: number;
            state: { running: {} }
                 | { waiting: { reason: 'ContainerCreating' | 'CrashLoopBackOff'
                                      | 'CreateContainerConfigError' | 'ImagePullBackOff' } }
                 | { terminated: { reason: 'OOMKilled' | 'Error' | 'Completed'; exitCode: number } };
            lastState?: { terminated?: { reason: string; exitCode: number } } }[] }
```

**Deployment** (`apps/v1`) uses the standard `spec.replicas`, `spec.selector`, `spec.template`, `spec.strategy` (`RollingUpdate` | `Recreate`), and `status.replicas / readyReplicas / updatedReplicas / availableReplicas`. Ready counts are always *computed* by controllers and never set directly.

**Service** (`v1`) uses `spec.type` (`ClusterIP` | `LoadBalancer`), `spec.selector` (labels), and `spec.ports[{ port, targetPort }]`. Endpoints are **derived** by the endpoints controller from ready pods that match the selector. There's no stored `connected` flag.

Other kinds (ConfigMap, Secret, PVC, PV, StorageClass, HPA, PDB, Event) follow their real `v1`, `storage.k8s.io/v1`, `autoscaling/v2` and `policy/v1` shapes, trimmed to the fields the game uses.

### 5.3 Pod Display Status (kubectl STATUS column)
The canvas and `kubectl get pods` both derive the displayed status with the same function, in priority order:

| Condition | Displayed STATUS | Canvas cue (color + icon) |
| :--- | :--- | :--- |
| `metadata.deletionTimestamp` set | `Terminating` | grey, fading |
| `status.reason == 'Evicted'` | `Evicted` | grey, ejected |
| unscheduled | `Pending` | amber, hovering at bay |
| waiting `ContainerCreating` | `ContainerCreating` | amber, assembling |
| waiting `CreateContainerConfigError` | `CreateContainerConfigError` | red, missing-core icon |
| waiting `CrashLoopBackOff` | `CrashLoopBackOff` | red, sparking |
| waiting `ImagePullBackOff` | `ImagePullBackOff` | red, cargo-missing icon |
| terminated `OOMKilled` | `OOMKilled` | red, overheated |
| terminated `Error` | `Error` | red |
| running, not ready | `Running` (READY `0/1`) | green outline, no conduit tap |
| running, ready | `Running` (READY `1/1`) | solid green |

### 5.4 Entity Introduction Progression
Each level is split into **missions**, and each mission introduces one new kind or concept. Each row is one kind-registry module (§2.2), so a mission ships with its own code.

| Mission | New kind / concept | Controller(s) added | Player learns |
| :--- | :--- | :--- | :--- |
| **1.1** | Node, Pod, Event, container logs | kubelet (container lifecycle), event recorder | A Pod runs on a Node. Reading `logs` and `describe`. |
| **1.2** | Bare Pod lifecycle | — | A deleted bare Pod does **not** come back. You recreate it yourself. |
| **2.1** | Deployment + ReplicaSet, labels, ownerReferences | deployment, replicaset | Desired state: the bay keeps `N` replicas alive by itself. |
| **2.2** | Scheduler decisions, `Pending` / `FailedScheduling` | scheduler (filter by requests, unschedulable, affinity; score by least-allocated) | The scheduler places pods, and capacity limits apply. |
| **2.3** | Service `ClusterIP` + Endpoints | endpoints | Selectors connect tiers. Only ready pods get traffic. |
| **2.4** | Service `LoadBalancer` | traffic router (gate → services) | Exposing the frontend to outside traffic. |
| **3.1** | ConfigMap | admission check in kubelet | Missing config → `CreateContainerConfigError`. |
| **3.2** | Secret | (same) | Credentials belong in Secrets, not ConfigMaps. |
| **3.3** | PVC, PV, StorageClass | pv-binder, dynamic provisioner | Claims bind to volumes. Volumes are zone-bound. Data survives pod restarts. |
| **4.1** | `resources.requests` / `limits`, `kubectl top` | metrics (sim) | Limits contain a noisy neighbor. Requests drive scheduling. |
| **4.2** | Liveness / readiness probes | kubelet probes | Liveness restarts hung containers. Readiness pulls a pod out of the conduit. |
| **4.3** | HorizontalPodAutoscaler | hpa | Autoscaling on CPU under load. |
| **5.1** | cordon / uncordon (`spec.unschedulable`) | — | Stopping new placements on a node. |
| **5.2** | drain + PodDisruptionBudget | eviction API | Safe, budgeted evacuation of a node. |
| **5.3** | Node `NotReady`, taints, PV node affinity | node-lifecycle (taint-based eviction) | What happens when a node dies, and why storage zones matter. |
| **6.x** | — (integration) | chaos engine (multi-vector) | Running everything under pressure. |

Deferred to future levels: StatefulSet (production databases), DaemonSet, Ingress, NetworkPolicy, rollouts and rollbacks, namespaces and RBAC.

### 5.5 Level Definition Schema
Level files are data validated by the `zod` level schema:
```ts
interface LevelDef {
  id: string; title: string; tier: 'beginner' | 'intermediate' | 'advanced';
  seed: number;
  initialObjects: K8sObject[];                       // nodes, pre-existing pods, etc.
  missions: {
    id: string;                                       // e.g. "2.3"
    introduces: string[];                             // kinds/concepts, for the codex/briefing
    unlockedActions: ActionId[];                      // menu items available in this mission
    briefing: string;
    objectives: Objective[];                          // predicate over SimState, e.g. deploymentReady('api-gateway', 2)
    scriptedEvents?: { atSimTimeMs: number; hazard: HazardSpec }[];
  }[];
  chaos?: { hazards: HazardSpec[]; intensity: number };
  winWhen: Objective[]; loseWhen?: Objective[];
}
```
Win/lose thresholds, scoring and SLA targets are set during playtesting (see §8).

---

## 6. Interaction Mechanics: Context Menus & `kubectl` Grammar

The player clicks an object or empty slot, a context menu opens near the cursor, and the player picks an action (filling in a small form if the action takes values). This produces a `Command`. The Command Frame then prints the real `kubectl` command, real-format output, and narration (`# ⟳ …`). Only actions unlocked in the current mission appear.

### 6.1 Empty Deck Slot or Empty Space (Build Menu)
The clicked slot is an **entry point, not a placement choice**. The scheduler decides where pods go, and the Placement Crane animates it.

* **`[Run Pod]`** (L1 only)
  ```bash
  $ kubectl run frontend-web --image=nginx:alpine --port=80
  pod/frontend-web created
  # ⟳ Scheduler assigned frontend-web to ec2-worker-1a-01 (only Ready node with capacity)
  ```
* **`[Create Deployment]`**: the form takes name/tier, image (preset list) and replicas (stepper).
  ```bash
  $ kubectl create deployment api-gateway --image=node:20-slim --replicas=2
  deployment.apps/api-gateway created
  # ⟳ Deployment created ReplicaSet api-gateway-7d8f9c5b6 → 2 pods fabricating
  # ⟳ Scheduler: api-gateway-7d8f9c5b6-x92kq → ec2-worker-1a-01, api-gateway-7d8f9c5b6-p4m7n → ec2-worker-1b-01 (least allocated)
  ```
  If no node fits:
  ```bash
  # ⟳ Warning FailedScheduling: 0/2 nodes are available: 2 Insufficient cpu.
  ```
* **`[Create ConfigMap]`** (L3)
  ```bash
  $ kubectl create configmap api-config --from-literal=DB_HOST=postgres-db --from-literal=DB_PORT=5432
  configmap/api-config created
  ```
* **`[Create Secret]`** (L3)
  ```bash
  $ kubectl create secret generic pg-credentials --from-literal=POSTGRES_PASSWORD=********
  secret/pg-credentials created
  ```
* **`[Request Cryo-Storage]`** (L3): the Manifest panel previews the PVC YAML.
  ```bash
  $ kubectl apply -f pg-data-pvc.yaml
  persistentvolumeclaim/pg-data created
  # ⟳ StorageClass gp3 uses WaitForFirstConsumer: volume will be provisioned in the zone where postgres-db is scheduled
  ```

### 6.2 Pod (Inspect & Repair Menu)
* **`[Logs]`**
  ```bash
  $ kubectl logs api-gateway-7d8f9c5b6-x92kq
  [INFO] 14:22:01 GET /api/v1/status 200 OK (12ms)
  ```
  For a crashing pod, the menu offers **`[Logs (previous crash)]`**:
  ```bash
  $ kubectl logs postgres-db-55b4c8d7f-m11pz --previous
  FATAL:  could not open data directory "/var/lib/postgresql/data": No such file or directory
  ```
* **`[Describe]`**: `kubectl describe pod <name>`. The output (Conditions, Events, Last State) shows in the expanded Command Frame.
* **`[Delete]`**
  ```bash
  $ kubectl delete pod api-gateway-7d8f9c5b6-x92kq
  pod "api-gateway-7d8f9c5b6-x92kq" deleted
  # ⟳ ReplicaSet api-gateway-7d8f9c5b6 sees 1/2 → creating replacement
  ```
* **`[View Manifest]`**: opens the Manifest tab.
* **`[Go to Deployment]`**: only for pods with an owner. It selects the owning Fabrication Bay. Scaling happens on the Deployment, not the Pod.

### 6.3 Fabrication Bay (Deployment Menu)
* **`[Scale]`**
  ```bash
  $ kubectl scale deployment/api-gateway --replicas=3
  deployment.apps/api-gateway scaled
  ```
* **`[Expose as Internal Conduit]`** (L2)
  ```bash
  $ kubectl expose deployment api-gateway --port=80 --target-port=3000
  service/api-gateway exposed
  ```
* **`[Expose via Docking Gate]`** (L2, frontend)
  ```bash
  $ kubectl expose deployment frontend-web --type=LoadBalancer --port=80
  service/frontend-web exposed
  ```
* **`[Attach Config / Secret / Storage]`** (L3): edits the pod template. The Manifest panel shows the diff.
  ```bash
  $ kubectl apply -f api-gateway.yaml
  deployment.apps/api-gateway configured
  # ⟳ Pod template changed → new ReplicaSet api-gateway-5f6c7d8e9 rolling out
  ```
* **`[Set Resources]`** (L4)
  ```bash
  $ kubectl set resources deployment api-gateway --requests=cpu=250m,memory=256Mi --limits=cpu=500m,memory=512Mi
  deployment.apps/api-gateway resource requirements updated
  ```
* **`[Add Health Probes]`** (L4): applied as a manifest (`kubectl apply -f`), because probes have no imperative `kubectl` command.
* **`[Enable Autopilot]`** (L4)
  ```bash
  $ kubectl autoscale deployment api-gateway --cpu-percent=70 --min=2 --max=6
  horizontalpodautoscaler.autoscaling/api-gateway autoscaled
  ```
* **`[Delete]`**, **`[View Manifest]`**

### 6.4 Conduit (Service Menu)
* **`[Describe]`**, **`[Show Endpoints]`** (`kubectl get endpoints api-gateway`), **`[Delete]`**, **`[View Manifest]`**

### 6.5 Deck Platform (Node Menu)
* **`[Describe]`**, **`[Top]`** (L4: `kubectl top node <name>`)
* **`[Cordon]` / `[Uncordon]`** (L5)
  ```bash
  $ kubectl cordon ec2-worker-1a-01
  node/ec2-worker-1a-01 cordoned
  ```
* **`[Drain]`** (L5)
  ```bash
  $ kubectl drain ec2-worker-1a-01 --ignore-daemonsets --delete-emptydir-data
  node/ec2-worker-1a-01 cordoned
  evicting pod default/api-gateway-7d8f9c5b6-x92kq
  evicting pod default/postgres-db-55b4c8d7f-m11pz
  pod/api-gateway-7d8f9c5b6-x92kq evicted
  pod/postgres-db-55b4c8d7f-m11pz evicted
  node/ec2-worker-1a-01 drained
  # ⟳ ReplicaSets recreate evicted pods; scheduler places them on remaining schedulable nodes
  ```
* **`[Protect with Minimum Crew]`** (L5, from the Deployment menu)
  ```bash
  $ kubectl create poddisruptionbudget api-pdb --selector=app=api-gateway --min-available=1
  poddisruptionbudget.policy/api-pdb created
  ```

### 6.6 Declarative Feedback Loop (all levels from 2.1)
* Each Fabrication Bay displays `ready / desired`. When they differ, the bay shows an **alarm state**, a toast appears, and a `Warning` or `Normal` event is logged.
* Reconciliation is animated: the bay fabricates, the crane carries the module, the module assembles (`ContainerCreating`), and it turns green once `Running` and ready. Then the counter updates and the alarm clears.
* The Manifest panel highlights `spec` (what you declared) separately from `status` (what the cluster observed), so the gap between the two is visible.

### 6.7 Simulated Time vs. Real Defaults
The simulation compresses Kubernetes timings (back-off, node-monitor grace period, the 300 s taint-based eviction toleration) to keep play moving. When a compressed timing matters, the narration states the real default, e.g. `# ⟳ (real clusters wait ~5 min before evicting pods from a NotReady node)`.

---

## 7. Campaign Progression

### Tier 1: Beginner
* **Level 1: The Single Tank Leak (Pods & Logs)**: missions 1.1–1.2
  * *Architecture:* 1 node (`t3.small`, `us-east-1a`), 1 bare frontend Pod.
  * *Objective:* A micrometeorite damages the module and it enters `CrashLoopBackOff`. Inspect `logs --previous` and `describe`, delete the broken Pod, and notice that nothing replaces it. Then run a fresh Pod.
  * *Chaos:* None (one scripted failure).
* **Level 2: Service Routing & Replication (Deployments, Scheduler & Services)**: missions 2.1–2.4
  * *Architecture:* 2 nodes (`t3.medium`, `us-east-1a` / `us-east-1b`), a bare API Pod and a frontend.
  * *Objective:* Traffic packets drop at the Space Gate. Create an `api-gateway` Deployment with 2 replicas and delete the bare API Pod (a Pod can't be converted into a Deployment). Watch the scheduler spread the replicas, and scale past capacity once to see `FailedScheduling`. Connect frontend → API with a ClusterIP Service, then expose the frontend through a LoadBalancer Service.
  * *Chaos:* Low (traffic bursts).

### Tier 2: Intermediate
* **Level 3: Stateful Cryo-Storage (Config, Secrets & Volumes)**: missions 3.1–3.3
  * *Architecture:* 2 nodes across `us-east-1a` / `us-east-1b`, full 3-tier app (frontend, API, Postgres).
  * *Objective:* The API is stuck in `CreateContainerConfigError`; create the missing `api-config` ConfigMap. Postgres needs credentials; create the `pg-credentials` Secret, *not* a ConfigMap. Request storage with a PVC so the StorageClass provisions a zone-bound volume, then attach it to the database Deployment (`replicas: 1`, `strategy: Recreate`, required for a `ReadWriteOnce` volume). Narration notes that production databases usually use StatefulSets, which arrive in a future level.
  * *Chaos:* Moderate (Chaos Comets delete random stateless pods, showing ReplicaSet self-healing).
* **Level 4: Alien Memory Leaks (Resources, Probes & HPA)**: missions 4.1–4.3
  * *Architecture:* 2 nodes (`t3.large`), full 3-tier app under load.
  * *Objective:* An **Alien Glitch** makes one API container leak memory. With no limits set, it starves its node: neighboring pods get evicted under node memory pressure, and the frontend fails as well. Set requests and limits so that only the leaking container is `OOMKilled` and restarted while its neighbors stay healthy. Add a readiness probe so a glitching pod is removed from the conduit before it drops traffic. Add a liveness probe so a hung pod is restarted. Finally, enable the HPA on CPU to absorb a traffic surge.
  * *Chaos:* Moderate–High (periodic Alien Glitches + load surges).

### Tier 3: Advanced
* **Level 5: The Asteroid Belt (Cordon, Drain & Node Failure)**: missions 5.1–5.3
  * *Architecture:* 3 nodes (`m5.large`): `ec2-worker-1a-01`, `ec2-worker-1a-02` (`us-east-1a`), `ec2-worker-1b-01` (`us-east-1b`). Multi-replica 3-tier app. Postgres and its volume live in `us-east-1a`.
  * *Objective:* Asteroids are degrading `ec2-worker-1a-01`. Cordon it, protect the API with a PDB, and drain it before the hull breach. The puzzle is that the Postgres volume is bound to `us-east-1a`, so the database pod can only reschedule onto `ec2-worker-1a-02`. If that node lacks capacity, the pod stays `Pending` with `volume node affinity conflict`. The player must free capacity there first. If the player doesn't drain in time, the node goes `NotReady`, gets tainted, and its pods are evicted after the (compressed) toleration period. That causes more disruption than a planned drain.
  * *Chaos:* High (continuous Chaos Comets + node degradation).
* **Level 6: Final Boss: The Solar Flare Surge (Full Chaos)**: missions 6.x
  * *Architecture:* 3 nodes (`m5.xlarge`), high-availability 3-tier production cluster.
  * *Objective:* Keep all three tiers connected and serving traffic for a timed window through simultaneous **Solar Flares** (nodes go `NotReady`, and the Cluster State view is scrambled, so players rely on the Event Log), **Chaos Comets** and **Alien Glitches**. The traffic-delivery target is set after playtesting Levels 1–5.
  * *Chaos:* Maximum (seeded multi-vector chaos engine).

---

## 8. Tuning, UX & Open Items (deferred until Levels 1–2 are playable)
These are intentionally left loose and will be decided after playtesting the first levels:
* Exact layout proportions, Command Frame height and scrollback length.
* Tick rates, compressed timings and chaos intensity curves.
* Scoring, star ratings, SLA targets and win/lose thresholds per level.
* Touch/mobile support and control scheme beyond mouse (click, drag-pan, wheel-zoom).
* Tutorial/onboarding flow, glossary/codex, save progress, audio and art pipeline.
* Accessibility: status already uses color **and** icon (§5.3). A full pass comes later.

---

## 9. Implementation Milestones for Codex
The goal is a **vertical slice**: get Level 1 playable end to end, then Level 2, then reevaluate before committing to Levels 3–6.

1. **Milestone 1: Simulation Core (headless).** API Store with watch, `resourceVersion` and ownerReferences. Command pipeline (Command union → admission → apply → `CommandRecord`). Fixed-timestep clock, seeded RNG, event recorder. Kinds Node, Pod and Event with the kubelet controller. `kubectl` formatter and printers for `run`, `get`, `describe`, `logs` and `delete pod`. Vitest unit and scenario tests.
2. **Milestone 2: App Shell & HUD.** Vite + React + Phaser mount. Command Frame (command / output / narration styling). Hypervisor with Cluster State, Event Log and Manifest tabs (YAML, game fields hidden, change highlighting). UI bus for object selection and camera focus.
3. **Milestone 3: Station Canvas.** Bounded map with orbital and deck tiers, node platforms with gauges, pod modules with status color and icon, drag-pan / zoom camera with clamping. Click targets emit `objectClicked`, and React shows context menus gated by unlocked actions.
4. **Milestone 4: Level 1 Playable.** Level schema and loader, mission objectives evaluator, scripted micrometeorite failure, missions 1.1–1.2 end to end.
5. **Milestone 5: Level 2 Playable.** Deployment, ReplicaSet, scheduler (with Placement Crane animation and narration), Service and Endpoints controllers, traffic packet simulation, Fabrication Bay desired/ready alarms, missions 2.1–2.4.
6. **Checkpoint: Reevaluate.** Playtest Levels 1–2, settle the §8 items, then plan Levels 3–6 (missions 3.1 onward in §5.4).

---

## 10. Revision Notes
Changes from v1 based on review:
* **Interaction:** The player only uses context menus, never typed commands. The terminal was renamed the **Command Frame** and moved to the **bottom** of the screen. Output uses real `kubectl` formatting, and teaching narration is on separate `# ⟳` lines.
* **Scheduling:** Clicking a slot no longer picks placement. The scheduler places pods, and the Placement Crane animates and explains the choice.
* **Declarative pillar:** Fabrication Bays show desired/ready with alarms, notifications and animated reconciliation. The Manifest panel separates spec from status.
* **Manifest tab** added to the Hypervisor.
* **Avatar removed.** The camera now uses pan/zoom/focus, and arcade physics was dropped.
* **Kubernetes accuracy:** Pod `phase` is separated from the displayed STATUS (adding `CreateContainerConfigError`, `ImagePullBackOff`, `ContainerCreating`, `Evicted`, `Error`). Cordon is modeled as `spec.unschedulable`. DB credentials moved to a **Secret**. L4 reframed: limits contain a noisy neighbor rather than preventing OOMKill, and HPA scales on CPU. L5 reframed: volumes reattach automatically, and the puzzle is zone-bound volumes plus PDB-aware draining. L2 now has the player create a Deployment and delete the bare Pod instead of "converting" it. Drain output, logs `--previous` and pod naming corrected. Node actions moved to their own menu, with uncordon added. Scale moved to the Deployment.
* **Schema:** Replaced with Kubernetes-shaped objects defined in zod, including ReplicaSet, labels/selectors, ownerReferences, PVC, StorageClass, ConfigMap, Secret, HPA, PDB, Events and resource limits. Derived values (`connected`, ready counts) are computed rather than stored. Node capacity now comes from the instance-type table. Added a separate level definition schema and a mission-by-mission entity introduction progression (§5.4).
* **Architecture:** Committed to Phaser 3 + React + TypeScript + Vite + zod. The simulation core is headless and uses the real controller pattern, with a kind registry, a single command pipeline and deterministic seeded time.
* **Tuning/UX/milestones:** Hard numbers (layout percentages, 99.9% SLA, tick rate) relaxed into §8. Milestones restructured into a Level 1 → Level 2 vertical slice followed by a reevaluation checkpoint.
