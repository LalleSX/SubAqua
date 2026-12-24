import type { Ocean } from '../../render/ocean.ts'
import type { Plankton } from '../../render/particles.ts'
import type { Survey } from '../../survey.ts'
import { sites, titanic as wreckSite } from '../chart.ts'
import { buildDescent } from '../descent.ts'
import type { Bathymetry } from '../navigation.ts'
import { SiteModel } from './site.ts'
import { marigold } from './marigold.ts'
import { court } from './court.ts'
import { whalefall } from './whalefall.ts'
import { drift, grove } from './gardens.ts'
import { chimneys } from './chimneys.ts'
import { orrery } from './orrery.ts'
import { titanic } from './titanic.ts'
import { stern } from './titanic-stern.ts'

const makers:Record<string,(m:SiteModel)=>void>={
  wreck:marigold, temple:court, bones:whalefall, forest:grove, bloom:drift, vents:chimneys, orrery, titanic
}

export function buildLandmarks(ocean:Ocean,floor:Bathymetry,plankton:Plankton) {
  buildDescent(ocean,wreckSite)
  const structures:SiteModel[]=[]
  for(const [index,site] of sites.entries()) {
    const make=makers[site.id]
    if(!make) continue
    const model=new SiteModel(ocean,floor,plankton,site,229+index*17)
    make(model)
    if(site===wreckSite) stern(model)
    model.assemble()
    structures.push(model)
  }
  return (time:number,survey:Survey)=>{
    for (const model of structures) model.update(time,survey.found.has(model.location.id),survey.complete)
  }
}
