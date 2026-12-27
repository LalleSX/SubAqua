import { Vector3 } from 'three'
import { PING_SPEED } from './chart.ts'

export const RECOVER_RANGE=5.5
/** Metal and glass ring out when a ping washes over them. */
export const GLINT_RANGE=64
export const GLINT_TIME=9

type Spot=[x:number,y:number,z:number]
/** A heading, then how fast the ground climbs to the east and to the south. */
type Rest=[turn:number,east:number,south:number]
function keepsake<const Id extends string>(id:Id,name:string,owner:string,near:string,at:Spot,rest:Rest,hint:string,note:string) {
  return {id,name,owner,near,position:new Vector3(...at),rest,hint,note}
}

// What the crew of the Marigold left behind. The current carried it all over the reef.
export const keepsakes=[
  keepsake('teapot','Enamel teapot','Tomas Reyes · Ship’s cook','arch',[-4.75,-20.61,-14.5],[2.5,0,.19],
    'On the sand of the channel where you started, left of the way to the arch.',
    'Tomas kept a tally on the base, one scratch for every pot. It stops at four hundred and six. The lid was wired on for rough weather, and the wire has held ever since.'),
  keepsake('spyglass','Brass spyglass','Ada Holm · Captain','arch',[1.75,-4.57,-33.75],[.7,-.06,-.25],
    'The current set it down on the very top of Coral Arch.',
    'The engraving says “For Ada, who watches the horizon. Look down sometimes.” From the crown of the arch you can see most of the reef she was charting.'),
  keepsake('mug','Blue mug','Noor Iqbal · Acoustics','forest',[65,-21.89,49.5],[.4,-.3,.01],
    'On the sand under the lights of Lantern Grove.',
    'Three dots of glaze fall across the band, the same three notes the kelp lights keep. Noor painted them herself. She wrote the signal down before anyone else believed in it.'),
  keepsake('compass','Wrist compass','Bram Visser · Diver','temple',[-101.5,-20.8,22.25],[0,0,0],
    'On the mosaic floor of the Sun Court.',
    'The needle settles east of north and will not move. I laid its line across the chart from here. It runs straight to the middle of the rift.'),
  keepsake('collar','Cat collar','Biscuit · Ship’s cat','wreck',[89.42,-25.37,-37.78],[-.5,-.26,.18],
    'On the roof of the Marigold’s deckhouse, beside the funnel. It was always warm there.',
    '“BISCUIT. If found, return to galley.” The buckle was undone, not torn. Somebody took a moment to do that on the way to the lifeboat.'),
  keepsake('whale','Toy whale','Wren Holm · Aged seven','bones',[-107.25,-27.43,-88.25],[-.9,0,.45],
    'Between the ribs at Whalefall.',
    'Carved from driftwood, with a string to pull it along the deck. Somebody small has painted gold stars all the way down its back.'),
  keepsake('music','Music box','Wren Holm · Aged seven','bloom',[-34.25,-55.7,-134],[.4,.01,.03],
    'On the sand below the bells of Moonbell Drift.',
    'Most of the teeth are gone from the comb. The three that are left still play, and the bells above me brightened on every note.'),
  keepsake('helmet','Diving helmet','Bram Visser · Diver','vents',[94.75,-64.66,-133.5],[.6,-.03,-.09],
    'On the sand among the Chimneys.',
    'Bram listed his dives in wax pencil inside the collar. Arch, grove, court, bones, bells, hot rocks. The next line says “All the way down?” and the rest is blank.'),
  keepsake('gramophone','Gramophone','Noor Iqbal · Acoustics','orrery',[50.5,-53.65,-172],[-2.29,0,-.1],
    'On a flat rock halfway between the Chimneys and the Orrery.',
    'They lowered it over the side on a winch cable. The record is still on the turntable. Noor wrote the label herself: “For whoever is singing down there.”'),
  keepsake('bell','Ship’s bell','The Marigold','orrery',[7,-115.59,-202.75],[1.1,0,0],
    'It rolled to the deepest place it could find, under the rings of the Orrery.',
    'The name stands out in raised letters. The bell must have rolled the whole way down the shelf. When a ring of the Orrery passes overhead, it hums along.'),
  keepsake('camera','Field camera','Lise Marchand · Photographer','forest',[105.25,-27.56,79.25],[-2.2,-.02,.31],
    'Beyond the southeast edge of the kelp forest.',
    'Lise had one frame left, and she used it. I held it up to the lamp. It shows the bow of the lifeboat, black water and a long row of lights going on ahead.'),
  keepsake('bottle','Message in a bottle','Everyone aboard','wreck',[91,-.12,-43],[.8,0,0],
    'It came up above the Marigold. Rise to the surface and look for a glint.',
    '“To whoever finds the Marigold. Please don’t worry about us. We are all ashore, the cat included. The fog hid the shelf, but something covered in stars swam ahead of the lifeboat until we saw the harbor. Keep what you found. Ada Holm and crew.”')
]
export type Keepsake=typeof keepsakes[number]
export type KeepsakeId=Keepsake['id']
const last=keepsakes.length-1

export class Keepsakes {
  found=new Set<KeepsakeId>()
  /** Rides on top of the instruments, in view from the pilot's seat. */
  dash:KeepsakeId|null=null
  /** Aboard, but its story has not been opened yet. */
  unread:KeepsakeId|null=null
  /** Still in the water. The letter only turns up once the rest are aboard. */
  adrift:Keepsake[]=[]
  private origin=new Vector3()
  private clock=Infinity
  constructor() { this.sort() }

  get complete() { return this.found.size===keepsakes.length }
  /** What the log knows about. The letter stays a surprise. */
  get listed() { return this.found.size<last?keepsakes.slice(0,last):keepsakes }
  private sort() {
    this.adrift=keepsakes.filter((k,i)=>!this.found.has(k.id)&&(i<last||this.found.size===last))
  }

  nearest(p:Vector3,range=Infinity,deepest=-Infinity) {
    let best:Keepsake|undefined, min=range**2
    for(const k of this.adrift) {
      const d=k.position.distanceToSquared(p)
      if(d<=min&&k.position.y>=deepest) {best=k;min=d}
    }
    return best
  }

  ping(p:Vector3) {
    this.origin.copy(p)
    this.clock=0
  }
  /** Seconds since the wave reached it, or -1 without a glint. */
  echo({position}:Keepsake) {
    const range=position.distanceTo(this.origin), age=this.clock-range/PING_SPEED
    return range<=GLINT_RANGE&&age>=0&&age<GLINT_TIME?age:-1
  }
  /** Returns whatever the wave has just washed over. */
  step(dt:number) {
    this.clock+=dt
    return this.adrift.filter(k=>{
      const age=this.echo(k)
      return age>=0&&age<dt
    })
  }

  recover(id:KeepsakeId) {
    if(!this.adrift.some(k=>k.id===id))return false
    this.found.add(id)
    if(this.found.size===1)this.dash=id
    this.unread=id
    this.sort()
    return true
  }

  save() { return {found:[...this.found],dash:this.dash} }
  restore(data?:{found?:unknown,dash?:unknown}|null) {
    const saved:unknown[]=Array.isArray(data?.found)?data.found:[]
    this.found=new Set(keepsakes.map(k=>k.id).filter(id=>saved.includes(id)))
    // The letter cannot arrive before the rest.
    if(!this.complete)this.found.delete('bottle')
    this.dash=[...this.found].find(id=>id===data?.dash)??null
    this.unread=null
    this.clock=Infinity
    this.sort()
  }
}
