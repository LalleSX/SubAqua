import { strict as assert } from 'node:assert'
import { mkdtemp, readFile } from 'node:fs/promises'
import { play } from './browser.mjs'
import { blackwater } from '../src/world/portraits.ts'

await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/portraits-')).split('/').at(-1)
  const press=key=>page.keyboard.press(key)
  const click=id=>page.locator('[data-id='+id+']').click()
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:25000})
  const shot=name=>snap(dir+'/'+name)
  const rating=()=>page.locator('#rating').innerText()
  const reload=async()=>{
    await page.reload()
    await page.waitForSelector('#ocean[data-ready=true]')
  }
  const portrait=id=>page.evaluate(id=>window.expedition.survey.portraits.get(id),id)
  const album=page.locator('#panel[data-page=album][open]')
  const photo=album.locator('#subject-detail img')

  await press('Escape')
  assert.ok(await page.locator('[data-id=paint-prism]').isDisabled())
  await click('map')
  await click('site-8')
  await shot('chart')
  await click('photo-dive')
  await wait(()=>window.expedition.pilot.speed>20)
  await press('g')
  await wait(()=>!window.expedition.pilot.cableStop)
  assert.equal(await page.evaluate(()=>window.expedition.pilot.speed),0)

  // Advance the same fixed-step physics between photo stops as the manual
  // Titanic dive test. Every departure, camera action and scan uses the UI.
  const advance=depth=>page.evaluate(depth=>{
    const {pilot,terrain,controls}=window.expedition
    const input=controls.read()
    for(let i=0;pilot.cableStop && -pilot.position.y<depth && i<90*60;i++)pilot.step(input,1/90,terrain.floor)
    return -pilot.position.y
  },depth)
  const ride=async depth=>{
    await press('g')
    if(depth===3180) {
      await advance(2420)
      await page.getByText('Stop & ping').click()
      await wait(()=>!window.expedition.pilot.cableStop&&window.expedition.survey.elapsed>.8)
      assert.equal(await page.evaluate(()=>window.expedition.pilot.speed),0)
      assert.match(await page.locator('#toast').innerText(),/Siphonophore Drift/)
      await shot('drift')
      await page.getByText('Ride to 3180 m',{exact:true}).click()
    }
    assert.equal(await advance(depth),depth)
    await page.waitForFunction(d=>+document.getElementById('depth').textContent===d,depth)
  }

  for(const [id,depth] of [['comb',420],['squid',1480],['angler',3180]]) {
    await ride(depth)
    await page.waitForSelector('#prompt [data-action=lens]:visible')
    await shot(id+'-stop')
    await press('t')
    await press('g')
    await page.locator('#finder:visible #species').filter({hasText:blackwater[id].name}).waitFor()
    await wait(()=>window.expedition.sub.watching && document.getElementById('rating').textContent.startsWith('★★'))
    assert.equal(await page.evaluate(()=>window.expedition.sub.sub.root.visible),false)
    if(id==='comb') {
      await page.getByText('Free aim',{exact:true}).click()
      await wait(()=>!window.expedition.sub.watching)
      await press('g')
      await wait(()=>window.expedition.sub.watching)
    }
    if(id!=='comb'){
      await page.waitForSelector('#response:visible')
      assert.equal(await rating(),'★★☆')
      await shot(id+'-before')
      await press('f')
      assert.equal((await portrait(id)).stars,2)
      if(id==='angler')assert.match(await page.locator('#toast').innerText(),/Dive print ready/)
      if(id==='squid')await press('x')
      else await page.locator('#response').click()
    }
    await wait(()=>document.getElementById('rating').textContent==='★★★')
    await shot(id+'-focus')
    await press('f')
    assert.deepEqual(await portrait(id),{id,stars:3,depth})
    await press('j')
    await photo.evaluate(image=>image.decode())
    assert.equal(await album.locator('.sheet img').count(),['comb','squid','angler'].indexOf(id)+1)
    if(id==='angler') {
      assert.match(await album.innerText(),/Prism hull unlocked/)
      await shot('album')
      await click('print')
      await page.waitForSelector('[data-id=download]:enabled')
      await shot('print')
      const saved=page.waitForEvent('download')
      await click('download')
      const download=await saved
      assert.equal(download.suggestedFilename(),'SubAqua-Blackwater.png')
      assert.equal(await download.failure(),null)
      const path='test-results/'+dir+'/'+download.suggestedFilename()
      await download.saveAs(path)
      const png=await readFile(path)
      assert.equal(png.toString('ascii',1,4),'PNG')
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1920,1000])
      await click('album')
    }
    await press('j')
    await press('t')
    await wait(()=>!window.expedition.sub.lens)
  }
  await press('Escape')
  await click('paint-prism')
  await click('resume')
  await shot('prism')
  await reload()
  assert.equal(await page.evaluate(()=>window.expedition.sub.finish.id),'prism')
  await press('j')
  await click('album')
  await click('subject-squid')
  await photo.evaluate(image=>image.decode())
  await shot('squid-album')
  await page.locator('.close').click()
  await ride(3800)
  await page.getByText('Scan RMS Titanic').waitFor()
  await press('f')
  await wait(()=>window.expedition.survey.found.has('titanic'))
  await shot('arrival')
  assert.deepEqual(await page.evaluate(()=>[window.expedition.survey.phrases,window.expedition.survey.animals.size]),[0,0])

  // The expedition record still fits, but a retake can't replace its JPEG.
  await page.evaluate(()=>{
    const {pilot}=window.expedition
    pilot.position.set(-89,-422,-151)
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(name,value) {
      if(name==='subaqua.photo.v1.portrait-comb')throw new DOMException('test','QuotaExceededError')
      write.call(this,name,value)
    }
  })
  await press('l')
  await press('t')
  await press('g')
  await wait(()=>document.getElementById('rating').textContent==='★★★'&&document.getElementById('species').textContent==='Prism comb jelly')
  await press('f')
  await press('j')
  await photo.evaluate(image=>image.decode())
  assert.match(await album.innerText(),/this session only/)
  await reload()
  await press('j')
  await click('album')
  assert.equal((await portrait('comb')).depth,422)
  assert.equal(await photo.count(),0,'an older cached image must not be presented as the new shot')
  assert.match(await album.innerText(),/Image unavailable/)
  assert.equal(await page.locator('[data-id=print]').count(),0)
  await page.locator('.close').click()
  await press('Escape')
  await click('confirm')
  await click('reset')
  await reload()
  assert.deepEqual(await page.evaluate(()=>[window.expedition.sub.finish.id,window.expedition.survey.portraits.size,
    Object.keys(localStorage).filter(key=>key.includes('portrait-'))]),['sunbeam',0,[]])
  // Both exposures occur during the same frame, before the site echo returns.
  await page.evaluate(()=>window.expedition.pilot.position.set(0,-16,-22))
  await press('t')
  await press('g')
  await page.waitForSelector('#finder.ready')
  await page.evaluate(()=>{
    for(const code of ['KeyX','KeyF'])window.dispatchEvent(new KeyboardEvent('keydown',{code}))
  })
  await wait(()=>window.expedition.survey.found.has('arch'))
  assert.ok(await page.evaluate(()=>localStorage.getItem('subaqua.photo.v1.arch')?.startsWith('data:image/jpeg')&&
    Object.keys(localStorage).some(key=>key.includes('portrait-'))))
  console.log('Cable, three photo stops, live reactions, album, Prism, bow survey and reset passed in '+dir)
},{width:1056,height:660})
