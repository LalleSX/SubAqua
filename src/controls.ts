import { neutral, type HelmInput, type Pilot } from './world/navigation.ts'
import type { Kestrel } from './render/kestrel.ts'
import { clamp } from './world/math.ts'
import { GamepadHelm } from './gamepad.ts'
import { desktop } from './desktop.ts'

export type Action = 'map'|'log'|'pause'|'sonar'|'lights'|'night'|'view'|'sound'|'hud'|'snapshot'|'level'|'help'|'align'|'lens'|'album'|'ping'|'research'|'tides'|'streams'|'keepsakes'
const actions:Record<string,Action> = {
  KeyM:'map',KeyY:'tides',KeyO:'streams',KeyU:'keepsakes',KeyL:'lights',KeyF:'sonar',KeyC:'view',KeyJ:'log',KeyB:'log',KeyH:'hud',
  KeyP:'snapshot',KeyR:'level',KeyV:'sound',Escape:'pause',Slash:'help',KeyX:'ping',KeyN:'night',KeyG:'align',KeyT:'lens'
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
  private canvas:HTMLCanvasElement
  private mouse=matchMedia('(pointer:fine)')
  private windowed=matchMedia('(display-mode:fullscreen)')
  private unlocked=-Infinity
  private grabs:number[]=[]
  private delayedGrab=0
  private locking=false
  private rawMouse=true
  private lockState:'free'|'held'|'releasing'='free'

  constructor(canvas:HTMLCanvasElement,pilot:Pilot,sub:Kestrel,callbacks:{
    enabled:()=>boolean, action:(command:Action)=>void, engage:()=>void, unlockAudio:()=>void, redraw:()=>void
  }) {
    this.canvas=canvas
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
      // The Esc press that released the pointer already paused the dive, and
      // must not close the menu it opened.
      if(e.code==='Escape'&&performance.now()-this.unlocked<300) { e.preventDefault();return }
      if(!this.enabled()) {
        if(!e.repeat && ['KeyJ','KeyB','KeyM','KeyY','KeyO','KeyU','Slash'].includes(e.code)) this.action(actions[e.code])
        return
      }
      if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      const intent=actions[e.code]
      if(intent || activeKeys.has(e.code)){
        e.preventDefault()
        if(e.repeat) return
        this.unlockAudio()
        if(intent) this.action(intent)
        else { this.keys.add(e.code); this.engage(); this.grab() }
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
        sub.takeHelm(pilot)
        if(surface===waypoint) dragged=false
        // Capture is forbidden as soon as lock is requested, even before
        // document.pointerLockElement reflects the change.
        if(!this.locked&&!this.locking) {
          surface.setPointerCapture(e.pointerId)
          if(e.pointerType==='mouse') this.grab()
        }
        this.steering.set(e.pointerId,{x:e.clientX,y:e.clientY,orbit:e.button===2,surface})
        canvas.classList.add('steering')
      })
      surface.addEventListener('pointermove', e=>{
        const drag=this.steering.get(e.pointerId), locked=this.locked
        if(!drag&&!locked||!this.enabled()) return
        if(drag&&!locked&&surface===waypoint&&!dragged) {
          if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
          dragged=true
        }
        // With the pointer grabbed the mouse is the helm: it steers without
        // a held button, and only relative movement is reported.
        const k=locked?.0024:e.pointerType==='touch'?.0061:.00425
        const dx=(drag&&!locked?e.clientX-drag.x:e.movementX)*k, dy=(drag&&!locked?e.clientY-drag.y:e.movementY)*k
        if(dx===0&&dy===0) return
        if(drag?.orbit) {
          callbacks.redraw()
          sub.orbit-=dx
          sub.elevation=clamp(sub.elevation+dy,-1.13,1.3)
        } else {
          this.engage()
          sub.orbit=sub.elevation=0
          pilot.aim(dx,-dy)
        }
        if(drag) {drag.x=e.clientX;drag.y=e.clientY}
      })
      surface.addEventListener('pointerup', e=>{
        // Captured drags end through lostpointercapture instead.
        if(surface.hasPointerCapture(e.pointerId)) return
        const drag=this.steering.get(e.pointerId)
        if(!drag||drag.surface!==surface) return
        if(drag.orbit) {sub.orbit=sub.elevation=0;callbacks.redraw()}
        this.steering.delete(e.pointerId)
        if(!this.steering.size) canvas.classList.remove('steering')
      })
      surface.addEventListener('lostpointercapture', e=>{
        const drag=this.steering.get(e.pointerId)
        if(drag?.orbit) {sub.orbit=sub.elevation=0;callbacks.redraw()}
        this.steering.delete(e.pointerId)
        if(!this.steering.size) canvas.classList.remove('steering')
      })
      surface.addEventListener('wheel',e=>{
        if(!this.enabled() || e.ctrlKey || e.metaKey || sub.firstPerson || sub.lens) return
        e.preventDefault()
        callbacks.redraw()
        sub.zoom=clamp(sub.zoom+Math.sign(e.deltaY)*.077,.69,1.65)
      },{passive:false})
    }

    // Fullscreen play grabs the pointer so the dive is not played through a
    // browser cursor. Menus hand it back, and losing the grab any other way
    // (Esc, switching windows, leaving fullscreen) pauses the dive.
    document.addEventListener('pointerlockchange',()=>{
      const locked=this.locked
      canvas.classList.toggle('grabbed',locked)
      if(locked) {
        this.lockState='held'
        // A menu may have opened while the request was in flight.
        if(!this.enabled()) this.grab(false)
        return
      }
      // Grant and release events can both arrive after a menu has closed.
      // They report the current state, so handle the transition only once.
      const previous=this.lockState
      if(previous==='free') return
      this.lockState='free'
      if(this.steering.size) this.releaseCamera()
      this.steering.clear()
      if(previous==='releasing') {
        // The menu might already have closed again.
        this.grab()
      } else if(this.enabled()) {
        this.unlocked=performance.now()
        this.action('pause')
      }
    })
    const keyboard=(navigator as Navigator&{keyboard?:{lock?:(keys:string[])=>Promise<void>,unlock?:()=>void}}).keyboard
    document.addEventListener('fullscreenchange',()=>{
      // Where supported, Esc then pauses rather than dropping out of
      // fullscreen. Holding Esc still leaves it.
      if(document.fullscreenElement) void keyboard?.lock?.(['Escape'])?.catch(()=>{})
      else keyboard?.unlock?.()
      this.grab()
    })
    this.windowed.addEventListener('change',()=>this.grab())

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
  private get locked() { return document.pointerLockElement===this.canvas }
  // Hold the pointer while diving in fullscreen or the desktop app, and free
  // it otherwise.
  grab(diving=true) {
    const fullscreen=!!desktop||!!document.fullscreenElement||this.windowed.matches
    const want=diving&&fullscreen&&this.mouse.matches&&this.enabled()&&!document.hidden&&document.hasFocus()
    if(!want && this.delayedGrab) {
      clearTimeout(this.delayedGrab)
      this.delayedGrab=0
    }
    if(want===this.locked || this.lockState==='releasing') return
    if(!want) {
      this.lockState=diving?'held':'releasing'
      document.exitPointerLock()
    } else if(!this.locking && !this.delayedGrab && 'requestPointerLock' in this.canvas) {
      // Chromium rejects bursts of lock requests. Only defer a grab during
      // rapid menu cycling, leaving drag steering available until then.
      const now=performance.now()
      this.grabs=this.grabs.filter(t=>now-t<4500)
      if(this.grabs.length<9) {
        this.grabs.push(now)
        void this.requestLock()
      } else {
        this.delayedGrab=window.setTimeout(()=>{this.delayedGrab=0;this.grab()},this.grabs[0]+4500-now)
      }
    }
  }
  private async requestLock() {
    this.locking=true
    try {
      await this.canvas.requestPointerLock(this.rawMouse?{unadjustedMovement:true}:undefined)
      if(this.locked) this.lockState='held'
      return
    } catch(e) {
      if(!(e instanceof DOMException)) throw e
      // Other refusals need a new user gesture. Avoid spending two requests
      // on every menu close where raw mouse input is unsupported.
      if(!this.rawMouse||e.name!=='NotSupportedError') return
      this.rawMouse=false
    } finally { this.locking=false }
    this.grab()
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
