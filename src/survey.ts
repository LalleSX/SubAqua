import { Vector3 } from 'three'
import { PING_RANGE, PING_SPEED, SPECIES_RANGE, SITE_RANGE, sites, species, type Species, type Sighting } from './world/chart.ts'
import { clamp } from './world/math.ts'

export const SAVE_KEY = 'subaqua.expedition.v1'
export const RECHARGE = 3
const validIds=new Set(sites.map(s=>s.id))
const validSpecies=(id:unknown): id is Species => typeof id==='string' && Object.hasOwn(species,id)

export type Discovery = { site: string | null, animals: Species[], complete: boolean }
export type SurveySave = { found: string[], animals: Species[], target: string|null, tracking: Species|null, travel: number, deepest: number }
export class Survey {
  found = new Set<string>()
  animals = new Set<Species>()
  target: string | null = sites[0].id
  tracking: Species|null = null
  origin = new Vector3()
  elapsed = Infinity
  private pending: Discovery|null = null
  get recording() { return this.pending?.site }
  get next() { return sites.find(s=>s.id===this.target) }
  get complete() { return this.found.size===sites.length }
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
  // The marker and helm must agree even when a tracked animal swims into
  // scan range over an unsurveyed site.
  guidance(p:Vector3,sightings:Sighting[]) {
    const call=this.contact(p,sightings)
    const site=this.nearest(p)
    const heard=!!call && p.distanceToSquared(call.position)<=SPECIES_RANGE**2
    const near=site&&p.distanceToSquared(site.position)<=SITE_RANGE**2?site:undefined
    const point=near&&!heard?near:call??this.next
    return {point,near,heard}
  }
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
    const close=this.nearest(p)
    const id=close && close.position.distanceTo(p)<=SITE_RANGE ? close.id : null
    const list=new Set<Species>()
    for(const creature of nearby) {
      if(creature.id==='aster'&&!this.complete) continue
      if(!this.animals.has(creature.id) && p.distanceToSquared(creature.position)<=SPECIES_RANGE**2) list.add(creature.id)
    }
    this.pending={site:id,animals:[...list],complete:false}
    return true
  }

  step(dt:number):Discovery|null {
    this.elapsed+=dt
    if(!this.pending||this.elapsed<.76) return null
    const result=this.pending
    this.pending=null
    if(result.site) {
      this.found.add(result.site)
      if(result.site===this.target || !this.target) this.target=this.nearest(this.origin)?.id ?? null
      result.complete=this.complete
      if(result.complete) {this.target='orrery';this.tracking=null}
    }
    if(result.animals.includes('aster') && this.target==='orrery') this.target=null
    if(this.tracking && result.animals.includes(this.tracking))this.tracking=null
    for (const id of result.animals) this.animals.add(id)
    return result
  }

  save(travel:number, deepest:number):SurveySave {
    return { found:[...this.found], animals:[...this.animals], target:this.target, tracking:this.tracking, travel, deepest }
  }

  restore(data:unknown) {
    if(!data || typeof data!=='object') return
    const raw=data as Partial<SurveySave>
    if(!Array.isArray(raw.found) || !Array.isArray(raw.animals)) return
    this.found=new Set(raw.found.filter(id=>validIds.has(id)))
    this.animals=new Set(raw.animals.filter(validSpecies))
    if(!this.complete) this.animals.delete('aster')
    this.target=raw.target===null || raw.target && validIds.has(raw.target) ? raw.target :
      sites.find(s=>!this.found.has(s.id))?.id ?? null
    this.tracking=validSpecies(raw.tracking) && !this.animals.has(raw.tracking) &&
      (raw.tracking!=='aster'||this.complete) ? raw.tracking:null
    this.elapsed=Infinity
    this.pending=null
  }
}
