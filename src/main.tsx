import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Phaser from 'phaser'
import { stringify } from 'yaml'
import { height, MarsScene, width } from './game/MarsScene'
import { campaign, restore } from './campaign/campaign'
import type { Action, Session, View } from './campaign/campaign'
import {
  missions,
  equipment,
  platform,
  rules,
  terrain,
  honors,
} from './campaign/content'
import { decode, slotIO } from './persistence/slots'
import type { Slot } from './persistence/slots'
import { soundscape } from './game/sound'
import './style.css'

function MapView({
  view,
  select,
  tile,
  selectedTile,
}: {
  view: View
  select: (uid: string) => void
  tile: (id: string) => void
  selectedTile: string
}) {
  const mount = useRef<HTMLDivElement>(null)
  const current = useRef(view)
  const selected = useRef(selectedTile)
  useEffect(() => {
    current.current = view
    selected.current = selectedTile
  }, [view, selectedTile])
  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: mount.current!,
      width,
      height,
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      scene: new MarsScene(() => current.current, select, tile, () => selected.current),
    })
    return () => game.destroy(true)
  }, [select, tile])
  return (
    <div
      className="map"
      ref={mount}
      role="img"
      aria-label={
        'Mars outpost, ' +
        view.cluster.nodes.length +
        ' platforms, ' +
        view.cluster.pods.length +
        ' robots'
      }
    />
  )
}

const screens = ['Play','Settings','Archive','Chronicle'] as const
type Screen = (typeof screens)[number]
function currentScreen(): Screen {
  return screens.find(s=>s.toLowerCase()===location.hash.slice(1)) ?? 'Play'
}
function App() {
  const [screen,setScreen] = useState<Screen>(currentScreen)
  const [menu,setMenu] = useState(false)
  const [expanded,setExpanded] = useState(false)
  useEffect(()=>{
    const change=()=>{setScreen(currentScreen());setMenu(false);window.scrollTo(0,0)}
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[])
  function play() { location.hash='play'; setScreen('Play');setMenu(false) }
  const [initial] = useState(() => campaign())
  const game = useRef(initial)
  const [v, render] = useState(() => initial.snapshot())
  const [hud, setHud] = useState(true)
  const [verbose, setVerbose] = useState(localStorage.getItem('kubot-verbose') === 'true')
  const [help, setHelp] = useState(localStorage.getItem('kubot-help') !== 'off')
  const [speed, setSpeed] = useState(1)
  const [risk, setRisk] = useState(false)
  const [arrival, setArrival] = useState('')
  const [notice, setNotice] = useState('')
  const [commandErrors, setCommandErrors] = useState<string[]>([])
  const noticeTimer = useRef<number | undefined>(undefined)
  const previousReadiness = useRef(false)
  const [hintLevel, setHintLevel] = useState(0)
  const [crew, setCrew] = useState('miners')
  const [replicas, setReplicas] = useState(2)
  const [cpu, setCpu] = useState(200)
  const [limit, setLimit] = useState(200)
  const [probes, setProbes] = useState(true)
  const [blue, setBlue] = useState('mining-crew')
  const [tile, setTile] = useState('ridge')
  const [slot, setSlot] = useState('1')
  const [slotLabels, setSlotLabels] = useState<Record<string, string>>({})
  useEffect(() => {
    void Promise.all(
      ['1', '2', '3'].map(async (key) => {
        const data = await slotIO(key)
        return [
          key,
          data && typeof data === 'object' && 'name' in data
            ? String(data.name)
            : 'Empty',
        ]
      }),
    )
      .then((entries) => setSlotLabels(Object.fromEntries(entries)))
      .catch((e) => setNotice(String(e)))
  }, [])
  const [slotName, setSlotName] = useState('Mars colony')
  const [tier, setTier] = useState(2)
  const [best, setBest] = useState<Record<string, number>>({})
  const main = useRef<Session | null>(null)
  const [replay, setReplay] = useState(false)
  const audio = useRef<ReturnType<typeof soundscape> | null>(null)
  const [large, setLarge] = useState(
    localStorage.getItem('kubot-large') === 'true',
  )
  const [volume, setVolume] = useState(
    Number(localStorage.getItem('kubot-volume') ?? '0.5'),
  )
  const [sound, setSound] = useState(false)
  useEffect(() => {
    if (localStorage.getItem('kubot-muted') !== 'false') return
    const resume = () => {
      if (!audio.current) {
        audio.current = soundscape()
        audio.current.volume(
          Number(localStorage.getItem('kubot-volume') ?? '0.5'),
        )
        setSound(true)
      }
      document.removeEventListener('pointerdown', resume)
      document.removeEventListener('keydown', resume)
    }
    document.addEventListener('pointerdown', resume)
    document.addEventListener('keydown', resume)
    return () => {
      document.removeEventListener('pointerdown', resume)
      document.removeEventListener('keydown', resume)
    }
  }, [])
  const [inspect, setInspect] = useState('')
  const mission = missions[v.mission]
  const active = ['trial', 'design', 'won'].includes(v.phase)
  const points =
    (main.current?.snapshot().rewards ?? v.rewards) +
    Object.entries(best).reduce(
      (sum, [id, rank]) => sum + missions[+id].reward * (rank - 1),
      0,
    )
  function envelope(session = game.current, records = best): Slot {
    return {
      version: 2,
      savedAt: new Date().toISOString(),
      gameVersion: 'phase1',
      name: slotName.trim() || 'Mars colony',
      colony:
        session.snapshot().phase === 'trial'
          ? session.checkpoint()
          : session.save(),
      best: records,
    }
  }
  function showCanvasNotice(message: string) {
    setNotice(message)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 10000)
  }
  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current) }, [])
  function update(a: Action) {
    try {
      const before = game.current.snapshot().phase
      game.current.dispatch(a)
      const next = game.current.snapshot()
      render(next)
      const readyNow = next.readiness.blockers.length === 0 && next.stable >= rules.stability
      if (readyNow && !previousReadiness.current && next.phase === 'design') showCanvasNotice('Baseline met · trial ready to start')
      if (next.phase === 'won' && before !== 'won') showCanvasNotice('Mission goal achieved · ' + mission.title)
      previousReadiness.current = readyNow
      if (a.type !== 'tick') setNotice('')
      if (a.type === 'build') audio.current?.construction()
      if (a.type === 'work' && a.command.type === 'createPod') audio.current?.delivery()
      if (a.type === 'start') showCanvasNotice('Trial started · ' + missions[next.mission].title)
      if (
        !main.current &&
        ((next.phase === 'won' && before !== 'won') || a.type === 'advance')
      ) {
        void slotIO('auto', envelope()).catch((e) => setNotice(String(e)))
      }
      if (a.type === 'advance') {
        setHintLevel(0)
        if (next.year > v.year)
          setArrival(
            'Suspended animation complete. You wake in year ' +
              next.year +
              '. ' +
              next.news,
          )
        setRisk(false)
        setInspect('')
        setCrew(next.mission === 3 ? 'sentinels' : next.route || 'miners')
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setNotice(message)
      setCommandErrors(items => [...items, message].slice(-8))
    }
  }
  const onTick = useRef(() => {})
  useEffect(() => {
    onTick.current = () => {
      if (
        screen!=='Play' || document.hidden ||
        !['design', 'trial', 'won'].includes(game.current.snapshot().phase)
      )
        return
      update({ type: 'tick', count: 1 })
      audio.current?.pulse(game.current.snapshot().lake)
    }
  })
  useEffect(() => {
    if (!speed) return
    const timer = window.setInterval(() => onTick.current(), 1000 / speed)
    return () => clearInterval(timer)
  }, [speed])
  function reset(session: Session) {
    play()
    setArrival('')
    game.current = session
    render(session.snapshot())
    setRisk(false)
    setNotice('')
    setInspect('')
  }
  async function load(raw: unknown, imported = false) {
    const loaded = decode(raw, imported)
    if (!confirm('Replace the current session with ' + loaded.name + '?'))
      return
    main.current = null
    setReplay(false)
    setBest(loaded.best)
    setSlotName(loaded.name)
    reset(loaded.game)
  }
  async function saveSlot() {
    try {
      if (!slotName.trim()) throw Error('Enter a save name')
      if (
        (await slotIO(slot)) &&
        !confirm('Replace the colony in slot ' + slot + '?')
      )
        return
      const data = envelope()
      await slotIO(slot, data)
      setSlotLabels((names) => ({ ...names, [slot]: data.name }))
      setNotice('Saved ' + data.name)
    } catch (e) {
      setNotice(String(e))
    }
  }
  const selected = [
    ...v.cluster.pods,
    ...v.cluster.deployments,
    ...v.cluster.nodes,
    ...v.cluster.replicaSets,
  ].find((o) => o.metadata.uid === inspect)
  const make = (managed: boolean, configure = false) => {
    const spec = {
      name: managed ? crew : v.mission===0 && !v.cluster.pods.some(p=>p.metadata.name==='miner') ? 'miner' : 'miner-'+(v.cluster.pods.length+1),
      image: 'kubot/miner:1',
      requests: { ...equipment, cpuMillis: cpu },
      ...(v.mission >= 3 && {
        probes,
        limits: { ...equipment, cpuMillis: limit },
      }),
    }
    update({
      type: 'work',
      command: managed
        ? {
            type: configure ? 'configureDeployment' : 'createDeployment',
            ...spec,
            replicas,
          }
        : { type: 'createPod', ...spec },
    })
  }
  return (
    <main className={large ? 'large' : ''}>
      <header>
        <h1>
          KUBOT<span> / </span>Genesis
        </h1>
        <div className="top-tools">
        {screen==='Play' && <button className="hud-toggle" aria-pressed={hud}
          aria-expanded={hud}
          aria-controls="hud"
          onClick={() => setHud(!hud)}
        >
          <span aria-hidden="true">{hud?'◉':'○'}</span> {hud ? 'Hide HUD' : 'Show HUD'}
        </button>}
        {screen!=='Play' && <a href="#play">Return to play</a>}
        <button aria-expanded={menu} aria-controls="colony-navigation" onClick={()=>setMenu(!menu)}>Menu</button>
        {menu && <nav id="colony-navigation" aria-label="Colony navigation" onKeyDown={e=>{if(e.key==='Escape'){setMenu(false);document.querySelector<HTMLButtonElement>('button[aria-controls="colony-navigation"]')?.focus()}}}>
          {screens.map(s=><a key={s} href={'#'+s.toLowerCase()} aria-current={s===screen?'page':undefined} onClick={()=>setMenu(false)}>{s}</a>)}
        </nav>}
        </div>
      </header>
      <div hidden={screen!=='Play'}>
      {arrival && (
        <section className="paper" aria-label="Wake report">
          <h2>Wake report</h2>
          <p>{arrival}</p>
          <button onClick={() => setArrival('')}>Resume inspection</button>
        </section>
      )}
      <div className={"layout"+(expanded?" expanded":"")}>
        <section>
          <article className="mission-brief">
            <small>
              TOUR {v.mission + 1} / 5 · {v.phase.toUpperCase()}
              {replay ? ' · REPLAY' : ''}
            </small>
            <h2>{mission.title}</h2>
            <p>{mission.goal}</p>
            <label>
              Clock{' '}
              <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                {[0, 1, 4, 12].map((s) => (
                  <option key={s} value={s}>{s ? s + '×' : 'Paused'}</option>
                ))}
              </select>
            </label>
            <button onClick={() => update({ type: 'tick', count: 1 })} disabled={speed !== 0 || !active}>Step one second</button>
            <button aria-expanded={help} onClick={() => { setHelp(!help); localStorage.setItem('kubot-help', help ? 'off' : 'on') }}>Field manual</button>
            {help && <div className="paper">
              <strong>K4 / Operator manual</strong>
              {selected && <p>{selected.kind === 'Pod'
                ? 'Pod panel · inspect ownerReferences to find the controller. A scheduled Pod still needs time to start.'
                : selected.kind === 'Node'
                  ? 'Platform panel · allocatable is the total capacity available to workloads. The scheduler checks both CPU and memory requests.'
                  : 'Controller panel · spec.replicas is desired. status.readyReplicas counts actual ready workers.'}</p>}
              <p>{mission.hint}</p>
              <p>{[
                'Deploy the miner. Inspect its manifest, delete it and deploy it again. Start the trial when ready.',
                'Create a Deployment with two replicas. If a Pod stays Pending, build a platform or delete the scout to free capacity.',
                'Choose an existing crew and connect the refinery. Save its declaration to the library to reuse it under another name.',
                'Build spare capacity. Create a new crew with probes, then switch the refinery to it. Scale the old crew down if necessary.',
                'Select the refinery crew, enable HPA, and build platforms before starting the storm trial.',
              ][v.mission]}</p>
            </div>}
            <button onClick={() => setHintLevel((n) => (n + 1) % 4)}>{hintLevel === 3 ? 'Close K4 hint' : 'Ask K4 for a hint'}</button>
            {hintLevel > 0 && <p role="note">{hintLevel === 1
              ? 'K4 · Current output ' + v.throughput + ' against demand ' + v.demand + '.'
              : hintLevel === 2
                ? 'K4 · ' + (v.readiness.blockers[0] ?? v.readiness.warnings[0] ?? 'The baseline is stable.')
                : 'K4 · ' + mission.hint}</p>}
          </article>
          <div className="stage">
          {verbose && hud && <div className="verbose-feed" aria-label="Live event feed">
            <strong>LIVE CLUSTER FEED</strong>
            {v.cluster.history.slice(-4).map((item,i)=><div key={'cmd'+i}><code>$ {item.command}</code><span>{item.stdout}</span></div>)}
            {v.cluster.events.slice(-6).map((item,i)=><div key={item.uid+item.tick+i}><span>{item.tick}s · {item.reason}</span><small>{item.uid}</small></div>)}
            {v.messages.slice(-3).map((item,i)=><div className="narration" key={'msg'+i}>{item}</div>)}
          </div>}
          <MapView view={v} select={setInspect} tile={setTile} selectedTile={tile} />
          {notice && <div className={"map-event "+(notice.startsWith("Baseline met") ? "goal" : notice.startsWith("Mission goal achieved") ? "success" : "error")} role="status">{notice}</div>}
          {hud && <div className="map-labels" aria-hidden="true">{v.cluster.nodes.map(n=>{
            const site=terrain.find(t=>t.id===n.metadata.name)!
            const pods=v.cluster.pods.filter(p=>p.spec.nodeName===site.id)
            return <span key={site.id} style={{left:(100*site.x/width)+'%',top:(100*(site.y-10)/height)+'%'}}>{site.id} · {n.status.conditions[0].status==='True'?`${pods.length}/${Math.floor(parseInt(n.status.allocatable.cpu)/equipment.cpuMillis)} pods`:'offline'}{site.id==='landing'?' · only site available':''}</span>
          })}{v.mission>=2 && <span className="refinery-label" style={{left:(100*146/width)+'%',top:(100*48/height)+'%'}}>Refinery</span>}</div>}
          <button className="expand" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Restore map size':'Expand map'}</button>
          </div><div id="hud" hidden={!hud}>
          <aside>
            <strong>Landing site</strong>
            <span>
              Year {v.year} · {v.allowance} CR · {v.throughput}/{v.demand}{' '}
              output
            </span>
          </aside>
          <div className="meters">
            <span>
              <span role="img" aria-label="Power">⚡</span> Power capacity <b>{v.energy}</b>
            </span>
            <span>
              <span role="img" aria-label="Ore">⛏</span> Ore / tick <b>{v.ore}</b>
            </span>
            <span>
              <span role="img" aria-label="Water">💧</span> Water / tick <b>{v.water}</b>
            </span>
          </div>
          <div className="allocatable-list" aria-label="Node allocatable capacity">
            <strong>ALLOCATABLE · used / total</strong>
            {v.cluster.nodes.map(node => {
              const pods = v.cluster.pods.filter(p => p.spec.nodeName === node.metadata.name)
              const cpuUsed = pods.reduce((sum,p) => sum + parseInt(p.spec.containers[0].resources.requests.cpu),0)
              const memoryUsed = pods.reduce((sum,p) => sum + parseInt(p.spec.containers[0].resources.requests.memory),0)
              return <span key={node.metadata.uid}><b>{node.metadata.name}</b> CPU {cpuUsed}/{node.status.allocatable.cpu} · Memory {memoryUsed}/{node.status.allocatable.memory}</span>
            })}
          </div>
          </div>
          <div className="terminal-panels">
            <section className="terminal command-terminal" aria-label="Command frame">
              <h3>Command frame</h3>
              <div className="terminal-lines" aria-label="Recent commands">
                {v.cluster.history.slice(-8).map((record, index) => (
                  <div className="terminal-record" key={record.tick + '-' + index}>
                    <code className="terminal-command">$ {record.command}</code>
                    <code className="terminal-output">{record.stdout}</code>
                  </div>
                ))}
                {commandErrors.map((message,index)=><div className="terminal-record terminal-error" key={'error-'+index}><code className="terminal-command">kubectl · error</code><code className="terminal-output">{message}</code></div>)}
                {selected?.kind === 'ReplicaSet' && (
                  <div className="terminal-record">
                    <code className="terminal-command">$ kubectl get rs</code>
                    <code className="terminal-output">{selected.metadata.name} · {selected.status.readyReplicas}/{selected.spec.replicas} ready</code>
                  </div>
                )}
              </div>
              <pre className="terminal-events">
                {v.cluster.events.slice(-8).map((e) => e.tick + 's  ' + e.reason + '  ' + e.uid).join('\n')}
              </pre>
            </section>
            <section className="terminal manifest-terminal" aria-label="Latest manifest">
              <h3>Latest manifest</h3>
              {v.manifest
                ? <pre>{v.manifest}</pre>
                : <p className="manifest-empty">No manifest yet</p>}
            </section>
          </div>
          <article>
            <h3>Readiness review</h3>
            <p>
              {v.readiness.blockers.join(' · ') || 'Baseline met — required output is sustained'} · Stable{' '}
              {v.stable}/{rules.stability}s
            </p>
            {v.phase === 'design' && v.readiness.warnings.length > 0 && (
              <label>
                <input
                  type="checkbox"
                  checked={risk}
                  onChange={(e) => setRisk(e.target.checked)}
                />{' '}
                Accept risk · {v.readiness.warnings.join(' · ')}
              </label>
            )}
            {v.phase === 'design' && (
              <button
                disabled={
                  !!v.readiness.blockers.length ||
                  v.stable < rules.stability ||
                  (!!v.readiness.warnings.length && !risk)
                }
                onClick={() => update({ type: 'start', acceptRisk: risk })}
              >
                Start trial
              </button>
            )}
            {v.phase === 'trial' && (
              <div className="trial">
                <p>Trial remaining · {mission.duration - v.elapsed}s</p>
                <progress
                  value={v.elapsed}
                  max={mission.duration}
                  aria-label="Trial elapsed"
                />
                <p>{v.messages.at(-1)}</p>
                {v.outage > 0 && (
                  <p role="status">
                    Output below target for {v.outage}s.{' '}
                    {v.mission === 0
                      ? 'Deploy a replacement miner.'
                      : 'Inspect the refinery crew and spare platform capacity.'}
                  </p>
                )}
              </div>
            )}
            {['trial', 'failed'].includes(v.phase) && (
              <button
                onClick={() =>
                  reset(
                    restore(
                      game.current.checkpoint(),
                      replay ? tier : 1,
                      v.mission,
                    ),
                  )
                }
              >
                Restore pre-trial design
              </button>
            )}
            {['won', 'failed', 'complete'].includes(v.phase) && (
              <div>
                <h3>
                  {v.phase === 'failed'
                    ? 'Trial failed'
                    : v.phase === 'complete'
                      ? 'Genesis · colony established'
                      : 'Trial passed'}
                </h3>
                <p>
                  Demand served {v.supplied}/{v.requested} · Availability{' '}
                  {Math.round((100 * v.available) / Math.max(1, v.elapsed))}% ·
                  Longest outage {v.longest}s · Colony credits {points}
                </p>
                {v.phase !== 'failed' && (
                  <p>Honor earned · {honors[v.mission]}</p>
                )}
              </div>
            )}
            {v.phase === 'won' && !replay && (
              <button
                onClick={() => {
                  if (confirm('Advance the colony to the next chapter?'))
                    update({ type: 'advance' })
                }}
              >
                {v.mission === 4 ? 'Celebrate Genesis' : 'Advance colony'}
              </button>
            )}
            {replay && (
              <button
                onClick={() => {
                  const original = main.current!
                  const records = { ...best }
                  if (v.phase === 'won')
                    records[v.mission] = Math.max(records[v.mission] ?? 1, tier)
                  main.current = null
                  setBest(records)
                  setReplay(false)
                  reset(original)
                  void slotIO('auto', envelope(original, records)).catch((e) =>
                    setNotice(String(e)),
                  )
                }}
              >
                Return to campaign
              </button>
            )}
            {v.phase === 'design' && (
              <button
                onClick={() => {
                  try {
                    reset(
                      restore(
                        game.current.undoDesign(),
                        replay ? tier : 1,
                        v.mission,
                      ),
                    )
                  } catch (e) {
                    setNotice(String(e))
                  }
                }}
              >
                Undo last design edit
              </button>
            )}
          </article>
        </section>
        <section className="panel">
          <h2 id="crew-panel" tabIndex={-1}>
            Machinery controls
          </h2>
          <fieldset disabled={!active}>
            <legend>Platform construction</legend>
            <label>
              Site{' '}
              <select value={tile} onChange={(e) => setTile(e.target.value)}>
                {terrain.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.kind} ({t.modules} robots) ·{' '}
                    {v.cluster.nodes.some((n) => n.metadata.name === t.id)
                      ? 'occupied'
                      : v.buildings.some((b) => b.tile === t.id)
                        ? 'building'
                        : 'open'}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => update({ type: 'build', tile })}>
              Build platform · {platform.cost} CR
            </button>
          </fieldset>
          <fieldset disabled={!active}>
            <legend>Mining machinery</legend>
            <button onClick={() => make(false)}>Deploy miner Pod</button>
            {v.mission >= 1 && (
              <>
                <label>
                  Crew name{' '}
                  <input
                    value={crew}
                    onChange={(e) => setCrew(e.target.value)}
                  />
                </label>
                <label>
                  Desired replicas{' '}
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={replicas}
                    onChange={(e) => setReplicas(+e.target.value)}
                  />
                </label>
                {v.mission >= 3 && (
                  <>
                    <label>
                      CPU request (m){' '}
                      <input
                        type="number"
                        value={cpu}
                        onChange={(e) => setCpu(+e.target.value)}
                      />
                    </label>
                    <label>
                      CPU limit (m){' '}
                      <input
                        type="number"
                        value={limit}
                        onChange={(e) => setLimit(+e.target.value)}
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={probes}
                        onChange={(e) => setProbes(e.target.checked)}
                      />{' '}
                      Install readiness and liveness probes
                    </label>
                  </>
                )}
                <button onClick={() => make(true)}>Create Deployment</button>
                {v.mission >= 3 && (
                  <button onClick={() => make(true, true)}>
                    Recreate crew with these settings
                  </button>
                )}
                <button
                  disabled={crew === v.autoscaler}
                  onClick={() =>
                    update({
                      type: 'work',
                      command: {
                        type: 'scaleDeployment',
                        name: crew,
                        replicas,
                      },
                    })
                  }
                >
                  Apply scale
                </button>
              </>
            )}
            {v.mission >= 2 && (
              <>
                <button
                  onClick={() => update({ type: 'service', target: crew })}
                >
                  Connect refinery Service
                </button>
                <p>
                  Refinery → {v.route || 'disconnected'} · {v.endpoints.length}{' '}
                  ready endpoints
                </p>
                <ul>
                  {v.cluster.pods
                    .filter((p) => v.endpoints.includes(p.metadata.uid))
                    .map((p) => (
                      <li key={p.metadata.uid}>{p.metadata.name}</li>
                    ))}
                </ul>
              </>
            )}
            {v.mission >= 4 && (
              <button
                onClick={() =>
                  update(
                    v.autoscaler === crew
                      ? { type: 'disableHpa' }
                      : { type: 'hpa', target: crew },
                  )
                }
              >
                {v.autoscaler === crew
                  ? 'Disable autoscaling'
                  : 'Enable autoscaling'}
              </button>
            )}
          </fieldset>
          <fieldset>
            <legend>Inspect machinery</legend>
            <label>
              Object{' '}
              <select
                value={inspect}
                onChange={(e) => { setInspect(e.target.value); const object=v.cluster.nodes.find(n=>n.metadata.uid===e.target.value) ?? v.cluster.pods.find(n=>n.metadata.uid===e.target.value); if(object) setTile(object.kind==='Node'?object.metadata.name:object.spec.nodeName??'') }}
              >
                <option value="">Choose an object</option>
                {[
                  ...v.cluster.nodes,
                  ...v.cluster.deployments,
                  ...v.cluster.replicaSets,
                  ...v.cluster.pods,
                ].map((o) => (
                  <option key={o.metadata.uid} value={o.metadata.uid}>
                    {o.kind} / {o.metadata.name}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <>
                <pre>{stringify(selected)}</pre>
                {selected.kind === 'Pod' && (
                  <button
                    disabled={!active}
                    onClick={() =>
                      update({
                        type: 'work',
                        command: {
                          type: 'deletePod',
                          name: selected.metadata.name,
                        },
                      })
                    }
                  >
                    Delete selected Pod
                  </button>
                )}
              </>
            )}
            {v.cluster.deployments.map((d) => (
              <p key={d.metadata.uid}>
                {d.metadata.name} · {d.status.readyReplicas}/{d.spec.replicas}{' '}
                ready
              </p>
            ))}
          </fieldset>
          {v.mission >= 2 && (
            <fieldset disabled={!active}>
              <legend>Blueprint library</legend>
              <label>
                Blueprint name{' '}
                <input value={blue} onChange={(e) => setBlue(e.target.value)} />
              </label>
              <button
                onClick={() =>
                  update({ type: 'blueprint', target: crew, name: blue })
                }
              >
                Save crew blueprint
              </button>
              {v.blueprints.map((b) => (
                <button
                  key={b.name}
                  onClick={() =>
                    update({
                      type: 'applyBlueprint',
                      target: crew,
                      name: b.name,
                    })
                  }
                >
                  Apply {b.name} as {crew}
                </button>
              ))}
            </fieldset>
          )}
        </section>
      </div>
      </div>
      <p role="status">{notice}</p>

      {screen==='Chronicle' && <section className="utility"><h2>The Martian Chronicle · Year {v.year}</h2>
        <div className="paper">
          <h2>{v.news}</h2>
          <p>
            {mission.goal} Required output · {mission.demand} units per tick.
          </p>
          <p>Rover refuses mayoral debate, citing firmware update.</p>
          <p>Lake growth · {v.lake} / 5</p>
          <button
            onClick={() => {play();requestAnimationFrame(()=>document.getElementById('crew-panel')?.focus())}}
          >
            Inspect machinery
          </button>
        </div>
      </section>}
      {screen==='Settings' && <section className="utility"><h2>Settings</h2>
        <label className="setting-toggle"><input type="checkbox" checked={verbose} onChange={e=>{setVerbose(e.target.checked);localStorage.setItem('kubot-verbose',String(e.target.checked))}} /> Verbose play mode</label>
        <p>Show recent kubectl commands, cluster events and K4 messages over the map while playing.</p>
        <button
          aria-pressed={sound}
          onClick={() => {
            if (audio.current) {
              void audio.current.close()
              audio.current = null
            } else {
              audio.current = soundscape()
              audio.current.volume(volume)
            }
            setSound(!!audio.current)
            localStorage.setItem('kubot-muted', String(!audio.current))
          }}
        >
          {sound ? 'Mute music' : 'Enable music'}
        </button>
        <label>
          Music volume{' '}
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(e) => {
              const n = +e.target.value
              setVolume(n)
              audio.current?.volume(n)
              localStorage.setItem('kubot-volume', String(n))
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={large}
            onChange={(e) => {
              setLarge(e.target.checked)
              localStorage.setItem('kubot-large', String(e.target.checked))
            }}
          />{' '}
          Large text
        </label>
        </section>}
        {screen==='Archive' && <section className="utility"><h2>Archive</h2><fieldset disabled={replay}>
          <legend>Colony archive</legend>
          <label>
            Save slot{' '}
            <select value={slot} onChange={(e) => setSlot(e.target.value)}>
              {[1, 2, 3].map((i) => (
                <option key={i} value={i}>
                  {i} · {slotLabels[i] ?? 'Empty'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Save name{' '}
            <input
              maxLength={64}
              value={slotName}
              onChange={(e) => setSlotName(e.target.value)}
            />
          </label>
          <button onClick={() => void saveSlot()}>
            {v.phase === 'trial' ? 'Save pre-trial checkpoint' : 'Save colony'}
          </button>
          {[
            [slot, 'Load slot'],
            ['auto', 'Load autosave'],
          ].map(([key, label]) => (
            <button
              key={label}
              onClick={() =>
                void slotIO(key)
                  .then((raw) => (raw ? load(raw) : setNotice('Empty slot')))
                  .catch((e) => setNotice(String(e)))
              }
            >
              {label}
            </button>
          ))}
          <button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(envelope())], {
                  type: 'application/json',
                }),
              )
              const a = document.createElement('a')
              a.href = url
              a.download = 'kubot-colony.json'
              a.click()
              setTimeout(() => URL.revokeObjectURL(url), 1000)
            }}
          >
            Export JSON
          </button>
          <label>
            Import JSON{' '}
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                if (f.size > 2_000_000) {
                  setNotice('File too large')
                  return
                }
                void f
                  .text()
                  .then((s) => load(JSON.parse(s), true))
                  .catch((e) => setNotice(String(e)))
              }}
            />
          </label>
        </fieldset>
        {!replay && v.ledger.length > 0 && (
          <fieldset>
            <legend>Historical replay</legend>
            <label>
              Difficulty{' '}
              <select value={tier} onChange={(e) => setTier(+e.target.value)}>
                <option value={2}>Engineer</option>
                <option value={3}>Architect</option>
              </select>
            </label>
            {v.ledger.map((title, i) => (
              <button
                key={title}
                onClick={() => {
                  const file = game.current.save()
                  file.actions = file.actions.slice(
                    0,
                    i ? v.milestones[i - 1] : 0,
                  )
                  main.current = game.current
                  setReplay(true)
                  reset(restore(file, tier, i))
                }}
              >
                Replay {title}
              </button>
            ))}
          </fieldset>
        )}
      </section>}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
