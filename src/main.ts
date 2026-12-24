import { Photographs } from './photos.ts'
import { Hydrophone } from './audio.ts'
import { Controls, type Action } from './controls.ts'
import { desktop } from './desktop.ts'
import { Kestrel } from './render/kestrel.ts'
import { Ocean, type Quality } from './render/ocean.ts'
import { Plankton } from './render/particles.ts'
import { Survey, SAVE_KEY } from './survey.ts'
import { byId, Instruments } from './ui/instruments.ts'
import { Panels } from './ui/panels.ts'
import { bearing, inChart, species, titanic, trench, type Species } from './world/chart.ts'
import { plantReef } from './world/garden.ts'
import { clamp } from './world/math.ts'
import { Pilot } from './world/navigation.ts'
import { Terrain } from './world/terrain.ts'
import { buildLandmarks } from './world/sites/index.ts'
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
  const photos=new Photographs()
  const ui=new Instruments()
  const sound=new Hydrophone()
  const sub=new Kestrel(sea)
  const terrain=new Terrain(sea)
  plantReef(sea, terrain)
  terrain.patches.build()
  const plankton=new Plankton(sea)
  const landmarks=buildLandmarks(sea,terrain.floor,plankton)
  const wildlife=new Wildlife(sea,terrain.floor)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let quality: Quality=sea.software?'low':navigator.maxTouchPoints?'balanced':'high'
  let limited=false, still=true, paused=false, lost=false, night=false
  let time=0, lastSaved=0, lastFrame=performance.now(), dirty=true
  let lastBump=-Infinity

  function save() {
    try {
      localStorage.setItem(SAVE_KEY,JSON.stringify({
        ...survey.save(pilot.travel,pilot.deepest),
        position:pilot.position.toArray(), heading:pilot.heading, pitch:pilot.pitch,
        quality, enabled:sound.enabled, lights:sub.lights, finish:sub.finish.id, still, night
      }))
    } catch { limited=true }
    lastSaved=time
  }

  try {
    const value=localStorage.getItem(SAVE_KEY)
    if(value) {
      const data=JSON.parse(value)
      survey.restore(data)
      sub.setPaint(data.finish,survey.animals.has('aster'),survey.wreckComplete)
      if(Number.isFinite(data.travel)) pilot.travel=Math.max(0,data.travel)
      if(Number.isFinite(data.deepest)) pilot.deepest=clamp(data.deepest,16,trench.depth)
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
      night=data.night===true
    }
  } catch { limited=true }
  ui.audio(sound.enabled)
  sea.uniforms.night.value=Number(night)
  const period=()=>document.getElementById('period')!.setAttribute('href',night?'#i-moon':'#i-pin')
  period()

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
  function toggleNight() {
    night=!night
    period()
    dirty=true
    if(reduced||paused) sea.uniforms.night.value=Number(night)
    if(!paused) ui.show(night?'Night dive':'Daylight','',1.45)
    save()
  }
  function toggleView(){
    sub.watch()
    sub.firstPerson=!sub.firstPerson
    if(sub.firstPerson) sub.reveal=0
    sub.orbit=sub.elevation=0
    ui.show(sub.firstPerson?'Pilot view':'Chase view','',1.3)
  }
  function observe(id:Species,start=false) {
    const contact=wildlife.nearby(id,pilot.position)
    if(!contact)return false
    if(start) {
      still=false
      pilot.face()
      sub.watch(contact.position)
      if(survey.tracking===id) {survey.tracking=null;save()}
      ui.show(species[id].name,'Observing · Steer to return to the helm',2.4)
    }
    return true
  }
  function renderPhoto(){
    const cabin=sub.cockpit?.root
    if(cabin)cabin.visible=false
    sea.draw()
    if(cabin)cabin.visible=sub.inCabin&&!ui.root.hidden
    dirty=true
  }
  function photo(){
    renderPhoto()
    canvas.toBlob(blob=>{
      if(!blob) { ui.show('Could not save photo'); return }
      const url=URL.createObjectURL(blob)
      const download=document.createElement('a')
      download.href=url
      download.download='SubAqua-'+Date.now()+'.png'
      download.click()
      setTimeout(()=>URL.revokeObjectURL(url),2000)
      if(!desktop) ui.show('Photo captured','',1.5)
    })
  }
  desktop?.onSaved(path=>{
    if(path) ui.show('Photo saved',path.split(/[\\/]/).slice(-2).join('/'),2.4)
    else ui.show('Could not save photo',desktop!.photos)
  })
  function pause(on:boolean) {
    paused=on
    if(on) controls.release()
    sub.orbit=sub.elevation=0
    sound.pause(on||document.hidden)
    lastFrame=performance.now()
    if(on) save()
    dirty=true
    controls.grab(!on)
  }
  const panels=new Panels(pilot,survey,sub,{
    onPause:pause, onChange:save, limited:()=>limited,
    photographs:photos,observe,
    retake:id=>{
      renderPhoto()
      photos.expose(canvas)
      photos.record(id)
    },
    playback:play=>{
      if(play)return sound.playLog(survey.found)
      sound.stopPlayback()
      return false
    },
    teleport:()=>{
      pilot.home()
      pilot.position.copy(titanic.position)
      pilot.position.x-=10
      pilot.position.y+=5
      pilot.position.z+=6
      pilot.aim(.54,-.22)
      pilot.deepest=Math.max(pilot.deepest,-pilot.position.y)
      sub.watch()
      sub.reveal=0
      still=false
      survey.tracking=null
      survey.target=survey.found.has(titanic.id)&&survey.wreckComplete?null:titanic.id
      save()
      ui.show('Titanic · Bow',survey.found.has(titanic.id)?'Enter the cargo hatch behind the bow.':'Scan the bow to start the interior survey.',5)
    },
    reset:erase=>{
      pilot.home()
      sub.watch()
      if(survey.target===titanic.id && survey.found.has(titanic.id))survey.target=survey.nearest(pilot.position)?.id??null
      if(erase) {
        survey.restore({found:[],animals:[]})
        sub.setPaint(sub.finish.id,false)
        pilot.travel=0;pilot.deepest=-pilot.position.y
        photos.clear()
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
    night:change=>{ if(change)toggleNight();return night },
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
      case 'night':toggleNight();break
      case 'level':sub.watch();pilot.face();pilot.pitch=0;sub.orbit=sub.elevation=0;break
      case 'align':{
        const {point,watch}=survey.guidance(pilot.position,wildlife.sightings)
        if(watch) {
          const {thrust,steer,tilt,heave}=controls.read()
          if(thrust||steer||tilt||heave)ui.show('Release the controls to observe','',1.8)
          else observe(watch,true)
          break
        }
        if(!point) {ui.show('Choose a destination on the dive chart');break}
        still=false
        sub.watch()
        sub.orbit=sub.elevation=0
        pilot.face(point.position)
        break
      }
      case 'snapshot':photo();break
      case 'view':toggleView();break
      case 'hud':ui.root.hidden=!ui.root.hidden;break
      case 'sonar':
        if(survey.ping(pilot.position,wildlife.sightings)) {
          sound.sonar()
          if(survey.recording) {
            renderPhoto()
            photos.expose(canvas)
          }
          sea.uniforms.pulse.value.copy(survey.origin)
        } else ui.show('Sonar charging','',.67)
        break
    }
    dirty=true
  }
  const controls=new Controls(canvas,pilot,sub,{
    enabled:()=>!panels.active && !lost,action,
    engage:()=>{still=false;dirty=true;sub.watch()},unlockAudio:()=>sound.start(),redraw:()=>{dirty=true}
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
    lost=false;sea.invalidate();resize()
    sound.pause(paused)
  })

  function render(now:number) {
    requestAnimationFrame(render)
    const dt=clamp((now-lastFrame)/1000,0,.24)
    lastFrame=now
    if(lost||document.hidden)return
    controls.poll(now)
    if(paused&&!dirty) return
    ui.clearNotice(now)
    const freeze=paused||reduced&&still&&!survey.expanded
    if(freeze&&!dirty) return
    dirty=false
    const delta=freeze?0:dt
    time+=delta
    const input=controls.read()
    const moving=!!(input.thrust||input.steer||input.tilt||input.heave)
    if(moving&&sub.watching)sub.watch()
    const steps=Math.ceil(delta*90)
    let impact=0
    for(let i=0;i<steps;i++) impact=Math.max(impact,pilot.step(input,delta/steps,terrain.floor))
    if(impact>2.65**2 && time-lastBump>.8) {
      sound.contact(Math.sqrt(impact))
      lastBump=time
    }
    const event=survey.step(delta)
    if(event) {
      const photoId=event.room?.id??event.site
      if(photoId)photos.record(photoId)
      if(event.animals.includes('aster')&&!moving&&!reduced&&!sub.firstPerson&&pilot.speed<2.5)observe('aster',true)
      ui.discovery(event,survey)
      if(event.site||event.animals.length) sound.found(event.site,event.complete,event.animals.includes('aster'))
      save()
    }
    if(!still&&time-lastSaved>8)save()
    sea.uniforms.time.value=time
    sea.uniforms.radius.value=survey.radius
    sea.uniforms.chorus.value=survey.complete?1:0
    sea.uniforms.night.value=clamp(sea.uniforms.night.value+(night?1:-1)*delta*.78)
    sub.update(sea,pilot,terrain.floor,delta,time,still)
    if(sub.cockpit)sub.cockpit.root.visible=sub.inCabin&&!ui.root.hidden
    wildlife.update(time)
    landmarks(time,survey)
    plankton.update(sea,sub,pilot.drive,delta,time)
    const call=survey.trackingCall?wildlife.sightings.find(s=>s.id==='aster')?.position:undefined
    const whale=wildlife.sightings.some(s=>s.id==='whale'&&s.position.distanceToSquared(pilot.position)<52**2)
    sound.update(pilot.speed,-pilot.position.y,-pilot.velocity.y,whale,sea.uniforms.night.value,call?{
      pan:Math.sin(bearing(pilot.position,call)-sub.viewHeading),
      distance:pilot.position.distanceTo(call)
    }:undefined)
    ui.update(pilot,sub,survey,sea.camera,wildlife.sightings,time,controls.keys)
    sea.draw()
    if (!boot.hidden) {
      boot.hidden=true
      canvas.dataset.ready='true'
    }
  }

  if(import.meta.env.DEV && new URLSearchParams(location.search).has('inspect')) {
    Object.assign(window,{ expedition:{ sea,pilot,survey,sub,terrain,wildlife,controls,ui,sound,get time(){return time} } })
  }
  requestAnimationFrame(render)
  // The app may play sound without a click, so the reef is audible at once.
  if(desktop) sound.start()
}

try { dive() } catch(error) {
  console.error(error)
  welcomeError(desktop?'Could not start the dive. SubAqua needs WebGL 2 and working graphics drivers.':
    'Could not start the dive. Enable WebGL 2 and hardware acceleration, then reload.')
}
