import { play } from './browser.mjs'
import { strict as assert } from 'node:assert'
import { HalfFloatType } from 'three'
import { sites } from '../src/world/chart.ts'
import { phases, phaseSeconds } from '../src/world/tides.ts'

// Move the camera between reproducible inspection positions. These views are
// for art review only. The playthrough uses the helm to reach its destinations.
const views = {
  lagoon: [0,0,-16,0,0],
  arch:[0,0,-16,-23,0],
  forest:[1,60,-14,31,2.7],
  temple:[2,-84,-14,13,-1.34,-.16],
  wreck:[3,71,-23,-39,1.35,-.056],
  bow:[3,81,-26,-65,2.67,-.06],
  peek:[0,0,-1.65,0,0],
  surface:[3,91,-2,-38,.01,-1.11],
  descent:[3,91,-12,-38,.01,-1.10],
  bones:[4,-91,-20,-78,-.9,-.15],
  bloom:[5,-29,-42,-119,-.24,-.05],
  wheel:[0,0,-16,0,0,.06],
  passage:[1,54,-11,47,1.57,-.16],
  veil:[5,-30,-37,-121,0,-.18],
  flood:[0,0,-15,-12,0],
  ebb:[1,66,-10,52,0],
  high:[5,-24,-33,-140,Math.PI],
  low:[0,0,-11,-38,0],
  vents:[6,75,-49,-131,.8,-.091],
  orrery:[7,7,-101,-189,.23,-.19],
  call:[7,7,-88,-197,.23,.043],
  line:[8,-89,-1500,-151,0],
  comb:[8,-89,-420,-151,0],
  squid:[8,-89,-1480,-151,0],
  drift:[8,-89,-2430,-151,0],
  angler:[8,-89,-3180,-151,0],
  titanic:[8,-102,-3796,-144,.64,-.21],
  hold:[8,-89,-3809,-174,0],
  stairs:[8,-89,-3804,-217,0,.18],
  saloon:[8,-89,-3809,-237,0],
  boilers:[8,-89,-3809,-252,0],
  engines:[8,-89,-3807,-277,0,.18],
  stern:[8,-87,-3809,-354,-3.05,.05]
}
const [tag='scene-'+Date.now(), ...args]=process.argv.slice(2)
const verify=tag==='--verify'
const shots=args.length?args:Object.keys(views)
await play(async ({page,snap})=>{
  for (const night of verify?[false,true]:[!!process.env.NIGHT]) {
    if(night) {
      await page.keyboard.press('n')
      await page.waitForFunction(()=>window.expedition.sea.uniforms.night.value===1)
    }
    for (const key of shots){
      const [idx,x,y,z,yaw,pitch=0]=views[key]
      await page.evaluate(({x,y,z,yaw,pitch,id,found,key,night,phase})=>{
        const {pilot,sub,survey}=window.expedition
        pilot.position.set(x,y,z)
        if(phase)survey.tide.choose(phase,pilot.position)
        pilot.velocity.set(0,0,0)
        pilot.heading=yaw
        pilot.pitch=pitch
        sub.reveal=id==='arch'&&z===0?1:0
        survey.found=new Set(found)
        survey.target=id
        const r=survey.research
        r.stop()
        sub.lights=key!=='veil'
        if(Object.hasOwn(r.steps,key)) {
          r.steps[key]=2
          r.travel=key==='passage'?1:0
          r.start(key)
          for(let i=0;i<60;i++)r.step(.1,pilot.position,0,night,sub.lights)
          if(r.visible!==(key!=='veil'||night))throw Error('Unexpected research visibility in '+key)
        }
      },{x,y,z,yaw,pitch,key,night,phase:phases.includes(key)?key:null,id:sites[idx].id,found:key==='call'?sites.map(s=>s.id):[]})
      if(key==='peek') {
        await page.keyboard.down('e')
        await page.waitForFunction(()=>window.expedition.sea.camera.position.y>1.2)
      }
      const values=await page.evaluate(async ()=>{
        const {pilot,sea,sub,survey}=window.expedition
        for(let j=0;j<5;j++) await new Promise(requestAnimationFrame)
        const point=survey.next.position.clone().project(sea.camera)
        return {position:pilot.position.toArray().map(Math.round),camera:sea.camera.position.toArray().map(Math.round),
          cabin:sub.inCabin,targetVisible:Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1,
          triangles:sea.renderer.info.render.triangles}
      })
      if(!verify) {
        console.log(key,values)
        await snap(tag+'-'+key)
      } else {
        if(key==='surface'||key==='descent') {
          assert.ok(values.targetVisible,'the deck should be visible during the steep approach')
          assert.equal(values.cabin,key==='surface')
        }
        // Read the intermediate HDR buffers. A single invalid half float can
        // spread across the image in the separable blur and surface as a block.
        const invalid=await page.evaluate(half=>{
          const {sea}=window.expedition
          const errors=[]
          for(const name of ['picture','halos','shafts']){
            const target=sea[name],width=target.width,height=target.height
            if(target.texture.type!==half)continue
            const data=new Uint16Array(width*height*4)
            sea.renderer.readRenderTargetPixels(target,0,0,width,height,data)
            if(name==='picture'&&!data.some(Boolean))errors.push('empty frame')
            let count=0
            for(const n of data)if((n&0x7c00)===0x7c00)count++
            if(count)errors.push(name+' has '+count+' non-finite components')
          }
          if(sea.renderer.getContext().getError())errors.push('WebGL error')
          return errors
        },HalfFloatType)
        if(invalid.length)await snap('invalid-'+key+'-'+Date.now())
        assert.deepEqual(invalid,[],key+' '+(night?'night':'day')+' '+invalid.join(', '))
      }
      if(key==='peek') {
        assert.ok(values.camera[1]>0 && values.position[1]<0,'only the camera should surface')
        await page.keyboard.up('e')
        await page.waitForFunction(()=>window.expedition.sea.camera.position.y<-.5)
      }
    }
    if(verify)console.log(shots.length+' '+(night?'night':'day')+' scenes passed rendering checks')
  }
  if(verify) {
    // The sonar centre of a school must clear the same rocks as its fish.
    const clipped=await page.evaluate(seconds=>{
      const {pilot,terrain,tide,wildlife}=window.expedition
      tide.choose('low',pilot.position)
      const contacts=wildlife.sightings.filter(s=>s.feeding||s.id==='shoal'||s.id==='tang')
      for(let t=0;t<seconds;t+=.25) {
        tide.step(.25,pilot.position)
        wildlife.update(t,tide)
        const hit=contacts.find(s=>terrain.floor.blocked(s.position,.2))
        if(hit)return {id:hit.id,phase:tide.phase,t,position:hit.position.toArray()}
      }
      return null
    },phaseSeconds*phases.length)
    assert.equal(clipped,null,JSON.stringify(clipped))
    console.log('Tide-driven contacts clear terrain over a full cycle')
  }
},{width:1366,height:768})
