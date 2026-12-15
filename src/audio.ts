import { clamp } from './world/math.ts'

// A small synthesized soundscape, with no network requests or recorded loops.
export class Hydrophone {
  enabled=true
  private context?:AudioContext
  private mix?:GainNode
  private reverb?:DelayNode
  private flow?:GainNode
  private filter?:BiquadFilterNode
  private rotor?:OscillatorNode
  private shaft?:GainNode
  private paused=false
  private nextNote=0
  private nextBubble=0
  private phrase=0

  start() {
    if(!this.enabled || typeof AudioContext==='undefined') return
    if(this.context) {
      if(this.context.state==='suspended'&&!this.paused) void this.context.resume()
      return
    }
    const audio = this.context=new AudioContext()
    const mix=this.mix=audio.createGain()
    mix.gain.value=0
    mix.connect(audio.destination)
    const delay=this.reverb=audio.createDelay(1)
    delay.delayTime.value=.485
    const feedback=audio.createGain()
    feedback.gain.value=.29
    const damping=audio.createBiquadFilter()
    damping.frequency.value=1280
    delay.connect(damping).connect(feedback)
    feedback.connect(delay)
    feedback.connect(mix)

    const buffer=audio.createBuffer(1,7*audio.sampleRate,audio.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)
    const noise=audio.createBufferSource()
    noise.buffer=buffer
    noise.loop=true
    const flow=this.flow=audio.createGain()
    flow.gain.value=.39
    const filter=this.filter=audio.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=284
    filter.Q.value=.82
    noise.connect(filter).connect(flow).connect(mix)
    noise.start()
    this.rotor=audio.createOscillator()
    this.rotor.frequency.value=47
    const shaft=this.shaft=audio.createGain()
    shaft.gain.value=.021
    this.rotor.connect(shaft).connect(mix)
    this.rotor.start()
    this.setLevel()
  }

  private setLevel() {
    const ctx=this.context
    if(ctx && this.mix) this.mix.gain.setTargetAtTime(this.enabled&&!this.paused?.37:0,ctx.currentTime,.075)
  }
  mute(muted:boolean) {
    this.enabled=!muted
    if(!muted) this.start()
    this.setLevel()
  }
  pause(paused:boolean) {
    this.paused=paused
    this.setLevel()
  }
  private tone(hz:number,to:number,volume:number,duration:number,wait=0,attack=.011) {
    if(!this.enabled||!this.context||!this.mix||!this.reverb||this.paused) return
    const ctx=this.context
    const t=ctx.currentTime+wait
    const gain=ctx.createGain(), tone=ctx.createOscillator()
    tone.frequency.setValueAtTime(hz,t)
    tone.frequency.exponentialRampToValueAtTime(to,t+duration)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(volume,t+attack)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    tone.connect(gain)
    gain.connect(this.mix);gain.connect(this.reverb)
    tone.start(t)
    tone.stop(t+duration+.01)
  }
  sonar() {
    this.tone(795,769,.217,1.58)
    this.tone(1590,1538,.057,.69)
    this.tone(152,44,.12,1.34)
  }
  found(site:boolean,final:boolean) {
    const notes=final?[220,329.63,440,554.37,659.26,880,1108.73,1318.51]:site?[329.63,440,659.26,988]:[587.33,880]
    notes.forEach((f,i)=>this.tone(f,f*1.001,.109,2.38,i*.168,.068))
  }
  update(speed:number,depth:number,nearWhale:boolean) {
    const ctx=this.context
    if(!ctx||this.paused||!this.enabled) return
    const t=ctx.currentTime
    const v=clamp(speed/13)
    this.rotor!.frequency.setTargetAtTime(44+v*49,t,.16)
    this.shaft!.gain.setTargetAtTime(.018+.067*v,t,.15)
    this.flow!.gain.setTargetAtTime(.31+.21*v,t,.18)
    this.filter!.frequency.setTargetAtTime(231+v*324+Math.sin(t*.32)*35,t,.13)
    if(t>this.nextBubble) {
      const base=220+Math.random()*461
      this.tone(base,base*1.63,.023+v*.025,.069+Math.random()*.15)
      this.nextBubble=t+(.044+Math.random()**2*.96)*(1-v*.67)
    }
    if(t>this.nextNote) {
      const root = [110,82.407,98,73.416,110,82.407,65.406,98][this.phrase++%8] * (depth>64?.75:1)
      this.tone(root,root*1.002,.073,12,0,3.8)
      this.tone(root*1.5,root*1.497,.04,10.5,1.4,2.9)
      this.tone(root*3,root*3.012,.013,8.35,2.1,2.8)
      if(nearWhale) {
        this.tone(212,124,.12,4.6,.41,1.6)
        this.tone(424,248,.047,4.6,.41,1.6)
      }
      this.nextNote=t+6.32
    }
  }
}
