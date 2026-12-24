import test from 'node:test'
import { strict as assert } from 'node:assert'
import { Euler, Quaternion, Vector3 } from 'three'
import { Pilot, neutral, Bathymetry } from '../src/world/navigation.ts'
import { CENTER_Z, RADIUS, START, sites, songSites, titanic, inChart, chartUV, chartView, bearing, seabed,
  PING_SPEED, SPECIES_RANGE, SITE_RANGE, zone } from '../src/world/chart.ts'
import { heading } from '../src/world/math.ts'
import { RECHARGE, Survey } from '../src/survey.ts'

test('survey sites lie inside the dive area and above the rendered seabed',()=>{
  assert.equal(new Set(sites.map(s=>s.id)).size,9)
  assert.equal(new Set(songSites.map(s=>s.id)).size,8)
  for(const s of sites) {
    const {x,y,z}=s.position
    assert.ok(inChart(x,z,SITE_RANGE))
    assert.ok(y>seabed(x,z)+1.4 && y< -1.65)
    const [u,v]=chartUV(x,z)
    assert.ok(Math.hypot(u-.5,v-.5)<.5)
    assert.equal(zone(x,z,y),s.region)
  }
  for(const s of songSites) {
    assert.equal(s.phrase.length,3)
    assert.ok(s.phrase.every(Number.isFinite))
  }
  assert.deepEqual(chartUV(0,CENTER_Z),[.5,.5])
  for(const [x,z,degrees] of [[0,-1,0],[1,0,90],[0,1,180],[-1,0,270]]) {
    assert.equal(heading(bearing(START,new Vector3(x,0,z))),degrees)
  }
})

test('helm accelerates, reverses, coasts to a stop and levels out on return',()=>{
  const floor=new Bathymetry(),pilot=new Pilot()
  const sail=(input,steps)=>{for(let i=0;i<steps;i++) pilot.step({...neutral(),...input},1/90,floor)}
  sail({thrust:1},180)
  assert.ok(pilot.position.z< -11 && pilot.speed<7.51)
  sail({thrust:1,boost:true},180)
  assert.ok(pilot.speed>14.94 && pilot.speed<=15)
  sail({thrust:-1},180)
  assert.ok(pilot.velocity.z>4.7)
  sail({},240)
  assert.ok(pilot.speed<.001)
  sail({steer:1,tilt:1},120)
  assert.ok(pilot.pitch<=1.16 && pilot.heading>1 && pilot.bank<0)
  const travel=pilot.travel
  pilot.home()
  assert.deepEqual(pilot.position,START)
  assert.equal(pilot.drive+pilot.turn+pilot.pitch+pilot.heading+pilot.bank,0)
  assert.equal(pilot.travel,travel)
})

test('face a waypoint takes the short turn across south, stops and yields to the helm',()=>{
  const floor=new Bathymetry(),pilot=new Pilot(),point=new Vector3(-2,-30,20)
  pilot.heading=Math.PI-.05
  pilot.face(point)
  const step=(input={},n=1)=>{while(n-->0) pilot.step({...neutral(),...input},1/90,floor)}
  step()
  assert.ok(pilot.heading>Math.PI-.05)
  step({},140)
  assert.ok(Math.abs(pilot.heading-bearing(START,point))<.006)
  assert.ok(Math.abs(pilot.pitch-Math.atan2(-14,Math.hypot(-2,20)))<.006)
  const held=pilot.heading
  point.z=-30
  step({},40)
  assert.ok(Math.abs(pilot.heading-held)<1e-8)
  assert.deepEqual(pilot.position,START)
  assert.equal(pilot.travel,0)
  pilot.face(point)
  step({steer:-1},15)
  step({},230)
  assert.ok(Math.abs(pilot.heading)>2)
  pilot.face(new Vector3(0,-62,0))
  step({},250)
  assert.ok(pilot.pitch<=-1.15 && pilot.pitch>=-1.16)
  assert.deepEqual(pilot.position,START)
})

test('surface, bottom and chart edge constrain motion without swallowing side thrust',()=>{
  const floor=new Bathymetry(),p=new Vector3(0,20,0),v=new Vector3(3,10,1)
  floor.resolve(p,v)
  assert.equal(p.y,-1.65)
  assert.deepEqual(v.toArray(),[3,0,1])
  p.set(0,-200,0);v.y=-8
  floor.resolve(p,v)
  assert.ok(p.y>=seabed(0,0)+1.31)
  assert.equal(v.y,0)
  p.set(RADIUS+5,-4,CENTER_Z);v.set(5,1,7)
  floor.resolve(p,v)
  assert.equal(p.x,RADIUS)
  assert.deepEqual(v.toArray(),[0,1,7])
})

test('facing the cargo hatch from the bow keeps the approach level',()=>{
  const pilot=new Pilot(),floor=new Bathymetry()
  pilot.position.copy(titanic.position).add(new Vector3(-10,5,6))
  pilot.aim(.54,-.22)
  const hatch=titanic.position.clone().add(new Vector3(0,5,-23))
  pilot.face(hatch)
  for(let i=0;i<270;i++)pilot.step(neutral(),1/90,floor)
  for(let i=0;i<360;i++)pilot.step({...neutral(),thrust:1},1/90,floor)
  assert.ok(Math.abs(pilot.position.y-hatch.y)<.01)
})

test('rising to peek stops the hull quietly and leaves the helm free to cruise and dive',()=>{
  const floor=new Bathymetry(),pilot=new Pilot()
  const rise={...neutral(),heave:1,boost:true}
  for(let i=0;i<200;i++) assert.equal(pilot.step(rise,1/90,floor),0)
  assert.equal(pilot.position.y,-1.65)
  const distance=pilot.travel
  for(let i=0;i<120;i++) pilot.step(rise,1/90,floor)
  assert.equal(pilot.travel,distance)
  pilot.aim(0,.8)
  for(let i=0;i<180;i++) pilot.step({...rise,thrust:1},1/90,floor)
  assert.equal(pilot.position.y,-1.65)
  assert.ok(pilot.position.z< -8)
  assert.equal(pilot.obstructed,0)
  pilot.step({...neutral(),heave:-1},1/90,floor)
  assert.ok(pilot.position.y< -1.65)
})

test('a tilted deck deflects the boat along its face and blocks a camera ray',()=>{
  const floor=new Bathymetry()
  const pivot=new Vector3(-3,-10,-8), q=new Quaternion().setFromEuler(new Euler(.26,1.3,-.25,'YXZ'))
  const fromLocal=(x,y,z)=>new Vector3(x,y,z).applyQuaternion(q).add(pivot)
  floor.addBox(pivot,new Vector3(8,3,7),q)
  assert.ok(floor.blocked(pivot,.1))
  assert.ok(!floor.blocked(fromLocal(5,0,0),.1))
  const p=fromLocal(3.92,.1,0),velocity=new Vector3(-5,1.45,0).applyQuaternion(q)
  floor.resolve(p,velocity)
  const local=p.clone().sub(pivot).applyQuaternion(q.clone().invert())
  assert.ok(local.x>5 && local.x<5.4)
  assert.ok(!floor.blocked(p,.98))
  assert.ok(velocity.distanceTo(new Vector3(0,1.45,0).applyQuaternion(q))<1e-6)
  const reach=floor.cameraReach(fromLocal(10,0,0),fromLocal(-5,0,0))
  assert.ok(reach>.31&&reach<.39)
  assert.equal(floor.cameraReach(fromLocal(10,0,0),fromLocal(8,0,0)),1)
})

test('colliding with a rock at full power cannot tunnel through it',()=>{
  const pilot=new Pilot(),floor=new Bathymetry()
  floor.add(0,-16,-7,2,2,1.2)
  for(let n=0;n<200;n++) pilot.step({...neutral(),thrust:1,boost:true},1/90,floor)
  assert.ok(pilot.position.z> -4.46)
  assert.ok(pilot.speed<.01)
  assert.ok(!floor.blocked(pilot.position,.9))
  assert.ok(pilot.obstructed>1.3)
  pilot.step(neutral(),1/90,floor)
  assert.equal(pilot.obstructed,0)
})

test('the helm and marker prioritize a nearby site until an animal is close enough to scan',()=>{
  const scan=new Survey(),p=sites[0].position.clone()
  scan.tracking='whale'
  const whale={id:'whale',position:p.clone().add(new Vector3(34,0,0))}
  assert.equal(scan.guidance(p,[whale]).point,sites[0])
  whale.position.x-=12
  assert.deepEqual(scan.guidance(p,[whale]),{point:whale,near:sites[0],heard:true})
  scan.ping(p,[whale])
  scan.step(1)
  assert.equal(scan.guidance(p,[whale]).point,scan.next)
})

test('one echo samples the launch position, deduplicates schools and recharges',()=>{
  const scan=new Survey(),p=sites[0].position.clone()
  p.x+=SITE_RANGE
  const nearby=p.clone()
  nearby.y+=SPECIES_RANGE
  const fish={id:'tang',position:nearby}
  assert.ok(scan.ping(p,[fish,fish,{id:'jelly',position:nearby.clone().addScalar(.05)}]))
  p.x+=100
  assert.ok(!scan.ping(p,[]))
  assert.equal(scan.step(.5),null)
  assert.equal(scan.radius,.5*PING_SPEED)
  assert.deepEqual(scan.step(.27),{site:'arch',animals:['tang'],complete:false})
  assert.equal(scan.step(RECHARGE),null)
  assert.equal(scan.charge,1)
  assert.equal(scan.radius,-1)
  assert.ok(!scan.found.has(scan.target))
  assert.ok(scan.ping(sites[0].position,[fish]))
  assert.deepEqual(scan.step(1),{site:null,animals:[],complete:false})
})

test('manual course survives other discoveries and a partial save',()=>{
  const scan=new Survey()
  scan.target='bones'
  scan.ping(sites[0].position,[])
  scan.step(3)
  assert.equal(scan.target,'bones')
  const session=scan.save(452,43)
  const restored=new Survey()
  restored.restore(JSON.parse(JSON.stringify(session)))
  assert.deepEqual(restored.save(452,43),session)
  restored.target=null
  scan.restore(restored.save(452,43))
  assert.equal(scan.target,null)
})

test('invalid saved contacts do not pollute the log and reset cancels any in-flight echo',()=>{
  const scan=new Survey()
  scan.ping(sites[2].position,[])
  scan.restore({found:['arch','arch','invalid',5],animals:['aster','manta','toString',null],target:'invalid'})
  assert.deepEqual([...scan.found],['arch'])
  assert.deepEqual([...scan.animals],['manta'])
  assert.equal(scan.next,sites[1])
  assert.equal(scan.step(3),null)
  assert.equal(scan.charge,1)
  scan.restore({found:[],animals:[]})
  assert.equal(scan.target,'arch')
})

test('the eighth song site reveals the final call in any order, including after a reload',()=>{
  for(const order of [songSites,songSites.slice().reverse(),[...songSites.slice(2),...songSites.slice(0,2)]]) {
    const survey=new Survey()
    for(const [i,s] of order.entries()) {
      survey.ping(s.position,[])
      const result=survey.step(3)
      assert.equal(result.site,s.id)
      assert.equal(result.complete,i===songSites.length-1)
    }
    const restored=new Survey()
    restored.restore(survey.save(1000,111))
    assert.equal(restored.trackingCall,true)
    const p=songSites.at(-1).position.clone()
    restored.ping(p,[{id:'aster',position:p}])
    const result=restored.step(3)
    assert.equal(result.complete,false)
    assert.equal(restored.animals.has('aster'),true)
    assert.equal(restored.trackingCall,false)
    assert.equal(restored.target,null)
  }
})

test('the Titanic course leads to open water first, then a continuous 3,800 m dive',()=>{
  const {x,y,z}=titanic.position
  assert.equal(y,-3800)
  for(const boost of [false,true]) {
    const survey=new Survey(),pilot=new Pilot(),floor=new Bathymetry()
    survey.target=titanic.id
    const entry=survey.guidance(START,[]).point.position
    assert.ok(entry.y> -10 && entry.y<0)
    assert.deepEqual([entry.x,entry.z],[x,z])
    pilot.position.copy(entry)
    assert.equal(survey.guidance(pilot.position,[]).point,titanic)
    const dive={...neutral(),heave:-1,boost}
    let frames=0
    while(pilot.position.y>y && frames<800*90) {
      const before=pilot.position.y
      pilot.step(dive,1/90,floor)
      assert.ok(before>pilot.position.y && before-pilot.position.y<.112)
      frames++
    }
    assert.ok(Math.abs(frames/90-(boost?380:760))<2)
    assert.ok(pilot.deepest>=3800)
    for(let i=0;i<4*90;i++)pilot.step(dive,1/90,floor)
    assert.ok(pilot.position.y>=seabed(x,z)+1.3)
    assert.ok(pilot.position.distanceTo(titanic.position)<=SITE_RANGE)
    assert.equal(pilot.velocity.y,0)
    survey.ping(pilot.position,[])
    assert.equal(survey.step(1).site,'titanic')
  }
})

test('swimming into either trench wall preserves depth and keeps the camera inside',()=>{
  for(const depth of [200,1500,3800]) for(const sign of [-1,1]) {
    const floor=new Bathymetry(),pilot=new Pilot()
    pilot.position.copy(titanic.position).setY(-depth)
    pilot.heading=sign*Math.PI/2
    for(let n=0;n<360;n++)pilot.step({...neutral(),thrust:1,boost:true},1/90,floor)
    const p=pilot.position
    assert.equal(p.y,-depth)
    assert.ok(pilot.speed<.01 && !floor.blocked(p,1))
    assert.ok(floor.cameraReach(p,p.clone().add(new Vector3(10*sign,0,0)))<.15)
  }
})

test('the stern is navigable and mapped beyond the edge of the reef',()=>{
  const floor=new Bathymetry(),pilot=new Pilot()
  pilot.position.copy(titanic.position).setY(-3809)
  const input={...neutral(),thrust:1,boost:true}
  for(let i=0;i<14*90;i++) pilot.step(input,1/90,floor)
  const {x,y,z}=pilot.position
  assert.ok(z<titanic.position.z-200 && inChart(x,z,2))
  assert.equal(y,-3809)
  assert.equal(pilot.atEdge,false)
  const view=chartView(pilot.position)
  for(const p of [pilot.position,...sites.map(s=>s.position)]) {
    const [u,v]=chartUV(p.x,p.z,view)
    assert.ok(Math.hypot(u-.5,v-.5)<.5)
  }
  for(let i=0;i<180;i++) pilot.step(input,1/90,floor)
  assert.equal(pilot.position.y,y)
  assert.ok(pilot.speed<.01 && !floor.blocked(pilot.position,1))
})

test('the optional Titanic survey neither advances nor resets the eight-site unlock',()=>{
  const survey=new Survey()
  survey.restore({found:songSites.slice(1).map(s=>s.id),target:'titanic',animals:[]})
  const above=titanic.position.clone().setY(-1600)
  survey.ping(above,[])
  assert.equal(survey.step(3).site,null)
  survey.ping(titanic.position,[])
  assert.deepEqual(survey.step(3),{site:'titanic',animals:[],complete:false})
  assert.equal(survey.complete,false)
  survey.ping(songSites[0].position,[])
  assert.ok(survey.step(3).complete)
  const restored=new Survey()
  restored.restore(survey.save(4000,3800))
  assert.equal(restored.found.size,9)
  assert.equal(restored.trackingCall,true)

  restored.restore({found:songSites.map(s=>s.id),animals:['aster'],target:'titanic'})
  assert.equal(restored.next,titanic)
  assert.ok(restored.animals.has('aster'))
  restored.ping(titanic.position,[])
  assert.equal(restored.step(3).complete,false)
  assert.ok(restored.complete && restored.animals.has('aster'))
})

test('tracking follows the closest moving pod and restores the site course after identification',()=>{
  const signal=new Survey()
  const nearby={id:'whale',position:START.clone().add(new Vector3(9,0,0))}
  const distant={id:'whale',position:START.clone().add(new Vector3(42,0,0))}
  const animals=[distant,nearby,{id:'turtle',position:START.clone()}]
  signal.tracking='whale'
  signal.restore(signal.save(0,16))
  assert.equal(signal.contact(START,animals),nearby)
  nearby.position.x=80
  assert.equal(signal.contact(START,animals),distant)
  signal.ping(distant.position,animals)
  signal.step(RECHARGE)
  assert.equal(signal.tracking,null)
  assert.equal(signal.target,'arch')
})

test('recorded wildlife can be located for observation without scanning the same animal again',()=>{
  const survey=new Survey()
  survey.restore({animals:['whale'],found:[],target:'forest',tracking:'whale'})
  const whale={id:'whale',position:START.clone().add(new Vector3(45,0,0))}
  assert.equal(survey.guidance(START,[whale]).point,whale)
  assert.ok(!survey.guidance(START,[whale]).watch)
  whale.position.x=42
  assert.equal(survey.guidance(START,[whale]).watch,'whale')
  whale.position.x=12
  assert.equal(survey.guidance(START,[whale]).heard,false)
  survey.ping(START,[whale])
  assert.deepEqual(survey.step(RECHARGE).animals,[])
  assert.equal(survey.tracking,'whale')
  assert.equal(survey.guidance(sites[0].position,[whale]).point,sites[0])
  assert.equal(survey.target,'forest')
})
