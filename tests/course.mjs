import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { sites, songSites, SITE_RANGE, species } from '../src/world/chart.ts'
import { play } from './browser.mjs'

// A real trip on the normal simulation clock. Only the controls are driven.
// Position, heading, currents, collisions, scans and saving are live game code.
const route=[
  ['arch', 0,-16,-24],
  ['wreck', 82,-23,-43],
  ['forest', 65,-14,43],
  ['temple', -105,-14,19],
  ['bones', -105,-19,-84],
  ['bloom', -34,-39,-131],
  ['vents', 85,-48,-135],
  ['orrery', 11,-100,-199]
]

await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/voyage-')).split('/').at(-1)
  console.log('Expedition images in test-results/'+dir)
  const shot=async label=>snap(dir+'/'+label)
  const state=()=>page.evaluate(()=>{
    const {pilot,sub,survey}=window.expedition
    return { position:pilot.position.toArray(),visible:sub.sub.root.visible,target:survey.target,
      found:[...survey.found],animals:[...survey.animals],travel:pilot.travel,depth:pilot.deepest }
  })

  async function helm(x,y,z,vertical=false,follow=false) {
    return page.evaluate(async ({x,y,z,vertical,follow})=>{
      const {pilot,controls,sub}=window.expedition
      const start=window.expedition.time
      const send=(code,down)=>{
        if(controls.keys.has(code)===down)return
        window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}))
      }
      const release=()=>{ for(const k of [...controls.keys])send(k,false) }
      let hidden=0
      try {
        for(let i=0;i<3200;i++){
          const {position:p,velocity:v,heading}=pilot
          if(follow) {
            const {survey,wildlife}=window.expedition
            const animal=survey.contact(p,wildlife.sightings)
            if(!animal) throw Error('Lost hydrophone contact')
            if(animal.position.distanceTo(p)<23) return hidden
            x=animal.position.x;z=animal.position.z
            y=Math.hypot(x-p.x,z-p.z)>32?-5:animal.position.y
          }
          const dx=x-p.x-v.x*.244, dz=z-p.z-v.z*.244
          const dy=y-p.y-v.y*.244
          const gap=Math.hypot(dx,dz)
          if((vertical||gap<2.8)&&Math.abs(dy)<1.32) return hidden
          if(window.expedition.time-start>34)break
          const course=Math.atan2(dx,-dz)-heading-pilot.turn*.16
          const steer=Math.atan2(Math.sin(course),Math.cos(course))
          const turn=!vertical&&gap>2.8
          send('KeyD',turn&&steer>.067)
          send('KeyA',turn&&steer<-.067)
          send('KeyW',turn&&Math.abs(steer)<.53)
          send('KeyQ',dy< -1.32)
          send('KeyE',dy>1.32)
          send('ShiftLeft',(turn&&gap>8)||Math.abs(dy)>5)
          if(!sub.sub.root.visible) hidden++
          await new Promise(requestAnimationFrame)
        }
        throw Error('Could not steer to '+[x,y,z]+' from '+pilot.position.toArray())
      } finally { release() }
    },{x,y,z,vertical,follow})
  }

  await shot('start')
  const base=await state()
  assert.deepEqual(base.found,[])
  assert.equal(base.target,'arch')
  assert.ok(base.visible)
  for(const [i,[id,x,y,z]] of route.entries()) {
    const site=sites.findIndex(s=>s.id===id)
    const previous=await state()
    if(previous.target!==id) {
      await page.keyboard.press('m')
      await page.locator('[data-id=site-'+site+']').click()
      await page.locator('[data-id=track]').click()
      await page.waitForSelector('dialog',{state:'hidden'})
      assert.equal((await state()).target,id)
    }
    let hidden=0
    if(i>0) {
      hidden+=await helm(0,-2.1,0,true)
      hidden+=await helm(x,-2.1,z)
    }
    hidden+=await helm(x,y,z,i>0)
    await page.waitForFunction(()=>window.expedition.survey.charge===1)
    await page.waitForSelector('#prompt:not([hidden])',{timeout:3500})
    const arrived=await state()
    const delta=sites[site].position.toArray().map((n,k)=>n-arrived.position[k])
    assert.ok(Math.hypot(...delta)<=SITE_RANGE,id+' is outside sonar range')
    await shot('approach-'+id)
    await page.keyboard.press('f')
    await page.waitForFunction(id=>window.expedition.survey.found.has(id),id,{timeout:8500})
    const after=await state()
    assert.equal(after.found.length,i+1)
    console.log(id,after.position.map(n=>+n.toFixed(1)),after.animals.length+' species',hidden+' occluded frames')
    if(id==='bones'&&!after.animals.includes('whale')) {
      // The bluebacks patrol a long circuit. Use the same hydrophone
      // tracking shown in the field log when a pod has already moved on.
      await page.keyboard.press('j')
      await page.locator('[data-id=animal-whale]').click()
      await page.locator('[data-id=follow]').click()
      await helm(0,-6,0,true)
      await helm(0,0,0,false,true)
      await page.waitForFunction(()=>window.expedition.survey.charge===1)
      await shot('blueback')
      await page.keyboard.press('f')
      await page.waitForFunction(()=>window.expedition.survey.animals.has('whale'),undefined,{timeout:8500})
    }
    if(id==='arch') {
      await shot('first-echo')
      // The same ping calls the dolphins. Record them once they arrive.
      await page.waitForFunction(()=>window.expedition.survey.pod.beside&&window.expedition.survey.charge===1,undefined,{timeout:20000})
      if(!after.animals.includes('dolphin')) {
        await page.keyboard.press('f')
        await page.waitForFunction(()=>window.expedition.survey.animals.has('dolphin'),undefined,{timeout:8500})
        after.animals=(await state()).animals
      }
      await page.reload()
      await page.waitForSelector('#ocean[data-ready=true]')
      const restored=await state()
      assert.deepEqual(restored.found,after.found)
      assert.deepEqual(restored.animals,after.animals)
      assert.ok(Math.hypot(...restored.position.map((n,k)=>n-after.position[k]))<1)
    }
  }
  assert.equal((await state()).target,'orrery')
  await helm(0,-88,0,true)
  await page.waitForFunction(()=>window.expedition.survey.charge===1)
  await page.waitForSelector('#prompt:not([hidden])',{timeout:26000})
  assert.match(await page.locator('#prompt').innerText(),/Identify the call/)
  await page.keyboard.press('f')
  await page.waitForFunction(()=>window.expedition.survey.animals.has('aster'),undefined,{timeout:6500})
  const final=await state()
  assert.equal(final.target,null)
  assert.ok(final.travel>700 && final.depth>96)
  assert.deepEqual(final.found.sort(),songSites.map(s=>s.id).sort())
  assert.deepEqual(final.animals.sort(),Object.keys(species).sort())
  const photos=await page.evaluate(ids=>ids.filter(id=>
    localStorage.getItem('subaqua.photo.v1.'+id)?.startsWith('data:image/jpeg;base64,')),final.found)
  assert.equal(photos.length,songSites.length)
  await page.waitForFunction(()=>window.expedition.sub.watching,undefined,{timeout:3500})
  const heading=await page.evaluate(()=>window.expedition.pilot.heading)
  await page.waitForTimeout(2100)
  await shot('answer')
  const tracked=await page.evaluate(()=>{
    const {sea,pilot,wildlife}=window.expedition
    const p=wildlife.sightings.find(s=>s.id==='aster').position.clone().project(sea.camera)
    return {heading:pilot.heading,onScreen:Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1}
  })
  assert.ok(tracked.onScreen)
  assert.ok(Math.abs(tracked.heading-heading)<.02)
  await page.keyboard.press('j')
  await page.locator('[data-id=song]').click()
  assert.equal(await page.locator('.melody .heard').count(),songSites.length)
  await shot('log')
  await page.locator('[data-id=observe]').click()
  await page.waitForFunction(()=>window.expedition.sub.watching)
  await page.keyboard.press('d')
  await page.waitForFunction(()=>!window.expedition.sub.watching)
  await page.keyboard.press('Escape')
  await page.locator('[data-id=paint-aster]').click()
  await page.locator('[data-id=resume]').click()
  await page.waitForFunction(()=>window.expedition.sub.finish.id==='aster')
  await shot('unlock')
  await page.reload()
  await page.waitForSelector('#ocean[data-ready=true]')
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'aster')
  assert.deepEqual((await state()).animals.sort(),final.animals)
  await page.keyboard.press('Escape')
  await page.locator('[data-id=confirm]').click()
  await page.locator('[data-id=reset]').click()
  await page.waitForFunction(()=>window.expedition.sub.finish.id==='sunbeam')
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('subaqua.photo.'))),[])
  console.log('Survey complete',final)
},{width:1280,height:800})
