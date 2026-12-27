import { Vector3 } from 'three'
import { OBSERVE_RANGE, PING_RANGE, PING_SPEED, SPECIES_RANGE, SITE_RANGE, sites, songSites, species, titanic, trench, trenchDistance, type Species, type Sighting } from './world/chart.ts'
import { clamp } from './world/math.ts'
import { ROOM_RANGE, wreckCourse, wreckRooms, type WreckRoom } from './world/wreck.ts'
import { PRISM_GOAL, validPortrait, type Portrait, type Subject } from './world/portraits.ts'
import { Research } from './world/research.ts'
import { Tide, tideKey, type Observation } from './world/tides.ts'
import { Slipstreams } from './world/slipstreams.ts'
import { Pod } from './world/pod.ts'
import { Keepsakes, RECOVER_RANGE } from './world/keepsakes.ts'

export const SAVE_KEY = 'subaqua.expedition.v1'
export const RECHARGE = 3
const validIds=new Set(sites.map(s=>s.id))
const validSpecies=(id:unknown): id is Species => typeof id==='string' && Object.hasOwn(species,id)

export type Discovery = { site: string | null, room?: WreckRoom, animals: Species[], complete: boolean, feeding?:Observation }
export type SurveySave = { found: string[], rooms: string[], animals: Species[], portraits: Portrait[], research:ReturnType<Research['save']>, tide:ReturnType<Tide['save']>, streams:ReturnType<Slipstreams['save']>, pod:ReturnType<Pod['save']>, keepsakes:ReturnType<Keepsakes['save']>, target: string|null, tracking: Species|null, travel: number, deepest: number }
export class Survey {
  found = new Set<string>()
  rooms = new Set<string>()
  animals = new Set<Species>()
  portraits = new Map<Subject,Portrait>()
  research=new Research()
  tide=new Tide()
  streams=new Slipstreams()
  pod=new Pod()
  keepsakes=new Keepsakes()
  get perfect() { return [...this.portraits.values()].filter(p=>p.stars===3).length }
  get prism() { return this.perfect>=PRISM_GOAL }
  keep(shot:Portrait) {
    if(!validPortrait(shot,this.complete) || (this.portraits.get(shot.id)?.stars??0)>shot.stars)return false
    this.portraits.delete(shot.id)
    this.portraits.set(shot.id,shot)
    return true
  }
  target: string | null = sites[0].id
  tracking: Species|null = null
  origin = new Vector3()
  elapsed = Infinity
  private pending: Discovery|null = null
  private line={id:titanic.id,name:'Titanic · Descent line',position:titanic.position.clone()}
  get recording() { return this.pending?.room?.id ?? this.pending?.site }
  get next() { return sites.find(s=>s.id===this.target) }
  get nextRoom() { return wreckRooms.find(room=>!this.rooms.has(room.id)) }
  get wreckComplete() { return this.rooms.size===wreckRooms.length }
  get phrases() { return songSites.filter(s=>this.found.has(s.id)).length }
  get complete() { return songSites.every(s=>this.found.has(s.id)) }
  get trackingCall() {
    return this.complete && !this.animals.has('aster') && (this.tracking==='aster'||(!this.tracking && this.target==='orrery'))
  }
  get subject() { return this.trackingCall?'aster':this.tracking }
  contact(p:Vector3,sightings:Sighting[]) {
    const id=this.subject
    if(!id)return
    let best:Sighting|undefined,min=Infinity
    for(const entry of sightings) {
      if(entry.id!==id)continue
      const d=p.distanceToSquared(entry.position)
      if(d<min){ best=entry;min=d }
    }
    return best
  }
  private roomAt(p:Vector3) {
    if(p.y< -3700)return wreckRooms.find(r=>!this.rooms.has(r.id)&&p.distanceToSquared(r.position)<=ROOM_RANGE**2)
  }
  // The marker and helm must agree even when a tracked animal swims into
  // scan range over an unsurveyed site.
  guidance(p:Vector3,sightings:Sighting[]) {
    const study=this.research.point
    if(study)return {point:study,heard:false}
    const ring=this.streams.guidance()
    if(ring)return {point:ring,heard:false}
    const ground=this.tide.guidance(p)
    if(ground)return {point:ground,near:this.tide.nearby(p)===this.tide.course?ground:undefined,heard:false}
    const call=this.contact(p,sightings)
    const site=this.nearest(p)
    const near=site&&p.distanceToSquared(site.position)<=SITE_RANGE**2?site:this.roomAt(p)
    if(call && this.animals.has(call.id)) {
      const watch=!near&&p.distanceToSquared(call.position)<OBSERVE_RANGE**2?call.id:undefined
      return {point:near??call,near,heard:false,watch}
    }
    const heard=!!call && p.distanceToSquared(call.position)<=SPECIES_RANGE**2
    const point=near&&!heard?near:call??this.next
    // Approach the drop from above the reef. Once inside, allow the pilot
    // to realign with the cable at the current depth without climbing back.
    if(point===titanic && p.y-titanic.position.y>60) {
      if(Math.hypot(p.x-titanic.position.x,p.z-titanic.position.z)<=6) return {point,near,heard,descending:true}
      this.line.position.y=trenchDistance(p.x,p.z)<trench.rim?p.y:-4
      return {point:this.line,near,heard}
    }
    if(point===titanic && this.found.has(titanic.id) && this.nextRoom) {
      return {point:wreckCourse(p,this.nextRoom),near,heard}
    }
    return {point,near,heard}
  }
  /** Close enough for the arm to reach. A research ping keeps the button to itself. */
  prize(p:Vector3) { return this.research.active?undefined:this.keepsakes.nearest(p,RECOVER_RANGE) }
  get radius() { return this.elapsed*PING_SPEED>PING_RANGE ? -1 : this.elapsed*PING_SPEED }
  get charge() { return clamp(this.elapsed/RECHARGE) }
  get expanded() { return this.elapsed<9 }

  nearest(p:Vector3, availableOnly=true) {
    let candidate, min=Infinity
    for(const s of sites) {
      if(availableOnly&&this.found.has(s.id)) continue
      const d = s.position.distanceToSquared(p)
      if (d<min) { min=d; candidate=s }
    }
    return candidate
  }

  ping(p: Vector3, nearby: Sighting[]) {
    if (this.charge<1) return false
    this.elapsed=0
    this.origin.copy(p)
    this.research.ping(p)
    this.keepsakes.ping(p)
    const close=this.nearest(p)
    const id=close && close.position.distanceTo(p)<=SITE_RANGE ? close.id : null
    const list=new Set<Species>()
    for(const creature of nearby) {
      if(creature.id==='aster'&&!this.complete) continue
      if(!this.animals.has(creature.id) && p.distanceToSquared(creature.position)<=SPECIES_RANGE**2) list.add(creature.id)
    }
    this.pending={site:id,animals:[...list],complete:false}
    const ground=this.tide.nearby(p)
    if(ground && (this.tide.course===ground||!this.tide.log.has(tideKey(this.tide.phase,ground))) &&
      nearby.some(c=>c.id===ground&&c.feeding&&p.distanceToSquared(c.position)<=SPECIES_RANGE**2))
      this.pending.feeding={ground,phase:this.tide.phase}
    const room=this.roomAt(p)
    if(room)this.pending.room=room
    return true
  }

  step(dt:number):Discovery|null {
    this.elapsed+=dt
    if(!this.pending||this.elapsed<.76) return null
    const result=this.pending
    this.pending=null
    if(result.feeding) {
      const {ground,phase}=result.feeding
      this.tide.log.add(tideKey(phase,ground))
      if(this.tide.course===ground)this.tide.course=null
    }
    if(result.site) {
      this.found.add(result.site)
      if(result.site===this.target || !this.target) {
        this.target=result.site===titanic.id?(this.wreckComplete?null:titanic.id):this.nearest(this.origin)?.id ?? null
      }
      result.complete=result.site!==titanic.id && this.complete
      if(result.complete) {this.target='orrery';this.tracking=null}
    }
    if(result.room) {
      this.rooms.add(result.room.id)
      if(this.wreckComplete && this.target===titanic.id)this.target=null
    }
    if(result.animals.includes('aster') && this.target==='orrery') this.target=null
    if(this.tracking && result.animals.includes(this.tracking))this.tracking=null
    for (const id of result.animals) this.animals.add(id)
    return result
  }

  save(travel:number, deepest:number):SurveySave {
    return { found:[...this.found], rooms:[...this.rooms], animals:[...this.animals], portraits:[...this.portraits.values()],
      research:this.research.save(), tide:this.tide.save(), streams:this.streams.save(), pod:this.pod.save(),
      keepsakes:this.keepsakes.save(), target:this.target, tracking:this.tracking, travel, deepest }
  }

  restore(data:unknown) {
    if(!data || typeof data!=='object') return
    const raw=data as Partial<SurveySave>
    if(!Array.isArray(raw.found) || !Array.isArray(raw.animals)) return
    this.found=new Set(raw.found.filter(id=>validIds.has(id)))
    this.rooms=new Set(Array.isArray(raw.rooms)?raw.rooms.filter(id=>wreckRooms.some(room=>room.id===id)):[])
    this.animals=new Set(raw.animals.filter(validSpecies))
    if(!this.complete) this.animals.delete('aster')
    this.portraits.clear()
    this.research.restore(raw.research)
    this.tide.restore(raw.tide)
    this.streams.restore(raw.streams)
    this.pod.restore(raw.pod)
    this.keepsakes.restore(raw.keepsakes)
    if(this.research.active)this.tide.course=this.streams.course=null
    if(Array.isArray(raw.portraits))for(const shot of raw.portraits)this.keep(shot)
    this.target=raw.target===null || raw.target && validIds.has(raw.target) ? raw.target :
      sites.find(s=>!this.found.has(s.id))?.id ?? null
    this.tracking=validSpecies(raw.tracking) && (raw.tracking!=='aster'||this.complete) ? raw.tracking:null
    this.elapsed=Infinity
    this.pending=null
  }
}
