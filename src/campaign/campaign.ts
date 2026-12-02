import { z } from 'zod'
import { stringify } from 'yaml'
import { createSimulation } from '../sim/simulation'
import { commands } from '../sim/contracts'
import {
  missions,
  platform,
  equipment,
  terrain,
  rules,
  headlines,
} from './content'

const id = z
  .string()
  .max(45)
  .regex(/^[a-z](?:[a-z0-9-]*[a-z0-9])?$/)
const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('tick'), count: z.int().min(1).max(50000) }),
  z.strictObject({ type: z.literal('work'), command: commands }),
  z.strictObject({ type: z.literal('build'), tile: id }),
  z.strictObject({ type: z.literal('service'), target: id }),
  z.strictObject({ type: z.literal('hpa'), target: id }),
  z.strictObject({ type: z.literal('disableHpa') }),
  z.strictObject({ type: z.literal('blueprint'), target: id, name: id }),
  z.strictObject({ type: z.literal('applyBlueprint'), name: id, target: id }),
  z.strictObject({ type: z.literal('start'), acceptRisk: z.boolean() }),
  z.strictObject({ type: z.literal('advance') }),
])
export type Action = z.infer<typeof action>
type Create = Extract<z.infer<typeof commands>, { type: 'createDeployment' }>
type Phase = 'design' | 'trial' | 'won' | 'failed' | 'complete'
const archive = z.strictObject({
  version: z.literal(1),
  seed: z.uint32(),
  actions: z.array(action),
})
export type Archive = z.infer<typeof archive>
const fail = (message: string): never => {
  throw Error(message)
}

export function campaign(seed = 42, difficulty = 1, difficultMission = 0) {
  const rank = () => (state.mission >= difficultMission ? difficulty : 1)
  const sim = createSimulation({
    seed,
    credits: rules.allowance,
    nodes: [{ name: 'landing', allocatable: platform.capacity }],
  })
  const log: Action[] = []
  const state = {
    mission: 0,
    phase: 'design' as Phase,
    allowance: Number(rules.allowance),
    rewards: 0,
    year: 0,
    stable: 0,
    elapsed: 0,
    supplied: 0,
    requested: 0,
    available: 0,
    outage: 0,
    longest: 0,
    ore: 0,
    water: 0,
    energy: 0,
    throughput: 0,
    demand: 1,
    endpoints: [] as string[],
    route: '',
    autoscaler: '',
    targetUid: '',
    incident: '',
    recovered: false,
    intervention: false,
    recoveryTick: 0,
    lake: 0,
    news: headlines[0],
    ledger: [] as string[],
    buildings: [] as { tile: string; started: number; due: number }[],
    milestones: [] as number[],
    blueprints: [] as { name: string; command: Create; service: boolean }[],
    declarations: [] as Create[],
    messages: [] as string[],
    alertedSite: '', alertUntil: 0,
    manifest: '',
    checkpoint: -1,
  }
  function observe() {
    const cluster = sim.snapshot()
    const managed = cluster.pods.filter(
      (p) => p.metadata.ownerReferences?.length,
    )
    const workers = state.mission === 0 ? cluster.pods : managed
    const ready = workers.filter((p) => p.status.containerStatuses[0].ready)
    state.endpoints = ready
      .filter((p) => p.metadata.labels?.app === state.route)
      .map((p) => p.metadata.uid)
    const active =
      state.mission < 2
        ? ready
        : ready.filter((p) => state.endpoints.includes(p.metadata.uid))
    state.throughput = active
      .filter((p) => p.metadata.uid !== state.incident)
      .reduce((sum, p) => {
        const limits = p.spec.containers[0].resources.limits
        return (
          sum +
          (limits ? Math.min(1, parseInt(limits.cpu) / equipment.cpuMillis) : 1)
        )
      }, 0)
    state.energy = cluster.nodes
      .filter((n) => n.status.conditions[0].status === 'True')
      .reduce(
        (sum, n) =>
          sum + parseInt(n.status.allocatable.cpu) / equipment.cpuMillis,
        0,
      )
    state.energy = Math.max(0, state.energy - cluster.pods.filter(p=>p.status.phase==='Running').reduce((n,p)=>n+parseInt(p.spec.containers[0].resources.requests.cpu)/equipment.cpuMillis,0))
    state.ore = Math.max(0, ready.filter((p) => p.metadata.uid !== state.incident).length - (state.mission>=2 ? state.endpoints.length : 0))
    state.water = state.mission >= 2 ? Math.max(0,state.throughput - state.demand) : 0
    return cluster
  }
  function hasCapacity(cluster: ReturnType<typeof sim.snapshot>, request: {cpuMillis:number;memoryMi:number}) {
    return cluster.nodes.some(node => {
      if(node.status.conditions[0].status!=='True') return false
      const placed=cluster.pods.filter(p=>p.spec.nodeName===node.metadata.name).reduce((usage,p)=>{
        usage.cpu+=parseInt(p.spec.containers[0].resources.requests.cpu)
        usage.memory+=parseInt(p.spec.containers[0].resources.requests.memory)
        return usage
      },{cpu:0,memory:0})
      return placed.cpu+request.cpuMillis<=parseInt(node.status.allocatable.cpu) &&
        placed.memory+request.memoryMi<=parseInt(node.status.allocatable.memory)
    })
  }
  function check(cluster = observe()) {
    const mission = missions[state.mission]
    const blockers: string[] = []
    if (state.throughput < mission.demand)
      blockers.push('Production is ' + state.throughput + ' units per second. This mission requires ' + mission.demand + ' units per second.')
    if (state.mission >= 2 && !state.endpoints.length)
      blockers.push('Refinery needs ready Service endpoints')
    if (
      state.mission === 3 &&
      !cluster.pods.some(
        (p) =>
          p.metadata.labels?.app === state.route &&
          p.spec.containers[0].livenessProbe,
      )
    )
      blockers.push('Connect a crew with health probes')
    if (
      state.mission === 4 &&
      (!state.autoscaler || state.autoscaler !== state.route)
    )
      blockers.push('Enable HPA on the refinery crew')
    const warnings: string[] = []
    if (
      new Set(
        cluster.pods
          .filter((p) => p.status.containerStatuses[0].ready)
          .map((p) => p.spec.nodeName),
      ).size < 2
    )
      warnings.push('Production is concentrated on one platform')
    if (cluster.pods.some((p) => !p.spec.nodeName))
      warnings.push('A Pod is waiting for spare capacity')
    return { blockers, warnings }
  }
  function victory() {
    state.phase = 'won'
    const key = missions[state.mission].title
    if (!state.ledger.includes(key)) {
      state.ledger.push(key)
      state.rewards += missions[state.mission].reward * rank()
      if (state.mission >= 2) state.lake += state.mission === 4 ? 3 : 1
    }
    state.messages.push('Trial complete · ' + key)
  }
  function tick() {
    const mission = missions[state.mission]
    let cluster = sim.snapshot()
    for (const build of state.buildings.filter(
      (b) => b.due <= cluster.tick + 1,
    )) {
      const site = terrain.find((t) => t.id === build.tile)!
      sim.installNode({
        name: build.tile,
        allocatable: {
          cpuMillis: equipment.cpuMillis * site.modules,
          memoryMi: equipment.memoryMi * site.modules,
        },
      })
    }
    state.buildings = state.buildings.filter((b) => b.due > cluster.tick + 1)
    if (state.phase === 'trial') {
      state.elapsed++
      if (state.elapsed === rules.beat) {
        const eligible = cluster.pods.filter(
          (p) =>
            p.status.containerStatuses[0].ready &&
            (state.mission === 0 || p.metadata.ownerReferences?.length) &&
            (!state.route || p.metadata.labels?.app === state.route),
        )
        const p = eligible[cluster.rng % Math.max(1, eligible.length)]
        if (p) {
          state.targetUid = p.metadata.uid
          if (mission.hazard === 'freeze') {
            sim.probeFault(p.metadata.name, true)
            state.messages.push('Frozen process · ' + p.metadata.name)
            if (!p.spec.containers[0].livenessProbe)
              state.incident = p.metadata.uid
          } else {
            sim.apply({ type: 'deletePod', name: p.metadata.name })
            state.messages.push('Robot breakdown · ' + p.metadata.name)
            state.alertedSite = p.spec.nodeName ?? ''
            state.alertUntil = cluster.tick + 10
          }
        }
      }
      if (mission.hazard === 'freeze' && state.elapsed === rules.surge) {
        const p = cluster.pods.find(
          (p) =>
            p.metadata.labels?.app === state.route &&
            p.status.phase === 'Running',
        )
        if (p) {
          sim.probeFault(p.metadata.name, false)
          state.incident = p.metadata.uid
          state.recoveryTick = state.elapsed + 4
        }
      }
      if (state.recoveryTick === state.elapsed) {
        const p = cluster.pods.find((p) => p.metadata.uid === state.incident)
        if (p) sim.recover(p.metadata.name)
        state.incident = ''
      }
      if (mission.hazard === 'storm' && state.elapsed === rules.outage) {
        const node = cluster.pods.find(
          (p) => p.metadata.labels?.app === state.route,
        )?.spec.nodeName
        if (node) {
          sim.loseNode(node)
          state.messages.push('Dust storm · platform offline: ' + node)
        }
      }
    }
    sim.advance()
    cluster = observe()
    state.demand =
      mission.demand +
      (state.phase === 'trial' &&
      mission.hazard === 'storm' &&
      state.elapsed >= rules.surge
        ? rank() + 1
        : 0)
    if (state.autoscaler) {
      const dep = cluster.deployments.find(
        (d) => d.metadata.name === state.autoscaler,
      )!
      const request = parseInt(
        dep.spec.template.spec.containers[0].resources.requests.cpu,
      )
      const ready = dep.status.readyReplicas
      if (ready && request) {
        const utilization =
          (state.demand * equipment.cpuMillis * 0.8) / (ready * request)
        const replicas = Math.min(
          8,
          Math.max(2, Math.ceil((ready * utilization) / 0.8)),
        )
        if (dep.spec.replicas !== replicas)
          sim.apply({
            type: 'scaleDeployment',
            name: state.autoscaler,
            replicas,
          })
      }
    }
    state.stable = check(cluster).blockers.length
      ? 0
      : Math.min(rules.stability, state.stable + 1)
    if (state.phase !== 'trial') return
    state.requested += state.demand
    state.supplied += Math.min(state.demand, state.throughput)
    const healthy = state.throughput >= state.demand
    state.available += Number(healthy)
    state.outage = healthy ? 0 : state.outage + 1
    state.longest = Math.max(state.longest, state.outage)
    if (
      state.targetUid &&
      healthy &&
      !state.intervention &&
      state.elapsed > rules.beat &&
      cluster.pods.some(
        (p) =>
          p.metadata.ownerReferences?.length &&
          p.status.containerStatuses[0].ready &&
          cluster.events.some(
            (e) =>
              e.uid === p.metadata.uid &&
              e.reason === 'PodCreated' &&
              e.tick >= cluster.tick - state.elapsed + rules.beat,
          ),
      )
    )
      state.recovered = true
    if (state.outage > rules.grace / rank()) state.phase = 'failed'
    else if (state.elapsed >= mission.duration) {
      if (
        state.supplied / state.requested >= rules.satisfaction &&
        state.available / state.elapsed >= rules.availability &&
        (state.mission !== 1 || state.recovered)
      )
        victory()
      else state.phase = 'failed'
    }
  }
  function configure(raw: Action) {
    const a = action.parse(raw)
    const cluster = sim.snapshot()
    if (a.type === 'advance') {
      if (state.phase !== 'won') fail('Complete the trial first')
      if (state.mission === missions.length - 1) state.phase = 'complete'
      else {
        state.milestones.push(log.length + 1)
        state.mission++
        state.year = missions[state.mission].year
        state.phase = 'design'
        state.allowance = rules.allowance
        sim.setCredits(state.allowance)
        state.stable = 0
        state.demand = missions[state.mission].demand
        state.news = headlines[state.mission]
      }
    } else if (a.type === 'tick') {
      for (
        let i = 0;
        i < a.count && ['design', 'trial', 'won'].includes(state.phase);
        i++
      )
        tick()
    } else if (a.type === 'start') {
      if (state.phase !== 'design') fail('Trial already resolved or running')
      const { blockers, warnings } = check()
      if (blockers.length || state.stable < rules.stability)
        fail('Readiness review incomplete')
      if (warnings.length && !a.acceptRisk)
        fail('Acknowledge the readiness warning')
      state.messages.push('Trial started · ' + missions[state.mission].title)
      state.checkpoint = log.length
      Object.assign(state, {
        phase: 'trial',
        elapsed: 0,
        requested: 0,
        supplied: 0,
        available: 0,
        longest: 0,
        outage: 0,
        targetUid: '',
        incident: '',
        recoveryTick: 0,
        intervention: false,
        recovered: false,
      })
    } else {
      if (!['design', 'trial', 'won'].includes(state.phase))
        fail('Return to design first')
      switch (a.type) {
        case 'build':
          if (
            !terrain.some((t) => t.id === a.tile) ||
            cluster.nodes.some((n) => n.metadata.name === a.tile) ||
            state.buildings.some((b) => b.tile === a.tile)
          )
            fail('Choose an empty building site')
          if (state.allowance < platform.cost)
            fail('Insufficient construction allowance')
          sim.spendCredits(platform.cost)
          state.allowance -= platform.cost
          state.buildings.push({
            tile: a.tile,
            started: cluster.tick,
            due: cluster.tick + platform.delay,
          })
          state.messages.push('Construction started · ' + a.tile)
          break
        case 'work': {
          const c = a.command
          if (
            state.mission === 0 &&
            !['createPod', 'deletePod'].includes(c.type)
          )
            fail('Deployments unlock on tour two')
          if ('image' in c && (c.probes || c.limits) && state.mission < 3)
            fail('Advanced machinery is locked')
          if (c.type === 'configureDeployment' && state.mission < 3)
            fail('Template configuration unlocks on tour four')
          if (
            c.type === 'configureDeployment' &&
            state.autoscaler === c.name &&
            (c.requests.cpuMillis === 0 ||
              c.replicas !==
                cluster.deployments.find((d) => d.metadata.name === c.name)
                  ?.spec.replicas)
          )
            fail(
              'Disable HPA before changing its replica target or removing CPU requests',
            )
          if (c.type === 'scaleDeployment' && c.name === state.autoscaler)
            fail('HPA owns the replica target')
          const currentReplicas = cluster.deployments.find((d) => d.metadata.name === c.name)?.spec.replicas ?? 0
          const podCount = c.type === 'createPod' ? 1
            : c.type === 'createDeployment' ? c.replicas
            : c.type === 'configureDeployment' ? Math.max(0,c.replicas-currentReplicas)
            : c.type === 'scaleDeployment' ? Math.max(0,c.replicas-currentReplicas)
            : 0
          if (c.type === 'createPod' && !hasCapacity(cluster,c.requests))
            fail('No available site capacity. Build another site before deploying a miner.')
          const cost = podCount * platform.podCost
          if (state.allowance < cost) fail('Insufficient credits for Pods')
          const result = sim.apply(c)
          if (!result.ok) throw Error(result.stderr)
          if (cost) { sim.spendCredits(cost); state.allowance -= cost }
          if (result.stdin) state.manifest = result.stdin
          if (c.type === 'createDeployment') state.declarations.push(c)
          if (c.type === 'configureDeployment') {
            const i = state.declarations.findIndex((d) => d.name === c.name)
            state.declarations[i] = { ...c, type: 'createDeployment' }
          }
          if (state.phase === 'trial' && state.targetUid && !state.recovered)
            state.intervention = true
          break
        }
        case 'service': {
          if (
            state.mission < 2 ||
            !state.declarations.some((d) => d.name === a.target)
          )
            fail('Choose an unlocked Deployment')
          state.route = a.target
          state.manifest = stringify({
            apiVersion: 'v1',
            kind: 'Service',
            metadata: { name: 'refinery' },
            spec: {
              selector: { app: a.target, workload: 'managed' },
              ports: [{ port: 80, targetPort: 8080 }],
            },
          })
          state.messages.push(
            'kubectl apply -f - · service/refinery configured',
          )
          break
        }
        case 'disableHpa':
          if (!state.autoscaler) fail('No active autoscaler')
          state.autoscaler = ''
          state.messages.push('kubectl delete hpa crew · autoscaler removed')
          break
        case 'hpa':
          if (
            state.mission < 4 ||
            !state.declarations.some(
              (d) => d.name === a.target && d.requests.cpuMillis > 0,
            )
          )
            fail('Autoscaling requires an unlocked crew with CPU requests')
          state.autoscaler = a.target
          state.manifest = stringify({
            apiVersion: 'autoscaling/v2',
            kind: 'HorizontalPodAutoscaler',
            metadata: { name: 'crew' },
            spec: {
              scaleTargetRef: {
                apiVersion: 'apps/v1',
                kind: 'Deployment',
                name: a.target,
              },
              minReplicas: 2,
              maxReplicas: 8,
              metrics: [
                {
                  type: 'Resource',
                  resource: {
                    name: 'cpu',
                    target: { type: 'Utilization', averageUtilization: 80 },
                  },
                },
              ],
            },
          })
          break
        case 'blueprint': {
          const source = state.declarations.find((d) => d.name === a.target)
          if (
            !source ||
            state.mission < 2 ||
            state.blueprints.some((b) => b.name === a.name)
          )
            throw Error('Choose a crew and a unique blueprint name')
          const replicas = cluster.deployments.find(
            (d) => d.metadata.name === a.target,
          )!.spec.replicas
          state.blueprints.push({
            name: a.name,
            command: { ...source, replicas },
            service: state.route === a.target,
          })
          break
        }
        case 'applyBlueprint': {
          const bp = state.blueprints.find((b) => b.name === a.name)
          if (!bp || state.mission < 2) throw Error('Blueprint unavailable')
          const c = { ...bp.command, name: a.target }
          const cost = c.replicas * platform.podCost
          if (state.allowance < cost) fail('Insufficient credits for Pods')
          const result = sim.apply(c)
          if (!result.ok) throw Error(result.stderr)
          sim.spendCredits(cost)
          state.allowance -= cost
          state.declarations.push(c)
          state.manifest = result.stdin ?? ''
          if (bp.service) state.route = a.target
          break
        }
      }
      if (check().blockers.length) state.stable = 0
    }
    const last = log.at(-1)
    if (
      last?.type === 'tick' &&
      a.type === 'tick' &&
      last.count + a.count <= 50000
    )
      last.count += a.count
    else log.push(a)
  }
  function undoDesign() {
    if (state.phase !== 'design') fail('Undo is available in design')
    const beginning = state.milestones.at(-1) ?? 0
    let index = log.length - 1
    while (index >= beginning && log[index].type === 'tick') index--
    if (index < beginning) fail('No design edits to undo')
    return {
      version: 1 as const,
      seed,
      actions: structuredClone(log.slice(0, index)),
    }
  }
  return {
    undoDesign,
    dispatch: configure,
    snapshot: () => {
      const cluster = observe()
      const readiness = check(cluster)
      return { ...structuredClone(state), alertedSite: state.alertUntil >= cluster.tick ? state.alertedSite : '', cluster, readiness }
    },
    save: (): Archive => ({ version: 1, seed, actions: structuredClone(log) }),
    checkpoint: () => ({
      version: 1 as const,
      seed,
      actions: structuredClone(log.slice(0, state.checkpoint)),
    }),
  }
}
export function restore(
  raw: unknown,
  difficulty = 1,
  difficultMission = 0,
  imported = false,
) {
  const save = archive.parse(raw)
  if (
    imported &&
    save.actions.reduce((n, a) => n + (a.type === 'tick' ? a.count : 1), 0) >
      100000
  )
    fail('Save exceeds replay limit')
  const game = campaign(save.seed, difficulty, difficultMission)
  for (const a of save.actions) game.dispatch(a)
  return game
}
export type Session = ReturnType<typeof campaign>
export type View = ReturnType<Session['snapshot']>
