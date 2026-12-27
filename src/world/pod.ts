import { CatmullRomCurve3, Vector3 } from 'three'
import { inChart, PING_RANGE, PING_SPEED, seabed } from './chart.ts'
import { clamp, damp, ease, mix, random, smooth, TAU, wrapAngle } from './math.ts'
import type { Bathymetry, Pilot } from './navigation.ts'
import type { Keepsake, Keepsakes } from './keepsakes.ts'

// Cruising past is not enough to catch their eye. A boost or fast water is.
export const JOIN_SPEED=8.6
export const JOIN_RANGE=58
/** They need to breathe, so they turn back above the rift. */
export const POD_FLOOR=-62
export const NAME_DISTANCE=500
const CEILING=-.85
const GRAVITY=9.8
const STEP=2
/** Close enough to a find to circle it instead of leading on. */
const REVEAL=17

export type PodEvent='meet'|'join'|'answer'|'named'|'lead'|'beckon'
export type Splash={position:Vector3,force:number,out:boolean}
type Mood='roam'|'come'|'ride'|'play'|'lead'
type Act='swim'|'gather'|'sink'|'launch'|'air'|'plunge'
type Slot=[right:number,up:number,ahead:number]

// Beside and ahead of the bow, clear of the marker and the next bubble ring.
const slots:Slot[]=[[3.7,.4,1.7],[-3.8,.9,1],[5.3,1.9,4.4],[-5.6,1.4,3.9],[5.7,-.2,.1]]
const rounds:[number,number,number][]=[
  [-32,-5,-15],[-4,-7,-17],[25,-6,-7],[53,-5,18],[79,-6,41],[93,-5,10],[88,-7,-34],[59,-7,-60],
  [21,-5,-64],[-20,-6,-77],[-61,-7,-91],[-91,-6,-63],[-100,-6,-15],[-84,-6,20],[-53,-5,17]
]

export class Dolphin {
  position=new Vector3()
  velocity=new Vector3()
  yaw=0
  pitch=0
  roll=0
  /** The body curves into a turn and over the top of a leap. */
  bend=0
  arch=0
  stroke=0
  effort=.4
  act:Act='swim'
  /** Seconds spent in the current act. */
  clock=0
  rest=0
  crossing=0
  course=new Vector3()
  mark=new Vector3()
  lift=7
  private lean=0
  private twirl=0
  private way=1
  readonly size:number
  readonly phase:number
  slot:number
  constructor(size:number,phase:number,slot:number) {
    this.size=size
    this.phase=phase
    this.slot=slot
    this.stroke=phase*TAU
  }

  begin(act:Act) { this.act=act;this.clock=0 }
  get free() { return this.act==='swim'&&this.rest<=0 }
  spin(way:number) {
    if(this.twirl)return
    this.twirl=1
    this.way=way
  }

  /** Turn the body to follow the water, or toward a face at the window. */
  pose(dt:number,surge:number,facing?:number) {
    if(!dt)return
    const {velocity:v}=this, speed=v.length(), flat=Math.hypot(v.x,v.z), air=this.act==='air'
    const course=facing!==undefined&&speed<2.4?facing:flat>.35?Math.atan2(v.x,-v.z):this.yaw
    const turn=wrapAngle(course-this.yaw)*(1-Math.exp(-(air?10:clamp(2.6+speed*.42,2.6,8))*dt))
    this.yaw=wrapAngle(this.yaw+turn)
    const tilt=(clamp(Math.atan2(v.y,Math.max(.9,flat)),-1.3,1.3)-this.pitch)*(1-Math.exp(-(air?13:5)*dt))
    this.pitch+=tilt
    this.bend=damp(this.bend,clamp(turn/dt*.24,-.7,.7),5,dt)
    this.arch=damp(this.arch,clamp(tilt/dt*.26,-.7,.7),6,dt)
    this.lean=damp(this.lean,clamp(-turn/dt*.32,-.9,.9),4,dt)
    this.twirl=Math.max(0,this.twirl-dt/1.2)
    this.roll=this.lean+this.way*TAU*(1-ease(this.twirl))*Number(this.twirl>0)
    this.stroke+=dt*(2.4+.84*speed)
    this.effort=damp(this.effort,air?.3:clamp(.34+speed*.03+surge*.06,.34,1),4,dt)
  }
}

const want=new Vector3(), target=new Vector3(), side=new Vector3(), ahead=new Vector3(), across=new Vector3(), drift=new Vector3()

/** Follow a circuit of the shallows, over the rocks instead of through them. */
function circuit(floor:Bathymetry) {
  const guide=new CatmullRomCurve3(rounds.map(p=>new Vector3(...p)),true,'centripetal')
  const n=Math.round(guide.getLength()/STEP)
  const points=guide.getSpacedPoints(n).slice(0,n)
  for(const p of points)while(p.y< -1.9&&floor.blocked(p,1.6))p.y+=.4
  const heights=points.map(p=>p.y)
  for(const [i,p] of points.entries())for(let j=-6;j<=6;j++)
    p.y=Math.max(p.y,heights[(i+j+n)%n]-Math.abs(j)*.55)
  return points
}

export class Pod {
  members=[[1,0,0],[.95,.31,1],[1.03,.57,2],[.91,.78,3],[.64,.12,4]].map(([size,phase,slot])=>new Dolphin(size,phase,slot))
  center=new Vector3()
  mood:Mood='roam'
  met=false
  ridden=0
  splashes:Splash[]=[]
  private route?:Vector3[]
  private along=0
  private time=0
  private still=0
  private spell=0
  private away=0
  private joined=false
  private reply=0
  private shuffle=6
  private encore=0
  private turnabout=1
  private quarry?:Keepsake
  private closest=Infinity
  private patience=0
  private hail=0
  private rng=random(5021)

  get named() { return this.ridden>=NAME_DISTANCE }
  /** Close enough to keep company with the boat. */
  get beside() { return this.joined }

  private point(offset:number) {
    const route=this.route!, u=((this.along+offset)/STEP%route.length+route.length)%route.length
    const i=Math.floor(u)
    return target.lerpVectors(route[i],route[(i+1)%route.length],u-i)
  }

  private place(along:number) {
    this.along=along
    for(const d of this.members) {
      const p=this.point(-2.6*d.slot)
      d.position.copy(p).add(side.set(Math.sin(d.phase*9)*2.4,-.6*d.phase,Math.cos(d.phase*9)*2.4))
      d.velocity.copy(this.point(1-2.6*d.slot)).sub(this.point(-1-2.6*d.slot)).setLength(5)
      d.yaw=Math.atan2(d.velocity.x,-d.velocity.z)
      d.pitch=0
      d.begin('swim')
      d.rest=2+this.rng()*4
    }
    this.gather()
  }

  /** Come around a distant corner of the circuit, heading for the pilot. */
  private arrive(p:Vector3,near:number,far:number) {
    const route=this.route!, n=route.length
    let best=Infinity, start=-1
    for(let i=0;i<n;i+=3) {
      const d=route[i].distanceTo(p)
      if(d<near||d>far)continue
      let pass=Infinity
      for(let j=0;j<70;j+=5)pass=Math.min(pass,route[(i+j)%n].distanceTo(p))
      if(pass<best) {best=pass;start=i}
    }
    if(start>=0)this.place(start*STEP)
    return start>=0
  }

  private gather() {
    this.center.set(0,0,0)
    for(const d of this.members)this.center.addScaledVector(d.position,1/this.members.length)
  }

  /** A ping carries to the edge of the sonar. Once they know the boat, they
   * come from anywhere in the shallows. */
  call(p:Vector3) {
    if(!this.route||p.y<POD_FLOOR)return false
    let range=this.center.distanceTo(p)
    if(range>PING_RANGE) {
      if(!this.named||!this.arrive(p,58,96))return false
      range=this.center.distanceTo(p)
    }
    this.reply=.45+range/PING_SPEED
    if(this.mood==='roam')this.change('come')
    this.spell=0
    return true
  }

  /** Roll over, one after another. */
  cheer() {
    if(this.joined)for(const d of this.members)if(d.act==='swim')d.spin(d.slot%2?1:-1)
  }

  private change(mood:Mood) {
    this.mood=mood
    this.spell=this.still=0
    if(mood!=='roam')return
    // Rejoin the circuit at the nearest bend.
    const route=this.route!
    let best=Infinity
    for(const [i,p] of route.entries()) {
      const d=p.distanceToSquared(this.center)
      if(d<best) {best=d;this.along=i*STEP}
    }
  }

  /** They have seen everything that ever sank here, and like to show it off. */
  private show(p:Vector3,lost?:Keepsakes) {
    const quarry=lost?.nearest(p,Infinity,POD_FLOOR)
    if(!quarry)return false
    this.quarry=quarry
    this.change('lead')
    this.closest=Infinity
    this.patience=0
    this.hail=5
    return true
  }

  step(dt:number,pilot:Pilot,floor:Bathymetry,eye:Vector3,open=true,view=pilot.heading,lost?:Keepsakes):PodEvent[] {
    const events:PodEvent[]=[], p=pilot.position
    this.splashes.length=0
    if(!this.route) {
      this.route=circuit(floor)
      this.place(this.route.length*STEP-34)
    }
    if(!dt)return events
    this.time+=dt
    const range=this.center.distanceTo(p), speed=pilot.speed, welcome=open&&p.y>POD_FLOOR
    const nearest=Math.min(...this.members.map(d=>d.position.distanceTo(p)))
    this.spell+=dt
    this.still=speed<4?this.still+dt:0
    this.away=range>70?this.away+dt:0
    if(this.reply>0&&(this.reply-=dt)<=0)events.push('answer')

    if(this.mood==='roam') {
      if(welcome&&range<JOIN_RANGE&&speed>JOIN_SPEED)this.change('ride')
      else if(welcome&&range>114&&this.away>45)this.arrive(p,98,120)
    } else if(!welcome||range>84&&this.mood!=='come'||this.mood==='come'&&this.spell>24)this.change('roam')
    else if(this.mood==='lead') {
      const gap=this.quarry!.position.distanceTo(p)
      // With the camera out they come back to pose instead.
      if(!lost)this.change('play')
      else if(!lost.adrift.includes(this.quarry!)) {
        this.change('play')
        this.cheer()
      } else if(gap<this.closest-2||gap<8) {
        this.closest=gap
        this.patience=0
      } else if((this.patience+=dt)>22)this.change('roam')
      else if((this.hail-=dt)<0) {
        this.hail=6
        events.push('beckon')
      }
    } else if(this.mood==='ride') {
      if(this.still>1.4)this.change('play')
    } else if(speed>6.4&&(this.mood==='play'||range<16))this.change('ride')
    else if(this.mood==='come'&&range<11)this.change('play')
    else if(this.mood==='play'&&this.spell>9&&!pilot.peek&&this.show(p,lost))events.push('lead')
    else if(this.mood==='play'&&this.spell>30&&!pilot.peek)this.change('roam')

    if(!this.joined&&this.mood!=='roam'&&nearest<11) {
      this.joined=true
      events.push(this.met?'join':'meet')
      this.met=true
    } else if(this.mood==='roam'&&nearest>24)this.joined=false
    if(this.joined&&(this.mood==='ride'||this.mood==='lead')) {
      const named=this.named
      this.ridden+=speed*dt
      if(!named&&this.named)events.push('named')
    }

    this.along+=5.2*dt
    ahead.set(Math.sin(pilot.heading)*Math.cos(pilot.pitch),Math.sin(pilot.pitch),-Math.cos(pilot.heading)*Math.cos(pilot.pitch))
    across.set(Math.cos(pilot.heading),0,Math.sin(pilot.heading))
    this.choreograph(dt,pilot,eye,view)
    for(const [i,d] of this.members.entries()) {
      d.clock+=dt
      d.rest-=dt
      d.crossing=Math.max(0,d.crossing-dt/1.7)
      const before=d.velocity.length()
      const facing=this.move(d,i,dt,pilot,floor)
      this.clear(d,dt,p,eye,floor)
      d.pose(dt,Math.max(0,d.velocity.length()-before)/dt,facing)
    }
    this.gather()
    return events
  }

  /** Decide who leaps, who swaps sides and who comes to look in. */
  private choreograph(dt:number,pilot:Pilot,eye:Vector3,view:number) {
    const {mood,members,rng}=this, y=pilot.position.y
    if((this.shuffle-=dt)<0) {
      this.shuffle=5+rng()*5
      const a=members[Math.floor(rng()*4)], b=members[Math.floor(rng()*4)]
      if(mood==='ride'&&a!==b) {
        const slot=a.slot
        a.slot=b.slot
        b.slot=slot
        a.crossing=b.crossing=1
      }
      if(mood!=='roam'&&rng()<.45)a.spin(rng()<.5?-1:1)
    }
    if((this.encore-=dt)>0)return
    const free=members.filter(d=>d.free)
    if(!free.length)return
    const d=free[Math.floor(rng()*free.length)]
    if(mood!=='roam'&&pilot.peek>.35) {
      // Someone is watching from the surface. Cross in front of the lens.
      const s=this.turnabout=-this.turnabout, sin=Math.sin(view), cos=Math.cos(view)
      const depth=9.5+rng()*8, wide=4.6+rng()*3
      d.mark.set(eye.x+sin*depth-s*cos*wide,-3.3,eye.z-cos*depth-s*sin*wide)
      const pace=5+rng()*1.6
      d.course.set(s*cos*pace+sin*(rng()-.5)*2,0,s*sin*pace-cos*(rng()-.5)*2)
      d.begin('gather')
      this.encore=.7+rng()*.7
    } else if(mood==='roam'||y>(mood==='ride'?-13:-10)) {
      d.begin('sink')
      this.encore=mood==='ride'?1.5+rng()*2.4:mood==='roam'?3+rng()*5:5+rng()*5
      // Now and then a pair goes up together.
      const pair=free.find(o=>o!==d&&o.position.distanceTo(d.position)<7)
      if(pair&&rng()<.4) {
        pair.begin('sink')
        pair.lift=6.4
      }
    }
    d.lift=(6.3+rng()*1.5)*(d.size<.8?.82:1)
  }

  private move(d:Dolphin,index:number,dt:number,pilot:Pilot,floor:Bathymetry):number|undefined {
    const {velocity:v,position:p}=d, {mood,time}=this
    const steer=(rate:number)=>v.lerp(want,1-Math.exp(-rate*dt))
    if(d.act==='sink'||d.act==='launch') {
      if(mood==='ride')d.course.set(pilot.velocity.x,0,pilot.velocity.z)
      else if(d.clock===dt)d.course.set(v.x,0,v.z).setLength(6.4)
    }
    switch(d.act) {
      case 'gather':
        want.subVectors(d.mark,p).multiplyScalar(2.2).clampLength(3,13)
        steer(4.2)
        if(p.distanceToSquared(d.mark)<2.2**2||d.clock>3)d.begin('launch')
        break
      case 'sink':
        want.copy(d.course).setY(-5.4)
        steer(4.5)
        if(p.y< -3.2||d.clock>1.1||p.y<seabed(p.x,p.z)+2)d.begin('launch')
        break
      case 'launch':
        want.copy(d.course).setY(d.lift*1.12)
        steer(5.6)
        if(d.clock>2.2)d.begin('swim')
        else if(p.y+v.y*dt>0) {
          v.y=d.lift
          d.begin('air')
          if(index%2===0&&d.lift>7)d.spin(1)
          this.splashes.push({position:p.clone().setY(0),force:.55*d.size,out:true})
        }
        break
      case 'air':
        v.y-=GRAVITY*dt
        if(p.y+v.y*dt<0&&v.y<0) {
          this.splashes.push({position:p.clone().setY(0),force:d.size,out:false})
          d.begin('plunge')
        }
        break
      case 'plunge':
        want.set(v.x*.9,-3.6,v.z*.9)
        steer(3)
        if(d.clock>.6) {
          d.begin('swim')
          d.rest=2.5+this.rng()*4
        }
        break
      default:{
        const wander=Math.sin(time*.61+d.phase*17), sway=Math.cos(time*.43+d.phase*29)
        if(mood==='ride'||mood==='come') {
          const [r,u,f]=slots[d.slot]
          const cross=Math.sin(Math.PI*d.crossing)
          const place=(tuck:number)=>target.copy(pilot.position)
            .addScaledVector(across,(r+wander*1.1)*tuck)
            .addScaledVector(ahead,f+pilot.speed*.06+sway*1.2+cross*5+(1-tuck)*5)
            .setY(target.y+u*tuck+wander*.7+cross*(d.slot%2?1.9:-1.5))
          place(1)
          // Fall into line ahead of the boat where the reef closes in.
          if(floor.blocked(target,1))place(.3)
          const gap=Math.hypot(target.x-p.x,target.z-p.z)
          // Cross the reef near the surface, then dive to meet the boat.
          target.y=mix(target.y,Math.max(target.y,-4.5),smooth(12,42,gap))
          want.subVectors(target,p).multiplyScalar(1.7).add(pilot.velocity)
          want.clampLength(0,Math.max(12.5,pilot.speed*1.3+5))
          steer(4.4)
        } else if(mood==='lead') {
          const boat=pilot.position, find=this.quarry!.position
          const gap=Math.hypot(find.x-boat.x,find.z-boat.z), a=d.phase*TAU+time*(index===4?-1.1:.9)
          if(gap<REVEAL) {
            const r=3.2+.4*d.slot
            target.set(Math.cos(a)*r,2.1+.5*d.slot+sway*.5,Math.sin(a)*r).add(find)
          } else {
            // One goes first and the rest string out behind, never out of sight.
            const lead=Math.min(gap,13+pilot.speed*.55-1.5*d.slot)/gap, wide=(d.slot%2?1:-1)*(.6+.6*d.slot)
            target.set(boat.x+(find.x-boat.x)*lead-(find.z-boat.z)/gap*wide+Math.cos(a)*1.7,
              mix(find.y+2.5,Math.max(find.y+2.5,-5.5),smooth(REVEAL,46,gap))+sway*.8,
              boat.z+(find.z-boat.z)*lead+(find.x-boat.x)/gap*wide+Math.sin(a)*1.7)
          }
          for(let i=0;i<7&&target.y<-2&&floor.blocked(target,1.1);i++)target.y+=1.5
          want.subVectors(target,p).multiplyScalar(1.5)
          if(gap>=REVEAL)want.add(pilot.velocity)
          want.clampLength(0,Math.max(10,pilot.speed*1.3+5))
          steer(3.2)
          // Waiting looks like waiting. They turn and look back at the boat.
          return Math.atan2(boat.x-p.x,p.z-boat.z)
        } else if(mood==='play') {
          if(index===Math.floor(time/9)%4&&this.spell>2) {
            // Hang in front of the canopy, nodding.
            target.copy(pilot.position).addScaledVector(ahead,4.4+.3*sway).addScaledVector(across,wander*.5)
            target.y+=.5
            want.subVectors(target,p).multiplyScalar(1.5).clampLength(0,6)
            steer(3.4)
            d.arch=damp(d.arch,.34*Math.sin(time*5.2),6,dt)
            return pilot.heading+Math.PI
          }
          const way=index===4?-1:1, r=(index===4?4.6:6.1)+wander*1.3, w=.6*way
          const a=d.phase*TAU+time*w
          target.set(Math.cos(a)*r,1+sway*1.9,Math.sin(a)*r).add(pilot.position)
          want.subVectors(target,p).multiplyScalar(1.3)
          want.x-=Math.sin(a)*r*w
          want.z+=Math.cos(a)*r*w
          want.clampLength(0,9)
          steer(2.8)
        } else {
          const lag=-2.7*d.slot
          drift.copy(this.point(lag+1)).sub(this.point(lag-1)).setLength(5.2)
          this.point(lag)
          target.x+=2.3*Math.sin(time*.27+d.phase*9)
          target.z+=2.3*Math.cos(time*.23+d.phase*9)
          target.y+=.8*wander
          want.subVectors(target,p).multiplyScalar(.9).add(drift).clampLength(0,10)
          steer(2.2)
        }
      }
    }
  }

  /** Keep out of the rocks, each other, the hull and the lens. */
  private clear(d:Dolphin,dt:number,boat:Vector3,eye:Vector3,floor:Bathymetry) {
    const {position:p,velocity:v}=d
    p.addScaledVector(v,dt)
    if(d.act==='air')return
    const repel=(from:Vector3,space:number)=>{
      side.subVectors(p,from)
      const gap=side.length()
      if(gap<space&&gap>.01)p.addScaledVector(side,(space-gap)/gap*Math.min(1,dt*7))
    }
    for(const other of this.members)if(other!==d&&other.act!=='air')repel(other.position,1.9)
    repel(boat,2.7+.9*d.size)
    repel(eye,3)
    if(inChart(p.x,p.z,2)) {
      floor.slide(p,.85*d.size,.65*d.size,v)
      p.y=Math.max(p.y,seabed(p.x,p.z)+.95*d.size)
    }
    // Only a launch may break the surface, however hard the others push.
    p.y=Math.min(p.y,d.act==='swim'||d.act==='gather'?CEILING*d.size:-.01)
  }

  save() { return {met:this.met,ridden:Math.round(this.ridden)} }
  restore(data?:{met?:unknown,ridden?:unknown}) {
    this.met=data?.met===true
    this.ridden=Number.isFinite(data?.ridden)?Math.max(0,data!.ridden as number):0
    this.joined=false
    this.quarry=undefined
    this.reply=0
    if(this.route)this.change('roam')
  }
}
