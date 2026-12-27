import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { reef } from './reef.mjs'
import { Pilot, neutral } from '../src/world/navigation.ts'
import { bearing, inChart, START } from '../src/world/chart.ts'
import { clamp, wrapAngle } from '../src/world/math.ts'
import { Survey } from '../src/survey.ts'
import { COMET_GOAL, launch, RING_RADIUS, Slipstreams, streamIds, streamNote, streams, streamStars } from '../src/world/slipstreams.ts'

const floor=await reef()
const dt=1/60

/** Fly a course as a player would. Steer at the next ring, or just hold thrust. */
function fly(id,{boost=false,steer=true,slip=new Slipstreams(),skip=-1,limit=90}={}) {
  const pilot=new Pilot(), from=new Vector3(), events=[]
  const {rings}=streams[id]
  launch(id,pilot)
  let impact=0
  for(let t=0;t<limit;t+=dt) {
    const input=neutral()
    input.thrust=1
    input.boost=boost
    if(steer) {
      const ring=slip.next??rings[0], after=rings[Math.min(rings.length-1,slip.index+1)]
      const gap=pilot.position.distanceTo(ring.position)
      const aim=ring.position.clone().lerp(after.position,clamp(.32-gap/40,0,.32))
      if(slip.active&&slip.index===skip)aim.y+=30
      const rise=Math.atan2(aim.y-pilot.position.y,Math.hypot(aim.x-pilot.position.x,aim.z-pilot.position.z))
      input.steer=clamp(wrapAngle(bearing(pilot.position,aim)-pilot.heading)*3,-1,1)
      pilot.aim(0,clamp((rise-pilot.pitch)*5*dt,-1.6*dt,1.6*dt))
    }
    from.copy(pilot.position)
    slip.carry(pilot,dt,false)
    impact=Math.max(impact,pilot.step(input,dt,floor))
    const event=slip.step(dt,from,pilot)
    if(event)events.push(event)
    if(event==='finish'||event==='lost')break
  }
  return {slip,pilot,events,impact,result:slip.result}
}

test('Every ring stands in open water, clear of rock and wreckage',()=>{
  for(const id of streamIds) {
    const {rings,lane,length}=streams[id]
    assert.ok(rings.length>=18&&length>280,id+' is too short')
    for(const [i,{position:p}] of rings.entries()) {
      assert.ok(inChart(p.x,p.z,4),id+' ring '+(i+1)+' is outside the chart')
      assert.ok(!floor.blocked(p,RING_RADIUS),id+' ring '+(i+1)+' touches the reef')
    }
    assert.ok(lane.every(l=>!floor.blocked(l.position,1.9)),id+' has a passage too tight for the hull')
    const pad=rings[0].position.clone().addScaledVector(rings[0].forward,-13)
    assert.ok(!floor.blocked(pad,1.6),id+' starts inside a rock')
  }
})

test('Gates stay apart and off the starting channel',()=>{
  const gates=streamIds.map(id=>streams[id].rings[0].position)
  for(const [i,a] of gates.entries())for(const b of gates.slice(i+1))assert.ok(a.distanceTo(b)>20)
  for(let z=START.z;z>-32;z--)for(const id of streamIds) {
    const {position}=streams[id].rings[0]
    assert.ok(Math.hypot(position.x,position.z-z)>RING_RADIUS*3,id+' gate blocks the way to Coral Arch')
  }
})

test('A steady pilot can earn three stars on every course without a scrape',()=>{
  for(const id of streamIds) {
    const {events,impact,result}=fly(id)
    assert.equal(events[0],'start',id)
    assert.equal(result?.stars,3,id+' was finished with '+result?.rings+' rings')
    assert.ok(impact<1.5**2,id+' hits something on the racing line')
    assert.ok(result.time>18&&result.time<45,id+' takes '+result?.time+' s')
  }
})

test('The current carries a pilot who only holds thrust, and boosting asks for steering',()=>{
  for(const id of streamIds) {
    const ride=fly(id,{steer:false})
    assert.equal(ride.events.at(-1),'finish',id+' loses a relaxed pilot')
    assert.ok(ride.result.rings>=streams[id].rings.length*.6)
    const wild=fly(id,{steer:false,boost:true})
    assert.ok(wild.events.at(-1)==='lost'||wild.result.rings<ride.result.rings,id+' can be won without steering')
  }
})

test('A missed ring breaks the chain but not the run',()=>{
  const {slip,events,result}=fly('whale',{skip:6})
  assert.equal(events.filter(e=>e==='miss').length,1)
  assert.equal(slip.caught[6],false)
  assert.equal(result.rings,streams.whale.rings.length-1)
  assert.equal(result.stars,2)
  assert.equal(slip.chain,streams.whale.rings.length-7)
  assert.equal(slip.again,'whale')
})

test('The best run becomes an echo to chase',()=>{
  const slip=new Slipstreams()
  const first=fly('arch',{slip}).result
  assert.equal(first.lead,undefined)
  assert.ok(first.improved)
  const best=slip.best.arch
  const faster=fly('arch',{slip,boost:true})
  assert.ok(faster.result.improved&&faster.result.lead>5)
  assert.notEqual(slip.best.arch,best)
  const slower=fly('arch',{slip}).result
  assert.ok(!slower.improved&&slower.lead< -5)
  assert.equal(slip.best.arch.time,faster.result.time)

  // The recording follows the lane for the whole run.
  slip.active='arch'
  const at=new Vector3(), {lane}=streams.arch
  for(let t=0;t<=slip.best.arch.time;t+=.05) {
    slip.time=t
    const pose=slip.ghost(at)
    assert.ok(pose&&Number.isFinite(pose.heading+pose.pitch))
    assert.ok(Math.min(...lane.map(l=>l.position.distanceTo(at)))<6,'echo leaves the lane at '+t.toFixed(1)+' s')
  }
  assert.ok(at.distanceTo(streams.arch.rings.at(-1).position)<RING_RADIUS+.5)
  slip.time=slip.best.arch.time+.1
  assert.equal(slip.ghost(at),undefined)
})

test('A fast frame cannot skip a ring, and crossing backwards does not start a run',()=>{
  const {rings:[gate]}=streams.kelp
  const slip=new Slipstreams(), pilot=new Pilot()
  const before=gate.position.clone().addScaledVector(gate.forward,-4)
  pilot.position.copy(gate.position).addScaledVector(gate.forward,4)
  assert.equal(slip.step(.24,pilot.position.clone(),{...pilot,position:before}),undefined)
  assert.equal(slip.step(.24,before,pilot,false),undefined)
  assert.equal(slip.step(.24,before,pilot),'start')
  assert.equal(slip.rings,1)
})

test('Leaving the current ends the run quietly',()=>{
  const slip=new Slipstreams(), pilot=new Pilot()
  const {rings:[gate]}=streams.court
  const start=()=>{
    const before=gate.position.clone().addScaledVector(gate.forward,-1)
    pilot.position.copy(gate.position).addScaledVector(gate.forward,1)
    assert.equal(slip.step(dt,before,pilot),'start')
  }
  start()
  let event
  for(let t=0;t<30&&!event;t+=dt)event=slip.step(dt,pilot.position,pilot)
  assert.equal(event,'lost')
  assert.deepEqual(slip.best,{})
  start()
  const p=pilot.position.clone()
  pilot.position.y+=40
  assert.equal(slip.step(dt,p,pilot),'lost')
  assert.equal(slip.active,null)
})

test('Notes climb with the chain and start over after a miss',()=>{
  for(const id of streamIds) {
    const {rings,climb,motif}=streams[id]
    const notes=rings.map((_,i)=>streamNote(id,i+1))
    assert.ok(notes.every(n=>n>=0&&n<=36&&[0,2,4,7,9].includes(n%12)),id+' leaves the scale')
    assert.ok((notes[motif.length*3]-notes[0])*climb>0)
    assert.equal(streamNote(id,0),notes[0])
  }
})

test('Stars reward a full chain and unlock the Comet hull',()=>{
  const total=streams.arch.rings.length
  assert.deepEqual([0,1,Math.ceil(total*.8),total].map(n=>streamStars('arch',n)),[0,1,2,3])
  const survey=new Survey()
  assert.ok(COMET_GOAL<streamIds.length*3)
  for(const id of streamIds.slice(0,COMET_GOAL/3)) {
    assert.ok(!survey.streams.comet)
    survey.streams.best[id]={rings:streams[id].rings.length,time:20,echo:[]}
  }
  assert.ok(survey.streams.comet)
})

test('Best runs and the chosen gate survive a save, and damaged saves are ignored',()=>{
  const survey=new Survey()
  fly('kelp',{slip:survey.streams})
  survey.streams.course='rift'
  const saved=JSON.parse(JSON.stringify(survey.save(0,16)))
  assert.ok(JSON.stringify(saved.streams).length<9000,'an echo should stay small')
  const copy=new Survey()
  copy.restore(saved)
  assert.deepEqual(copy.streams.best,saved.streams.best)
  assert.equal(copy.streams.course,'rift')
  assert.equal(copy.guidance(START,[]).point.id,'gate')
  copy.restore({...saved,streams:{course:'nowhere',best:{
    kelp:{rings:99,time:3,echo:[]},arch:{rings:4,time:-1,echo:[]},wreck:null,moon:{rings:3,time:9,echo:[]},
    whale:{rings:9,time:22,echo:[1,2,'x']}
  }}})
  assert.equal(copy.streams.course,null)
  assert.deepEqual(copy.streams.best,{whale:{rings:9,time:22,echo:[]}})
  copy.restore({found:[],animals:[]})
  assert.deepEqual(copy.streams.best,{})
})

test('A run takes the marker, then hands the course back',()=>{
  const survey=new Survey()
  const {streams:slip}=survey
  survey.tide.course='shoal'
  assert.equal(survey.guidance(START,[]).point.id,'feeding')
  const {rings:[gate,second]}=streams.arch
  const pilot=new Pilot()
  const before=gate.position.clone().addScaledVector(gate.forward,-1)
  pilot.position.copy(gate.position).addScaledVector(gate.forward,1)
  slip.step(dt,before,pilot)
  assert.equal(survey.guidance(pilot.position,[]).point.id,'ring')
  assert.deepEqual(survey.guidance(pilot.position,[]).point.position,second.position)
  slip.stop()
  assert.equal(survey.guidance(START,[]).point.id,'feeding')
})

test('Kestrel returns to its usual handling outside a stream',()=>{
  const slip=new Slipstreams(), pilot=new Pilot()
  slip.carry(pilot,dt,false)
  assert.equal(pilot.stream,undefined)
  const {pilot:rider}=fly('whale')
  assert.ok(rider.rush>.8)
  for(let i=0;i<120;i++)slip.carry(rider,dt,false)
  const calm=new Slipstreams()
  for(let i=0;i<120;i++)calm.carry(rider,dt,false)
  assert.equal(rider.rush,0)
  assert.equal(rider.stream,undefined)
})
