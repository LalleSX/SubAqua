import { neutral, type HelmInput, type Pilot } from './world/navigation.ts'
import type { Kestrel } from './render/kestrel.ts'
import { clamp } from './world/math.ts'

export type Action = 'map'|'log'|'pause'|'sonar'|'lights'|'view'|'sound'|'hud'|'snapshot'|'level'|'help'
const actions:Record<string,Action> = {
  KeyM:'map',KeyL:'lights',KeyF:'sonar',KeyC:'view',KeyJ:'log',KeyB:'log',KeyH:'hud',
  KeyP:'snapshot',KeyR:'level',KeyV:'sound',Escape:'pause',Slash:'help',KeyX:'sonar'
}
const activeKeys = new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Space','ShiftLeft','ShiftRight','KeyI','KeyK','KeyZ'])

export class Controls {
  keys = new Set<string>()
  private steering = new Map<number, {x:number,y:number,orbit:boolean}>()
  private holds = new Map<number,string>()
  private pad: number|null=null
  private joystick = neutral()
  private hat = document.querySelector<HTMLElement>('#knob')!
  private enabled:()=>boolean
  private action:(command:Action)=>void
  private engage:()=>void
  private unlockAudio:()=>void

  constructor(canvas:HTMLCanvasElement,pilot:Pilot,sub:Kestrel,callbacks:{
    enabled:()=>boolean, action:(command:Action)=>void, engage:()=>void, unlockAudio:()=>void
  }) {
    this.enabled=callbacks.enabled
    this.action=callbacks.action
    this.engage=callbacks.engage
    this.unlockAudio=callbacks.unlockAudio

    window.addEventListener('keydown', e=>{
      if(e.altKey||e.metaKey||e.ctrlKey) return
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
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('pointerdown', e=>{
      if(!this.enabled()) return
      this.unlockAudio()
      canvas.setPointerCapture(e.pointerId)
      this.steering.set(e.pointerId,{x:e.clientX,y:e.clientY,orbit:e.button===2})
      canvas.classList.add('steering')
    })
    canvas.addEventListener('pointermove', e=>{
      const drag=this.steering.get(e.pointerId)
      if(!drag||!this.enabled()) return
      const k=e.pointerType==='touch'?.0061:.00425
      const dx=(e.clientX-drag.x)*k, dy=(e.clientY-drag.y)*k
      if(dx===0&&dy===0) return
      if(drag.orbit) {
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
    canvas.addEventListener('lostpointercapture', e=>{
      const drag=this.steering.get(e.pointerId)
      if(drag?.orbit) sub.orbit=sub.elevation=0
      this.steering.delete(e.pointerId)
      if(!this.steering.size) canvas.classList.remove('steering')
    })
    canvas.addEventListener('wheel',e=>{
      if(!this.enabled() || e.ctrlKey || e.metaKey || sub.firstPerson) return
      e.preventDefault()
      sub.zoom=clamp(sub.zoom+Math.sign(e.deltaY)*.077,.69,1.65)
    },{passive:false})

    const stick=document.querySelector<HTMLElement>('#stick')!
    const dragStick=(e: PointerEvent)=>{
      if(e.pointerId!==this.pad) return
      const rect=stick.getBoundingClientRect()
      const x=(e.clientX-rect.x-rect.width*.5)/(rect.width*.34)
      const y=(e.clientY-rect.y-rect.height*.5)/(rect.height*.34)
      const d=Math.max(1,Math.hypot(x,y))
      this.joystick.steer=Math.abs(x)>.115?x/d:0
      this.joystick.thrust=Math.abs(y)>.115?-y/d:0
      this.hat.style.transform='translate('+x/d*rect.width*.34+'px,'+y/d*rect.height*.34+'px)'
    }
    stick.addEventListener('pointerdown',e=>{
      if(this.pad!==null) return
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
        this.unlockAudio()
        this.engage()
        b.setPointerCapture(e.pointerId)
        this.holds.set(e.pointerId,b.dataset.hold!)
      })
      b.addEventListener('lostpointercapture',e=>this.holds.delete(e.pointerId))
    }
    for(const button of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      button.addEventListener('click',()=>{ this.unlockAudio(); this.action(button.dataset.action as Action) })
    }
  }

  private resetStick(){
    this.pad=null
    this.hat.style.transform=''
    this.joystick=neutral()
  }
  release(){
    this.keys.clear()
    this.holds.clear()
    this.steering.clear()
    this.resetStick()
  }
  read():HelmInput {
    const held = (...codes:string[])=>Number(codes.some(key=>this.keys.has(key)||[...this.holds.values()].includes(key)))
    return {
      thrust:clamp(held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+this.joystick.thrust,-1,1),
      steer:clamp(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+this.joystick.steer,-1,1),
      heave:held('KeyE','Space')-held('KeyQ','KeyZ'),
      tilt:held('KeyI')-held('KeyK'),
      boost:!!held('ShiftLeft','ShiftRight')
    }
  }
}
