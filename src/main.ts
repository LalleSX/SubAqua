import { Hydrophone } from './audio.ts'
import { Controls, type Action } from './controls.ts'
import { Kestrel } from './render/kestrel.ts'
import { Ocean, type Quality } from './render/ocean.ts'
import { Plankton } from './render/particles.ts'
import { Survey, SAVE_KEY } from './survey.ts'
import { byId, Instruments } from './ui/instruments.ts'
import { Panels } from './ui/panels.ts'
import { inChart } from './world/chart.ts'
import { plantReef } from './world/garden.ts'
import { clamp } from './world/math.ts'
import { Pilot } from './world/navigation.ts'
import { Terrain } from './world/terrain.ts'
import { Wildlife } from './world/wildlife.ts'

const canvas=byId<HTMLCanvasElement>('ocean')
const boot=byId('boot')

function welcomeError(message:string) {
  boot.hidden=false
  boot.querySelector('span')!.textContent=message
}

function dive(){
  const sea=new Ocean(canvas)
  const pilot=new Pilot()
  const survey=new Survey()
  const ui=new Instruments()
  const sound=new Hydrophone()
  const sub=new Kestrel(sea)
  const terrain=new Terrain(sea)
  plantReef(sea, terrain)
  terrain.patches.build()
  const wildlife=new Wildlife(sea)
  const plankton=new Plankton(sea)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let quality: Quality=sea.software?'low':navigator.maxTouchPoints?'balanced':'high'
  let limited=false, still=true, paused=false, lost=false
  let time=0, lastSaved=0, lastFrame=performance.now(), dirty=true

  function save() {
    try {
      localStorage.setItem(SAVE_KEY,JSON.stringify({
        ...survey.save(pilot.travel,pilot.deepest),
        position:pilot.position.toArray(), heading:pilot.heading, pitch:pilot.pitch,
        quality, enabled:sound.enabled, lights:sub.lights, still
      }))
    } catch { limited=true }
    lastSaved=time
  }

  try {
    const value=localStorage.getItem(SAVE_KEY)
    if(value) {
      const data=JSON.parse(value)
      survey.restore(data)
      if(Number.isFinite(data.travel)) pilot.travel=Math.max(0,data.travel)
      if(Number.isFinite(data.deepest)) pilot.deepest=clamp(data.deepest,16,130)
      if(Array.isArray(data.position)&&data.position.length===3&&data.position.every(Number.isFinite)) {
        const [x,y,z]=data.position
        if(inChart(x,z,-.01)&&!terrain.floor.blocked(pilot.position.clone().set(x,y,z),.75)) {
          pilot.position.set(x,y,z)
          if(Number.isFinite(data.heading)&&Number.isFinite(data.pitch)) pilot.aim(data.heading,data.pitch)
          still=data.still===true
          if(!still) sub.reveal=0
        }
      }
      if(['high','balanced','low'].includes(data.quality)) quality=data.quality
      if(data.enabled===false) sound.mute(true)
      sub.lights=data.lights!==false
    }
  } catch { limited=true }
  ui.audio(sound.enabled)

  function resize() {
    sea.resize(Math.max(1,innerWidth),Math.max(1,innerHeight),quality)
    dirty=true
  }
  resize()
  window.addEventListener('resize',resize)

  function toggleAudio() {
    sound.mute(sound.enabled)
    ui.audio(sound.enabled)
    save()
  }
  function toggleLights() {
    sub.lights=!sub.lights
    ui.show(sub.lights?'Headlights on':'Headlights off','',1.45)
    save()
  }
  function toggleView(){
    sub.firstPerson=!sub.firstPerson
    sub.orbit=sub.elevation=0
    ui.show(sub.firstPerson?'Pilot view':'Chase view','',1.3)
  }
  function photo(){
    sea.draw()
    canvas.toBlob(blob=>{
      if(!blob) { ui.show('Could not save photo'); return }
      const url=URL.createObjectURL(blob)
      const download=document.createElement('a')
      download.href=url
      download.download='SubAqua-'+Date.now()+'.png'
      download.click()
      setTimeout(()=>URL.revokeObjectURL(url),2000)
      ui.show('Photo captured','',1.5)
    })
  }
  function pause(on:boolean) {
    paused=on
    if(on) controls.release()
    sub.orbit=sub.elevation=0
    sound.pause(on||document.hidden)
    lastFrame=performance.now()
    if(on) save()
    dirty=true
  }
  const panels=new Panels(pilot,survey,sub,{
    onPause:pause, onChange:save, limited,
    reset:erase=>{
      pilot.home()
      if(erase) {
        survey.restore({found:[],animals:[]})
        pilot.travel=0;pilot.deepest=-pilot.position.y
        byId('new').hidden=true
      }
      still=true;sub.reveal=1
      sub.firstPerson=false;sub.zoom=1
      ui.root.hidden=false
      save()
      ui.show(erase?'New expedition':'Back at Sunlit Reef')
    },
    quality:mode=>{
      if(mode) { quality=mode;resize();save() }
      return quality
    },
    sound:change=>{ if(change)toggleAudio();return sound.enabled },
    view:toggleView,lamps:toggleLights,photo
  })

  function action(command:Action) {
    switch(command) {
      case 'map':case 'help':case 'pause':case 'log':
        ui.root.hidden=false
        panels.toggle(command)
        break
      case 'sound': toggleAudio();break
      case 'lights':toggleLights();break
      case 'level':pilot.pitch=0;sub.orbit=sub.elevation=0;break
      case 'snapshot':photo();break
      case 'view':toggleView();break
      case 'hud':ui.root.hidden=!ui.root.hidden;break
      case 'sonar':
        if(survey.ping(pilot.position,wildlife.sightings)) {
          sound.sonar()
          sea.uniforms.pulse.value.copy(survey.origin)
        } else ui.show('Sonar charging','',.67)
        break
    }
    dirty=true
  }
  const controls=new Controls(canvas,pilot,sub,{
    enabled:()=>!panels.active && !lost,action,
    engage:()=>{still=false;dirty=true},unlockAudio:()=>sound.start()
  })
  document.addEventListener('visibilitychange',()=>{
    controls.release()
    sound.pause(document.hidden||paused)
    if(document.hidden) save()
    lastFrame=performance.now()
  })
  window.addEventListener('pagehide',save)
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    lost=true;controls.release();save();sound.pause(true)
    welcomeError('Restoring graphics…')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;resize()
    sound.pause(paused)
  })

  function render(now:number) {
    requestAnimationFrame(render)
    const dt=clamp((now-lastFrame)/1000,0,.24)
    lastFrame=now
    if(lost||document.hidden||paused&&!dirty) return
    const freeze=paused||reduced&&still&&survey.charge===1
    if(freeze&&!dirty) return
    dirty=false
    const delta=freeze?0:dt
    time+=delta
    const input=controls.read()
    const steps=Math.ceil(delta*90)
    for(let i=0;i<steps;i++) pilot.step(input,delta/steps,terrain.floor)
    const event=survey.step(delta)
    if(event) {
      ui.discovery(event,survey)
      if(event.site||event.animals.length) sound.found(!!event.site,event.complete)
      save()
    }
    if(!still&&time-lastSaved>8)save()
    sea.uniforms.time.value=time
    sea.uniforms.radius.value=survey.radius
    sea.uniforms.chorus.value=survey.complete?1:0
    sub.update(sea,pilot,terrain.floor,delta,time,still)
    terrain.patches.cull(sea.camera.position,quality==='low'?.55:quality==='balanced'?.81:1)
    wildlife.update(time)
    plankton.update(sea,sub,pilot.drive,delta,time)
    sound.update(pilot.speed,-pilot.position.y,wildlife.sightings.some(s=>s.id==='whale'&&s.position.distanceToSquared(pilot.position)<52**2))
    ui.update(pilot,sub,survey,sea.camera,wildlife.sightings,time,controls.keys)
    sea.draw()
    if (!boot.hidden) {
      boot.hidden=true
      canvas.dataset.ready='true'
    }
  }

  if(import.meta.env.DEV && new URLSearchParams(location.search).has('inspect')) {
    Object.assign(window,{ expedition:{ sea,pilot,survey,sub,terrain,wildlife,controls,ui,get time(){return time} } })
  }
  requestAnimationFrame(render)
}

try { dive() } catch(error) {
  console.error(error)
  welcomeError('Could not start the dive. Enable WebGL 2 and hardware acceleration, then reload.')
}
