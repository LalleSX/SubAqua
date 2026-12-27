import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'

// Meet the dolphins the way a player does: ping, look, race and surface.
await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/pod-')).split('/').at(-1)
  console.log('Dolphin images in test-results/'+dir)
  const shot=name=>snap(dir+'/'+name)
  const press=key=>page.keyboard.press(key)
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000})
  const toast=()=>page.locator('#toast').innerText()
  const pod=()=>page.evaluate(()=>{
    const {pod}=window.expedition.survey
    return {mood:pod.mood,met:pod.met,ridden:pod.ridden,named:pod.named,
      range:pod.center.distanceTo(window.expedition.pilot.position)}
  })
  const charged=()=>wait(()=>window.expedition.survey.charge===1)

  // An unhurried start leaves them to pass by. A ping brings them over.
  await wait(()=>window.expedition.survey.pod.center.distanceTo(window.expedition.pilot.position)<70)
  await press('f')
  await wait(()=>window.expedition.survey.pod.met)
  await wait(()=>document.querySelector('#toast').innerText.startsWith('A pod of dolphins'))
  await wait(()=>window.expedition.survey.pod.mood==='play')
  await shot('greeting')
  await charged()
  await press('f')
  await wait(()=>window.expedition.survey.animals.has('dolphin'))

  // One of them comes to look through the window and can sit for a portrait.
  await press('c')
  await wait(()=>{
    const {pilot,survey}=window.expedition
    return survey.pod.members.some(d=>Math.cos(d.yaw-pilot.heading)<-.9&&d.position.distanceTo(pilot.position)<6)
  })
  await shot('window')
  await press('c')
  await press('t')
  await page.evaluate(()=>{
    const {pilot,survey}=window.expedition, p=survey.pod.members[0].position
    pilot.aim(Math.atan2(p.x-pilot.position.x,pilot.position.z-p.z)-pilot.heading,0)
  })
  await wait(()=>document.querySelector('#species').textContent==='Ribbon dolphin'&&document.querySelector('#rating').textContent!=='☆☆☆')
  await press('f')
  await wait(()=>window.expedition.survey.portraits.has('dolphin'))
  await press('t')

  // Hold a boost and they ride the bow. They keep their glow at night.
  await press('n')
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await wait(()=>window.expedition.survey.pod.ridden>40)
  assert.equal((await pod()).mood,'ride')
  await shot('racing')
  assert.ok(await page.evaluate(()=>window.expedition.survey.pod.members.every(d=>d.velocity.length()>6)))
  // Rise, and they leap past the lens over open water.
  await page.keyboard.down('e')
  await wait(()=>window.expedition.pilot.position.y>-2)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await press('n')
  await wait(()=>window.expedition.sea.camera.position.y>1.2&&window.expedition.sea.uniforms.night.value===0)
  await wait(()=>{
    const {survey,sea}=window.expedition
    return survey.pod.members.some(d=>{
      const p=d.position.clone().project(sea.camera)
      return d.position.y>1.3&&Math.abs(p.x)<.7&&p.z<1&&d.position.distanceTo(sea.camera.position)<24
    })
  })
  await shot('leap')
  // Read the drawn frame: the body must stand in front of the sky.
  const dark=await page.evaluate(async()=>{
    const {survey,sea}=window.expedition
    for(let i=0;i<900;i++) {
      await new Promise(requestAnimationFrame)
      for(const d of survey.pod.members) {
        const p=d.position.clone().project(sea.camera)
        if(d.position.y<1||Math.abs(p.x)>.8||p.z>1||d.position.distanceTo(sea.camera.position)>21)continue
        sea.draw()
        const gl=sea.renderer.getContext(), {width,height}=sea.renderer.domElement
        const at=(dx,dy)=>{
          const px=new Uint8Array(4)
          gl.readPixels(Math.round((p.x+1)*width/2+dx),Math.round((p.y+1)*height/2+dy),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
          return px[0]+px[1]+px[2]
        }
        const body=at(0,0), sky=at(0,height*.2)
        if(Math.abs(body-sky)>60)return true
      }
    }
    return false
  })
  assert.ok(dark,'a leaping dolphin should cover the sky behind it')
  await page.keyboard.up('e')

  // A longer trip earns a name, and the log keeps the distance.
  await wait(()=>window.expedition.sea.camera.position.y<0)
  await press('j')
  await page.locator('[data-id=animal-dolphin]').click()
  assert.match(await page.locator('#log-entry').innerText(),/You have traveled \d+ m together\./)
  await shot('log')
  await press('j')
  await page.evaluate(()=>{
    window.expedition.survey.pod.ridden=498
    window.expedition.pilot.aim(Math.PI,0)
  })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await wait(()=>document.querySelector('#toast').innerText.startsWith('The pod has given you a name'))
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  assert.match(await toast(),/Ping anywhere in the shallows/)
  await page.reload()
  await page.waitForSelector('#ocean[data-ready=true]')
  const saved=await pod()
  assert.ok(saved.met&&saved.named&&saved.ridden>=500)
  await press('j')
  await page.locator('[data-id=animal-dolphin]').click()
  assert.match(await page.locator('#log-entry').innerText(),/They have a name for you now/)
  await press('Escape')

  // Two kinds of quiet: no company during a study, and none on the cable.
  await page.evaluate(()=>window.expedition.pilot.home())
  await press('j')
  await page.locator('[data-id=research]').click()
  await page.locator('[data-id=begin]').click()
  await wait(()=>window.expedition.survey.research.active==='wheel')
  await charged()
  await press('f')
  await page.waitForTimeout(2600)
  assert.equal((await pod()).mood,'roam')

  await press('Escape')
  await page.locator('[data-id=confirm]').click()
  await page.locator('[data-id=reset]').click()
  assert.deepEqual(await page.evaluate(()=>{const {pod}=window.expedition.survey;return [pod.met,pod.ridden]}),[false,0])
  assert.equal(await page.evaluate(()=>window.expedition.sea.renderer.getContext().getError()),0)
  console.log('Dolphin greeting, portrait, race, leaps, name, save and reset passed')
},{width:1152,height:720})
