import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'

export async function play(run, {width=1440,height=900,touch=false,reduced=false,offline=false}={}) {
  await mkdir('test-results',{recursive:true})
  const server=offline?null:await createServer({server: { host:'127.0.0.1', port:0, hmr:false },logLevel:'error'})
  await server?.listen()
  const url=offline?new URL('../build/SubAqua.html',import.meta.url).href:server.resolvedUrls.local[0]+'?inspect'
  // GPU=vulkan renders on the real card even without a display.
  const backend=process.env.GPU
  const software=!backend && (!!process.env.SOFTWARE || !(process.env.DISPLAY || process.env.WAYLAND_DISPLAY))
  const args=software?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:
    ['--enable-gpu','--use-angle='+(backend||'gl'),'--ignore-gpu-blocklist',...backend==='vulkan'?['--enable-features=Vulkan']:[]]
  let browser
  try {
    browser=await chromium.launch({headless:true,args,
      executablePath:process.env.CHROMIUM || (existsSync(chromium.executablePath())?chromium.executablePath():'/usr/bin/chromium')})
    const page=await browser.newPage({ viewport:{width,height}, hasTouch:touch,offline,reducedMotion:reduced?'reduce':'no-preference' })
    const errors=[]
    page.on('console',msg=>{
      if(msg.type()==='error')errors.push(msg.text())
      if(msg.type()!=='debug') console.log(msg.text().slice(0,2000))
    })
    page.on('pageerror', e=> {errors.push(String(e));console.error(e)})
    if(offline)page.on('request',req=>{
      if(!['data:','file:','blob:'].includes(new URL(req.url()).protocol))errors.push('External request '+req.url())
    })
    const snap=async name=>page.screenshot({path:'test-results/'+name+'.png',timeout:45000})
    await page.goto(url)
    await page.waitForSelector('#ocean[data-ready=true]',{timeout:60000})
    await run({page,snap,url,errors,browser})
    if(errors.length)throw Error(errors.join('\n'))
  } finally { await browser?.close(); await server?.close() }
}
