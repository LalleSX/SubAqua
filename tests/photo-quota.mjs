import { strict as assert } from 'node:assert'
import { play } from './browser.mjs'

await play(async ({page})=>{
  const press=key=>page.keyboard.press(key)
  const click=id=>page.locator('[data-id='+id+']').click()
  const reload=async()=>{
    await page.reload()
    await page.waitForSelector('#ocean[data-ready=true]')
  }
  const enterEngines=async()=>{
    await page.evaluate(()=>window.expedition.pilot.position.set(-89,-3809,-314))
    await page.getByText('Titanic · Engine room').waitFor()
  }
  const log=async()=>{await press('j');await click('wreck')}
  const detail=page.locator('#room-detail')
  const viewer=page.locator('#panel[data-page=picture]')
  const photoKey='subaqua.photo.v1.engines'

  await press('m')
  await click('site-8')
  await click('teleport')
  await page.getByText('Scan RMS Titanic').waitFor()
  await press('f')
  await page.getByText('RMS Titanic surveyed').waitFor()

  // Only the last room's JPEG exceeds quota. The smaller expedition save still fits.
  await page.evaluate(key=>{
    const {survey}=window.expedition
    for(const id of ['hold','stairs','saloon','boilers'])survey.rooms.add(id)
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(name,value) {
      if(name===key)throw new DOMException('test','QuotaExceededError')
      write.call(this,name,value)
    }
  },photoKey)
  await enterEngines()
  await page.getByText('Scan Engine room').waitFor()
  await press('f')
  await page.getByText('Wreck survey complete').waitFor()
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),photoKey),null)
  await press('Escape')
  await click('paint-liner')
  await click('resume')
  await log()
  await detail.locator('img').evaluate(img=>img.decode())
  assert.match(await detail.innerText(),/this session only/i)
  await page.setViewportSize({width:320,height:568})
  const notice=await detail.getByText(/this session only/i).boundingBox()
  const panel=await page.locator('#panel').boundingBox()
  assert.ok(notice.y+notice.height<=panel.y+panel.height,'photo warning is visible without scrolling')
  await page.setViewportSize({width:960,height:750})
  await click('picture')
  assert.match(await viewer.innerText(),/this session only/i)
  await click('chart')
  await click('map')
  await click('picture')
  await viewer.locator('img').evaluate(img=>img.decode())
  assert.doesNotMatch(await viewer.innerText(),/this session only|storage is full/i)
  await click('chart')
  await press('m')
  await press('Escape')
  await click('home')
  await reload()

  await log()
  assert.match(await page.locator('.survey-status').innerText(),/Liner hull unlocked/)
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'liner')
  assert.match(await detail.innerText(),/No photo.*within 4 m/i)
  assert.equal(await detail.locator('img,button').count(),0)
  await click('map')
  await click('site-8')
  await click('teleport')
  await enterEngines()
  await log()
  await click('retake')
  const replacement=await viewer.locator('img').getAttribute('src')
  assert.ok(replacement && replacement===await page.evaluate(key=>localStorage.getItem(key),photoKey))
  await reload()
  await log()
  assert.ok(await detail.locator('img').getAttribute('src')===replacement)
  assert.doesNotMatch(await detail.innerText(),/this session only|No photo/i)
  assert.deepEqual(await page.evaluate(()=>[window.expedition.survey.rooms.size,window.expedition.sub.finish.id]),[5,'liner'])

  await click('resume')
  await press('Escape')
  await click('confirm')
  await click('reset')
  await press('m')
  await click('site-8')
  await click('wreck')
  await click('room-4')
  assert.match(await detail.innerText(),/Uncharted/i)
  assert.equal(await detail.locator('img,button').count(),0)
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),photoKey),null)
  console.log('Room photo quota, independent chart photo, Liner save, retake and reset passed')
},{width:960,height:750})
