// A local two-voice synth. Audio starts only after an explicit user gesture.
export function soundscape() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0.045
  master.connect(ctx.destination)
  let beat = 0
  function tone(hz: number, duration: number, level: number) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = hz
    gain.gain.setValueAtTime(level, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    osc.connect(gain).connect(master)
    osc.start()
    osc.stop(ctx.currentTime + duration)
  }
  return {
    volume(level: number) {
      master.gain.value = level * 0.09
    },
    pulse(water: number) {
      tone([110, 138.59, 164.81, 123.47][beat % 4], 0.4, 0.6)
      if (water && beat % 2 === 0) tone(329.63, 0.65, 0.3)
      beat++
    },
    close: () => ctx.close(),
  }
}
