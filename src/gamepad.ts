import type { Action } from './controls.ts'
import { clamp } from './world/math.ts'
import { neutral } from './world/navigation.ts'

// Standard Gamepad mapping. The two analog triggers are independent of
// forward thrust, so a pilot can hover while making small depth corrections.
const actions: [number,Action][]=[
  [9,'pause'],[8,'help'],[14,'map'],[15,'log'],[0,'sonar'],[1,'level'],
  [2,'lights'],[3,'view'],[4,'align'],[12,'hud'],[13,'night'],[11,'lens'],[10,'ping']
]
const axis=(n=0)=>Math.sign(n)*clamp((Math.abs(n)-.16)/.84)
const down=(mask:number,index:number)=>!!(mask & (1<<index))
type Item=HTMLButtonElement|HTMLSelectElement

export class GamepadHelm {
  input=neutral()
  private current=-1
  private previous=0
  private releaseFirst=false
  private disabled=false
  private used=false
  private dialog=document.querySelector<HTMLDialogElement>('#panel')!
  private page=''
  private repeat=0
  private direction=0

  private use(on:boolean) {
    if(this.used===on)return
    this.used=on
    document.documentElement.classList.toggle('controller',on)
  }
  release() {
    this.input=neutral()
    this.releaseFirst=this.current!==-1
    this.direction=this.previous=0
  }
  localInput() {
    if(this.used) {this.use(false);this.release()}
  }

  poll(now:number, action:(command:Action)=>void, engage:()=>void, unlock:()=>void) {
    if(this.disabled||!navigator.getGamepads)return
    if(!document.hasFocus()) {
      if(this.current!==-1)this.release()
      return
    }
    let pads:(Gamepad|null)[]
    // Sandboxed embeds can deny controller access. Other inputs still work.
    try {pads=navigator.getGamepads()} catch {this.disabled=true;this.localInput();return}
    const pad=pads[this.current]??pads.find(p=>p?.connected&&p.mapping==='standard')
    if(!pad?.connected||pad.mapping!=='standard'){
      if(this.current!==-1){this.current=-1;this.use(false);this.release()}
      return
    }
    if(this.current!==pad.index) {
      this.previous=0
      this.current=pad.index
    }
    let pressed=0
    for(let i=0;i<16;i++)if(pad.buttons[i]?.pressed)pressed|=1<<i
    const fresh=pressed&~this.previous
    this.previous=pressed
    const [x,y,pan,pitch]=[0,1,2,3].map(i=>axis(pad.axes[i]))
    const depth=axis((pad.buttons[7]?.value??0)-(pad.buttons[6]?.value??0))
    const moving=!!(x||y||pan||pitch||depth)
    if(this.releaseFirst) {
      this.releaseFirst=!!pressed||moving
      return
    }
    if((moving||fresh)&&!this.used) {
      this.use(true)
      unlock()
    }
    if(!this.used)return
    if(this.dialog.open) {
      this.menu(now,pressed,fresh,x,y)
      return
    }
    this.page=''
    this.input={thrust:-y,steer:clamp(x+.78*pan,-1,1),heave:depth,tilt:-pitch,boost:down(pressed,5)}
    if(moving)engage()
    const command=actions.find(([i])=>down(fresh,i))
    if(command)action(command[1])
  }

  private menu(now:number,pressed:number,fresh:number,x:number,y:number) {
    const panel=this.dialog
    if(down(fresh,9)||down(fresh,1)) {panel.close();this.release();return}
    const page=panel.dataset.page!
    const changed=this.page!==page
    this.page=page
    const dx=down(pressed,14)?-1:down(pressed,15)?1:Math.abs(x)>.54?Math.sign(x):0
    const dy=down(pressed,12)?-1:down(pressed,13)?1:Math.abs(y)>.54?Math.sign(y):0
    const direction=dx+3*dy
    const move=!!direction&&(this.direction!==direction||now>=this.repeat)
    if(move)this.repeat=now+(this.direction===direction?145:400)
    this.direction=direction
    if(!changed&&!fresh&&!move)return
    const items=[...panel.querySelectorAll<Item>('#content :is(button,select):enabled')].filter(el=>el.getClientRects().length)
    if(!items.length)return
    let current=document.activeElement as Item
    if(changed||!items.includes(current)){
      current=items.find(b=>b.matches('.pin[aria-pressed=true],.tile[aria-pressed=true],.rooms [aria-pressed=true],.studies [aria-pressed=true],.phases [aria-pressed=true],.courses [aria-pressed=true]'))??items[0]
      current.focus()
    }
    if(down(fresh,0)) {
      if(current instanceof HTMLSelectElement) {
        current.selectedIndex=(current.selectedIndex+1)%current.options.length
        current.dispatchEvent(new Event('change',{bubbles:true}))
      } else current.click()
      if(!panel.open)this.release()
      return
    }
    // Bumpers traverse the full tab order, including controls below a fold.
    if(down(fresh,4)||down(fresh,5)){
      const step=down(fresh,5)?1:-1
      items[(items.indexOf(current)+items.length+step)%items.length].focus()
    } else if(move) {
      const origin=current.getBoundingClientRect()
      let next:Item|undefined,best=Infinity
      for(const item of items) {
        const box=item.getBoundingClientRect()
        const u=(box.left+box.right-origin.left-origin.right)/2
        const v=(box.top+box.bottom-origin.top-origin.bottom)/2
        const along=u*dx+v*dy,across=Math.abs(u*dy-v*dx)
        const score=along+across*1.35+Math.max(0,across-along)*2.5
        if(along>5&&score<best){best=score;next=item}
      }
      next?.focus()
    }
  }
}
