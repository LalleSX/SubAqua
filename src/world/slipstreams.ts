import { CatmullRomCurve3, Vector3 } from 'three'
import { bearing } from './chart.ts'
import { clamp, mix, smooth, wrapAngle } from './math.ts'
import type { Pilot } from './navigation.ts'

export const RING_RADIUS=2.75
// The hull may clip the edge of a ring and still count.
const CATCH=RING_RADIUS+.45
const SPACING=17
const ECHO_RATE=6
const LOOKAHEAD=9
export const COMET_GOAL=12

type Point=[number,number,number]
export type Ring={position:Vector3,forward:Vector3}

/** `motif` holds steps of a five-note scale. It climbs one step each time it repeats. */
function stream(name:string,region:string,note:string,motif:number[],climb:number,path:Point[]) {
  const curve=new CatmullRomCurve3(path.map(p=>new Vector3(...p)),false,'centripetal')
  curve.arcLengthDivisions=400
  const length=curve.getLength()
  const count=Math.round(length/SPACING)+1
  const at=(u:number):Ring=>({position:curve.getPointAt(u),forward:curve.getTangentAt(u).normalize()})
  const rings=Array.from({length:count},(_,i)=>at(i/(count-1)))
  // One sample per metre, for the current between the rings.
  const lane=Array.from({length:Math.round(length)+1},(_,i)=>at(i/Math.round(length)))
  return {name,region,note,motif,climb,length,rings,lane}
}

export const streams={
  arch:stream('Arch Loop','Sunlit Reef','A lap of the lagoon. Dip under the arch, slip past the southern rocks and come home under the arch again.',[0,2,1,3],1,[
    [14,-12,16],[5,-13,4],[1,-14,-12],[.6,-14.6,-32],[-3,-13,-47],[-14,-10,-57],[-32,-9,-59],[-43,-9,-46],[-41,-10,-26],[-40,-10,-6],[-37,-10,14],[-26,-10,32],[-8,-11,43],
    [10,-11,50],[23,-10.5,47],[29,-9,37],[29,-7.4,26],[28.5,-8,15],[25.5,-8.6,0],[22.5,-7,-12],[21,-5.6,-22],[21,-6.2,-31],[20,-9,-42],[14,-12,-52.5],[5,-13.5,-52],[1,-14.3,-40],[1,-14.4,-24],[1,-14,-6]
  ]),
  kelp:stream('Kelp Weave','Jade Forest','A slalom between the tallest fronds. The lanterns light your way at night.',[0,1,3,2],1,[
    [57,-12,-19],[56,-11.5,-7],[56.5,-9.4,5],[60,-11,17],[61,-11.8,30],[58.5,-12,42],[61,-12,55],[73,-12,66],[90,-12,62],[96,-12,46],[85,-12,33],[70,-12,38],[62,-12,55],[68,-11.5,75],[86,-11,85],[105,-12,76],[114,-13,57],[108,-13,38],[95,-12,25],[87,-10,9],[78,-9,-6]
  ]),
  court:stream('Sun Court','Marble Shoals','Slip in over the fallen columns, cross the mosaic, leave by a broken corner and turn back for another pass.',[2,0,1,3],1,[
    [-32,-11,50],[-46,-9.5,41],[-58,-7.8,30],[-68,-7.2,24.5],[-80,-9.2,21.5],[-93,-11.5,20],[-105,-12.8,17.8],[-114.4,-12.6,11.2],[-125,-12.4,1],[-138,-12,1],[-147,-12,13],[-144,-12,28],[-132,-12,35.5],
    [-120,-11.8,32.5],[-111,-11.7,26.5],[-102.5,-12.4,20.8],[-93,-11.6,20.2],[-82,-9.6,17.5],[-70,-8.4,12],[-58,-7,3],[-47,-8,-7],[-39,-9.5,-20],[-37,-10,-34]
  ]),
  wreck:stream('Marigold Run','Marigold Bank','Round the bow of the lost ship, cut between the mast and the wheelhouse, then climb back into the light.',[0,3,2,1],1,[
    [72.6,-16.2,-2.8],[84,-19,-13],[97,-22,-20],[106,-25,-31],[111,-26.5,-46],[109,-29,-62],[97,-29,-76],[81,-26.5,-79],[67,-24,-72],[64,-22.4,-61.5],[72,-22.8,-56.6],[83.2,-25.1,-53.4],[94.4,-27.4,-50.2],[106,-29.6,-46.7],[117,-28.5,-50],[121,-24,-63],[113,-18.5,-76],[97,-14,-80],[82,-11,-71],[76,-9.5,-55],[80,-9,-39]
  ]),
  whale:stream('Whale Road','Whale Passage','Fast water over the abyss, rising and falling like a breath. A shadow beside you is probably singing.',[0,2,4,2],1,[
    [-54,-13,-58],[-68,-11,-74],[-84,-15,-90],[-100,-18,-108],[-112,-13,-128],[-116,-8,-148],[-114,-12,-168],[-106,-18,-186],[-90,-19,-199],[-72,-13,-200],[-58,-8,-188],[-50,-11,-170],[-50,-17,-150],[-54,-18,-130],[-54,-13,-110],[-48,-9,-92],[-38,-10,-76]
  ]),
  rift:stream('Rift Plunge','Midnight Rift','Drop off the edge of the reef, thread the heart of the Orrery and let it swing you around.',[4,3,1,0],-1,[
    [48,-10.5,-46],[43.5,-12.5,-60],[38,-19,-76],[30,-30,-93],[24,-42,-111],[17,-47,-129],[8,-51,-143],[2,-56,-154],[-.5,-67,-165],[0,-80,-175],[1.5,-92,-184],[5.5,-101,-193.5],[9.7,-105.5,-202],[11,-106.1,-207],[11.5,-106,-217],[5,-102,-231],[-9,-98,-237],[-22,-94,-227],[-24,-91,-209],[-15,-88,-194],[0,-86,-188]
  ])
}
export type StreamId=keyof typeof streams
export const streamIds=Object.keys(streams) as StreamId[]
export type StreamEvent='start'|'ring'|'miss'|'finish'|'lost'
export type Best={rings:number,time:number,echo:number[]}
export type Result=Best&{id:StreamId,stars:number,improved:boolean,lead?:number}
type StreamSave={course:StreamId|null,best:Partial<Record<StreamId,Best>>}
const validId=(id:unknown):id is StreamId=>typeof id==='string'&&Object.hasOwn(streams,id)

export function streamStars(id:StreamId,rings:number) {
  const total=streams[id].rings.length
  return rings>=total?3:rings>=total*.8?2:rings>0?1:0
}

/** Semitones above A for the next note. A missed ring starts the tune again. */
export function streamNote(id:StreamId,chain:number) {
  const {motif,climb}=streams[id], scale=[0,2,4,7,9], n=Math.max(0,chain-1)
  const step=motif[n%motif.length]+climb*Math.floor(n/motif.length)+(climb<0?9:3)
  return scale[(step%5+5)%5]+12*Math.floor(step/5)
}

const hit=new Vector3(), side=new Vector3()
export class Slipstreams {
  active:StreamId|null=null
  course:StreamId|null=null
  best:Partial<Record<StreamId,Best>>={}
  index=0
  chain=0
  time=0
  caught:boolean[]=[]
  result?:Result
  // Offer another lap for a little while after a run ends.
  encore=0
  // How far along the lane the boat has come.
  metre=0
  private idle=0
  private echo:number[]=[]
  private flow=0
  private water={push:new Vector3(),heading:0,pitch:0,strength:0}
  private hailed=new Set<StreamId>()

  get stars() { return streamIds.reduce((sum,id)=>sum+streamStars(id,this.best[id]?.rings??0),0) }
  get comet() { return this.stars>=COMET_GOAL }
  get next():Ring|undefined { return this.active?streams[this.active].rings[this.index]:undefined }
  get rings() { return this.caught.filter(Boolean).length }
  get again():StreamId|null { return !this.active&&this.encore>0&&this.result?this.result.id:null }

  guidance():{id:string,name:string,position:Vector3}|undefined {
    const {next,active,course}=this
    if(active&&next)return {id:'ring',name:'Ring '+(this.index+1),position:next.position}
    if(course)return {id:'gate',name:streams[course].name,position:streams[course].rings[0].position}
  }

  stop() {
    this.active=null
    this.course=null
    this.encore=0
  }

  private begin(id:StreamId) {
    this.active=id
    this.course=null
    this.index=1
    this.chain=1
    this.time=this.metre=this.idle=0
    this.caught=[true]
    this.echo=[]
    this.result=undefined
    this.encore=0
  }

  private finish(id:StreamId):Result {
    const previous=this.best[id], rings=this.rings, time=Math.round(this.time*100)/100
    const improved=!previous||rings>previous.rings||rings===previous.rings&&time<previous.time
    const result={id,rings,time,echo:this.echo,stars:streamStars(id,rings),improved,
      lead:previous?previous.time-time:undefined}
    if(improved)this.best[id]={rings,time,echo:this.echo}
    this.active=null
    this.encore=14
    return this.result=result
  }

  /** Follow the boat from one frame to the next. A fast pass can cross a ring
   * between two frames, so test the whole segment against its plane. */
  step(dt:number,from:Vector3,pilot:Pilot,open=true):StreamEvent|undefined {
    const to=pilot.position
    if(!this.active) {
      this.encore=Math.max(0,this.encore-dt)
      if(!open||!dt)return
      const id=streamIds.find(id=>this.crossing(streams[id].rings[0],from,to)<=CATCH)
      if(!id)return
      this.begin(id)
      this.sample(pilot)
      return 'start'
    }
    const id=this.active, {rings,lane}=streams[id]
    this.time+=dt
    this.idle+=dt
    while(this.time*ECHO_RATE>=this.echo.length/5)this.sample(pilot)
    // Advance along the lane, but never past the ring that is still ahead.
    const limit=Math.min(lane.length-1,Math.round(this.index/(rings.length-1)*(lane.length-1))+6)
    let gap=to.distanceTo(lane[this.metre].position)
    for(let i=this.metre+1;i<=limit;i++) {
      const d=to.distanceTo(lane[i].position)
      if(d<gap) {gap=d;this.metre=i}
    }
    const offset=this.crossing(rings[this.index],from,to)
    if(offset<16) {
      const good=offset<=CATCH
      this.caught[this.index++]=good
      this.chain=good?this.chain+1:0
      this.idle=0
      if(this.index===rings.length) {
        this.sample(pilot)
        this.finish(id)
        return 'finish'
      }
      return good?'ring':'miss'
    }
    if(gap>30||this.idle>18) {
      this.active=null
      this.encore=14
      this.result={id,rings:this.rings,time:this.time,echo:[],stars:0,improved:false}
      return 'lost'
    }
  }

  private crossing(ring:Ring,from:Vector3,to:Vector3) {
    const a=side.subVectors(from,ring.position).dot(ring.forward)
    const b=side.subVectors(to,ring.position).dot(ring.forward)
    if(a>=0||b<0)return Infinity
    return hit.lerpVectors(from,to,a/(a-b)).distanceTo(ring.position)
  }

  /** The current runs along the lane and draws a passing hull toward its middle.
   * It turns an idle helm toward the water ahead, not along the bend beside it. */
  carry(pilot:Pilot,dt:number,held:boolean) {
    const p=pilot.position, id=this.active
    const lane=id&&streams[id].lane
    const here=lane&&lane[this.metre]
    const reach=here?1-smooth(5,11,p.distanceTo(here.position)):0
    this.flow+=clamp((held?0:reach)-this.flow,-1.3*dt,2.4*dt)
    pilot.rush=this.flow
    if(!lane||!here||!this.flow) {
      pilot.stream=undefined
      return
    }
    const {water,flow}=this
    side.subVectors(here.position,p)
    side.addScaledVector(here.forward,-side.dot(here.forward))
    water.push.copy(side).multiplyScalar(.85*flow).addScaledVector(here.forward,6.2*flow)
    const ahead=lane[Math.min(lane.length-1,this.metre+LOOKAHEAD)]
    side.subVectors(ahead.position,p)
    if(side.dot(ahead.forward)<3)side.copy(ahead.forward)
    water.heading=Math.atan2(side.x,-side.z)
    water.pitch=Math.atan2(side.y,Math.hypot(side.x,side.z))
    water.strength=flow
    pilot.stream=water
  }

  /** Point out a gate the first time it comes into view. */
  hail(pilot:Pilot):StreamId|undefined {
    if(this.active||this.course)return
    const id=streamIds.find(id=>{
      if(this.best[id]||this.hailed.has(id))return false
      side.subVectors(streams[id].rings[0].position,pilot.position)
      const range=side.length()
      return range<34&&range>5&&side.x*Math.sin(pilot.heading)-side.z*Math.cos(pilot.heading)>.62*range
    })
    if(id)this.hailed.add(id)
    return id
  }

  private sample({position:p,heading,pitch}:Pilot) {
    this.echo.push(Math.round(p.x*20),Math.round(p.y*20),Math.round(p.z*20),Math.round(wrapAngle(heading)*100),Math.round(pitch*100))
  }

  /** Where the best run was at the same moment. */
  ghost(position:Vector3):{heading:number,pitch:number}|undefined {
    const best=this.active&&this.best[this.active]
    if(!best||best.echo.length<10||this.time>best.time)return
    const {echo}=best, last=echo.length/5-1
    // The final sample is taken at the last ring instead of on the beat.
    const beat=this.time*ECHO_RATE, i=Math.min(last-1,Math.floor(beat))
    const span=i===last-1?Math.max(.01,best.time*ECHO_RATE-i):1
    const t=clamp((beat-i)/span), a=i*5, b=a+5
    position.set(mix(echo[a],echo[b],t),mix(echo[a+1],echo[b+1],t),mix(echo[a+2],echo[b+2],t)).multiplyScalar(.05)
    return {heading:echo[a+3]/100+wrapAngle((echo[b+3]-echo[a+3])/100)*t,pitch:mix(echo[a+4],echo[b+4],t)/100}
  }

  save():StreamSave { return {course:this.course,best:this.best} }
  restore(data?:StreamSave) {
    this.stop()
    this.result=undefined
    this.course=validId(data?.course)?data.course:null
    this.best={}
    if(!data?.best||typeof data.best!=='object')return
    for(const [id,run] of Object.entries(data.best)) {
      if(!validId(id)||!run||!Number.isInteger(run.rings)||run.rings<1||run.rings>streams[id].rings.length)continue
      if(!Number.isFinite(run.time)||run.time<=0)continue
      const clean=Array.isArray(run.echo)&&run.echo.length%5===0&&run.echo.every(Number.isFinite)
      this.best[id]={rings:run.rings,time:run.time,echo:clean?run.echo:[]}
    }
  }
}

/** Line up with the first ring, far enough back to build speed. */
export function launch(id:StreamId,pilot:Pilot) {
  const {position,forward}=streams[id].rings[0]
  pilot.home()
  pilot.position.copy(position).addScaledVector(forward,-13)
  pilot.aim(bearing(pilot.position,position),Math.asin(clamp(forward.y,-1,1)))
}
