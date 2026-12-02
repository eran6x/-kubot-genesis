import {
  commands,
  desired,
  format,
  quantities,
  resource,
  setup,
  template,
} from './contracts'
import type { Command, Meta, Owner, Setup } from './contracts'

type PodSpec = ReturnType<typeof template>['spec'] & { nodeName?: string }
function podStatus(phase: 'Pending' | 'Running') {
  const ready = phase === 'Running'
  return {
    phase,
    conditions: [
      { type: 'Ready', status: ready ? 'True' : 'False' },
      ...(ready ? [{ type: 'PodScheduled', status: 'True' }] : []),
    ],
    containerStatuses: [
      {
        name: 'worker',
        ready,
        restartCount: 0,
        state: ready
          ? { running: {} }
          : { waiting: { reason: 'ContainerCreating' } },
      },
    ],
  }
}
const counts = () => ({ replicas: 0, readyReplicas: 0 })
type Pod = ReturnType<
  typeof resource<'Pod', PodSpec, ReturnType<typeof podStatus>>
>
type Controller<K extends 'Deployment' | 'ReplicaSet'> = ReturnType<
  typeof resource<K, ReturnType<typeof desired>, ReturnType<typeof counts>>
>
type Managed = Controller<'Deployment'> | Controller<'ReplicaSet'>
function owner(object: Managed): Owner {
  return {
    apiVersion: 'apps/v1',
    kind: object.kind,
    name: object.metadata.name,
    uid: object.metadata.uid,
    controller: true,
  }
}
function owned(child: { metadata: Meta }, parent: Managed) {
  return child.metadata.ownerReferences?.[0]?.uid === parent.metadata.uid
}
function node(meta: Meta, config: Setup['nodes'][number]) {
  return resource(
    'Node',
    meta,
    {},
    {
      allocatable: quantities(config.allocatable),
      conditions: [{ type: 'Ready', status: 'True' }],
    },
  )
}

export function createSimulation(input: Setup) {
  const config = setup.parse(input)
  if (new Set(config.nodes.map((n) => n.name)).size !== config.nodes.length)
    throw Error('Duplicate Node name')
  const state = {
    tick: 0,
    rng: config.seed,
    revision: 0,
    nextId: 1,
    credits: config.credits,
    nodes: [] as ReturnType<typeof node>[],
    pods: [] as Pod[],
    deployments: [] as Controller<'Deployment'>[],
    replicaSets: [] as Controller<'ReplicaSet'>[],
    events: [] as { tick: number; reason: string; uid: string }[],
    evictions: [] as { node: string; due: number }[],
    history: [] as {
      tick: number
      command: string
      stdin?: string
      stdout: string
    }[],
  }
  function record(meta: Meta, reason: string) {
    meta.resourceVersion = String(++state.revision)
    state.events.push({ tick: state.tick, reason, uid: meta.uid })
  }
  function metadata(name: string, namespaced = true): Meta {
    return {
      name,
      uid: 'obj-' + state.nextId++,
      resourceVersion: '',
      ...(namespaced && { namespace: 'default' }),
    }
  }
  for (const entry of config.nodes) {
    const obj = node(metadata(entry.name, false), entry)
    record(obj.metadata, 'NodeReady')
    state.nodes.push(obj)
  }
  function generated(prefix: string, objects: { metadata: Meta }[]) {
    let name: string
    do {
      state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0
      name = prefix.slice(0, 54) + '-' + state.rng.toString(16).padStart(8, '0')
    } while (objects.some((obj) => obj.metadata.name === name))
    return name
  }
  function addPod(
    name: string,
    spec: ReturnType<typeof template>,
    parent?: Managed,
  ) {
    const meta = metadata(name)
    meta.labels = { ...spec.metadata.labels }
    if (parent) meta.ownerReferences = [owner(parent)]
    state.pods.push(
      resource('Pod', meta, structuredClone(spec.spec), podStatus('Pending')),
    )
    record(meta, 'PodCreated')
  }
  function removePod(pod: Pod) {
    state.pods.splice(state.pods.indexOf(pod), 1)
    record(pod.metadata, 'PodDeleted')
  }
  function apply(input: unknown) {
    const parsed = commands.safeParse(input)
    if (!parsed.success)
      return { ok: false, stderr: 'Unsupported or invalid command' } as const
    const cmd: Command = parsed.data
    const deployment = state.deployments.find(
      (d) => d.metadata.name === cmd.name,
    )
    const pod = state.pods.find((p) => p.metadata.name === cmd.name)
    if (
      'limits' in cmd &&
      cmd.limits &&
      (cmd.requests.cpuMillis > cmd.limits.cpuMillis ||
        cmd.requests.memoryMi > cmd.limits.memoryMi)
    ) {
      return { ok: false, stderr: 'Requests exceed limits' } as const
    }
    let stdout: string
    switch (cmd.type) {
      case 'configureDeployment':
        if (!deployment)
          return { ok: false, stderr: 'Deployment not found' } as const
        deployment.spec = desired(cmd)
        record(deployment.metadata, 'TemplateConfigured')
        stdout = 'deployment.apps/' + cmd.name + ' configured'
        break
      case 'createDeployment': {
        if (deployment)
          return { ok: false, stderr: 'Deployment already exists' } as const
        const meta = metadata(cmd.name)
        meta.labels = { app: cmd.name }
        state.deployments.push(
          resource('Deployment', meta, desired(cmd), counts()),
        )
        record(meta, 'DeploymentCreated')
        stdout = 'deployment.apps/' + cmd.name + ' created'
        break
      }
      case 'createPod':
        if (pod) return { ok: false, stderr: 'Pod already exists' } as const
        addPod(cmd.name, template(cmd))
        stdout = 'pod/' + cmd.name + ' created'
        break
      case 'scaleDeployment':
        if (!deployment)
          return { ok: false, stderr: 'Deployment not found' } as const
        deployment.spec.replicas = cmd.replicas
        record(deployment.metadata, 'DeploymentScaled')
        stdout = 'deployment.apps/' + cmd.name + ' scaled'
        break
      case 'deletePod':
        if (!pod) return { ok: false, stderr: 'Pod not found' } as const
        removePod(pod)
        stdout = 'pod "' + cmd.name + '" deleted'
        break
    }
    const result = { ...format(cmd), stdout }
    state.history.push({ tick: state.tick, ...result })
    return { ok: true, ...result } as const
  }
  function reconcile() {
    for (const deployment of state.deployments) {
      let rs = state.replicaSets.find((r) => owned(r, deployment))
      if (
        rs &&
        JSON.stringify(rs.spec.template) !==
          JSON.stringify(deployment.spec.template)
      ) {
        // Recreate strategy, with old revision history pruned after replacement.
        for (const old of state.pods.filter((p) => owned(p, rs!)))
          removePod(old)
        state.replicaSets.splice(state.replicaSets.indexOf(rs), 1)
        record(rs.metadata, 'ReplicaSetRetired')
        rs = undefined
      }
      if (!rs) {
        const meta = metadata(
          generated(deployment.metadata.name, state.replicaSets),
        )
        meta.ownerReferences = [owner(deployment)]
        rs = resource(
          'ReplicaSet',
          meta,
          structuredClone(deployment.spec),
          counts(),
        )
        state.replicaSets.push(rs)
        record(meta, 'ReplicaSetCreated')
        state.history.push({tick:state.tick, command:'kubectl apply -f rs.yaml', stdout:'replicaset.apps/'+meta.name+' created'})
      }
      if (rs.spec.replicas !== deployment.spec.replicas) {
        rs.spec.replicas = deployment.spec.replicas
        record(rs.metadata, 'ReplicaSetScaled')
      }
      const children = state.pods.filter((p) => owned(p, rs))
      for (const extra of children.slice(rs.spec.replicas)) removePod(extra)
      for (let i = children.length; i < rs.spec.replicas; i++) {
        addPod(generated(rs.metadata.name, state.pods), rs.spec.template, rs)
      }
    }
  }
  function advance() {
    state.tick++
    for (const eviction of state.evictions.filter((e) => e.due <= state.tick)) {
      for (const pod of state.pods.filter(
        (p) => p.spec.nodeName === eviction.node,
      ))
        removePod(pod)
    }
    state.evictions = state.evictions.filter((e) => e.due > state.tick)
    reconcile()
    const free = new Map(
      state.nodes.map((n) => [
        n.metadata.name,
        {
          cpuMillis: parseInt(n.status.allocatable.cpu),
          memoryMi: parseInt(n.status.allocatable.memory),
        },
      ]),
    )
    const offline = new Set(
      state.nodes
        .filter((n) => n.status.conditions[0].status === 'False')
        .map((n) => n.metadata.name),
    )
    function reserve(pod: Pod, name: string) {
      const capacity = free.get(name)!
      const request = pod.spec.containers[0].resources.requests
      capacity.cpuMillis -= parseInt(request.cpu, 10)
      capacity.memoryMi -= parseInt(request.memory, 10)
    }
    for (const pod of state.pods) {
      if (pod.spec.nodeName) reserve(pod, pod.spec.nodeName)
    }
    for (const pod of state.pods) {
      if (pod.status.phase === 'Running') continue
      if (pod.spec.nodeName) {
        if (offline.has(pod.spec.nodeName)) continue
        const restarts = pod.status.containerStatuses[0].restartCount
        pod.status = podStatus('Running')
        pod.status.containerStatuses[0].restartCount = restarts
        record(pod.metadata, 'ContainerStarted')
        continue
      }
      const request = pod.spec.containers[0].resources.requests
      const target = [...free].find(
        ([name, cap]) =>
          !offline.has(name) &&
          cap.cpuMillis >= parseInt(request.cpu, 10) &&
          cap.memoryMi >= parseInt(request.memory, 10),
      )
      if (target) {
        pod.spec.nodeName = target[0]
        reserve(pod, target[0])
        pod.status.conditions = [
          { type: 'Ready', status: 'False' },
          { type: 'PodScheduled', status: 'True' },
        ]
        record(pod.metadata, 'Scheduled')
      } else if (
        !pod.status.conditions.some((c) => c.type === 'PodScheduled')
      ) {
        pod.status.conditions.push({ type: 'PodScheduled', status: 'False' })
        record(pod.metadata, 'FailedScheduling')
      }
    }
    for (const rs of state.replicaSets) {
      const children = state.pods.filter((p) => owned(p, rs))
      const observed = {
        replicas: children.length,
        readyReplicas: children.filter(
          (p) => p.status.containerStatuses[0].ready,
        ).length,
      }
      const deployment = state.deployments.find((d) => owned(rs, d))!
      for (const controller of [rs, deployment]) {
        if (
          controller.status.replicas !== observed.replicas ||
          controller.status.readyReplicas !== observed.readyReplicas
        ) {
          controller.status = { ...observed }
          record(controller.metadata, 'StatusUpdated')
        }
      }
    }
  }
  // Internal effects issued by the campaign after command or scenario validation.
  function installNode(entry: Setup['nodes'][number]) {
    const obj = node(metadata(entry.name, false), entry)
    state.nodes.push(obj)
    record(obj.metadata, 'NodeReady')
  }
  function loseNode(name: string) {
    const target = state.nodes.find((n) => n.metadata.name === name)
    if (!target) return
    target.status.conditions[0].status = 'False'
    record(target.metadata, 'NodeNotReady')
    state.evictions.push({ node: name, due: state.tick + 3 })
    for (const pod of state.pods.filter((p) => p.spec.nodeName === name)) {
      pod.status.containerStatuses[0].ready = false
      pod.status.conditions[0].status = 'False'
      record(pod.metadata, 'NodeUnreachable')
    }
  }
  function probeFault(name: string, frozen: boolean) {
    const pod = state.pods.find((p) => p.metadata.name === name)
    if (!pod) return
    const container = pod.spec.containers[0]
    const status = pod.status.containerStatuses[0]
    if (frozen && container.livenessProbe) {
      const restarts = status.restartCount + 1
      pod.status = podStatus('Pending')
      pod.status.containerStatuses[0].restartCount = restarts
      record(pod.metadata, 'LivenessRestart')
    } else if (container.readinessProbe) {
      status.ready = false
      pod.status.conditions[0].status = 'False'
      record(pod.metadata, 'ReadinessFailed')
    }
  }
  function recover(name: string) {
    const pod = state.pods.find(
      (p) => p.metadata.name === name && p.status.phase === 'Running',
    )
    if (!pod) return
    pod.status.containerStatuses[0].ready = true
    pod.status.conditions[0].status = 'True'
    record(pod.metadata, 'ReadinessRecovered')
  }
  function spendCredits(amount: number) {
    if (!Number.isInteger(amount) || amount < 0 || amount > state.credits) throw Error('Insufficient credits')
    state.credits -= amount
  }
  function setCredits(amount: number) {
    if (!Number.isInteger(amount) || amount < 0) throw Error('Invalid credit balance')
    state.credits = amount
  }
  return {
    apply,
    advance,
    spendCredits,
    setCredits,
    installNode,
    loseNode,
    probeFault,
    recover,
    snapshot: () => structuredClone(state),
  }
}
