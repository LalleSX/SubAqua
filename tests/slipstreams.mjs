import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'
import { COMET_GOAL, streamIds, streams } from '../src/world/slipstreams.ts'

// Fly whole courses with the live helm. Keys hold the throttle and small
// mouse-like corrections aim at the next ring.
await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/slipstreams-')).split('/').at(-1)
  console.log('Slipstream images in test-results/'+dir)
  const shot=name=>snap(dir+'/'+name)
  const press=key=>page.keyboard.press(key)
  const click=id=>page.locator('[data-id='+id+']').click()
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:60000})
  const slip=()=>page.evaluate(()=>{
    const {active,course,index,chain,stars,comet,result,again}=window.expedition.survey.streams
    return {active,course,index,chain,stars,comet,again,result:result&&{...result,echo:result.echo.length}}
  })
  const toast=()=>page.locator('#toast').innerText()

  const fly=(id,{boost=false,until=Infinity,skip=-9}={})=>page.evaluate(async({rings,boost,until,skip})=>{
    const {pilot,survey,controls}=window.expedition, slip=survey.streams
    const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
    const key=(code,down)=>{
      if(controls.keys.has(code)!==down)window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}))
    }
    let last=window.expedition.time, started=false
    const begin=last
    try {
      while(window.expedition.time-begin<70) {
        started||=!!slip.active
        if(started&&(!slip.active||slip.index>=until))return
        const now=window.expedition.time, dt=Math.min(.06,now-last)
        last=now
        const next=slip.active?slip.index:0, p=pilot.position
        const [x,y,z]=rings[next].map((v,i)=>{
          const gap=Math.hypot(...rings[next].map((r,j)=>r-[p.x,p.y,p.z][j]))
          const after=rings[Math.min(rings.length-1,next+1)][i]
          return v+(after-v)*clamp(.32-gap/40,0,.32)-[p.x,p.y,p.z][i]
        })
        const yaw=Math.atan2(x,-z)-pilot.heading
        const rise=Math.atan2(y+(next===skip||next===skip+1?60:0),Math.hypot(x,z))-pilot.pitch
        key('KeyW',true)
        key('ShiftLeft',boost)
        pilot.aim(clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw))*5*dt,-1.8*dt,1.8*dt),clamp(rise*5*dt,-1.6*dt,1.6*dt))
        await new Promise(requestAnimationFrame)
      }
      throw Error('No finish after 70 s, at ring '+slip.index)
    } finally {for(const k of [...controls.keys])key(k,false)}
  },{rings:streams[id].rings.map(r=>r.position.toArray()),boost,until,skip})

  // The planner previews a course without changing the dive.
  await press('Escape')
  assert.ok(await page.locator('[data-id=paint-comet]').isDisabled())
  await click('streams')
  await click('stream-kelp')
  assert.equal(await page.locator('[data-id=stream-kelp]').getAttribute('aria-pressed'),'true')
  assert.equal((await slip()).course,null)
  await shot('planner')
  await press('o')
  assert.equal(await page.locator('#panel').evaluate(d=>d.open),false)

  // A course to the gate replaces the marker, and clears like any other.
  await press('o')
  await click('stream-arch')
  await click('track-gate')
  assert.equal((await slip()).course,'arch')
  await wait(()=>document.querySelector('#target').textContent==='Arch Loop')
  await press('g')
  await wait(()=>Math.abs(window.expedition.pilot.heading)>2.2)
  await press('m')
  await click('clear')
  assert.equal((await slip()).course,null)

  // First run: steer away from the current for two rings.
  await press('o')
  await click('stream-arch')
  await click('run')
  await wait(()=>window.expedition.time>0&&!document.querySelector('#panel').open)
  await fly('arch',{until:4})
  assert.match(await page.locator('#run').getAttribute('aria-label'),/^Arch Loop · Ring \d+ of 26 · \d+ caught$/)
  assert.equal(await page.locator('#run i').count(),streams.arch.rings.length)
  assert.equal(await page.evaluate(()=>window.expedition.survey.guidance(window.expedition.pilot.position,[]).point.id),'ring')
  assert.ok(await page.evaluate(()=>window.expedition.pilot.rush)>.8)
  await shot('running')
  // The pause menu holds the run in place.
  await press('Escape')
  const held=await page.evaluate(()=>window.expedition.survey.streams.time)
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>window.expedition.survey.streams.time),held)
  await press('Escape')
  await fly('arch',{skip:9})
  let run=(await slip()).result
  assert.equal(run.id,'arch')
  assert.ok(run.rings<streams.arch.rings.length&&run.stars<3,'a skipped ring should cost a star, not '+JSON.stringify(run))
  assert.ok(await page.locator('#run').isHidden())
  assert.match(await toast(),/^Arch Loop\s+★★☆\s+\d+ \/ 26 rings$/)

  // Race the echo from the prompt, and beat it.
  await page.locator('#prompt [data-action=align]').click()
  await wait(()=>document.querySelector('#toast').innerText.startsWith('Arch Loop'))
  assert.equal((await slip()).course,'arch')
  await fly('arch',{until:6,boost:true})
  assert.ok(await page.evaluate(()=>{
    const echo=window.expedition.sea.dynamic.getObjectByName('Echo of the best run')
    return echo.visible&&echo.position.distanceTo(window.expedition.pilot.position)<90
  }))
  await fly('arch',{boost:true})
  run=(await slip()).result
  assert.equal(run.stars,3)
  assert.ok(run.improved&&run.lead>3)
  assert.match(await toast(),/★★★\s+26 \/ 26 rings · \d+\.\d s ahead of your echo/)
  await shot('finish')

  // Best runs reach the pause menu and survive a reload.
  await page.reload()
  await page.waitForSelector('#ocean[data-ready=true]')
  assert.equal((await slip()).stars,3)
  await press('o')
  assert.match(await page.locator('[data-id=stream-arch] em').innerText(),/★★★/)
  assert.equal(await page.locator('[data-id=run]').innerText(),'Race your echo')
  await press('o')

  // Swimming through a gate starts a run without the menu. Leaving ends it.
  await page.evaluate(({position,forward})=>{
    const {pilot}=window.expedition
    pilot.home()
    pilot.position.set(...position.map((v,i)=>v-forward[i]*7))
    pilot.aim(Math.atan2(forward[0],-forward[2]),0)
  },{position:streams.whale.rings[0].position.toArray(),forward:streams.whale.rings[0].forward.toArray()})
  await page.keyboard.down('w')
  await wait(()=>window.expedition.survey.streams.active==='whale')
  await page.keyboard.up('w')
  // Opening the camera stops the current from carrying the boat.
  await press('t')
  await wait(()=>window.expedition.pilot.rush===0)
  await press('t')
  await press('Escape')
  await click('home')
  assert.equal((await slip()).active,null)
  assert.equal((await slip()).stars,3)

  // Four perfect courses unlock the Comet hull.
  for(const [i,id] of streamIds.slice(1,COMET_GOAL/3).entries()) {
    await press('o')
    await click('stream-'+id)
    await click('run')
    await fly(id)
    const {result,stars}=await slip()
    assert.equal(result.stars,3,id+' finished with '+result.rings+' rings')
    assert.equal(stars,6+i*3)
    await shot(id)
  }
  assert.match(await toast(),/Comet hull unlocked/)
  await press('Escape')
  await click('paint-comet')
  await click('resume')
  await wait(()=>window.expedition.sub.sub.body.defines.COMET)
  assert.equal(await page.evaluate(()=>window.expedition.sea.renderer.getContext().getError()),0)
  await shot('comet')
  await page.reload()
  await page.waitForSelector('#ocean[data-ready=true]')
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'comet')
  await press('Escape')
  await click('confirm')
  await click('reset')
  assert.equal((await slip()).stars,0)
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'sunbeam')
  console.log('Slipstream planner, runs, echo, pause, reload, gates, Comet and reset passed')
},{width:1152,height:720})
