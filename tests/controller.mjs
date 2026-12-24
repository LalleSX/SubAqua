import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'

// Supply the standard browser interface at the device boundary. The frame
// loop, input sampling, menus, vehicle and sonar all run as in a normal dive.
await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/pad-')).split('/').at(-1)
  await page.evaluate(()=>{
    const pad=window.testPad={
      connected:true,index:0,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:16},()=>({pressed:false,value:0}))
    }
    Object.defineProperty(navigator,'getGamepads',{configurable:true,get:()=>()=>[pad.connected?pad:null]})
  })
  const drive=(axes=[],buttons=[])=>page.evaluate(async ({axes,buttons})=>{
    const pad=window.testPad
    pad.axes=axes
    for(const [i,button] of pad.buttons.entries()) {
      button.pressed=buttons.includes(i)
      button.value=button.pressed?1:0
    }
    for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
  },{axes,buttons})
  const press=async index=>{await drive([],[index]);await drive()}
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:12000})
  const focus=()=>page.evaluate(()=>document.activeElement?.dataset.id)
  const state=()=>page.evaluate(()=>window.expedition.controls.read())
  await drive([.08,-.13,.14,-.12])
  assert.equal((await state()).thrust,0)
  assert.equal(await page.locator('html.controller').count(),0)
  await drive([0,-.64,0,0],[6])
  const input=await state()
  assert.ok(input.thrust>.5&&input.thrust<.7&&input.heave===-1)
  await drive()
  await page.locator('.hotkeys.pad:visible').waitFor()
  await press(8)
  await page.getByText('Left stick',{exact:true}).waitFor()
  await snap(dir+'/guide')
  await press(1)
  await press(14)
  assert.equal(await focus(),'site-0')
  await press(5)
  assert.equal(await focus(),'site-1')
  await press(0)
  assert.equal(await page.locator('.pin[aria-pressed=true]').getAttribute('data-id'),'site-1')
  await press(1)
  await press(9)
  assert.equal(await focus(),'resume')
  await press(15)
  assert.equal(await focus(),'help')
  await press(13)
  assert.equal(await focus(),'log')
  await press(0)
  await page.waitForSelector('#panel[data-page=log][open]')
  await snap(dir+'/log')
  await press(1)
  await press(13)
  await wait(()=>window.expedition.sea.uniforms.night.value===1)
  await press(2)
  await wait(()=>!window.expedition.sub.lights)
  await press(3)
  await wait(()=>window.expedition.sub.firstPerson)
  await drive([0,0,.7,-.83],[7])
  assert.ok((await state()).heave===1)
  await wait(()=>window.expedition.pilot.pitch>.04)
  await press(1)
  assert.equal(await page.evaluate(()=>window.expedition.pilot.pitch),0)
  await press(3)
  await press(4)
  await wait(()=>Math.abs(window.expedition.pilot.heading-.031)<.012)
  await drive([0,-1,0,0],[5])
  await wait(()=>window.expedition.pilot.speed>8)
  await wait(()=>!document.getElementById('prompt').hidden)
  await drive()
  await snap(dir+'/ping')
  await drive([],[0])
  await wait(()=>window.expedition.survey.found.has('arch'))
  await drive()
  await page.evaluate(()=>{window.expedition.pilot.position.y=-2})
  await drive([.43,-.76,0,0],[7])
  await wait(()=>window.expedition.sea.camera.position.y>0)
  await page.evaluate(()=>{window.testPad.connected=false})
  await wait(()=>window.expedition.controls.read().thrust===0)
  await wait(()=>window.expedition.sea.camera.position.y<0)
  assert.equal(await page.locator('html.controller').count(),0)
  await page.evaluate(()=>{window.testPad.connected=true})
  await drive()
  await press(3)
  await page.keyboard.press('c')
  await page.locator('.hotkeys.keys:visible').waitFor()
  console.log('Simulated controller, analog helm, sonar, menus, disconnect and keyboard handoff passed in '+dir)
},{width:1366,height:768})
