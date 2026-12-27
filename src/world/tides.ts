import { Vector3 } from 'three'
import { START, species, trench, trenchDistance } from './chart.ts'
import { mix, smooth } from './math.ts'

export const phases=['low','flood','high','ebb'] as const
export type Phase=typeof phases[number]
export const phaseNames={low:'Low slack',flood:'Flood',high:'High slack',ebb:'Ebb'}
export const phaseSeconds=60
export const grounds=['shoal','turtle','jelly'] as const
export type Ground=typeof grounds[number]
export const feedingRange=18
export const tideKey=(phase:Phase,ground:Ground)=>phase+'-'+ground
export const patterns=phases.flatMap(phase=>grounds.map(ground=>tideKey(phase,ground)))
export type Observation={ground:Ground,phase:Phase}
type TideSave={position:number,glide:boolean,course:Ground|null,log:string[]}

export function currentReading(water:Vector3) {
  const speed=water.length()
  if(speed<.05)return 'Still water'
  const course=Math.round(Math.atan2(water.x,-water.z)*4/Math.PI)
  return ['N','NE','E','SE','S','SW','W','NW'][(course+8)%8]+' · '+speed.toFixed(1)+' m/s'
}

export class Tide {
  position=1.5
  flow=0
  height=0
  water=new Vector3()
  grounds={shoal:new Vector3(),turtle:new Vector3(),jelly:new Vector3()}
  glide=false
  course:Ground|null=null
  log=new Set<string>()
  private crossing=new Vector3()

  constructor() {this.step(0,START)}

  get phase() {return phases[Math.floor(this.position)]}
  get complete() {return this.log.size===patterns.length}
  get next() {return phases[(Math.floor(this.position)+1)%phases.length]}
  get remaining() {return Math.ceil((1-this.position%1)*phaseSeconds)}

  choose(phase:Phase,p=START) {
    this.position=phases.indexOf(phase)+.5
    this.step(0,p)
  }

  step(dt:number,p:Vector3) {
    this.position=(this.position+dt/phaseSeconds)%phases.length
    const rise=Math.sin(Math.PI*(this.position%1))
    this.flow=this.phase==='flood'?rise:this.phase==='ebb'?-rise:0
    this.height=-Math.cos((this.position-.5)*Math.PI*.5)
    const high=(1+this.height)*.5
    // Swim under the arch before coming up to feed in the surface light.
    const z=mix(-53,-12,high)+this.flow*5
    const y=mix(-11,-8,high)
    this.grounds.shoal.set(0,mix(-15.5,y,smooth(4,13,Math.abs(z+32))),z)
    this.grounds.turtle.set(mix(52,80,high),mix(-9,-11,high),mix(41,52,high)+this.flow*6)
    this.grounds.jelly.set(mix(-45,-24,high)+this.flow*5,mix(-36,-33,high),mix(-149,-120,high))
    this.sample(p,this.water)
  }

  sample(p:Vector3,out:Vector3) {
    const reef=smooth(trench.rim,trench.rim+22,trenchDistance(p.x,p.z))*(1-smooth(38,100,-p.y))
    const speed=this.flow*reef*(.34+.87*smooth(1.7,11,-p.y))
    const bend=.8*Math.sin(.028*p.x)*Math.cos(.021*p.z)
    return out.set(speed*Math.sin(bend),0,speed*Math.cos(bend))
  }

  nearby(p:Vector3) {
    return grounds.find(id=>this.grounds[id].distanceToSquared(p)<=feedingRange**2)
  }

  guidance(p:Vector3) {
    if(!this.course)return
    const position=this.grounds[this.course]
    const gap=Math.hypot(p.x-position.x,p.z-position.z)
    // The channel is open under Coral Arch. Keep a direct bearing there
    // so the helm doesn't steer a submerged boat into the arch's crown.
    const channel=this.course==='shoal'&&Math.abs(p.x)<5&&p.z>=-58&&p.z<12
    if(gap>21&&!channel) {
      this.crossing.copy(position).setY(-2)
      const name=p.y< -3?'Rise to 2 m':'Cross the reef'
      return {id:'crossing',name,position:this.crossing}
    }
    return {id:'feeding',name:species[this.course].name,position}
  }

  save():TideSave {
    return {position:this.position,glide:this.glide,course:this.course,log:[...this.log]}
  }

  restore(data?:TideSave) {
    const value=data?.position
    this.position=typeof value==='number'&&value>=0&&value<phases.length?value:1.5
    this.glide=data?.glide===true
    this.course=data?.course&&grounds.includes(data.course)?data.course:null
    this.log=new Set(Array.isArray(data?.log)?data.log.filter(key=>patterns.includes(key)):[])
    this.step(0,START)
  }
}
