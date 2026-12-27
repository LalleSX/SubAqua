import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { Survey, RECHARGE } from '../src/survey.ts'
import { START, trench, species, sites } from '../src/world/chart.ts'
import { Bathymetry, Pilot, neutral } from '../src/world/navigation.ts'
import { Tide, currentReading, phases, grounds, phaseSeconds, feedingRange } from '../src/world/tides.ts'

test('a cycle has two quiet periods and two opposing currents, including at the wrap',()=>{
  const t=new Tide()
  const first=t.water.clone()
  assert.equal(t.phase,'flood')
  assert.equal(t.next,'high')
  assert.equal(t.remaining,phaseSeconds/2)
  assert.equal(currentReading(first),'S · 1.2 m/s')
  t.step(phaseSeconds,START)
  assert.equal(t.phase,'high')
  assert.equal(currentReading(t.water),'Still water')
  t.step(phaseSeconds,START)
  assert.equal(currentReading(t.water),'N · 1.2 m/s')
  assert.equal(t.water.clone().add(first).length(),0)
  t.step(phaseSeconds,START)
  assert.equal(t.phase,'low')
  assert.equal(t.water.length(),0)
  t.step(phaseSeconds,START)
  assert.ok(t.water.equals(first))
  const point=new Vector3()
  assert.ok(t.sample(new Vector3(54,-16,30),point).x>.4)
  assert.ok(t.sample(new Vector3(0,-2,0),point).length()<first.length()/2)
  for(const d of [8,420,1480,2430,3180,3800])
    assert.equal(t.sample(new Vector3(trench.x,-d,trench.z),point).length(),0)
  assert.equal(t.sample(new Vector3(11,-100,-199),point).length(),0)
})

test('feeding groups move continuously, and sonar can reach every phase from open water',()=>{
  const t=new Tide(), bed=new Bathymetry()
  const positions=grounds.map(id=>t.grounds[id].clone())
  for(let n=0;n<4*phaseSeconds*4;n++) {
    t.step(.25,START)
    for(const [i,id] of grounds.entries()) {
      const p=t.grounds[id]
      assert.ok(positions[i].distanceTo(p)<.5,id+' jumped')
      assert.ok(!bed.blocked(p,1.35),id+' entered terrain')
      assert.equal(t.nearby(p),id)
      positions[i].copy(p)
    }
  }
  for(const id of grounds) {
    const centers=[]
    for(const phase of phases) {
      t.choose(phase)
      const p=t.grounds[id]
      assert.ok(centers.every(previous=>previous.distanceTo(p)>8))
      centers.push(p.clone())
    }
  }
})

test('idle trim holds station, free drift matches water, and thrust is rewarded downstream',()=>{
  const bed=new Bathymetry(), tide=new Tide()
  function steer(heading,thrust,glide,water=tide.water) {
    const pilot=new Pilot()
    pilot.heading=heading
    const input={...neutral(),thrust}
    for(let i=0;i<120;i++)pilot.step(input,1/60,bed,water,glide)
    return pilot
  }
  assert.ok(steer(0,0,false).position.equals(START))
  const drifting=steer(0,0,true)
  assert.ok(drifting.position.z>1.8)
  assert.ok(drifting.velocity.distanceTo(tide.water)<.01)
  const calm=steer(0,1,false,new Vector3()).travel
  assert.ok(steer(0,1,false).travel<calm-1)
  assert.ok(steer(Math.PI,1,false).travel>calm+1)
  const cable=new Pilot()
  cable.position.set(trench.x,-8,trench.z)
  cable.ride()
  for(let i=0;i<60;i++)cable.step(neutral(),1/60,bed,tide.water,true)
  assert.equal(cable.position.z,trench.z)
  assert.ok(cable.position.y< -30)
})

test('one bearing from the reef reaches the cable through a range of crosscurrents',()=>{
  const floor=new Bathymetry(), s=new Survey()
  s.target='titanic'
  for(let second=0;second<4*phaseSeconds;second+=5) {
    const pilot=new Pilot(), p=pilot.position
    const input=neutral()
    s.tide.choose('low')
    s.tide.step(second,p)
    pilot.face(s.guidance(p,[]).point.position)
    for(let i=0;i<28*90;i++) {
      if(i===180)input.thrust=1
      s.tide.step(1/90,p)
      pilot.step(input,1/90,floor,s.tide.water)
      if(Math.hypot(p.x-trench.x,p.z-trench.z)<4)break
    }
    input.thrust=0
    for(let i=0;i<180;i++)pilot.step(input,1/90,floor,s.tide.water)
    assert.ok(s.guidance(p,[]).descending,'missed the line starting at '+second+' s')
  }
})

test('a feeding scan records the phase at transmission and resumes the original course',()=>{
  const s=new Survey(), t=s.tide
  s.target='forest'
  t.course='shoal'
  t.step(phaseSeconds/2-.2,START)
  assert.equal(s.guidance(START,[]).point.name,species.shoal.name)
  const p=t.grounds.shoal.clone()
  const sprat={id:'shoal',position:p.clone(),feeding:true}
  assert.equal(s.guidance(p,[sprat]).near.id,'feeding')
  assert.ok(s.ping(p,[sprat]))
  t.step(.5,p)
  assert.equal(t.phase,'high')
  assert.equal(s.step(.5),null)
  assert.equal(t.log.size,0)
  assert.deepEqual(s.step(.3).feeding,{phase:'flood',ground:'shoal'})
  assert.ok(t.log.has('flood-shoal'))
  assert.equal(t.course,null)
  assert.equal(s.guidance(START,[]).point.id,'forest')
  t.course='jelly'
  assert.equal(s.guidance(START,[]).point.position.y,-2)
  assert.equal(s.guidance(t.grounds.jelly,[]).point.id,'feeding')
})

test('the tide log needs a real feeding contact, with one entry per species and phase',()=>{
  const s=new Survey(), t=s.tide
  const g=t.grounds.shoal
  const pulse=(p,id,feeding=true)=>{
    assert.ok(s.ping(p,[{id,position:t.grounds[id],feeding}]))
    return s.step(RECHARGE)
  }
  const edge=g.clone().setX(-feedingRange)
  assert.ok(!pulse(edge,'shoal',false).feeding)
  assert.equal(pulse(g.clone().setX(feedingRange+.01),'shoal').feeding,undefined)
  assert.equal(pulse(edge,'turtle').feeding,undefined)
  const both=pulse(sites[0].position,'shoal')
  assert.equal(both.site,'arch')
  assert.ok(both.feeding)
  assert.equal(pulse(g,'shoal').feeding,undefined)
  assert.equal(t.log.size,1)
  for(const phase of phases) {
    t.choose(phase)
    for(const id of grounds) {
      assert.ok(!t.complete)
      pulse(t.grounds[id],id)
    }
  }
  assert.equal(t.log.size,12)
  assert.ok(t.complete)
})

test('tide saves round trip, reject unknown entries and leave older expeditions intact',()=>{
  const s=new Survey(), restored=new Survey()
  s.tide.choose('ebb')
  s.tide.step(12.345,START)
  s.tide.course='turtle'
  s.tide.glide=true
  s.tide.log.add('flood-shoal')
  const save=s.save(0,16)
  restored.restore(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(restored.tide.save(),s.tide.save())
  restored.restore({...save,tide:{position:Infinity,course:'aster',log:['high-jelly','high-jelly','unknown'],glide:1}})
  assert.deepEqual(restored.tide.save(),{position:1.5,course:null,log:['high-jelly'],glide:false})
  restored.restore({animals:['manta'],found:['arch']})
  assert.deepEqual(restored.tide.save(),new Tide().save())
  assert.ok(restored.animals.has('manta')&&restored.found.has('arch'))
  s.research.start('passage')
  restored.restore(s.save(0,16))
  assert.equal(restored.tide.course,null)
  assert.equal(restored.guidance(START,[]).point.id,'research')
})
