import { strict as assert } from 'node:assert'
import { mkdtemp, readFile } from 'node:fs/promises'
import { play } from './browser.mjs'

await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/research-')).split('/').at(-1)
  console.log('Reef research images in test-results/'+dir)
  const shot=name=>snap(dir+'/'+name)
  const press=key=>page.keyboard.press(key)
  const click=id=>page.locator('[data-id='+id+']').click()
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:35000})
  const state=()=>page.evaluate(()=>window.expedition.survey.research.save())
  const reload=async()=>{
    await page.reload()
    await page.waitForSelector('#ocean[data-ready=true]')
  }
  const journal=async()=>{
    await press('j')
    await click('research')
  }
  const capture=async (id,animal)=>{
    await wait(()=>window.expedition.survey.research.ready&&window.expedition.survey.research.flash>.98&&
      document.getElementById('rating').textContent==='★★★')
    await shot(id)
    await press('f')
    const r=await state()
    assert.equal(r.steps[id],3)
    assert.equal(r.evidence[id].id,animal)
    assert.ok(r.evidence[id].stars>=2)
    assert.equal(r.active,null)
    await journal()
    await page.locator('.brief img').evaluate(image=>image.decode())
    assert.equal(await page.locator('.brief li.done').count(),3)
    await shot(id+'-notes')
  }

  await journal()
  await shot('brief')
  await click('begin')
  await press('f')
  await wait(()=>window.expedition.survey.research.stage===1)
  await press('t')
  await press('g')
  await wait(()=>window.expedition.survey.research.formation>.25)
  await press('f')
  assert.equal((await state()).steps.wheel,1,'an early portrait does not complete the study')
  await capture('wheel','shoal')

  await click('study-passage')
  await click('begin')
  await press('t')
  await press('g')
  await wait(()=>window.expedition.survey.research.stage===1)
  await press('t')
  assert.ok(await page.evaluate(()=>Math.cos(window.expedition.pilot.heading)<-.95),
    'leaving the lens should keep the bow pointed at the departing turtle')
  await wait(()=>window.expedition.survey.research.circling>.7)
  const leg=(await state()).travel
  assert.ok(leg>0&&leg<.5)
  await shot('catch-up')
  await journal()
  await click('suspend')
  await reload()
  assert.equal((await state()).active,null)
  await journal()
  await click('begin')
  assert.equal((await state()).active,'passage')
  assert.equal((await state()).travel,leg)
  await press('r')
  // Match the turtle's pace with short bursts. Face the tag on each leg.
  for(let leg=0;leg<18;leg++) {
    await wait(()=>{
      const {pilot,survey:{research:r}}=window.expedition
      return r.stage===2||pilot.position.distanceTo(r.origin)>13
    })
    if(await page.evaluate(()=>{
      const {pilot,survey:{research:r}}=window.expedition
      return r.stage===2&&pilot.position.distanceTo(r.origin)<=9.2
    }))break
    await press('g')
    await page.keyboard.down('w')
    await wait(()=>{
      const {pilot,survey:{research:r}}=window.expedition
      return pilot.position.distanceTo(r.origin)<(r.stage===2?9.3:10.5)
    })
    await page.keyboard.up('w')
    await wait(()=>window.expedition.pilot.speed<1.3)
  }
  assert.equal((await state()).travel,1)
  await press('t')
  await press('g')
  await capture('passage','turtle')

  await click('study-veil')
  await click('begin')
  await page.getByText('Rise to 2 m to clear the reef').waitFor()
  await page.keyboard.down('e')
  await wait(()=>window.expedition.pilot.position.y>=-2.2)
  await page.keyboard.up('e')
  const approach=async (boost,reached)=>{
    await wait(()=>window.expedition.pilot.speed<.2)
    await press('g')
    await wait(()=>{
      const {pilot,survey}=window.expedition
      const d=survey.guidance(pilot.position,[]).point.position.clone().sub(pilot.position)
      const angle=Math.atan2(d.x,-d.z)-pilot.heading
      const pitch=Math.max(-1.16,Math.atan2(d.y,Math.hypot(d.x,d.z)))
      return Math.cos(angle)>.99999&&Math.abs(pitch-pilot.pitch)<.005
    })
    if(boost)await page.keyboard.down('Shift')
    await page.keyboard.down('w')
    await wait(reached)
    await page.keyboard.up('w')
    if(boost)await page.keyboard.up('Shift')
  }
  await shot('crossing')
  await approach(true,()=>window.expedition.survey.research.point.id==='research')
  await approach(false,()=>{
    const {pilot,survey}=window.expedition
    return pilot.position.distanceTo(survey.research.origin)<17
  })
  await wait(()=>window.expedition.pilot.speed<.5)
  await page.locator('#study-cue[data-action=night]').click()
  await page.locator('#study-cue[data-action=lights]').click()
  await press('t')
  await press('g')
  await wait(()=>window.expedition.survey.research.ready)
  await press('x')
  await wait(()=>!window.expedition.survey.research.visible)
  assert.equal((await state()).steps.veil,2)
  assert.equal(await page.locator('#rating').textContent(),'')
  assert.match(await page.locator('#advice').innerText(),/Watching the drift/)
  await press('f')
  assert.equal(await page.evaluate(()=>window.expedition.survey.portraits.has('veil')),false)
  await shot('startled')
  await capture('veil','veil')
  assert.match(await page.locator('#toast').textContent(),/Field print ready/)
  assert.match(await page.locator('#content').innerText(),/reef naturalist/i)
  const completed=await state()
  await reload()
  assert.deepEqual(await state(),completed)
  await journal()
  await click('portfolio')
  await page.waitForSelector('[data-id=download]:enabled')
  await shot('print')
  const saved=page.waitForEvent('download')
  await click('download')
  const download=await saved
  assert.equal(download.suggestedFilename(),'SubAqua-Reef-Naturalist.png')
  const path='test-results/'+dir+'/'+download.suggestedFilename()
  await download.saveAs(path)
  const png=await readFile(path)
  assert.equal(png.toString('ascii',1,4),'PNG')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1920,1000])
  await click('research')
  assert.ok(await page.locator('[data-id=study-wheel][aria-pressed=true]').isVisible())
  await page.locator('.close').click()
  await press('Escape')
  await click('home')

  // Repeat at a greater distance. The album should keep its better image,
  // even when a full store only allows a temporary research photo.
  const original=await page.evaluate(()=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(name,value) {
      if(name==='subaqua.photo.v1.study-wheel')throw new DOMException('test','QuotaExceededError')
      write.call(this,name,value)
    }
    return localStorage.getItem('subaqua.photo.v1.portrait-shoal')
  })
  assert.ok(original?.startsWith('data:image/jpeg;base64,'))
  await journal()
  await click('begin')
  await page.keyboard.down('s')
  await wait(()=>window.expedition.pilot.position.z>6)
  await page.keyboard.up('s')
  await wait(()=>window.expedition.pilot.speed<.5)
  await press('f')
  await wait(()=>window.expedition.survey.research.stage===1)
  await press('t')
  await press('g')
  await wait(()=>window.expedition.survey.research.ready)
  await press('f')
  assert.deepEqual((await state()).evidence.wheel,{id:'shoal',stars:2,depth:16,sessionOnly:true})
  assert.equal(await page.evaluate(()=>localStorage.getItem('subaqua.photo.v1.portrait-shoal')),original)
  await journal()
  assert.match(await page.locator('.brief').innerText(),/this session only/i)
  assert.notEqual(await page.locator('.brief img').getAttribute('src'),original)
  await reload()
  await journal()
  assert.equal(await page.locator('.brief img,[data-id=portfolio]').count(),0)
  assert.match(await page.locator('.brief').innerText(),/image unavailable/i)
  assert.match(await page.locator('#content').innerText(),/reef naturalist/i)
  await page.locator('.close').click()
  await press('Escape')
  await click('confirm')
  await click('reset')
  assert.deepEqual((await state()).evidence,{})
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('subaqua.photo.'))),[])
  console.log('Three research assignments complete',completed)
},{width:1152,height:720})
