import { strict as assert } from 'node:assert'
import { play } from './browser.mjs'

// Fullscreen play grabs the pointer, menus give it back.
await play(async ({page})=>{
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:10000})
  const grabbed=()=>page.evaluate(()=>document.pointerLockElement?.id==='ocean')
  await page.mouse.move(700,400)
  await page.mouse.move(800,430,{steps:4})
  assert.equal(await page.evaluate(()=>window.expedition.pilot.heading),0,'hovering must not steer in a window')

  await page.keyboard.press('Escape')
  await page.locator('[data-id=fullscreen]').click()
  await wait(()=>document.fullscreenElement)
  assert.equal(await grabbed(),false,'menus keep the pointer')
  await page.locator('[data-id=resume]').click()
  await wait(()=>document.pointerLockElement&&document.querySelector('#ocean').matches('.grabbed'))

  // The mouse is the helm without a held button; right mouse still orbits.
  await page.mouse.move(900,400,{steps:4})
  await wait(()=>window.expedition.pilot.heading>.1)
  await page.mouse.down({button:'right'})
  await page.mouse.move(1000,400,{steps:4})
  await wait(()=>window.expedition.sub.orbit<-.1)
  await page.mouse.up({button:'right'})
  await wait(()=>window.expedition.sub.orbit===0&&!document.querySelector('#ocean').matches('.steering'))

  await page.keyboard.press('m')
  await wait(()=>!document.pointerLockElement&&document.querySelector('dialog').open)
  // Click as the menu hands control back, before the browser finishes
  // locking the pointer. Chromium already forbids capture during this gap.
  await page.evaluate(()=>{
    const canvas=document.querySelector('#ocean')
    document.querySelector('dialog').addEventListener('close',()=>{
      for(const type of ['pointerdown','pointerup']) {
        canvas.dispatchEvent(new PointerEvent(type,{pointerType:'mouse',pointerId:1,button:0,buttons:type==='pointerdown'?1:0}))
      }
    },{once:true})
  })
  await page.keyboard.press('Escape')
  await wait(()=>document.pointerLockElement&&!document.querySelector('dialog').open)
  assert.equal(await page.evaluate(()=>document.querySelector('#ocean').matches('.steering')),false)

  // Opening the log during that same handoff must leave its buttons usable.
  await page.keyboard.press('m')
  await wait(()=>!document.pointerLockElement&&document.querySelector('dialog').open)
  await page.evaluate(()=>{
    document.querySelector('dialog').addEventListener('close',()=>{
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ'}))
    },{once:true})
  })
  await page.keyboard.press('m')
  await page.locator('dialog[data-page=log] [data-id=resume]').click()
  await wait(()=>document.pointerLockElement&&!document.querySelector('dialog').open)

  // Losing the grab mid-dive pauses instead of leaving a dead cursor.
  await page.evaluate(()=>document.exitPointerLock())
  await wait(()=>document.querySelector('dialog').open&&document.querySelector('dialog').dataset.page==='pause')
  await page.locator('[data-id=resume]').click()
  await wait(()=>document.pointerLockElement)
  await page.evaluate(()=>document.exitFullscreen())
  await wait(()=>!document.fullscreenElement&&!document.pointerLockElement&&document.querySelector('dialog').open)
  assert.equal(await page.evaluate(()=>document.querySelector('#ocean').matches('.grabbed')),false)
})
console.log('pointer grab ok')
