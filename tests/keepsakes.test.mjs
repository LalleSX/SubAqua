import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Vector3 } from 'three'
import { reef } from './reef.mjs'
import { Pilot, neutral } from '../src/world/navigation.ts'
import { bearing, PING_SPEED, sites, START } from '../src/world/chart.ts'
import { GLINT_RANGE, GLINT_TIME, Keepsakes, keepsakes, RECOVER_RANGE } from '../src/world/keepsakes.ts'
import { Pod, POD_FLOOR } from '../src/world/pod.ts'
import { Survey } from '../src/survey.ts'

const floor=await reef()
const dt=1/60, eye=new Vector3()
const rest=keepsakes.slice(0,-1), letter=keepsakes.at(-1)

test('Kestrel can come within reach of every keepsake from open water',()=>{
  const p=new Vector3(), way=new Vector3()
  for(const {id,position} of keepsakes) {
    let clear=false
    for(let a=0;a<16&&!clear;a++)for(let r=0;r<5&&!clear;r+=.5)for(let up=.5;up<5&&!clear;up+=.5) {
      p.set(Math.sin(a*Math.PI/8)*r,up,Math.cos(a*Math.PI/8)*r).add(position)
      p.y=Math.min(p.y,-1.65)
      if(p.distanceTo(position)>RECOVER_RANGE-.3||floor.blocked(p,1.4))continue
      // Back out along the same line, up and away.
      clear=[2,4,6,8].every(d=>{
        way.set(Math.sin(a*Math.PI/8)*d,d*.6,Math.cos(a*Math.PI/8)*d).add(p)
        way.y=Math.min(way.y,-1.65)
        return !floor.blocked(way,1.4)
      })
    }
    assert.ok(clear,id+' is out of reach')
  }
})

test('The first dive passes them by, and every hint belongs to a site on the chart',()=>{
  const lost=new Keepsakes(), p=new Vector3()
  for(let z=START.z;z>-60;z-=.5)assert.equal(lost.nearest(p.set(START.x,START.y,z),RECOVER_RANGE),undefined)
  for(const {id,near} of keepsakes)assert.ok(sites.some(s=>s.id===near),id)
})

test('A ping rings each one as the wave arrives, and the glint fades',()=>{
  const lost=new Keepsakes(), [teapot]=keepsakes
  const from=teapot.position.clone().setY(teapot.position.y+10)
  lost.step(1)
  assert.equal(lost.echo(teapot),-1)
  lost.ping(from)
  const heard=[]
  for(let t=0;t<14;t+=dt) {
    for(const {id,position} of lost.step(dt)) {
      heard.push(id)
      assert.ok(Math.abs(t+dt-position.distanceTo(from)/PING_SPEED)<=dt*1.01,id)
    }
    if(Math.abs(t-4)<dt/2)assert.ok(lost.echo(teapot)>3)
  }
  const expected=rest.filter(k=>k.position.distanceTo(from)<=GLINT_RANGE).map(k=>k.id)
  assert.deepEqual(heard.toSorted(),expected.toSorted())
  assert.ok(heard.includes('spyglass')&&!heard.includes('bell')&&!heard.includes('bottle'))
  assert.equal(lost.echo(teapot),-1,'lasts '+GLINT_TIME+' s')
})

test('The letter comes up once the other eleven are aboard',()=>{
  const lost=new Keepsakes()
  assert.equal(lost.recover('bottle'),false)
  for(const [i,{id,position}] of rest.entries()) {
    assert.equal(lost.nearest(position,RECOVER_RANGE)?.id,id)
    assert.ok(lost.recover(id)&&!lost.recover(id))
    assert.equal(lost.unread,id)
    assert.equal(lost.dash,'teapot','only the first finds its own place')
    assert.equal(lost.listed.length,i<10?11:12)
  }
  assert.deepEqual(lost.adrift.map(k=>k.id),['bottle'])
  assert.equal(lost.complete,false)
  assert.ok(lost.recover(letter.id)&&lost.complete&&!lost.adrift.length)
})

test('Finds are saved, survive odd data and clear with the expedition',()=>{
  const a=new Survey(), b=new Survey()
  a.keepsakes.recover('mug')
  a.keepsakes.recover('bell')
  a.keepsakes.dash='bell'
  const save=JSON.parse(JSON.stringify(a.save(0,16)))
  b.restore(save)
  assert.deepEqual([...b.keepsakes.found].toSorted(),['bell','mug'])
  assert.equal(b.keepsakes.dash,'bell')
  assert.equal(b.keepsakes.adrift.length,9)
  for(const lost of [undefined,null,7,{found:'mug'},{found:[null,'crown','bottle'],dash:'crown'}]) {
    b.restore({...save,keepsakes:lost})
    assert.equal(b.keepsakes.found.size,0,JSON.stringify(lost))
    assert.equal(b.keepsakes.dash,null)
  }
  b.restore({...save,keepsakes:{found:keepsakes.map(k=>k.id),dash:'whale'}})
  assert.ok(b.keepsakes.complete&&b.keepsakes.dash==='whale')
  a.restore({found:[],animals:[]})
  assert.equal(a.keepsakes.found.size,0)
})

test('A study keeps the sonar button to itself',()=>{
  const survey=new Survey(), [{position}]=keepsakes
  assert.equal(survey.prize(position)?.id,'teapot')
  survey.research.start('wheel')
  assert.equal(survey.prize(position),undefined)
})

/** Meet the pod beside the starting channel, then let the helm react. */
function outing(seconds,lost,{helm=()=>neutral(),pod=new Pod(),pilot=new Pilot(),camera=()=>false}={}) {
  const events=[]
  if(!pod.met) {
    for(let t=0;t<8;t+=dt)pod.step(dt,pilot,floor,eye.copy(pilot.position))
    pod.call(pilot.position)
  }
  for(let t=0;t<seconds;t+=dt) {
    pilot.step(helm(pilot,pod),dt,floor)
    eye.set(-Math.sin(pilot.heading)*12,3,Math.cos(pilot.heading)*12).add(pilot.position)
    events.push(...pod.step(dt,pilot,floor,eye,true,pilot.heading,camera()?undefined:lost))
    for(const d of pod.members)if(d.position.y<-1.2&&d.act!=='air')assert.ok(!floor.blocked(d.position,.35),'a dolphin is inside a rock')
    if(lost.nearest(pilot.position,RECOVER_RANGE))break
  }
  return {events,pod,pilot}
}
const follow=(pilot,pod)=>{
  if(pod.mood!=='lead')return neutral()
  const [leader]=pod.members.toSorted((a,b)=>a.slot-b.slot), {position:p}=leader, gap=p.distanceTo(pilot.position)
  pilot.aim(bearing(pilot.position,p)-pilot.heading,Math.atan2(p.y-1.8-pilot.position.y,gap)-pilot.pitch)
  return {...neutral(),thrust:gap>4?1:.4}
}

test('The dolphins lead a patient pilot to the nearest find, and then to the next',()=>{
  const lost=new Keepsakes()
  const {events,pod,pilot}=outing(60,lost,{helm:follow})
  assert.ok(events.includes('lead'))
  assert.equal(lost.nearest(pilot.position,RECOVER_RANGE)?.id,'teapot')
  lost.recover('teapot')
  const next=outing(90,lost,{helm:follow,pod,pilot})
  assert.ok(next.events.includes('lead'))
  assert.equal(lost.nearest(pilot.position,RECOVER_RANGE)?.id,'spyglass')
})

test('They wait, call and give up in the end if nobody follows, and pose for a camera',()=>{
  const lost=new Keepsakes()
  const idle=outing(50,lost)
  assert.ok(idle.events.filter(e=>e==='beckon').length>=2)
  assert.equal(idle.pod.mood,'roam')
  let out=false
  const pod=new Pod(), pilot=new Pilot()
  outing(20,lost,{pod,pilot})
  assert.equal(pod.mood,'lead')
  out=true
  outing(3,lost,{pod,pilot,camera:()=>out})
  assert.equal(pod.mood,'play')
  // Everything below the shelf is out of their reach.
  const deep=new Keepsakes()
  for(const {id,position} of rest)if(position.y>=POD_FLOOR)deep.recover(id)
  assert.ok(deep.adrift.length>1)
  assert.ok(!outing(30,deep).events.includes('lead'))
})
