import { neutral, type HelmInput, type Pilot } from './world/navigation.ts'
import type { Kestrel } from './render/kestrel.ts'
import { clamp } from './world/math.ts'
import { GamepadHelm } from './gamepad.ts'

export type Action = 'map'|'log'|'pause'|'sonar'|'lights'|'night'|'view'|'sound'|'hud'|'snapshot'|'level'|'help'|'align'
const actions:Record<string,Action> = {
  KeyM:'map',KeyL:'lights',KeyF:'sonar',KeyC:'view',KeyJ:'log',KeyB:'log',KeyH:'hud',
  KeyP:'snapshot',KeyR:'level',KeyV:'sound',Escape:'pause',Slash:'help',KeyX:'sonar',KeyN:'night',KeyG:'align'
}
const activeKeys = new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Space','ShiftLeft','ShiftRight','KeyI','KeyK','KeyZ'])

export class Controls {
  keys = new Set<string>()
  private padHelm=new GamepadHelm()
  private steering = new Map<number, {x:number,y:number,orbit:boolean,surface:HTMLElement}>()
  private holds = new Map<number,string>()
  private pad: number|null=null
  private joystick = neutral()
  private hat = document.querySelector<HTMLElement>('#knob')!
  private enabled:()=>boolean
  private action:(command:Action)=>void
  private engage:()=>void
  private unlockAudio:()=>void
  private releaseCamera:()=>void

  constructor(canvas:HTMLCanvasElement,pilot:Pilot,sub:Kestrel,callbacks:{
    enabled:()=>boolean, action:(command:Action)=>void, engage:()=>void, unlockAudio:()=>void, redraw:()=>void
  }) {
    this.enabled=callbacks.enabled
    this.action=callbacks.action
    this.engage=callbacks.engage
    this.unlockAudio=callbacks.unlockAudio
    this.releaseCamera=()=>{
      pilot.face()
      for(const [id,{surface}] of this.steering) if(surface.hasPointerCapture(id))surface.releasePointerCapture(id)
      canvas.classList.remove('steering')
      sub.orbit=sub.elevation=0
      callbacks.redraw()
    }

    window.addEventListener('pointerdown',()=>this.padHelm.localInput(),true)
    window.addEventListener('keydown', e=>{
      if(e.altKey||e.metaKey||e.ctrlKey) return
      this.padHelm.localInput()
      if(!this.enabled()) {
        if(!e.repeat && ['KeyJ','KeyB','KeyM','Slash'].includes(e.code)) this.action(actions[e.code])
        return
      }
      if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      const intent=actions[e.code]
      if(intent || activeKeys.has(e.code)){
        e.preventDefault()
        if(e.repeat) return
        this.unlockAudio()
        if(intent) this.action(intent)
        else { this.keys.add(e.code); this.engage() }
      }
    })
    window.addEventListener('keyup', e=>this.keys.delete(e.code))
    window.addEventListener('blur',()=>this.release())
    // A tap on the waypoint faces it. A drag or wheel gesture starting on
    // the same pixels still steers, orbits or zooms just like open water.
    const waypoint=document.querySelector<HTMLButtonElement>('#waypoint button')!
    let dragged=false
    for(const surface of [canvas,waypoint] as HTMLElement[]) {
      surface.addEventListener('contextmenu',e=>e.preventDefault())
      surface.addEventListener('pointerdown', e=>{
        if(!this.enabled() || e.button!==0 && e.button!==2) return
        this.unlockAudio()
        sub.watch()
        if(surface===waypoint) dragged=false
        surface.setPointerCapture(e.pointerId)
        this.steering.set(e.pointerId,{x:e.clientX,y:e.clientY,orbit:e.button===2,surface})
        canvas.classList.add('steering')
      })
      surface.addEventListener('pointermove', e=>{
        const drag=this.steering.get(e.pointerId)
        if(!drag||!this.enabled()) return
        if(surface===waypoint&&!dragged) {
          if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
          dragged=true
        }
        const k=e.pointerType==='touch'?.0061:.00425
        const dx=(e.clientX-drag.x)*k, dy=(e.clientY-drag.y)*k
        if(dx===0&&dy===0) return
        if(drag.orbit) {
          callbacks.redraw()
          sub.orbit-=dx
          sub.elevation=clamp(sub.elevation+dy,-1.13,1.3)
        } else {
          this.engage()
          sub.orbit=sub.elevation=0
          pilot.aim(dx,-dy)
        }
        drag.x=e.clientX
        drag.y=e.clientY
      })
      surface.addEventListener('lostpointercapture', e=>{
        const drag=this.steering.get(e.pointerId)
        if(drag?.orbit) {sub.orbit=sub.elevation=0;callbacks.redraw()}
        this.steering.delete(e.pointerId)
        if(!this.steering.size) canvas.classList.remove('steering')
      })
      surface.addEventListener('wheel',e=>{
        if(!this.enabled() || e.ctrlKey || e.metaKey || sub.firstPerson) return
        e.preventDefault()
        callbacks.redraw()
        sub.zoom=clamp(sub.zoom+Math.sign(e.deltaY)*.077,.69,1.65)
      },{passive:false})
    }

    const stick=document.querySelector<HTMLElement>('#stick')!
    const dragStick=(e: PointerEvent)=>{
      if(e.pointerId!==this.pad) return
      const rect=stick.getBoundingClientRect()
      const x=(e.clientX-rect.x-rect.width*.5)/(rect.width*.34)
      const y=(e.clientY-rect.y-rect.height*.5)/(rect.height*.34)
      const d=Math.max(1,Math.hypot(x,y))
      this.joystick.steer=Math.abs(x)>.115?x/d:0
      this.joystick.thrust=Math.abs(y)>.115?-y/d:0
      this.joystick.boost=d>1.46
      this.hat.classList.toggle('boost',this.joystick.boost)
      this.hat.style.transform='translate('+x/d*rect.width*.34+'px,'+y/d*rect.height*.34+'px)'
    }
    stick.addEventListener('pointerdown',e=>{
      if(this.pad!==null || !this.enabled()) return
      this.unlockAudio()
      this.engage()
      this.pad=e.pointerId
      stick.setPointerCapture(e.pointerId)
      dragStick(e)
    })
    stick.addEventListener('pointermove',dragStick)
    stick.addEventListener('lostpointercapture',()=>this.resetStick())
    for(const b of document.querySelectorAll<HTMLButtonElement>('[data-hold]')) {
      b.addEventListener('pointerdown',e=>{
        if(!this.enabled()) return
        this.unlockAudio()
        this.engage()
        b.setPointerCapture(e.pointerId)
        this.holds.set(e.pointerId,b.dataset.hold!)
      })
      b.addEventListener('lostpointercapture',e=>this.holds.delete(e.pointerId))
    }
    for(const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      button.addEventListener('click',e=>{
        if(!this.enabled() || (button===waypoint && e.detail>0 && dragged)) return
        this.unlockAudio()
        this.action(button.dataset.action as Action)
      })
    }
  }

  private resetStick(){
    this.pad=null
    this.hat.classList.remove('boost')
    this.hat.style.transform=''
    this.joystick=neutral()
  }
  release(){
    this.padHelm.release()
    this.keys.clear()
    this.holds.clear()
    this.releaseCamera()
    this.steering.clear()
    this.resetStick()
  }
  poll(now:number) {
    this.padHelm.poll(now,this.action,this.engage,this.unlockAudio)
  }
  read():HelmInput {
    const buttons=[...this.holds.values()]
    const pad=this.padHelm.input
    const held=(...codes:string[])=>Number(codes.some(key=>this.keys.has(key)||buttons.includes(key)))
    return {
      thrust:clamp(held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+this.joystick.thrust+pad.thrust,-1,1),
      steer:clamp(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+this.joystick.steer+pad.steer,-1,1),
      heave:clamp(held('KeyE','Space')-held('KeyQ','KeyZ')+pad.heave,-1,1),
      tilt:clamp(held('KeyI')-held('KeyK')+pad.tilt,-1,1),
      boost:this.joystick.boost||pad.boost||!!held('ShiftLeft','ShiftRight')
    }
  }
}
