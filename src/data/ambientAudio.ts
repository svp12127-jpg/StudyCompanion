/**
 * Lightweight, 100% offline Web Audio API ambient sound generator.
 * Never autoplays; always requires explicit user toggle and cleans up on stop().
 */

export type AmbienceKind = 'off' | 'rain' | 'ocean' | 'warm-drone'

export class AmbientSoundPlayer {
  private output: GainNode | null = null
  private ctx: AudioContext | null = null
  private stopNodes: (() => void)[] = []
  private activeKind: AmbienceKind = 'off'

  getKind(): AmbienceKind {
    return this.activeKind
  }

  setLevel(level:number){
    if(this.output && this.ctx)this.output.gain.setTargetAtTime(level,this.ctx.currentTime,0.04)
  }

  stop() {
    this.output=null
    for (const fn of this.stopNodes) {
      try {
        fn()
      } catch {
        // ignore cleanup errors
      }
    }
    this.stopNodes = []
    if (this.ctx) {
      this.ctx.close().catch(() => {})
      this.ctx = null
    }
    this.activeKind = 'off'
  }

  start(kind: AmbienceKind, level=0.008) {
    this.stop()
    if (kind === 'off') return

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    this.ctx = ctx
    this.activeKind = kind

    const masterGain = ctx.createGain()
    masterGain.gain.value = kind==='warm-drone'?0.4:1
    // Apply volume after the ocean modulation so mute stays silent.
    const output=ctx.createGain()
    this.output=output
    output.gain.value=level
    masterGain.connect(output)
    output.connect(ctx.destination)

    if (kind === 'rain' || kind === 'ocean') {
      const bufferSize = ctx.sampleRate * 3
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      let lastOut = 0
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1
        // Brown/pinkish soft noise
        data[i] = (lastOut + 0.03 * white) / 1.03
        lastOut = data[i]
      }

      const noise = ctx.createBufferSource()
      noise.buffer = buffer
      noise.loop = true

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = kind === 'rain' ? 950 : 420

      noise.connect(filter)

      if (kind === 'ocean') {
        const lfo = ctx.createOscillator()
        const lfoGain = ctx.createGain()
        lfo.frequency.value = 0.11 // slow wave swell
        lfoGain.gain.value = 0.625
        lfo.connect(lfoGain)
        lfoGain.connect(masterGain.gain)
        lfo.start()
        this.stopNodes.push(() => lfo.stop())
      }

      filter.connect(masterGain)
      noise.start()
      this.stopNodes.push(() => noise.stop())
    } else if (kind === 'warm-drone') {
      const freqs = [174, 261.63] // gentle warm fifth
      for (const f of freqs) {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = f
        g.gain.value = 0.25
        osc.connect(g)
        g.connect(masterGain)
        osc.start()
        this.stopNodes.push(() => osc.stop())
      }
    }
  }
}
