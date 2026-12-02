import { it, expect } from 'vitest'
import { campaign, restore } from '../../src/campaign/campaign'
import type { Session } from '../../src/campaign/campaign'
import { decode } from '../../src/persistence/slots'
import { equipment, missions } from '../../src/campaign/content'

const scout = {
  type: 'createPod',
  name: 'scout',
  image: 'kubot/miner:1',
  requests: equipment,
} as const
function ticks(g: Session, count: number) {
  g.dispatch({ type: 'tick', count })
}
function start(g: Session) {
  ticks(g, 5)
  g.dispatch({ type: 'start', acceptRisk: true })
}
function first(g: Session) {
  g.dispatch({ type: 'work', command: scout })
  ticks(g, 7)
  start(g)
  ticks(g, 10)
  g.dispatch({ type: 'work', command: scout })
  ticks(g, 35)
  expect(g.snapshot().phase).toBe('won')
  g.dispatch({ type: 'advance' })
}
it('restores a fragile design exactly and reproduces a failed trial', () => {
  const g = campaign()
  g.dispatch({ type: 'work', command: scout })
  ticks(g, 7)
  const before = g.snapshot()
  expect(() => g.dispatch({ type: 'start', acceptRisk: false })).toThrow(
    /warning/,
  )
  g.dispatch({ type: 'start', acceptRisk: true })
  ticks(g, 45)
  expect(g.snapshot().phase).toBe('failed')
  expect(restore(g.checkpoint()).snapshot()).toEqual(before)
  expect(restore(g.save()).snapshot()).toEqual(g.snapshot())
})
it('rejects invalid construction, locked controls and malformed saves atomically', () => {
  const g = campaign()
  const before = g.snapshot()
  for (const tile of ['landing', 'crater'])
    expect(() => g.dispatch({ type: 'build', tile })).toThrow()
  expect(() => g.dispatch({ type: 'service', target: 'none' })).toThrow()
  expect(g.snapshot()).toEqual(before)
  expect(() => decode({ version: 2 })).toThrow()
  expect(() =>
    restore({ version: 1, seed: 1, actions: [{ type: 'advance' }] }),
  ).toThrow()
})
it('completes five tours through public commands, including growth and automatic recovery', () => {
  const g = campaign()
  first(g)
  g.dispatch({ type: 'build', tile: 'ridge' })
  g.dispatch({
    type: 'work',
    command: {
      ...scout,
      type: 'createDeployment',
      name: 'miners',
      replicas: 2,
    },
  })
  ticks(g, 11)
  start(g)
  ticks(g, 60)
  expect(g.snapshot().recovered).toBe(true)
  g.dispatch({ type: 'advance' })
  g.dispatch({ type: 'service', target: 'miners' })
  g.dispatch({ type: 'blueprint', name: 'standard', target: 'miners' })
  g.dispatch({ type: 'applyBlueprint', name: 'standard', target: 'second' })
  expect(g.snapshot().route).toBe('second')
  expect(g.snapshot().blueprints[0].command).not.toHaveProperty('metadata')
  expect(() =>
    g.dispatch({ type: 'applyBlueprint', name: 'standard', target: 'miners' }),
  ).toThrow()
  ticks(g, 11)
  start(g)
  ticks(g, 90)
  expect(g.snapshot().lake).toBe(1)
  g.dispatch({ type: 'advance' })
  g.dispatch({ type: 'build', tile: 'east' })
  g.dispatch({
    type: 'work',
    command: {
      ...scout,
      type: 'createDeployment',
      name: 'sentinels',
      replicas: 2,
      probes: true,
      limits: equipment,
    },
  })
  g.dispatch({ type: 'service', target: 'sentinels' })
  ticks(g, 11)
  start(g)
  ticks(g, 25)
  expect(g.snapshot().endpoints).toHaveLength(1)
  expect(
    g
      .snapshot()
      .cluster.pods.some(
        (p) => p.status.containerStatuses[0].restartCount === 1,
      ),
  ).toBe(true)
  ticks(g, 95)
  g.dispatch({ type: 'advance' })
  for (const name of ['miners', 'second'])
    g.dispatch({
      type: 'work',
      command: { type: 'scaleDeployment', name, replicas: 0 },
    })
  g.dispatch({ type: 'build', tile: 'ice' })
  g.dispatch({ type: 'hpa', target: 'sentinels' })
  ticks(g, 11)
  start(g)
  ticks(g, 180)
  expect(g.snapshot().phase).toBe('won')
  g.dispatch({ type: 'advance' })
  const end = g.snapshot()
  expect(end.ledger).toEqual(missions.map((m) => m.title))
  expect(end.lake).toBe(5)
  expect(end.year).toBe(30)
  expect(end.cluster.events.some((e) => e.reason === 'NodeNotReady')).toBe(true)
  expect(end.phase).toBe('complete')
  const file = g.save()
  expect(
    decode({
      version: 1,
      name: 'Mars',
      best: {},
      colony: file,
    }).game.snapshot(),
  ).toEqual(end)
  expect(() => g.dispatch({ type: 'advance' })).toThrow()
})

it('undoes a construction purchase and shows construction progress for ten ticks', () => {
  const game = campaign()
  const before = game.snapshot()
  game.dispatch({ type: 'build', tile: 'east' })
  ticks(game, 9)
  expect(game.snapshot().cluster.nodes).toHaveLength(1)
  expect(game.snapshot().allowance).toBe(400)
  expect(restore(game.undoDesign()).snapshot()).toEqual(before)
  ticks(game, 1)
  expect(game.snapshot().cluster.nodes).toHaveLength(2)
})
it('resets stability on a shortage and counts baseline only after actual readiness', () => {
  const game = campaign()
  game.dispatch({ type: 'work', command: scout })
  ticks(game, 7)
  game.dispatch({ type: 'work', command: { type: 'deletePod', name: 'scout' } })
  expect(game.snapshot().stable).toBe(0)
  game.dispatch({ type: 'work', command: scout })
  ticks(game, 5)
  expect(() => game.dispatch({ type: 'start', acceptRisk: true })).toThrow(
    /Readiness/,
  )
  ticks(game, 1)
  game.dispatch({ type: 'start', acceptRisk: true })
  expect(game.snapshot().elapsed).toBe(0)
})

it('reads the original save envelope and the dated release envelope identically', () => {
  const game = campaign(999)
  first(game)
  const snapshot = game.snapshot()
  const legacy = {
    name: 'Original',
    colony: game.save(),
    best: { '0': 2 },
    version: 1,
  }
  const release = {
    ...legacy,
    version: 2,
    savedAt: '2026-12-02T00:00:00.000Z',
    gameVersion: 'phase1',
  }
  expect(decode(legacy).game.snapshot()).toEqual(snapshot)
  expect(decode(release).game.snapshot()).toEqual(snapshot)
  expect(() => decode({ ...release, version: 10 })).toThrow()
  expect(() => decode({ ...release, best: { '4': 3 } })).toThrow()
})

it('keeps credits nonnegative when a fourth site is unaffordable', () => {
  const game = campaign()
  for (const tile of ['east', 'ridge', 'ice'])
    game.dispatch({ type: 'build', tile })
  for(const name of ['extra','extra-two','extra-three','extra-four','extra-five','extra-six']) game.dispatch({type:'work',command:{...scout,name}})
  expect(game.snapshot().allowance).toBe(80)
  const before = game.snapshot()
  expect(() => game.dispatch({ type: 'build', tile: 'crater-rim' })).toThrow(/allowance/)
  expect(game.snapshot()).toEqual(before)
})

it('charges twenty credits for each Pod and Deployment replica atomically',()=>{
  const game=campaign()
  first(game)
  game.dispatch({type:'work',command:{...scout,type:'createDeployment',name:'crew',replicas:2}})
  expect(game.snapshot().allowance).toBe(460)
  game.dispatch({type:'work',command:{type:'scaleDeployment',name:'crew',replicas:3}})
  expect(game.snapshot().allowance).toBe(440)
  const before=game.snapshot()
  expect(()=>game.dispatch({type:'work',command:{type:'scaleDeployment',name:'crew',replicas:100}})).toThrow(/credits/)
  expect(game.snapshot()).toEqual(before)
})

it('rejects a miner launch when all site capacity is occupied without mutating the colony',()=>{
  const game=campaign()
  game.dispatch({type:'work',command:scout})
  game.dispatch({type:'work',command:{...scout,name:'miner-two'}})
  game.dispatch({type:'work',command:{...scout,name:'miner-three'}})
  ticks(game,5)
  const before=game.snapshot()
  expect(()=>game.dispatch({type:'work',command:{...scout,name:'miner-four'}})).toThrow(/No available site capacity/)
  expect(game.snapshot()).toEqual(before)
})
