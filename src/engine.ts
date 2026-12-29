import type { Aircraft } from './flight.ts'
import type { StreetMode } from './explore.ts'

// An engine pulse and filtered slipstream, generated on demand.
export class EngineSound {
  private context?: AudioContext
  private motor?: GainNode
  private pulse?: OscillatorNode
  private volume?: GainNode
  private wind?: BiquadFilterNode
  enabled = false

  toggle() {
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      const master = (this.volume = ctx.createGain())
      master.gain.value = 0
      master.connect(ctx.destination)
      const pulse = (this.pulse = ctx.createOscillator())
      pulse.setPeriodicWave(
        ctx.createPeriodicWave(
          new Float32Array(9),
          new Float32Array([0, 0.58, 0.22, 0.12, 0.32, 0.04, 0.1, 0.08, 0.07]),
        ),
      )
      this.motor = ctx.createGain()
      pulse.connect(this.motor).connect(master)
      pulse.start()
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      const noise = ctx.createBufferSource()
      noise.buffer = buffer
      noise.loop = true
      const filter = (this.wind = ctx.createBiquadFilter())
      filter.type = 'lowpass'
      noise.connect(filter).connect(master)
      noise.start()
    }
    this.enabled = !this.enabled
    if (this.enabled) void this.context.resume()
  }

  update(throttle: number, speed: number, muted: boolean, mode: StreetMode | Aircraft) {
    if (!this.context) return
    const now = this.context.currentTime
    this.volume!.gain.setTargetAtTime(this.enabled && !muted ? 0.045 + throttle * 0.045 : 0, now, 0.06)
    this.motor!.gain.setTargetAtTime(mode === 'walk' ? 0 : mode === 'drive' ? 0.6 : 1, now, 0.07)
    // Three blades pass the cabin at a steady rate even in a hover.
    const frequency =
      mode === 'helicopter'
        ? 20 + throttle * 3
        : mode === 'drive'
          ? 32 + throttle * 27 + speed * 1.7
          : 38 + throttle * 53
    this.pulse!.frequency.setTargetAtTime(frequency, now, 0.14)
    this.wind!.frequency.setTargetAtTime((mode === 'helicopter' ? 320 : 140) + speed * 13, now, 0.12)
  }
}
