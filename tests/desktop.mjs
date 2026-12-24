import { strict as assert } from 'node:assert'
import { _electron as electron } from 'playwright'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The desktop app with a throwaway profile, so real saves and photos are
// untouched. Needs `npm run build` and a display. It opens a window and
// briefly grabs the mouse.
const home=await mkdtemp(join(tmpdir(),'subaqua-'))
const config=join(home,'config'), pictures=join(home,'Pictures')
await mkdir(join(config,'SubAqua'),{recursive:true})
await writeFile(join(config,'user-dirs.dirs'),'XDG_PICTURES_DIR="'+pictures+'"\n')
await writeFile(join(config,'SubAqua','window.json'),JSON.stringify({fullscreen:false,bounds:{width:1280,height:760}}))
await mkdir('test-results',{recursive:true})

// SUBAQUA_APP checks a packaged build, such as release/linux-unpacked/subaqua.
const packaged=process.env.SUBAQUA_APP
const app=await electron.launch({args:packaged?[]:['.'],executablePath:packaged,env:{...process.env,XDG_CONFIG_HOME:config}})
try {
  const errors=[]
  const page=await app.firstWindow()
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:15000})
  await page.waitForSelector('#ocean[data-ready=true]',{timeout:60000})
  assert.ok(await page.evaluate(()=>typeof window.subaqua?.quit==='function'),'the desktop bridge is available')
  assert.equal(await page.evaluate(()=>typeof window.require),'undefined','the game has no Node access')
  assert.equal(await page.evaluate(()=>location.href),'app://subaqua/index.html')

  // Playing grabs the pointer even in a window; menus hand it back.
  await page.mouse.click(640,380)
  await wait(()=>document.pointerLockElement?.id==='ocean')
  // Click immediately on returning from the chart, while the platform may
  // still be processing the new lock request.
  for(let i=0;i<8;i++) {
    await page.keyboard.press('m')
    await wait(()=>!document.pointerLockElement&&document.querySelector('dialog').open)
    await page.keyboard.press('m')
    await page.mouse.click(640,380)
    await wait(()=>document.pointerLockElement?.id==='ocean'&&!document.querySelector('dialog').open)
  }
  await page.keyboard.press('m')
  await page.getByRole('button',{name:'RMS Titanic'}).click()
  await page.getByRole('button',{name:'Teleport to wreck'}).click()
  await wait(()=>document.pointerLockElement?.id==='ocean')
  await page.getByText('Scan RMS Titanic').waitFor()
  await page.keyboard.press('Escape')
  await wait(()=>!document.pointerLockElement&&document.querySelector('dialog').open)
  assert.ok(await page.locator('[data-id=quit]').isVisible(),'the pause menu can quit')

  await page.locator('[data-id=fullscreen]').click()
  await wait(()=>window.subaqua.fullscreen())
  await page.locator('[data-id=fullscreen]').click()
  await wait(()=>!window.subaqua.fullscreen())
  await page.locator('[data-id=resume]').click()
  await wait(()=>document.pointerLockElement)

  // Photos land in the pictures folder without a dialog.
  await page.keyboard.press('p')
  await wait(()=>/Photo saved/.test(document.body.textContent))
  const saved=await readdir(join(pictures,'SubAqua'))
  assert.ok(saved.some(name=>/^SubAqua-\d+\.png$/.test(name)),'photo saved to '+pictures)
  await page.screenshot({path:'test-results/desktop.png'})

  const closed=app.waitForEvent('close')
  await page.keyboard.press('Escape')
  await page.locator('[data-id=quit]').click()
  await closed
  if(errors.length) throw Error(errors.join('\n'))
} finally {
  await app.close().catch(()=>{})
  await rm(home,{recursive:true,force:true})
}
console.log('desktop app ok')
