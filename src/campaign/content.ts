export const terrain = [
  { id: 'landing', x: 119, y: 66, kind: 'Landing pad', modules: 3 },
  { id: 'ridge', x: 63, y: 33, kind: 'Mineral ridge', modules: 3 },
  { id: 'east', x: 185, y: 58, kind: 'Eastern plain', modules: 3 },
  { id: 'crater-rim', x: 202, y: 24, kind: 'Shadowed rim', modules: 2 },
  { id: 'ice', x: 161, y: 99, kind: 'Ice shelf', modules: 4 },
]
export const equipment = { cpuMillis: 200, memoryMi: 64 }
export const platform = {
  cost: 100,
  podCost: 20,
  delay: 10,
  capacity: { cpuMillis: 600, memoryMi: 192 },
}
export const missions = [
  {
    title: 'First Contact',
    year: 0,
    duration: 45,
    demand: 1,
    reward: 100,
    hazard: 'breakdown',
    goal: 'Deploy a miner Pod. After the breakdown, launch another miner.',
    hint: 'A bare Pod has no owner to replace it.',
  },
  {
    title: 'The Awakening',
    year: 0,
    duration: 60,
    demand: 2,
    reward: 200,
    hazard: 'replacement',
    goal: 'Declare two miners. Watch their ReplicaSet replace a lost robot.',
    hint: 'Inspect the owner reference on a managed Pod.',
  },
  {
    title: 'The First Drop',
    year: 10,
    duration: 90,
    demand: 2,
    reward: 300,
    hazard: 'replacement',
    goal: 'Connect a refinery Service to the miners and route ore to the water plant.',
    hint: 'The refinery only receives ore from ready matching endpoints.',
  },
  {
    title: 'The Red Silence',
    year: 20,
    duration: 120,
    demand: 2,
    reward: 400,
    hazard: 'freeze',
    goal: 'Commission a probe-equipped mining crew. Keep water flowing through a frozen process.',
    hint: 'A readiness failure removes an endpoint. Liveness restarts a frozen container.',
  },
  {
    title: 'Genesis',
    year: 30,
    duration: 180,
    demand: 2,
    reward: 500,
    hazard: 'storm',
    goal: 'Enable autoscaling and build spare capacity to survive peak demand and a platform outage.',
    hint: 'HPA changes desired replicas. Only another platform adds capacity.',
  },
] as const
export const rules = {
  allowance: 500,
  stability: 5,
  beat: 10,
  surge: 25,
  outage: 60,
  grace: 15,
  satisfaction: 0.85,
  availability: 0.8,
}

export const honors = [
  'Firstborn',
  'Phoenix',
  'First Water',
  'Watchkeeper',
  'Genesis',
]
export const headlines = [
  'FIRST WHEELS TOUCH MARTIAN SOIL',
  'MINE SEEKS A SECOND SHIFT',
  'MARS ORDERS ITS FIRST WATERWORKS',
  'FROZEN MACHINERY THREATENS WATER SUPPLY',
  'DUST FRONT APPROACHES THE LAKESHORE',
]
