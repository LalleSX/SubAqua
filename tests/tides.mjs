import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'
import { Tide, grounds, phaseNames } from '../src/world/tides.ts'

// Use the planner, live helm and sonar for the whole log. The inspection
// interface is read-only here, including when a school moves during a turn.
await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/tides-')).split('/').at(-1)
  console.log('Living Reef images in test-results/'+dir)
  const shot=name=>snap(dir+'/'+name)
  const press=key=>page.keyboard.press(key)
  const click=id=>page.locator('[data-id='+id+']').click()
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:18000})
  const state=()=>page.evaluate(()=>window.expedition.tide.save())
  const reload=async()=>{
    await page.reload()
    await page.waitForSelector('#ocean[data-ready=true]')
  }
  await press('Escape')
  assert.ok(await page.locator('[data-id=paint-neap]').isDisabled())
  await click('tides')
  const before=await state()
  await click('phase-low')
  await click('ground-turtle')
  await shot('preview')
  assert.deepEqual(await state(),before)
  await press('y')
  await page.locator('#tide').click()
  await click('glide')
  await click('resume')
  await wait(()=>window.expedition.pilot.position.z>1)
  await press('t')
  await wait(()=>window.expedition.pilot.speed<.05)
  assert.ok(await page.locator('#tide').isHidden())
  await press('t')
  await wait(()=>window.expedition.pilot.speed>.7)
  await press('m')
  await click('tides')
  await click('glide')
  await click('phase-ebb')
  await click('wait-tide')
  await wait(()=>document.querySelector('#tide b').textContent==='Ebb')
  await wait(()=>window.expedition.pilot.speed<.05)
  assert.equal((await state()).course,null)
  assert.match(await page.locator('#tide span').innerText(),/^N ·/)

  const travel=()=>page.evaluate(async()=>{
    const {pilot,controls,survey,tide,wildlife}=window.expedition
    const start=window.expedition.time, p=pilot.position
    const key=(code,down)=>{
      if(controls.keys.has(code)!==down)window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}))
    }
    let leg=''
    try {
      while(window.expedition.time-start<32) {
        const {point,near}=survey.guidance(p,wildlife.sightings)
        const crossing=point.id==='crossing', rise=crossing&&p.y< -2.5
        const gap=p.distanceTo(point.position)
        if(near&&gap<15) return
        const next=rise?'rise':point.id
        if(leg!==next) {
          key('KeyW',false)
          key('KeyE',false)
          if(!rise){key('KeyG',true);key('KeyG',false)}
          leg=next
        }
        const yaw=Math.atan2(point.position.x-p.x,p.z-point.position.z)-pilot.heading
        const pitch=Math.asin((point.position.y-p.y)/gap)
        const aimed=Math.cos(yaw)>.99&&Math.abs(Math.max(-1.16,pitch)-pilot.pitch)<.14
        key('KeyE',rise)
        key('ShiftLeft',rise||crossing)
        key('KeyW',!rise&&aimed)
        await new Promise(requestAnimationFrame)
      }
      throw Error('Could not reach '+tide.course+' from '+p.toArray()+' during '+tide.phase)
    } finally {for(const k of [...controls.keys])key(k,false)}
  })

  let count=0
  for(const id of grounds) {
    if(id==='jelly')await press('n')
    for(const phase of ['high','flood','ebb','low']) {
      await press('y')
      await click('phase-'+phase)
      await click('ground-'+id)
      if(!count)await shot('forecast')
      await click('track-ground')
      await wait(phase=>document.querySelector('#tide b').textContent===phase,phaseNames[phase])
      assert.equal((await state()).course,id)
      if(!count) {
        await reload()
        assert.equal((await state()).course,id)
      }
      const forecast=new Tide()
      forecast.choose(phase)
      const groups=await page.evaluate(ids=>{
        const {wildlife,tide,terrain}=window.expedition
        return ids.map(id=>{
          const center=tide.grounds[id]
          const contacts=wildlife.sightings.filter(s=>s.id===id&&s.feeding)
          return {center:center.toArray(),count:contacts.length,clear:contacts.every(s=>!terrain.floor.blocked(s.position,.2)),
            farthest:Math.max(...contacts.map(s=>center.distanceTo(s.position)))}
        })
      },grounds)
      for(const [i,g] of groups.entries()) {
        const key=grounds[i]
        assert.ok(forecast.grounds[key].distanceTo({x:g.center[0],y:g.center[1],z:g.center[2]})<4,key+' missed forecast')
        assert.ok(g.count&&g.clear&&g.farthest<15,key+' left its feeding ground')
      }
      await travel()
      await wait(()=>document.querySelector('#prompt button span').textContent.startsWith('Log ')&&
        window.expedition.survey.charge===1)
      if(phase==='ebb')await shot(id)
      await press('f')
      await wait(()=>!window.expedition.tide.course)
      const saved=await state()
      assert.ok(saved.log.includes(phase+'-'+id))
      assert.equal(saved.log.length,++count)
    }
    console.log(id+' complete · '+count+' observations')
  }
  assert.match(await page.locator('#toast').innerText(),/Neap hull unlocked/)
  await press('y')
  await shot('log')
  assert.equal(await page.locator('.ground em').count(),3)
  await press('y')
  await press('Escape')
  await click('paint-neap')
  await click('home')
  await reload()
  assert.equal((await state()).log.length,12)
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'neap')
  await shot('neap')
  await press('Escape')
  await click('confirm')
  await click('reset')
  assert.equal((await state()).log.length,0)
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'sunbeam')
  console.log('Tide planning, helm, wildlife, sonar, reload, Neap and reset passed')
},{width:1152,height:720})
