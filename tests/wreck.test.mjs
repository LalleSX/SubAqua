import test from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { Survey, RECHARGE } from '../src/survey.ts'
import { titanic, START, songSites } from '../src/world/chart.ts'

const stops=['hold','stairs','saloon','boilers','engines']
const station=index=>new Vector3(titanic.position.x,-3809,titanic.position.z-[23,73,94,110,163][index])
function bow() {
  const survey=new Survey()
  survey.target=titanic.id
  survey.ping(titanic.position,[])
  assert.equal(survey.step(RECHARGE).site,titanic.id)
  return survey
}

test('the bow survey guides the helm over the deck, down the hatch and through the wreck',()=>{
  const survey=bow()
  const guide=p=>survey.guidance(p,[]).point
  const rise=guide(titanic.position)
  assert.ok(rise.position.y> -3798)
  const hatch=guide(rise.position)
  assert.equal(hatch.position.z,station(0).z)
  assert.ok(hatch.position.y> -3798)
  assert.deepEqual(guide(hatch.position).position,station(0))
  for(const [i,id] of stops.entries()) {
    const p=station(i)
    assert.equal(survey.guidance(p,[]).near.id,id)
    assert.ok(survey.ping(p,[]))
    assert.equal(survey.recording,id)
    p.copy(START)
    assert.equal(survey.step(.5),null)
    assert.equal(survey.rooms.size,i)
    assert.equal(survey.step(RECHARGE).room.id,id)
    assert.equal(guide(station(i))?.id,stops[i+1])
  }
  assert.ok(survey.wreckComplete)
  assert.equal(survey.target,null)
  assert.equal(survey.complete,false)
  assert.deepEqual([...survey.found],[titanic.id])
})

test('interior echoes require close range, work out of order and never replace a manual reef course',()=>{
  const survey=bow()
  survey.target='bones'
  const deck=station(3).setY(-3804.5)
  assert.equal(survey.guidance(deck,[]).near,undefined)
  survey.ping(deck,[])
  assert.equal(survey.step(RECHARGE).room,undefined)
  for(const i of [3,0,4,1,2]) {
    const p=station(i)
    survey.ping(p,[])
    assert.equal(survey.step(RECHARGE).room.id,stops[i])
    assert.equal(survey.target,'bones')
    survey.ping(p,[])
    assert.equal(survey.recording,null)
    assert.equal(survey.step(RECHARGE).room,undefined)
  }
  assert.equal(survey.rooms.size,5)
  for(const s of songSites) {
    survey.ping(s.position,[])
    survey.step(RECHARGE)
  }
  assert.ok(survey.trackingCall && survey.wreckComplete)
})

test('a wreck survey resumes after reload, tolerates old saves and clears on reset',()=>{
  const survey=bow()
  survey.ping(station(0),[])
  survey.step(RECHARGE)
  const copy=new Survey()
  copy.restore(JSON.parse(JSON.stringify(survey.save(4000,3809))))
  assert.deepEqual([...copy.rooms],['hold'])
  assert.equal(copy.guidance(station(0),[]).point.id,'stairs')
  assert.equal(copy.guidance(START,[]).point.id,titanic.id)
  copy.restore({found:['titanic'],animals:[],rooms:['engines',null,'fake','engines',4]})
  assert.deepEqual([...copy.rooms],['engines'])
  copy.ping(station(2),[])
  copy.restore({found:['titanic'],animals:[],target:null})
  assert.equal(copy.rooms.size,0)
  assert.equal(copy.step(RECHARGE),null)
  assert.equal(copy.guidance(station(0).setY(-3795),[]).point,undefined)
  copy.restore({found:[],animals:[]})
  assert.equal(copy.target,'arch')
  assert.equal(copy.wreckComplete,false)
})
