import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { reef } from './reef.mjs'
import { Pilot, neutral } from '../src/world/navigation.ts'
import { bearing, PING_RANGE, START } from '../src/world/chart.ts'
import { JOIN_RANGE, NAME_DISTANCE, Pod, POD_FLOOR } from '../src/world/pod.ts'
import { streamIds, streams } from '../src/world/slipstreams.ts'
import { Survey } from '../src/survey.ts'

const floor=await reef()
const dt=1/60, eye=new Vector3()

/** Run both the boat and the pod, and check every body on every frame. */
function dive(pod,pilot,seconds,{input={},open=true,move,each}={}) {
  const events=[], seen={leaps:0,landings:0,highest:-Infinity,nearest:Infinity,closest:Infinity}
  for(let t=0;t<seconds;t+=dt) {
    if(move)move(t)
    else pilot.step({...neutral(),...input},dt,floor)
    eye.set(-Math.sin(pilot.heading)*12,3,Math.cos(pilot.heading)*12).add(pilot.position)
    events.push(...pod.step(dt,pilot,floor,eye,open))
    for(const d of pod.members) {
      const {x,y,z}=d.position
      assert.ok([x,y,z,d.yaw,d.pitch,d.roll,d.bend,d.arch,d.stroke].every(Number.isFinite))
      assert.ok(y<0||d.act==='air','only a leap leaves the water')
      if(y<-1.2&&d.act!=='air')assert.ok(!floor.blocked(d.position,.35),'a dolphin is inside a rock at '+[x,y,z].map(Math.round))
      seen.highest=Math.max(seen.highest,y)
      seen.closest=Math.min(seen.closest,d.position.distanceTo(pilot.position))
    }
    for(const s of pod.splashes)s.out?seen.leaps++:seen.landings++
    seen.nearest=Math.min(seen.nearest,pod.center.distanceTo(pilot.position))
    if(each?.(t)===false)break
  }
  return {events,...seen}
}
const near=(pod,pilot)=>pod.center.distanceTo(pilot.position)

test('The pod passes the starting channel early on, and clears the reef on a full circuit',()=>{
  const pod=new Pod(), pilot=new Pilot()
  assert.ok(dive(pod,pilot,20).nearest<26)
  const lap=dive(pod,pilot,130)
  assert.ok(lap.leaps>8&&lap.highest<4.2)
  assert.deepEqual(lap.events,[],'an idle boat should be left alone')
  assert.equal(pod.met,false)
})

test('A ping brings them over. They answer, look in, and swim on after a while',()=>{
  const pod=new Pod(), pilot=new Pilot()
  dive(pod,pilot,8)
  assert.ok(pod.call(pilot.position))
  const visit=dive(pod,pilot,14)
  assert.deepEqual(visit.events,['answer','meet'])
  assert.equal(pod.mood,'play')
  assert.ok(near(pod,pilot)<6)
  assert.ok(visit.closest>2,'they should not swim through the hull')
  dive(pod,pilot,30)
  assert.equal(pod.mood,'roam')
  assert.ok(near(pod,pilot)>30)
  pod.call(pilot.position)
  assert.deepEqual(dive(pod,pilot,14).events,['answer','join'],'the introduction happens once')
})

test('A ping does not reach past the sonar, below the shelf or a closed encounter',()=>{
  const pod=new Pod(), pilot=new Pilot()
  assert.equal(pod.call(pilot.position),false,'the pod has not been placed yet')
  dive(pod,pilot,1)
  const far=pod.center.clone().setY(-9)
  far.x+=PING_RANGE+20
  assert.equal(pod.call(far),false)
  assert.equal(pod.call(pod.center.clone().setY(POD_FLOOR-1)),false)
  pod.call(pilot.position)
  dive(pod,pilot,6)
  assert.equal(pod.mood,'play')
  // A quiet study sends them away again.
  dive(pod,pilot,10,{open:false})
  assert.equal(pod.mood,'roam')
})

test('They race a boosting boat, keep station beside it and stop when it stops',()=>{
  const pod=new Pod(), pilot=new Pilot()
  dive(pod,pilot,10)
  pilot.position.copy(pod.center).add(new Vector3(8,-1,18))
  pilot.position.y=-5
  pilot.aim(bearing(pilot.position,new Vector3(0,-5,60)),0)
  assert.ok(near(pod,pilot)<JOIN_RANGE)
  const cruise=dive(pod,pilot,1.5,{input:{thrust:1}})
  assert.deepEqual(cruise.events,[],'cruising is not an invitation')
  let widest=0
  const race=dive(pod,pilot,7,{input:{thrust:1,boost:true},each:t=>{if(t>3)widest=Math.max(widest,near(pod,pilot))}})
  assert.deepEqual(race.events,['meet'])
  assert.equal(pod.mood,'ride')
  assert.ok(widest<13,'the pod trailed '+widest.toFixed(1)+' m away')
  assert.ok(pod.ridden>50&&race.leaps>1)
  dive(pod,pilot,5)
  assert.equal(pod.mood,'play')
})

test('They follow a slipstream through the arch without touching the rock',()=>{
  for(const id of streamIds.filter(id=>id!=='rift')) {
    const pod=new Pod(), pilot=new Pilot(), {lane}=streams[id]
    pilot.position.copy(lane[0].position)
    dive(pod,pilot,1)
    for(const d of pod.members)d.position.copy(lane[0].position).y+=3
    pod.step(dt,pilot,floor,eye)
    let far=0
    dive(pod,pilot,lane.length/14-.2,{move:t=>{
      const {position,forward}=lane[Math.min(lane.length-1,Math.floor(t*14))]
      pilot.position.copy(position)
      pilot.velocity.copy(forward).multiplyScalar(14)
      pilot.heading=Math.atan2(forward.x,-forward.z)
      pilot.pitch=Math.asin(forward.y)
    },each:t=>{if(t>4)far=Math.max(far,near(pod,pilot))}})
    assert.equal(pod.mood,'ride',id)
    assert.ok(far<20,id+' left the pod '+far.toFixed(1)+' m behind')
  }
})

test('They turn back for air above the rift',()=>{
  const pod=new Pod(), pilot=new Pilot()
  dive(pod,pilot,8)
  pod.call(pilot.position)
  dive(pod,pilot,8)
  pilot.position.set(0,POD_FLOOR-4,-170)
  dive(pod,pilot,.1)
  assert.equal(pod.mood,'roam')
  dive(pod,pilot,40)
  assert.ok(pod.center.y> -20)
})

test('A boat at the surface gets a show, every leap with a landing',()=>{
  const pod=new Pod(), pilot=new Pilot()
  pilot.position.set(-20,-1.65,30)
  dive(pod,pilot,3)
  pod.call(pilot.position)
  dive(pod,pilot,16,{input:{heave:1}})
  const show=dive(pod,pilot,12,{input:{heave:1}})
  assert.ok(pilot.peek===1&&show.leaps>=7,show.leaps+' leaps')
  assert.ok(Math.abs(show.leaps-show.landings)<=pod.members.length)
  assert.ok(show.highest>2&&show.highest<4.2)
})

test('After half a kilometre together they know the boat, and come from anywhere',()=>{
  const pod=new Pod(), pilot=new Pilot()
  dive(pod,pilot,8)
  pod.call(pilot.position)
  dive(pod,pilot,6)
  pod.ridden=NAME_DISTANCE-5
  assert.equal(pod.named,false)
  const events=dive(pod,pilot,3,{input:{thrust:1,boost:true}}).events
  assert.deepEqual(events,['named'])
  dive(pod,pilot,3)
  pilot.position.set(120,-5,-40)
  dive(pod,pilot,1)
  for(const d of pod.members)d.position.set(-110,-6,-20)
  dive(pod,pilot,1)
  assert.ok(near(pod,pilot)>PING_RANGE)
  assert.ok(pod.call(pilot.position))
  assert.ok(near(pod,pilot)<100,'they turn up at the edge of sight')
  dive(pod,pilot,16)
  assert.ok(near(pod,pilot)<8)
})

test('Friendship is saved, survives odd data and clears with the expedition',()=>{
  const a=new Survey(), b=new Survey()
  a.pod.met=true
  a.pod.ridden=612.4
  const save=JSON.parse(JSON.stringify(a.save(0,16)))
  b.restore(save)
  assert.ok(b.pod.met&&b.pod.named)
  assert.equal(b.pod.ridden,612)
  for(const pod of [undefined,null,{met:'yes',ridden:'far'},{ridden:-40},{ridden:null}]) {
    b.restore({...save,pod})
    assert.ok(!b.pod.met&&!b.pod.named&&b.pod.ridden===0,JSON.stringify(pod))
  }
  a.restore({found:[],animals:[]})
  assert.equal(a.pod.ridden,0)
  assert.equal(START.y,-16)
})
