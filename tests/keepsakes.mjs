import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'

// Ping, spot the glint, bring it aboard and read its story, up to the letter.
await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/keepsakes-')).split('/').at(-1)
  console.log('Keepsake images in test-results/'+dir)
  const shot=name=>snap(dir+'/'+name)
  const press=key=>page.keyboard.press(key)
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000})
  const says=text=>wait(text=>document.querySelector('#toast.active')?.innerText.startsWith(text),text)
  const kept=()=>page.evaluate(()=>{const {found,dash,adrift}=window.expedition.survey.keepsakes;return {found:[...found],dash,adrift:adrift.map(k=>k.id)}})
  /** Hover a few metres off, looking down at it. */
  const visit=(id,away=4)=>page.evaluate(({id,away})=>{
    const {pilot,sub,survey,terrain}=window.expedition, {position:p}=survey.keepsakes.adrift.find(k=>k.id===id)
    sub.reveal=0
    let best
    for(let a=0;a<16;a++)for(const up of [1.7,2.4,3.1]) {
      const at=p.clone().add({x:Math.sin(a*Math.PI/8)*away,y:up,z:Math.cos(a*Math.PI/8)*away})
      at.y=Math.min(at.y,-1.65)
      if(terrain.floor.blocked(at,1.3))continue
      const view=terrain.floor.cameraReach(at,p.clone().setY(p.y+1.1))
      if(!best||view>best.view+.01)best={at,view}
    }
    pilot.home()
    pilot.position.copy(best.at)
    pilot.heading=Math.atan2(p.x-best.at.x,best.at.z-p.z)
    pilot.pitch=Math.atan2(p.y+.4-best.at.y,away)
  },{id,away})
  const lit=()=>page.evaluate(()=>{
    // Any opaque pixel drawn on the turntable.
    const view=document.querySelector('#exhibit'), {data}=view.getContext('2d').getImageData(0,0,view.width,view.height)
    let n=0
    for(let i=3;i<data.length;i+=4)n+=Number(data[i]>200)
    return n/(view.width*view.height)
  })

  // Before anything is found the log only has outlines and hints.
  await press('u')
  assert.equal(await page.locator('.shelf button').count(),11)
  assert.match(await page.locator('#keepsake').innerText(),/On the sand of the channel/)
  assert.ok(await lit()>.08,'the outline should be drawn')
  await shot('empty')
  await page.locator('[data-id=keepsake-compass]').click()
  await page.locator('[data-id=near]').click()
  assert.equal(await page.evaluate(()=>window.expedition.survey.target),'temple')

  // A ping makes the teapot ring and glint. F picks it up instead of scanning.
  await visit('teapot',13)
  await press('f')
  await wait(()=>{const c=window.expedition.survey.keepsakes;return c.echo(c.adrift[0])>.3})
  await shot('glint')
  await visit('teapot')
  await page.locator('#prompt button').filter({hasText:'Recover enamel teapot'}).waitFor()
  await shot('reach')
  await press('f')
  await says('Enamel teapot recovered')
  await shot('aboard')
  assert.deepEqual(await kept().then(k=>[k.found,k.dash]),[['teapot'],'teapot'])
  await says('It has a place on the dash')
  await press('c')
  await wait(()=>window.expedition.sub.cockpit?.root.getObjectByName('Keepsake · teapot'))
  await page.waitForTimeout(400)
  await shot('dash')
  await press('c')

  // The log opens at the new find, then goes back to being the field log.
  await press('j')
  assert.equal(await page.locator('#panel').getAttribute('data-page'),'keepsakes')
  assert.match(await page.locator('#keepsake').innerText(),/four hundred and six/)
  const before=await page.evaluate(()=>document.querySelector('#exhibit').toDataURL())
  await page.waitForTimeout(500)
  assert.notEqual(await page.evaluate(()=>document.querySelector('#exhibit').toDataURL()),before,'it should turn')
  await shot('story')
  await page.locator('[data-id=dash]').click()
  assert.equal((await kept()).dash,null)
  await page.locator('[data-id=dash]').click()
  assert.equal((await kept()).dash,'teapot')
  await press('j')
  assert.equal(await page.locator('#panel').getAttribute('data-page'),'log')
  await press('j')
  await page.reload()
  await page.waitForSelector('#ocean[data-ready=true]')
  assert.deepEqual(await kept().then(k=>[k.found,k.dash,k.adrift.length]),[['teapot'],'teapot',10])

  // Dolphins lead the way once they have had a look at the boat.
  await page.evaluate(()=>window.expedition.pilot.home())
  await wait(()=>window.expedition.survey.pod.center.distanceTo(window.expedition.pilot.position)<70)
  await press('f')
  await wait(()=>window.expedition.survey.pod.mood==='lead')
  await says('They have found something')
  await page.waitForTimeout(1600)
  await shot('lead')

  // Bring in the rest, one of them by hand. The last find brings up the letter.
  await page.evaluate(()=>{
    const {keepsakes}=window.expedition.survey
    for(const {id} of [...keepsakes.adrift])if(id!=='bell')keepsakes.recover(id)
  })
  await press('Escape')
  assert.match(await page.locator('[data-id=keepsakes]').innerText(),/10 \/ 11/)
  assert.ok(await page.locator('[data-id=paint-marigold]').isDisabled())
  await press('Escape')
  await visit('bell')
  await page.locator('#prompt button').filter({hasText:'Recover ship’s bell'}).waitFor()
  await press('f')
  await says('Ship’s bell recovered')
  await says('All eleven are aboard')
  assert.deepEqual((await kept()).adrift,['bottle'])
  await visit('bottle',12)
  await page.waitForTimeout(500)
  await shot('letter')
  await visit('bottle')
  await page.locator('#prompt button').filter({hasText:'Recover message in a bottle'}).waitFor()
  await press('f')
  await says('Message in a bottle')
  await says('Marigold hull unlocked')
  await press('j')
  assert.match(await page.locator('#keepsake').innerText(),/We are all ashore, the cat included/)
  assert.equal(await page.locator('.shelf button').count(),12)
  await shot('complete')
  for(const [name,width,height] of [['phone',390,844],['small',360,640],['landscape',844,390],['tablet',768,1024]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(150)
    await shot('page-'+name)
    const {wide,cut}=await page.evaluate(()=>{
      const panel=document.querySelector('#panel'), edge=panel.getBoundingClientRect()
      return {wide:panel.scrollWidth-panel.clientWidth,
        cut:[...panel.querySelectorAll('button,p,h2')].some(b=>{const r=b.getBoundingClientRect();return r.left<edge.left||r.right>edge.right})}
    })
    assert.ok(wide<=0&&!cut,name+' should not overflow sideways')
  }
  await page.setViewportSize({width:1152,height:720})
  await press('Escape')
  await press('Escape')
  await page.locator('[data-id=paint-marigold]').click()
  await shot('pause')
  await page.locator('[data-id=resume]').click()
  await page.evaluate(()=>{
    const {pilot,sub}=window.expedition
    pilot.home()
    sub.reveal=0
    sub.orbit=.9
  })
  await page.waitForTimeout(500)
  await shot('hull')

  await press('Escape')
  await page.locator('[data-id=confirm]').click()
  assert.match(await page.locator('#content').innerText(),/keepsakes/)
  await page.locator('[data-id=reset]').click()
  assert.deepEqual(await kept().then(k=>[k.found,k.dash,k.adrift.length]),[[],null,11])
  assert.notEqual(await page.evaluate(()=>window.expedition.sub.finish.id),'marigold')
  assert.equal(await page.evaluate(()=>window.expedition.sea.renderer.getContext().getError()),0)
  console.log('Keepsake glint, recovery, story, dash, dolphins, letter, hull, save and reset passed')
},{width:1152,height:720})
