import { describe, it, expect } from 'vitest'
import { parse } from 'yaml'
import { createSimulation } from '../../src/sim/simulation'

const requests = { cpuMillis: 200, memoryMi: 64 }
const miner = { name: 'miner', image: 'miner:1', requests }
const deployment = { ...miner, type: 'createDeployment', replicas: 1 }
const pod = { ...miner, type: 'createPod' }
const site = {
  seed: 10,
  credits: 500,
  nodes: [{ name: 'west', allocatable: requests }],
}

describe('M1 reconciliation', () => {
  function incident(seed: number) {
    const sim = createSimulation({ ...site, seed })
    const result = sim.apply(deployment)
    expect(result.ok).toBe(true)
    if (!result.ok) throw Error(result.stderr)
    expect(result.command).toBe('kubectl create -f -')
    expect(parse(result.stdin!)).toMatchObject({
      kind: 'Deployment',
      apiVersion: 'apps/v1',
      spec: {
        replicas: 1,
        template: {
          spec: {
            containers: [
              { resources: { requests: { cpu: '200m', memory: '64Mi' } } },
            ],
          },
        },
      },
    })
    expect(sim.snapshot().pods).toHaveLength(0)
    sim.advance()
    const first = sim.snapshot()
    expect(first.replicaSets[0].metadata.ownerReferences?.[0].uid).toBe(
      first.deployments[0].metadata.uid,
    )
    expect(first.pods[0].metadata.ownerReferences?.[0].uid).toBe(
      first.replicaSets[0].metadata.uid,
    )
    expect(first.deployments[0].status.readyReplicas).toBe(0)
    sim.advance()
    expect(sim.snapshot().deployments[0].status.readyReplicas).toBe(1)
    sim.apply({ type: 'deletePod', name: first.pods[0].metadata.name })
    sim.advance()
    expect(sim.snapshot().pods[0].metadata.uid).not.toBe(
      first.pods[0].metadata.uid,
    )
    expect(sim.snapshot().replicaSets[0].status.readyReplicas).toBe(0)
    sim.advance()
    expect(sim.snapshot().deployments[0].status.readyReplicas).toBe(1)
    return sim.snapshot()
  }
  it('replays ownership, replacement, status, IDs and events exactly', () => {
    const first = incident(0)
    expect(JSON.stringify(incident(0))).toBe(JSON.stringify(first))
    expect(incident(1).pods[0].metadata.name).not.toBe(
      first.pods[0].metadata.name,
    )
  })
  it('frees capacity on bare deletion and only replaces managed Pods', () => {
    const sim = createSimulation(site)
    sim.apply(pod)
    sim.apply(deployment)
    sim.advance()
    sim.advance()
    expect(sim.snapshot().pods.map((p) => p.status.phase)).toEqual([
      'Running',
      'Pending',
    ])
    expect(
      sim.snapshot().events.some((e) => e.reason === 'FailedScheduling'),
    ).toBe(true)
    expect(sim.apply({ type: 'deletePod', name: miner.name })).toMatchObject({
      ok: true,
      command: 'kubectl delete pod miner',
    })
    sim.advance()
    sim.advance()
    const state = sim.snapshot()
    expect(state.pods).toHaveLength(1)
    expect(state.pods[0].metadata.name).not.toBe(miner.name)
    expect(state.deployments[0].status.readyReplicas).toBe(1)
    expect(
      sim.apply({ type: 'scaleDeployment', name: miner.name, replicas: 0 }),
    ).toMatchObject({
      ok: true,
      command: 'kubectl scale deployment/miner --replicas=0',
    })
    sim.advance()
    expect(sim.snapshot().pods).toHaveLength(0)
  })
  it.each([
    { cpuMillis: 199, memoryMi: 64 },
    { cpuMillis: 200, memoryMi: 63 },
  ])('requires both CPU and memory and tries another node', (allocatable) => {
    const nodes = [{ name: 'small', allocatable }, ...site.nodes]
    const sim = createSimulation({ ...site, nodes })
    sim.apply(pod)
    sim.advance()
    expect(sim.snapshot().pods[0].spec.nodeName).toBe('west')
  })
  it('retains an unscheduled Pod with zero nodes', () => {
    const sim = createSimulation({ ...site, nodes: [] })
    sim.apply(pod)
    sim.advance()
    sim.advance()
    expect(sim.snapshot().pods[0].status.conditions).toContainEqual({
      type: 'PodScheduled',
      status: 'False',
    })
    expect(sim.snapshot().pods[0].spec.nodeName).toBeUndefined()
  })
  it('rejects invalid commands atomically and isolates snapshots', () => {
    const sim = createSimulation(site)
    sim.apply(deployment)
    sim.apply(pod)
    const original = sim.snapshot()
    const mutated = sim.snapshot()
    mutated.pods[0].spec.containers[0].image = 'other'
    for (const invalid of [
      deployment,
      pod,
      { ...pod, nodeName: 'west' },
      { ...pod, name: 'INVALID' },
      { ...pod, requests: { ...requests, memoryMi: -1 } },
      { type: 'scaleDeployment', name: 'miner', replicas: 1.5 },
      { type: 'deletePod', name: 'absent' },
      { type: 'scaleDeployment', name: 'absent', replicas: 2 },
    ]) {
      expect(sim.apply(invalid).ok).toBe(false)
      expect(sim.snapshot()).toEqual(original)
    }
    expect(original.credits).toBe(site.credits)
  })
})

it('recreates managed Pods after a resource and probe template change', () => {
  const g = createSimulation(site)
  g.apply(deployment)
  g.advance()
  g.advance()
  const before = g.snapshot()
  const configured = g.apply({
    ...deployment,
    type: 'configureDeployment',
    probes: true,
    limits: requests,
  })
  expect(configured).toMatchObject({ ok: true, command: 'kubectl apply -f -' })
  g.advance()
  const next = g.snapshot()
  expect(next.deployments[0].metadata.uid).toBe(
    before.deployments[0].metadata.uid,
  )
  expect(next.pods[0].metadata.uid).not.toBe(before.pods[0].metadata.uid)
  expect(next.deployments[0].status.readyReplicas).toBe(0)
  expect(next.pods[0].spec.containers[0].livenessProbe).toBeDefined()
  g.advance()
  expect(g.snapshot().deployments[0].status.readyReplicas).toBe(1)
})
