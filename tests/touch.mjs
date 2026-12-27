import { strict as assert } from 'node:assert'
import { mkdtemp } from 'node:fs/promises'
import { play } from './browser.mjs'

await play(async ({page,snap})=>{
  const dir=(await mkdtemp('test-results/touch-')).split('/').at(-1)
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const point=async (selector,id)=>{
    const b=await page.locator(selector).boundingBox()
    assert.ok(b,selector+' must be on screen')
    return {x:b.x+b.width*.5,y:b.y+b.height*.5,id}
  }
  const tap=selector=>page.locator(selector).tap()
  const wait=fn=>page.waitForFunction(fn,undefined,{timeout:12000})
  const center=await point('#stick',1)
  const dive=await point('[data-hold=KeyQ]',2)
  const straight={...center,y:center.y-62}
  await touch('touchStart',center)
  await touch('touchMove',straight)
  await touch('touchStart',straight,dive)
  await wait(()=>{
    const {boost,heave}=window.expedition.controls.read()
    return boost&&heave===-1
  })
  // On software renderers several metres can pass between events. Wait
  // for a physics update with both fingers down before measuring depth.
  await wait(()=>{
    const {x,y,z}=window.expedition.pilot.position
    return z< -4&&y< -16.12&&Math.abs(x)<.1
  })
  const y=await page.evaluate(()=>window.expedition.pilot.position.y)
  assert.ok(y< -16)
  await touch('touchEnd')
  await wait(()=>JSON.stringify(window.expedition.controls.read())===JSON.stringify({thrust:0,steer:0,heave:0,tilt:0,boost:false}))

  // Continue in the channel with one thumb and use the actual sonar button.
  await touch('touchStart',center)
  await touch('touchMove',{...center,y:center.y-41})
  // The teapot beside the channel can come within reach on the way.
  await wait(()=>!document.getElementById('prompt').hidden&&document.querySelector('#prompt span').textContent==='Scan Coral Arch')
  await touch('touchEnd')
  await snap(dir+'/approach')
  await tap('.touch [data-action=sonar]')
  await wait(()=>window.expedition.survey.found.has('arch'))
  await tap('.tools [data-action=pause]')
  await tap('[data-id=paint-coral]')
  await wait(()=>window.expedition.sub.finish.id==='coral')
  await tap('[data-id=night]')
  await wait(()=>window.expedition.sea.uniforms.night.value===1)
  await tap('[data-id=camera]')
  await wait(()=>window.expedition.sub.firstPerson)
  await touch('touchStart',{x:135,y:220,id:4})
  await touch('touchMove',{x:197,y:181,id:4})
  await touch('touchEnd')
  await wait(()=>window.expedition.pilot.heading>.1 && window.expedition.pilot.pitch>.1)
  await snap(dir+'/pilot')
  await page.evaluate(()=>{window.expedition.pilot.position.y=-2})
  await touch('touchStart',await point('[data-hold=KeyE]',5))
  await wait(()=>window.expedition.sea.camera.position.y>0)
  await touch('touchEnd')
  await wait(()=>window.expedition.sea.camera.position.y<0&&window.expedition.sub.cockpit.root.visible)
  assert.equal(await page.evaluate(()=>window.expedition.sub.firstPerson),true)
  await tap('.tools [data-action=map]')
  await tap('[data-id=site-1]')
  await tap('[data-id=track]')
  await wait(()=>window.expedition.survey.target==='forest')
  await tap('#waypoint button')
  await wait(()=>window.expedition.pilot.heading>2)
  await tap('.tools [data-action=pause]')
  await tap('[data-id=home]')

  for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[768,1024]]) {
    await page.setViewportSize({width,height})
    await wait(()=>Math.abs(window.expedition.sea.camera.aspect-innerWidth/innerHeight)<1e-4)
    for(const panel of ['hud','map','log','pause','tides','wreck']) {
      if(panel==='wreck') {
        await tap('.tools [data-action=map]')
        await page.getByRole('button',{name:'RMS Titanic'}).tap()
        await tap('[data-id=teleport]')
        await page.getByText('Scan RMS Titanic').waitFor()
        await tap('.tools [data-action=map]')
      } else if(panel==='tides') await tap('#tide')
      else if(panel!=='hud') await tap('.tools [data-action='+panel+']')
      await snap(dir+'/'+width+'-'+panel)
      const failures=await page.evaluate(panel=>{
        const area=document.getElementById(panel==='hud'?'hud':'panel')
        const issues=[]
        if(area.scrollWidth>area.clientWidth+1) issues.push('horizontal overflow')
        const items=panel==='hud'?['.branding','.tools','.telemetry','#sonar','#stick','#compass','#tide','.touch button']:
          ['.close','.pin','.entry-title button','.paints button','.switches button','.phases button','.ground','.trim button']
        const visible=[...area.querySelectorAll(items.join(','))].filter(e=>e.getClientRects().length)
        for(const [i,a] of visible.entries()) {
          const r=a.getBoundingClientRect()
          if(r.left< -1||r.right>innerWidth+1)issues.push(a.outerHTML.slice(0,55)+' off screen')
          for(const b of visible.slice(i+1)) {
            const s=b.getBoundingClientRect()
            if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+2&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+2)
              issues.push('overlap between '+a.outerHTML.slice(0,45)+' and '+b.outerHTML.slice(0,45))
          }
        }
        return issues
      },panel)
      assert.deepEqual(failures,[],width+' '+panel+': '+failures.join(', '))
      if(panel!=='hud')await tap('.close')
      if(panel==='wreck') {
        await tap('.tools [data-action=pause]')
        await tap('[data-id=home]')
      }
    }
  }
  await page.evaluate(()=>{
    const {pilot,survey}=window.expedition
    pilot.home()
    pilot.position.set(-89,-1480,-151)
    survey.target='titanic'
  })
  await page.waitForSelector('#prompt [data-action=lens]:visible')
  for(const [width,height] of [[320,568],[430,650],[390,844]]) {
    await page.setViewportSize({width,height})
    await snap(dir+'/'+width+'-stop')
    assert.ok(await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('#prompt button:not([hidden])')]
      const instruments=document.querySelectorAll('#stick,.touch button,#target,#range,#sonar,.telemetry')
      return buttons.length===2 && buttons.every(button=>{
        const r=button.getBoundingClientRect()
        return [...instruments].every(el=>{
          const s=el.getBoundingClientRect()
          return r.bottom<=s.top||r.top>=s.bottom||r.right<=s.left||r.left>=s.right
        })
      })
    }),'photo stop actions must clear the instruments at '+width)
  }
  await tap('#prompt [data-action=lens]')
  await tap('.shutter [data-action=align]')
  await wait(()=>document.getElementById('rating').textContent==='★★☆')
  for(const [width,height] of [[320,568],[568,320],[390,844]]) {
    await page.setViewportSize({width,height})
    await snap(dir+'/'+width+'-finder')
    assert.ok(await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('.shutter button,#response')]
      return buttons.every(button=>{
        const box=button.getBoundingClientRect()
        return box.x>=0&&box.right<=innerWidth&&box.y>=0&&box.bottom<=innerHeight&&
          button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
      })
    }),'camera buttons must be tappable at '+width)
  }
  await tap('#response')
  await wait(()=>document.getElementById('rating').textContent==='★★★')
  await tap('.shutter [data-action=sonar]')
  await tap('.shutter [data-action=album]')
  await page.locator('#subject-detail img').evaluate(img=>img.decode())
  await snap(dir+'/album')
  assert.ok(await page.evaluate(()=>document.getElementById('panel').scrollWidth<=document.getElementById('panel').clientWidth+1))
  await tap('.close')
  await tap('.shutter [data-action=lens]')
  await wait(()=>!window.expedition.sub.lens)
  await tap('.tools [data-action=pause]')
  await tap('[data-id=home]')
  await tap('.tools [data-action=log]')
  await tap('[data-id=research]')
  await snap(dir+'/brief')
  await tap('[data-id=begin]')
  await tap('#study-cue[data-action=ping]')
  await tap('#study-cue[data-action=lens]')
  await tap('.shutter [data-action=align]')
  await page.waitForSelector('#study.ready')
  await snap(dir+'/silver-wheel')
  await tap('#study-cue[data-action=sonar]')
  await wait(()=>window.expedition.survey.research.steps.wheel===3)
  await tap('.shutter [data-action=album]')
  await tap('[data-id=research]')
  await page.locator('.brief img').evaluate(image=>image.decode())
  assert.match(await page.locator('[data-id=study-wheel]').innerText(),/Complete/i)
  await snap(dir+'/research')
  await tap('.close')
  await tap('.shutter [data-action=lens]')
  await page.setViewportSize({width:320,height:568})
  await tap('#tide')
  const live=await page.evaluate(()=>window.expedition.tide.phase)
  const next=live==='ebb'?'flood':'ebb'
  await tap('[data-id=phase-'+next+']')
  await tap('[data-id=ground-turtle]')
  assert.equal(await page.locator('.phases [aria-pressed=true]').getAttribute('data-id'),'phase-'+next)
  assert.equal(await page.locator('.ground[aria-pressed=true]').getAttribute('data-id'),'ground-turtle')
  assert.equal(await page.evaluate(()=>window.expedition.tide.phase),live)
  await snap(dir+'/320-preview')
  await tap('[data-id=track-ground]')
  await wait(()=>!document.getElementById('panel').open)
  assert.deepEqual(await page.evaluate(()=>{
    const {phase,course}=window.expedition.tide
    return [phase,course]
  }),[next,'turtle'])
  await page.waitForFunction(phase=>document.querySelector('#tide b').textContent.toLowerCase()===phase,next,{timeout:12000})
  console.log('Touch, tide planning, Silver wheel study and responsive layout checks passed in '+dir)
},{width:390,height:844,touch:true})
