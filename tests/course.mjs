import {play} from './browser.mjs'
await play(async ({page,snap})=>{
  const report=async()=>console.log(await page.evaluate(()=>{const {pilot,survey,controls,time,sea}=window.expedition;return [time,pilot.position.toArray(),pilot.speed,survey.target,[...controls.keys],sea.renderer.info.render.triangles]}))
  await report()
  await page.keyboard.down('w')
  for(let i=0;i<5;i++){
    await page.waitForTimeout(700)
    await report()
  }
  await page.keyboard.up('w')
  await page.waitForTimeout(480);await snap('arch')
  await page.keyboard.press('f');await page.waitForTimeout(1600)
  await report();await snap('record')
  await page.keyboard.down('w');await page.waitForTimeout(2700);await page.keyboard.up('w')
  await report();await snap('past')
})
