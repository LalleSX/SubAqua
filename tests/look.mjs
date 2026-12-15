import { play } from './browser.mjs'
await play(async ({page,snap})=>{
  console.log(await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}))
  await page.waitForTimeout(500)
  await snap(process.argv[2]||'game-'+Date.now())
  console.log(await page.evaluate(async ()=>{
    const times=[]
    for(let i=0;i<10;i++) times.push(await new Promise(requestAnimationFrame))
    return times.slice(1).map((t,i)=>Math.round(t-times[i]))
  }))
})
