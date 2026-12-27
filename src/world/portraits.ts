import { Vector3, type PerspectiveCamera } from 'three'
import { OBSERVE_RANGE, species, trench } from './chart.ts'
import { DEG } from './math.ts'
import type { Bathymetry } from './navigation.ts'

export const blackwater = {
  comb:{name:'Prism comb jelly',depth:420,tip:'Turn on the lights',note:'Eight combs of beating cilia scatter the light into traveling bands of color. A pair of fine tentacles trails behind the bell.'},
  squid:{name:'Jewel squid',depth:1480,tip:'Send a sonar ping',note:'A ripple runs down the mantle fins. In the wake of a ping, amber lights flare and the two long feeding tentacles fan out.'},
  angler:{name:'Midnight angler',depth:3180,tip:'Switch off the lights',note:'The lure moves first. In the dark the fish comes closer, revealing a row of teeth below the light.'}
}
export const stops=Object.values(blackwater).map(s=>s.depth)
export const subjects={...species,...blackwater,
  veil:{name:'Veil ray',note:'A wave of light runs along the edges of its wings. Revisit Moonbell Drift on a quiet night to see it again.'}
}
export type Subject=keyof typeof subjects
export type Contact={id:Subject,position:Vector3,display?:number}
export type Portrait={id:Subject,stars:number,depth:number,sessionOnly?:boolean}
export const names=Object.keys(subjects) as Subject[]
export const portraitKey=(id:Subject)=>'portrait-'+id
export const PRISM_GOAL=3
export const stars=(count:number)=>'★'.repeat(count)+'☆'.repeat(3-count)
export function validPortrait(shot:Portrait,complete:boolean) {
  return shot && names.includes(shot.id) && (complete||shot.id!=='aster') &&
    Number.isInteger(shot.stars) && shot.stars>=1 && shot.stars<=3 &&
    Number.isInteger(shot.depth) && shot.depth>=0 && shot.depth<=trench.depth
}

// Judge schooling fish by the span of the shoal, solitary animals by body size.
const distance:Record<Subject,number>={
  manta:12,tang:9,banner:9,shoal:15,turtle:7,whale:26,jelly:6,lantern:9,dolphin:9,aster:33,
  comb:13,squid:15,angler:13,veil:14
}
const screen=new Vector3(), sample=new Vector3()
function clear(origin:Vector3,point:Vector3,range:number,floor:Bathymetry) {
  for(let d=.4;d<range;d+=.45) {
    if(floor.blocked(sample.lerpVectors(origin,point,d/range),.08))return false
  }
  return true
}

export function frameSubject(camera:PerspectiveCamera,contacts:Contact[],speed:number,floor:Bathymetry,focus?:Contact) {
  let subject:Contact|undefined, range=0, offset=0, best=Infinity
  for(const entry of contacts) {
    const d=entry.position.distanceTo(camera.position)
    if(d>OBSERVE_RANGE || d<.5)continue
    screen.copy(entry.position).project(camera)
    const error=Math.hypot(screen.x,screen.y)
    // A far-off animal at the crosshair shouldn't steal a foreground portrait.
    const scale=d/distance[entry.id]
    const penalty=scale>2.35||scale<.3 ? .8 : 0
    const rank=error+.23*Math.abs(Math.log(scale))+penalty-(entry===focus ? .6 : 0)
    if(screen.z< -1 || screen.z>1 || rank>=best || error>.82)continue
    if(!clear(camera.position,entry.position,d,floor))continue
    subject=entry
    range=d
    offset=error
    best=rank
  }
  if(!subject)return
  const ideal=distance[subject.id]
  screen.copy(subject.position).project(camera)
  const halfHeight=range*Math.tan(camera.fov*DEG*.5)/camera.zoom
  const margin=halfHeight*Math.min((1-Math.abs(screen.x))*camera.aspect,(1-Math.abs(screen.y))*1.6)
  const close=range<ideal*.57 || margin<ideal*.28, far=range>ideal*1.36
  const data=subjects[subject.id]
  const cue='tip' in data && (subject.display??1)<.55?data.tip:''
  const hint=offset>.21?'Center subject':cue||(close?'Back away':far?'Move closer':speed>1.3?'Hold steady':'')
  const ready=offset<.52 && range>=ideal*.3 && range<=ideal*2.35
  const score=ready?Math.min(cue?2:3,1+Number(offset<=.21 && speed<=1.3)+Number(!close&&!far)):0
  return {subject,range,hint,score,cue}
}

export function focusTargets(origin:Vector3,contacts:Contact[],floor:Bathymetry,preferred?:Contact) {
  const targets=new Map<Subject,Contact>()
  if(preferred) {
    const d=origin.distanceTo(preferred.position)
    if(d<=OBSERVE_RANGE && d>=.5 && clear(origin,preferred.position,d,floor))targets.set(preferred.id,preferred)
  }
  for(const entry of contacts) {
    const d=entry.position.distanceTo(origin)
    if(d>OBSERVE_RANGE || d<.5)continue
    const previous=targets.get(entry.id)
    if(previous && (previous===preferred || previous.position.distanceTo(origin)<d))continue
    if(clear(origin,entry.position,d,floor))targets.set(entry.id,entry)
  }
  return [...targets.values()]
}
