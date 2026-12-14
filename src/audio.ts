export class Sound {
  enabled = true
  private ctx?: AudioContext
  private master?: GainNode
  private hum?: GainNode
  private voices: OscillatorNode[] = []
  unlock() {
    if (!this.enabled || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())
      this.master = c.createGain()
      this.master.gain.value = 0.38
      this.master.connect(c.destination)
      this.hum = c.createGain()
      this.hum.gain.value = 0
      this.hum.connect(this.master)
      for (const f of [46, 47.15, 69, 92.4]) {
        const osc = c.createOscillator()
        osc.frequency.value = f
        osc.connect(this.hum)
        osc.start()
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }
  toggle() {
    this.enabled = !this.enabled
    this.unlock()
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(this.enabled ? 0.38 : 0, this.ctx.currentTime, 0.015)
  }
  motor(speed: number | null) {
    if (this.hum && this.ctx)
      this.hum.gain.setTargetAtTime(speed == null ? 0 : 0.026 + speed * 0.002, this.ctx.currentTime, 0.35)
  }
  tone(hz: number, duration: number, volume: number, delay = 0, end = hz) {
    const c = this.ctx
    if (!this.enabled || !c || !this.master) return
    const osc = c.createOscillator()
    const envelope = c.createGain()
    const t = c.currentTime + delay
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + duration)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(volume, t + 0.008)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(envelope)
    envelope.connect(this.master)
    this.voices.push(osc)
    osc.onended = () => (this.voices = this.voices.filter((v) => v !== osc))
    osc.start(t)
    osc.stop(t + duration + 0.01)
  }
  hush() {
    for (const v of this.voices) v.stop()
  }
  click() {
    this.tone(470, 0.09, 0.11, 0, 120)
  }
  ping() {
    this.tone(1180, 1.9, 0.26, 0, 1080)
    this.tone(2180, 0.45, 0.06)
    for (let i = 1; i <= 4; i++) this.tone(1100, 1, 0.105 / i, 0.43 * i, 1050)
  }
  match() {
    this.tone(660, 0.6, 0.18)
    this.tone(990, 0.9, 0.13, 0.14)
  }
  warning() {
    for (let i = 0; i < 2; i++) this.tone(255, 0.54, 0.24, i * 0.31, 172)
  }
  sample(peaks: number[]) {
    this.hush()
    for (let i = 0; i < 2; i++) peaks.forEach((v, j) => this.tone(105 + v * 34, 1, 0.15, 0.23 * j + i * 1.35))
  }
}
