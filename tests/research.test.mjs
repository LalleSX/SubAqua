import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { PerspectiveCamera, Vector3 } from 'three'
import { Survey } from '../src/survey.ts'
import { START, PING_SPEED } from '../src/world/chart.ts'
import { Bathymetry } from '../src/world/navigation.ts'
import { focusTargets, frameSubject } from '../src/world/portraits.ts'
import { Research, migration, studies } from '../src/world/research.ts'

const observation=(r,score=3)=>({subject:r.contact,score})
const photo=(r,stars=3)=>({id:r.contact.id,stars,depth:Math.round(-r.origin.y)})
function watch(r,seconds,{p=START,speed=0,night=true,lights=false,frame=observation(r)}={}) {
  for(let i=0;i<Math.round(seconds*60);i++)r.step(1/60,p,speed,night,lights,frame)
}

test('the wheel needs a live echo and steady observation of the assigned school',()=>{
  const survey=new Survey(),r=survey.research
  survey.target='bones'
  r.start('wheel')
  assert.equal(survey.guidance(START,[]).point.position,r.origin)
  assert.ok(survey.ping(new Vector3(80,-10,0),[]))
  watch(r,1)
  assert.equal(r.stage,0)
  assert.equal(survey.ping(START,[]),false)
  survey.step(3)
  assert.ok(survey.ping(START,[]))
  r.step(START.distanceTo(r.origin)/PING_SPEED-.01,START,0,true,false)
  assert.equal(r.stage,0)
  watch(r,.1)
  assert.equal(r.stage,1)
  watch(r,5,{frame:{subject:{...r.contact},score:3}})
  watch(r,5,{speed:5})
  watch(r,5,{frame:observation(r,1)})
  assert.equal(r.formation,0)
  watch(r,2)
  assert.ok(Math.abs(r.formation-.5)<.01)
  watch(r,2.7)
  assert.equal(r.ready,true)
  assert.equal(r.record({...photo(r),depth:NaN}),false)
  assert.equal(r.record({...photo(r),id:'turtle'}),false)
  assert.equal(r.record(photo(r,1)),false)
  watch(r,7)
  assert.equal(r.ready,false,'missing the flash must leave the study open')
  assert.equal(r.record(photo(r)),false)
  watch(r,5.3)
  assert.ok(r.record(photo(r,2)))
  assert.equal(r.active,null)
  assert.equal(r.total,1)
  assert.equal(survey.guidance(START,[]).point.id,'bones')
  assert.equal(survey.phrases,0)
  r.start('wheel')
  assert.equal(r.stage,0)
  assert.equal(r.total,1,'repeating a study retains its badge')
})

test('camera locks on the actual tag even with a closer turtle of the same species',()=>{
  const camera=new PerspectiveCamera(60,1,.1,100), floor=new Bathymetry()
  camera.position.copy(START)
  camera.updateMatrixWorld()
  const near={id:'turtle',position:new Vector3(0,-16,-7)}
  const tag={id:'turtle',position:new Vector3(.3,-16,-10)}
  assert.equal(focusTargets(START,[near,tag],floor,tag)[0],tag)
  assert.equal(frameSubject(camera,[near,tag],0,floor,tag).subject,tag)
  floor.add(0,-16,-8.5,.8)
  assert.equal(focusTargets(START,[near,tag],floor,tag)[0],near)
  assert.equal(frameSubject(camera,[near,tag],0,floor,tag).subject,near)
})

test('tag 07 waits for the pilot, resumes the same leg after a save, then dives to feed',()=>{
  const r=new Research()
  r.start('passage')
  watch(r,1.1)
  r.step(0,START,0,true,false)
  watch(r,.1,{frame:null})
  watch(r,1.2)
  assert.equal(r.stage,0)
  watch(r,1.1)
  assert.equal(r.stage,1)
  watch(r,20,{frame:null})
  assert.ok(r.travel>0&&r.travel<.5)
  const progress=r.travel
  watch(r,6,{frame:null})
  assert.equal(r.travel,progress)
  const resumed=new Research()
  resumed.restore(JSON.parse(JSON.stringify(r.save())))
  assert.equal(resumed.active,'passage')
  assert.equal(resumed.travel,progress)
  assert.ok(resumed.origin.distanceTo(migration.getPointAt(progress))<.01)
  const pilot=new Vector3()
  for(let i=0;i<350&&resumed.stage===1;i++) {
    pilot.copy(resumed.origin)
    pilot.x-=8
    resumed.step(.1,pilot,3,false,true)
  }
  assert.equal(resumed.travel,1)
  assert.equal(resumed.stage,2)
  assert.equal(resumed.ready,false)
  watch(resumed,1,{p:pilot})
  assert.ok(resumed.origin.y<migration.points.at(-1).y-1)
  assert.ok(resumed.record(photo(resumed)))
})

test('a long crossing stays above the ridge until the final approach',()=>{
  const s=new Survey(),r=s.research
  const p=new Vector3(54,-11,47)
  r.start('veil')
  watch(r,.1,{p})
  assert.ok(r.cue(false,true,false).rise)
  assert.equal(s.guidance(p,[]).point.position.y,-2)
  p.set(-30,-2,-110)
  watch(r,.1,{p})
  assert.equal(r.cue(false,true,false).action,'align')
  assert.equal(s.guidance(p,[]).point.position.y,-2)
  p.z=-120
  watch(r,.1,{p})
  assert.equal(s.guidance(p,[]).point.position,r.origin)
  p.z=-115
  watch(r,.1,{p})
  assert.equal(s.guidance(p,[]).point.position,r.origin,'drifting back a few metres should not reverse the dive')
})

test('pausing never breaks a tag reading or reveals a nocturnal animal',()=>{
  const r=new Research()
  r.start('passage')
  watch(r,1.2)
  r.step(0,START,0,true,false)
  watch(r,.9)
  assert.equal(r.stage,1)
  r.start('veil')
  const p=r.origin.clone()
  p.z+=15
  r.step(0,p,0,true,false)
  assert.equal(r.stage,0)
  watch(r,6,{p})
  assert.ok(r.ready)
  r.lightChanged(true,true)
  assert.equal(r.record(photo(r)),false,'headlights interrupt the display even before the next frame')
})

test('the veil ray reacts to night, light, approach speed, close range and local sonar',()=>{
  const r=new Research()
  r.start('veil')
  const p=r.origin.clone()
  p.z+=14
  watch(r,8,{p,night:false})
  assert.equal(r.visible,false)
  assert.equal(r.stage,0)
  watch(r,8,{p,lights:true})
  assert.equal(r.stage,1)
  assert.equal(r.visible,false)
  watch(r,3.5,{p})
  assert.equal(r.visible,true)
  assert.equal(r.sighting,undefined,'the ray must emerge before it can earn a portrait')
  watch(r,2.5,{p})
  assert.equal(r.sighting,r.contact)
  assert.ok(r.ready)
  r.ping(START)
  assert.ok(r.ready,'a distant ping should not disturb the drift')
  r.ping(p)
  assert.equal(r.sighting,undefined)
  assert.equal(r.ready,false)
  watch(r,1.3,{p})
  assert.equal(r.visible,false)
  for(const disruption of [{lights:true},{p:r.origin.clone()},{speed:6},{night:false}]) {
    watch(r,8,{p})
    assert.ok(r.ready)
    watch(r,1.2,{p,...disruption})
    assert.equal(r.visible,false)
    assert.equal(r.ready,false)
    assert.equal(r.stage,2,'a startled animal can be approached again')
  }
  watch(r,8,{p})
  assert.ok(r.record(photo(r)))
  assert.equal(r.evidence.veil.id,'veil')
})

test('research tolerates old and malformed saves, switching studies and a full reset',()=>{
  const survey=new Survey(), r=survey.research
  const p=studies.veil.origin.clone()
  p.z+=15
  r.start('veil')
  watch(r,6,{p})
  assert.ok(r.record({...photo(r),sessionOnly:true}))
  r.start('wheel')
  r.ping(START)
  watch(r,1)
  r.start('passage')
  r.stop()
  const restored=new Survey()
  restored.restore(JSON.parse(JSON.stringify(survey.save(20,40))))
  assert.deepEqual(restored.research.save(),r.save())
  restored.research.start('wheel')
  assert.equal(restored.research.stage,1)
  restored.restore({found:[],animals:[],research:{active:'constructor',steps:{wheel:3,veil:99,passage:-7},
    evidence:{wheel:{id:'turtle',depth:5,stars:3},passage:null,veil:{id:'veil',depth:5,stars:9}},travel:Infinity}})
  assert.equal(restored.research.total,0)
  assert.equal(restored.research.active,null)
  assert.deepEqual(restored.research.steps,{wheel:0,passage:0,veil:0})
  survey.restore({found:[],animals:[]})
  assert.deepEqual(r.save(),new Research().save())
  assert.equal(r.encounter,null)
})
