import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { Bathymetry, Pilot, neutral } from '../src/world/navigation.ts'
import { titanic, START } from '../src/world/chart.ts'
import { frameSubject, stops } from '../src/world/portraits.ts'
import { Survey } from '../src/survey.ts'

test('cable rides stop at each habitat and deliver a stationary sub inside bow scan range',()=>{
  const pilot=new Pilot(), floor=new Bathymetry()
  pilot.ride()
  assert.equal(pilot.cableStop,undefined)
  pilot.position.copy(titanic.position).setY(-4)
  pilot.position.x+=5
  pilot.aim(Math.PI,.6)
  let seconds=0
  for(const stop of [...stops,3800]) {
    pilot.ride()
    assert.equal(pilot.cableStop,stop)
    for(let i=0;pilot.cableStop && i<90*60;i++) {
      pilot.step(neutral(),1/90,floor)
      seconds+=1/90
      assert.ok(-pilot.position.y<=stop)
    }
    assert.equal(-pilot.position.y,stop)
    assert.equal(pilot.speed,0)
    assert.ok(Math.abs(pilot.heading)+Math.abs(pilot.pitch)<.001)
  }
  assert.ok(seconds<100)
  assert.ok(pilot.position.distanceTo(titanic.position)<1)
  assert.equal(pilot.deepest,3800)
  pilot.ride()
  assert.equal(pilot.cableStop,undefined)
})

test('helm input cancels a cable descent immediately and a new ride uses the current depth',()=>{
  const pilot=new Pilot(), floor=new Bathymetry()
  pilot.position.copy(titanic.position).setY(-1600)
  pilot.ride()
  assert.equal(pilot.cableStop,3180)
  for(let i=0;i<180;i++)pilot.step(neutral(),1/90,floor)
  assert.ok(pilot.velocity.y< -40)
  pilot.step({...neutral(),heave:1},1/90,floor)
  assert.equal(pilot.cableStop,undefined)
  assert.ok(pilot.velocity.y>0)
  pilot.ride()
  pilot.aim(.08,0)
  assert.equal(pilot.cableStop,undefined)
  pilot.ride()
  pilot.home()
  assert.equal(pilot.cableStop,undefined)
  assert.deepEqual(pilot.position,START)
})

test('camera favors a clearly visible subject and rewards scale, centering and steady piloting',()=>{
  const camera=new PerspectiveCamera(56,1,.1,120),floor=new Bathymetry()
  camera.position.copy(titanic.position).setY(-420)
  camera.updateMatrixWorld()
  const at=(x,z)=>new Vector3(x,0,z).add(camera.position)
  const comb={id:'comb',position:at(0,-14)}
  const score=(speed=0)=>frameSubject(camera,[comb],speed,floor)?.score
  assert.equal(score(),3)
  assert.equal(score(4),2)
  assert.equal(frameSubject(camera,[{id:'manta',position:at(2,-13)},comb],0,floor).subject,comb)
  comb.position.copy(at(3,-14))
  assert.equal(score(),2)
  comb.position.copy(at(0,-21))
  assert.equal(score(),2)
  comb.position.copy(at(0,-35))
  assert.equal(score(),0)
  comb.position.copy(at(0,5))
  assert.equal(score(),undefined)
  comb.position.copy(at(0,-14))
  floor.add(...at(0,-8).toArray(),1)
  assert.equal(score(),undefined)
})

test('the album keeps the best grade, unlocks Prism for distinct subjects, and supports pre-camera saves',()=>{
  const survey=new Survey()
  const record=(id,stars=3,depth=16)=>survey.keep({id,stars,depth})
  assert.equal(record('aster'),false)
  assert.equal(record('turtle',1),true)
  assert.equal(record('turtle'),true)
  assert.equal(record('turtle',2,24),false)
  assert.equal(survey.portraits.get('turtle').depth,16)
  record('comb',3,420)
  record('comb',3,421)
  assert.equal(survey.prism,false)
  record('angler',3,3180)
  const save=survey.save(0,3180)
  const restored=new Survey()
  restored.restore({...save,portraits:[null,{id:'tang',stars:99,depth:7},{id:'invalid',stars:3,depth:8},{id:'manta',stars:3,depth:-1},...save.portraits]})
  assert.deepEqual(restored.portraits,survey.portraits)
  assert.equal(restored.prism,true)
  assert.equal(restored.animals.size,0)
  restored.restore({found:[],animals:['manta']})
  assert.equal(restored.prism,false)
  assert.equal(restored.portraits.size,0)
  assert.ok(restored.animals.has('manta'))
})

test('a nearby school takes priority over a distant animal and a cropped frame cannot earn three stars',()=>{
  const camera=new PerspectiveCamera(56,1,.1,120),floor=new Bathymetry()
  camera.position.copy(titanic.position).setY(-420)
  camera.updateMatrixWorld()
  const at=(x,z)=>new Vector3(x,0,z).add(camera.position)
  const school={id:'tang',position:at(1.7,-10)}
  const manta={id:'manta',position:at(0,-38)}
  assert.equal(frameSubject(camera,[manta,school],0,floor).subject,school)
  const squid={id:'squid',position:at(0,-12),display:0}
  const view=()=>frameSubject(camera,[squid],0,floor)
  assert.equal(view().score,2)
  assert.match(view().cue,/ping/)
  squid.display=1
  assert.equal(view().score,3)
  camera.aspect=.43
  camera.updateProjectionMatrix()
  assert.ok(view().score<3)
  assert.equal(view().hint,'Back away')
})
