import { clamp, smooth } from './world/math.ts'
import { songSites } from './world/chart.ts'
import { streamNote, type StreamId } from './world/slipstreams.ts'
import type { KeepsakeId } from './world/keepsakes.ts'
import pressureSound from './sounds/pressure.ogg?no-inline'
import hullSound from './sounds/hull.ogg?no-inline'

export const PHRASE_TIME=1.18
const hz=(semitone:number)=>220*2**(semitone/12)

type Strike=[note:number,wait:number,length:number,volume:number,overtone?:number]
// What each keepsake sounds like in the hand: enamel, brass, wood, leather and glass.
const strikes:Record<KeepsakeId,Strike[]>={
  teapot:[[31,0,.5,.1,2.71],[36,.11,.42,.07,2.71],[31,.2,.6,.05,2.71]],
  spyglass:[[19,0,.05,.12,4.2],[22,.09,.05,.12,4.2],[26,.18,.07,.13,4.2],[38,.3,.9,.05,2.76]],
  mug:[[19,0,.7,.1,3.3],[16,.24,.7,.1,3.3],[14,.48,1.1,.11,3.3]],
  compass:[[43,0,.05,.07],[41,.16,.05,.06],[43,.32,.05,.05],[31,.5,1.3,.07,2.76]],
  collar:[[45,0,.32,.05,1.52],[47,.07,.3,.045,1.52],[45,.15,.34,.04,1.52],[48,.27,.7,.045,1.52]],
  whale:[[7,0,.07,.13],[8,.12,.07,.12],[7,.24,.07,.11],[9,.36,.07,.1],[-5,.55,1.7,.13]],
  music:[[33,0,1.1,.085,3],[38,.26,1.1,.085,3],[40,.52,1.9,.09,3]],
  helmet:[[-7,0,.8,.2,2.32],[5,.02,.5,.07,2.76]],
  gramophone:[[9,.08,.42,.075,3],[14,.36,.42,.075,3],[16,.64,.42,.08,3],[21,.92,1.6,.085,3]],
  bell:[[7,0,3.6,.16,2.4],[19,0,2.6,.07,2.52],[-5,0,4.2,.08]],
  camera:[[29,0,.045,.15],[13,.07,.08,.17],[41,.2,.9,.03]],
  bottle:[[24,0,.09,.16],[43,.16,.8,.05,2.1],[36,.34,1.3,.05,2.1]]
}

// The three isolated hull sounds share one file, in order of intensity.
const flexes=[[0,2],[2,4.5],[6.5,4]]

export class Hydrophone {
  enabled=true
  private context?:AudioContext
  private mix?:GainNode
  private reverb?:DelayNode
  private flow?:GainNode
  private hiss?:AudioBuffer
  private filter?:BiquadFilterNode
  private rotor?:OscillatorNode
  private shaft?:GainNode
  private paused=false
  private nextNote=0
  private nextBubble=0
  private phrase=0
  private nextCall=0
  private playback?:GainNode
  private pressure?:GainNode
  private hull?:AudioBuffer
  private nextFlex=0
  private lastFlex=-1

  start() {
    if(!this.enabled || typeof AudioContext==='undefined') return
    if(this.context) {
      if(this.context.state==='suspended'&&!this.paused) void this.context.resume()
      return
    }
    let audio:AudioContext
    try { audio=this.context=new AudioContext() }
    catch { this.enabled=false;return }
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
    this.hiss=buffer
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
    void this.loadPressure(audio,mix)
    this.setLevel()
  }

  private async loadPressure(ctx:AudioContext,mix:GainNode) {
    const decode=async (url:string)=>ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    try {
      const [water,hull]=await Promise.all([decode(pressureSound),decode(hullSound)])
      this.hull=hull
      const bus=this.pressure=ctx.createGain()
      bus.gain.value=0
      bus.connect(mix)
      const loop=ctx.createBufferSource()
      loop.buffer=water
      // Matching half-second handles keep the codec's edges out of the loop.
      loop.loop=true
      loop.loopStart=.5
      loop.loopEnd=11.5
      loop.connect(bus)
      loop.start()
    } catch(error) {
      console.warn('Could not decode pressure sounds',error)
    }
  }

  private strain(ctx:AudioContext,depth:number,descent:number) {
    if(!this.pressure || !this.hull) return
    const t=ctx.currentTime
    const load=clamp(depth/3800)
    const stress=clamp(descent/8)
    const level=smooth(100,480,depth)*(.24+.63*load+.18*stress)
    this.pressure.gain.setTargetAtTime(level,t,.35)
    if(depth<180 || t<this.nextFlex) return
    const choices=depth<700?1:depth<1700?2:3
    const index=(this.lastFlex+1+Math.floor(Math.random()*(choices-1)))%choices
    this.lastFlex=index
    const [offset,length]=flexes[index]
    const creak=ctx.createBufferSource()
    creak.buffer=this.hull
    creak.playbackRate.value=1.07-.24*load+Math.random()*.16
    const pan=ctx.createStereoPanner()
    pan.pan.value=Math.random()*1.28-.64
    const gain=ctx.createGain()
    gain.gain.value=.72+Math.random()*.48
    creak.connect(pan).connect(gain).connect(this.pressure)
    creak.start(t,offset,length)
    this.nextFlex=t+6+(1-.6*stress)*(25-15*load+Math.random()*12)
  }

  private setLevel() {
    const ctx=this.context
    if(ctx && this.mix) this.mix.gain.setTargetAtTime(this.enabled&&!this.paused?.37:0,ctx.currentTime,.075)
  }
  mute(muted:boolean) {
    if(muted) this.stopPlayback()
    this.enabled=!muted
    if(!muted) this.start()
    this.setLevel()
  }
  pause(paused:boolean) {
    this.paused=paused
    this.stopPlayback()
    this.setLevel()
  }
  private tone(hz:number,to:number,volume:number,duration:number,wait=0,attack=.011,output?:AudioNode) {
    if(!this.enabled||!this.context||!this.mix||!this.reverb||(this.paused&&!output)) return
    const ctx=this.context
    const t=ctx.currentTime+wait
    const gain=ctx.createGain(), tone=ctx.createOscillator()
    tone.frequency.setValueAtTime(hz,t)
    tone.frequency.exponentialRampToValueAtTime(to,t+duration)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(volume,t+attack)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    tone.connect(gain)
    if(output) gain.connect(output)
    else { gain.connect(this.mix); gain.connect(this.reverb) }
    tone.start(t)
    tone.stop(t+duration+.01)
  }
  sonar() {
    this.tone(795,769,.217,1.58)
    this.tone(1590,1538,.057,.69)
    this.tone(152,44,.12,1.34)
  }
  shutter() {
    this.tone(930,115,.14,.045,0,.002)
    this.tone(390,72,.19,.074,.068,.003)
  }
  beacon() {
    this.tone(1240,880,.075,.36)
    this.tone(1240,880,.05,.42,.28)
  }
  // A struck bar with one high overtone, so quick rings stay distinct.
  ring(note:number,wait=0) {
    const f=hz(note)
    this.tone(f,f*1.001,.12,1.25,wait,.005)
    this.tone(f*2.756,f*2.75,.031,.31,wait,.003)
    this.tone(f*.5,f*.5,.052,.86,wait,.012)
  }
  missed() {
    this.tone(147,104,.085,.46,0,.02)
  }
  finale(id:StreamId,stars:number) {
    for(let i=0;i<3+stars*2;i++)this.ring(streamNote(id,i+1),i*.085)
    if(stars===3)for(const i of [0,7,12,16])this.tone(hz(i),hz(i)*1.002,.07,3.1,.7,.24)
  }
  private beside(pan:number) {
    if(!this.enabled||this.paused||!this.context||!this.mix||!this.reverb)return
    const side=this.context.createStereoPanner()
    side.pan.value=clamp(pan,-1,1)
    side.connect(this.mix)
    side.connect(this.reverb)
    return side
  }
  /** One breath sliding through a few notes, the way dolphins call by name. */
  whistle(notes:number[],pan:number,level:number,wait=0) {
    const side=this.beside(pan), ctx=this.context
    if(!side||!ctx)return
    const voice=ctx.createOscillator(), gain=ctx.createGain(), beat=.16
    const t=ctx.currentTime+wait, end=t+.05+notes.length*beat
    voice.frequency.setValueAtTime(hz(notes[0]+26)*.8,t)
    for(const [i,note] of notes.entries()) {
      voice.frequency.exponentialRampToValueAtTime(hz(note+26),t+.07+i*beat)
      voice.frequency.exponentialRampToValueAtTime(hz(note+26)*1.035,t+.05+(i+.72)*beat)
    }
    voice.frequency.exponentialRampToValueAtTime(hz(notes.at(-1)!+26)*1.31,end+.1)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.062*level,t+.045)
    gain.gain.setValueAtTime(.062*level,end)
    gain.gain.exponentialRampToValueAtTime(.0001,end+.13)
    voice.connect(gain).connect(side)
    voice.start(t)
    voice.stop(end+.15)
  }
  /** Echolocation clicks run together as the animal closes in. */
  clicks(pan:number,level:number,wait=0) {
    const side=this.beside(pan)
    if(!side)return
    for(let i=0,t=wait;i<17;i++) {
      this.tone(2350-i*24,1240,.05*level,.018,t,.001,side)
      t+=.085*(1-i/17)+.012
    }
  }
  splash(force:number,pan:number,out:boolean) {
    const side=this.beside(pan), ctx=this.context
    if(!side||!ctx||!this.hiss)return
    const t=ctx.currentTime, spray=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), gain=ctx.createGain()
    spray.buffer=this.hiss
    tone.type='bandpass'
    tone.Q.value=.6
    tone.frequency.setValueAtTime(out?1500:2100,t)
    tone.frequency.exponentialRampToValueAtTime(out?900:320,t+.5)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.34*force,t+.014)
    gain.gain.exponentialRampToValueAtTime(.0001,t+(out?.34:.72))
    spray.connect(tone).connect(gain).connect(side)
    spray.start(t,Math.random()*5,.8)
    if(!out)this.tone(150,52,.12*force,.42,.01,.012,side)
    for(let i=0;i<4;i++) {
      const base=310+Math.random()*520
      this.tone(base,base*1.7,.03*force,.1,.12+Math.random()*.4,.008,side)
    }
  }
  /** A keepsake answers the ping, high and clear above everything else. */
  glint(pan:number,level:number) {
    const side=this.beside(pan)
    if(!side)return
    for(const [i,note] of [38,45,50].entries())this.tone(hz(note),hz(note)*1.001,.05*level,.9-.16*i,i*.075,.003,side)
  }
  /** Works in the paused menu too, where the reef itself is silent. */
  handle(id:KeepsakeId) {
    const ctx=this.context
    if(!this.enabled||!ctx)return
    let bus:GainNode|undefined
    if(this.paused) {
      this.stopPlayback()
      bus=this.playback=ctx.createGain()
      bus.gain.value=.42
      bus.connect(ctx.destination)
    }
    for(const [note,wait,length,volume,overtone] of strikes[id]) {
      this.tone(hz(note),hz(note)*.999,volume,length,wait,.004,bus)
      if(overtone)this.tone(hz(note)*overtone,hz(note)*overtone,volume*.3,length*.45,wait,.003,bus)
    }
  }
  contact(speed:number) {
    const force=clamp(speed/10)
    this.tone(88,32,.16*force,.57)
    this.tone(225,136,.054*force,.21,.03)
  }
  private phraseAt(site:typeof songSites[number],delay:number,output?:AudioNode) {
    // Bell-like transients above a sustained root. Every discovery contributes
    // three notes to the same eight-bar melody in A.
    const fundamental=hz(site.phrase[0])*.5
    this.tone(fundamental,fundamental*.997,.087,3.8,delay,.21,output)
    site.phrase.forEach((note,i)=>{
      const f=hz(note), t=delay+[0,.312,.589][i]
      this.tone(f,f*1.001,.125,2.38,t,.043,output)
      this.tone(f*2.013,f*2.001,.022,.92,t,.012,output)
      this.tone(f*3.012,f*3.003,.009,.61,t,.01,output)
    })
  }
  found(id:string|null,final:boolean,answer:boolean) {
    if(final) {
      songSites.forEach((site,i)=>this.phraseAt(site,i*PHRASE_TIME))
      this.tone(88,131,.152,9.2,0,1.3)
      this.tone(426,176,.121,4.91,7.63,1.12)
    } else if(id) {
      const site=songSites.find(s=>s.id===id)
      if(site)this.phraseAt(site,0)
    } else if(answer) {
      this.tone(178,369,.18,4,0,.54)
      this.tone(356,738,.068,3.87,0,.61)
      for(const i of [0,4,7,12,16,19]) this.tone(hz(i),hz(i)*1.002,.097,3.9,.45+i*.085,.113)
    } else {
      this.tone(587,587.33,.102,2.1,0,.074)
      this.tone(880,881,.093,1.7,.164,.058)
    }
  }
  stopPlayback() {
    if(!this.playback||!this.context) return
    this.playback.gain.setTargetAtTime(0,this.context.currentTime,.029)
    this.playback=undefined
  }
  playLog(found:Set<string>) {
    if(!this.enabled || !found.size)return false
    this.stopPlayback()
    this.start()
    const ctx=this.context
    if(!ctx)return false
    if(ctx.state==='suspended') void ctx.resume()
    // Preview the collected song while the rest of the simulation is paused.
    const bus=this.playback=ctx.createGain()
    bus.gain.value=.38
    bus.connect(ctx.destination)
    let delay=0
    for(const site of songSites) if(found.has(site.id)) {
      this.phraseAt(site,delay,bus)
      delay+=PHRASE_TIME
    }
    return true
  }
  update(speed:number,depth:number,descent:number,nearWhale:boolean,night:number,rush:number,call?:{pan:number,distance:number}) {
    const ctx=this.context
    if(!ctx||this.paused||!this.enabled) return
    const t=ctx.currentTime
    const v=clamp(speed/13)
    this.strain(ctx,depth,descent)
    this.rotor!.frequency.setTargetAtTime(44+v*49,t,.16)
    this.shaft!.gain.setTargetAtTime(.018+.067*v,t,.15)
    this.flow!.gain.setTargetAtTime(.31+.21*v+.16*rush,t,.18)
    this.filter!.frequency.setTargetAtTime(231+v*324+rush*560+Math.sin(t*.32)*35,t,.13)
    if(call && t>this.nextCall) {
      const pan=ctx.createStereoPanner()
      pan.pan.value=clamp(call.pan,-1,1)
      pan.connect(this.mix!)
      const volume=.068+.087*clamp(1-call.distance/125)
      this.tone(175,294,volume,2.3,0,.62,pan)
      this.tone(350,588,volume*.31,2.45,0,.58,pan)
      this.tone(302,139,volume*.85,3.4,1.77,.68,pan)
      this.nextCall=t+7.86
    }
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
      if(night>.01) {
        // A glassy descending phrase hangs above the low current at night.
        for(const [i,harmonic] of [6,4,3].entries()) {
          const note=root*harmonic
          this.tone(note,note*.998,.029*night,5.4-i*.64,.21+i*1.08,.32)
        }
      }
      if(nearWhale) {
        this.tone(212,124,.12,4.6,.41,1.6)
        this.tone(424,248,.047,4.6,.41,1.6)
      }
      this.nextNote=t+6.32
    }
  }
}
