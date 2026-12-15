import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'

export async function play(run, {width=1440,height=900,touch=false}={}) {
  await mkdir('test-results',{recursive:true})
  const server = await createServer({server: { host: '127.0.0.1', port: 0 }, logLevel:'error'})
  await server.listen()
  const url=server.resolvedUrls.local[0]
  const software = !!process.env.SOFTWARE || !(process.env.DISPLAY || process.env.WAYLAND_DISPLAY)
  const args = software ? ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] :
    ['--enable-gpu','--use-angle=gl','--ignore-gpu-blocklist']
  let browser
  try {
    browser = await chromium.launch({headless:true, args,
      executablePath: process.env.CHROMIUM || (existsSync(chromium.executablePath()) ? chromium.executablePath() : '/usr/bin/chromium')})
    const page = await browser.newPage({ viewport:{width,height}, hasTouch:touch })
    const errors=[]
    page.on('console', msg=>{
      if(msg.type()==='error') errors.push(msg.text())
      if(msg.type()!=='debug') console.log(msg.text().slice(0,2000))
    })
    page.on('pageerror', e=> {errors.push(String(e));console.error(e)})
    const snap = async name=>page.screenshot({path:'test-results/'+name+'.png',timeout:45000})
    await page.goto(url+'?inspect')
    await page.waitForSelector('#ocean[data-ready=true]',{timeout:60000})
    await run({page, snap, url, errors, browser})
    if(errors.length) throw Error(errors.join('\n'))
  } finally { await browser?.close(); await server.close() }
}
