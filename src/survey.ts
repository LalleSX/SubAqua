import { Vector3 } from 'three'
import { PING_RANGE, PING_SPEED, SPECIES_RANGE, SITE_RANGE, sites, species, type Species, type Sighting } from './world/chart.ts'
import { clamp } from './world/math.ts'

export const SAVE_KEY = 'subaqua.expedition.v1'
export const RECHARGE = 3
const validIds=new Set(sites.map(s=>s.id))
const validSpecies=(id:unknown): id is Species => typeof id==='string' && Object.hasOwn(species,id)

export type Discovery = { site: string | null, animals: Species[], complete: boolean }
export type SurveySave = { found: string[], animals: Species[], target: string|null, travel: number, deepest: number }
export class Survey {
  found = new Set<string>()
  animals = new Set<Species>()
  target: string | null = sites[0].id
  origin = new Vector3()
  elapsed = Infinity
  private pending: Discovery|null = null
  get next() { return sites.find(s=>s.id===this.target) }
  get complete() { return this.found.size===sites.length }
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
    }
    for (const id of result.animals) this.animals.add(id)
    return result
  }

  save(travel:number, deepest:number):SurveySave {
    return { found:[...this.found], animals:[...this.animals], target:this.target, travel, deepest }
  }

  restore(data:unknown) {
    if(!data || typeof data!=='object') return
    const raw=data as Partial<SurveySave>
    if(!Array.isArray(raw.found) || !Array.isArray(raw.animals)) return
    this.found=new Set(raw.found.filter(id=>validIds.has(id)))
    this.animals=new Set(raw.animals.filter(validSpecies))
    this.target=raw.target===null || raw.target && validIds.has(raw.target) ? raw.target :
      sites.find(s=>!this.found.has(s.id))?.id ?? null
    this.elapsed=Infinity
    this.pending=null
  }
}
