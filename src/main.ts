import type { Vector3 } from 'three'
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
import { specimens } from './ui/dive-print.ts'
import { bearing, inChart, inDrift, songSites, species, titanic, trench, type Species } from './world/chart.ts'
import { plantReef } from './world/garden.ts'
import { clamp, mix } from './world/math.ts'
import { Pilot } from './world/navigation.ts'
import { Terrain } from './world/terrain.ts'
import { buildLandmarks } from './world/sites/index.ts'
import { Wildlife } from './world/wildlife.ts'
import { focusTargets, frameSubject, portraitKey, PRISM_GOAL, stars, subjects, type Contact, type Portrait, type Subject } from './world/portraits.ts'
import { evidenceKey, studies, studyIds } from './world/research.ts'
import { fieldwork } from './world/fieldwork.ts'
import { feedingRange, phaseNames } from './world/tides.ts'
import { launch, RING_RADIUS, streamNote, streams, type StreamEvent, type StreamId } from './world/slipstreams.ts'
import { SlipstreamView } from './render/slipstream.ts'
import { buildPod } from './world/dolphins.ts'
import type { PodEvent } from './world/pod.ts'
import type { Keepsake } from './world/keepsakes.ts'
import { KeepsakeView } from './render/keepsake-view.ts'
import { Showcase } from './render/showcase.ts'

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
  const tide=survey.tide
  const slip=survey.streams, pod=survey.pod, keep=survey.keepsakes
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
  const research=survey.research
  const encounter=fieldwork(sea,research)
  const rapids=new SlipstreamView(sea,sub)
  const dolphins=buildPod(sea,pod,plankton)
  const salvage=new KeepsakeView(sea,plankton)
  const showcase=new Showcase(sea)
  wildlife.sightings.push(...pod.members.map(({position})=>({id:'dolphin' as const,position})))
  const before=pilot.position.clone()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let quality: Quality=sea.software?'low':navigator.maxTouchPoints?'balanced':'high'
  let limited=false, still=true, paused=false, lost=false, night=false
  let time=0, lastSaved=0, lastFrame=performance.now(), dirty=true
  let lastBump=-Infinity
  let lastContact=false
  let hinted=false
  const news:[title:string,detail:string][]=[]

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
      photos.restorePortraits(survey.portraits.values(),research.evidence)
      sub.setPaint(data.finish,survey)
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
    research.lightChanged(night,sub.lights)
    ui.show(sub.lights?'Headlights on':'Headlights off','',1.45)
    save()
  }
  function toggleNight() {
    night=!night
    research.lightChanged(night,sub.lights)
    period()
    dirty=true
    if(reduced||paused) sea.uniforms.night.value=Number(night)
    if(!paused) ui.show(night?'Night dive':'Daylight','',1.45)
    save()
  }
  function toggleView(){
    if(sub.lens)lens(false)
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
      ui.show(species[id].name,'Open the camera for a portrait · Steer to return',2.4)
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
  let frame:ReturnType<typeof frameSubject>
  let focused:Contact|undefined
  function contacts() {
    const list=wildlife.contacts
    if(research.sighting)list.unshift(research.sighting)
    return list
  }
  let single=false
  function lens(on:boolean) {
    // Keep the bow on the tagged turtle as the pilot takes over the pursuit.
    if(!on&&research.active==='passage'&&research.stage===1&&focused===research.contact)sub.takeHelm(pilot)
    sub.lens=on
    frame=undefined
    focused=undefined
    single=false
    sub.orbit=sub.elevation=0
    if(on) {
      pilot.releaseLine()
      pilot.face()
      still=false
      sub.reveal=0
      ui.root.hidden=false
    } else sub.watch()
    ui.clearNotice(Infinity)
    dirty=true
  }
  function focus(id?:Subject) {
    if(!id && sub.watching && single) {
      sub.takeHelm(pilot)
      focused=undefined
      return
    }
    const {thrust,steer,tilt,heave}=controls.read()
    if(thrust||steer||tilt||heave) {ui.show('Release the controls to focus','',1.8);return}
    const preferred=research.active?research.contact:wildlife.sightings.find(s=>s.id===tide.course&&s.feeding)
    const targets=focusTargets(pilot.position,contacts(),terrain.floor,preferred)
    if(!targets.length) {ui.show('No wildlife in sight','Move closer or find a subject in the album.',2);return}
    const index=sub.watching&&focused?targets.indexOf(focused):-1
    const next=targets.find(t=>t.id===id)??targets[(index+1)%targets.length]
    single=targets.length===1
    focused=next
    sub.orbit=sub.elevation=0
    sub.watch(next.position)
  }
  function capture() {
    if((frame?.subject===research.contact||sub.watching&&focused===research.contact)&&!research.sighting) {
      ui.show('Waiting for the ray','Keep the lights off and hold still.',1.8)
      return
    }
    if(!frame?.score) {
      ui.show(frame?.hint||'Find a subject','Keep the animal inside the focus marks.',1.8)
      return
    }
    const {subject:{id},score}=frame
    const best=survey.portraits.get(id)
    const study=research.ready && frame.subject===research.contact?research.active:null
    const keep=!best || best.stars<=score
    if(!keep && !study) {
      ui.show('Best shot kept',subjects[id].name+' · '+stars(best.stars),2)
      return
    }
    const unlocked=survey.prism
    renderPhoto()
    const key=portraitKey(id)
    const newImage=!best||!photos.get(key)
    // A field observation can be useful even when a better portrait is on file.
    const proof=study?evidenceKey(study):undefined
    if(!photos.record(proof??key,canvas,proof&&keep?key:undefined)) {ui.show('Camera unavailable','Could not save this frame.');return}
    const shot:Portrait={id,stars:score,depth:Math.round(-pilot.position.y)}
    if(study && proof)research.record(photos.isTemporary(proof)?{...shot,sessionOnly:true}:shot)
    if(keep)survey.keep(photos.isTemporary(key)?{...shot,sessionOnly:true}:shot)
    sound.shutter()
    byId('new').hidden=false
    save()
    if(study && proof) {
      sound.beacon()
      const print=studyIds.every(s=>research.evidence[s]&&photos.get(evidenceKey(s)))
      const reward=photos.isTemporary(proof)?'Photo available this session only':
        print?'Field print ready in Research':'Field notes unlocked'
      ui.show(studies[study].name+' · Study complete',research.rank+' · '+reward+(!unlocked&&survey.prism?' · Prism unlocked':''),5)
      return
    }
    const printable=newImage && specimens.some(s=>s===id) && specimens.every(s=>survey.portraits.has(s)&&photos.get(portraitKey(s)))
    const progress=printable?(!unlocked&&survey.prism?'Prism unlocked · ':'')+'Dive print ready in Album':
      !unlocked&&survey.prism?'Prism hull unlocked · Choose it in Pause':
      survey.prism?'Saved to album':survey.perfect+' / '+PRISM_GOAL+' three-star portraits for Prism'
    ui.show(subjects[id].name+'  '+stars(score),photos.isTemporary(key)?'Image available this session only':progress,3)
  }
  function ride(event:StreamEvent,unlocked:boolean) {
    const {result}=slip, id=slip.active??result!.id
    const {name,rings}=streams[id], last=event==='finish'
    if(event!=='lost') {
      const good=slip.caught.at(-1)!
      rapids.pass(rings[slip.caught.length-1],good,last||event==='start')
      if(good)sound.ring(streamNote(id,slip.chain))
      else sound.missed()
    }
    if(event==='start')ui.show(name,slip.best[id]?.echo.length?'Race the echo of your best run.':'Follow the rings. The current does the rest.',2.6)
    else if(event==='lost') {
      if(result!.rings>2)ui.show('Out of the current','Swim back through the gate to try again.',2.8)
    } else if(last) {
      const {stars:earned,rings:caught,lead}=result!
      const pace=lead===undefined?'':' · '+Math.abs(lead).toFixed(1)+' s '+(lead<0?'behind':'ahead of')+' your echo'
      ui.show(name+'  '+stars(earned),caught+' / '+rings.length+' rings'+pace+(!unlocked&&slip.comet?' · Comet hull unlocked':''),6)
      sound.finale(id,earned)
      if(earned===3)pod.cheer()
      save()
    }
  }
  function bearings(p:Vector3) {
    return {pan:.9*Math.sin(bearing(pilot.position,p)-sub.viewHeading),level:clamp(1.12-pilot.position.distanceTo(p)/82)}
  }
  /** The pod names the pilot after the first phrase they recorded. */
  function callSign() {
    for(const id of survey.found) {
      const site=songSites.find(s=>s.id===id)
      if(site)return site.phrase
    }
    return [7,12,16]
  }
  function company(event:PodEvent) {
    const {pan,level}=bearings(pod.center), name=pod.named?callSign():[9,14,12]
    dolphins.sing()
    sound.whistle(name,pan,level)
    if(event==='answer')sound.clicks(-pan,level*.8,.62)
    if(event==='meet')news.push(['A pod of dolphins','They ride the bow when you boost. Rise and they leap.'])
    if(event==='lead')news.push(['They have found something','Follow the dolphins.'])
    if(event==='named') {
      news.push(['The pod has given you a name','Ping anywhere in the shallows and they will come.'])
      sound.whistle(name,-pan,level*.8,.9)
      save()
    }
  }
  function recover(item:Keepsake) {
    if(!keep.recover(item.id))return
    still=false
    sound.handle(item.id)
    salvage.haul(item,()=>{
      ui.recovered(item,keep)
      if(keep.complete) {
        sound.found(null,false,true)
        news.push(['Marigold hull unlocked','Choose it in the pause menu.'])
      } else if(keep.found.size===1)news.push(['It has a place on the dash','Switch to pilot view to see it.'])
      else if(keep.adrift[0].id==='bottle')news.push(['All eleven are aboard','Something is floating above the Marigold.'])
    })
    save()
  }
  function startRun(id:StreamId) {
    tide.course=null
    research.stop()
    lens(false)
    slip.stop()
    slip.course=id
    launch(id,pilot)
    sub.reveal=0
    still=false
    save()
    ui.show(streams[id].name,'Swim through the gate to catch the current.',2.4)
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
    else if(tide.glide)still=false
    dirty=true
    controls.grab(!on)
  }
  const panels=new Panels(pilot,survey,sub,{
    onPause:pause, onChange:save, limited:()=>limited,
    exhibit:(view,id,yaw,known)=>showcase.draw(view,id,yaw,.36,known?undefined:'#2f6579'),
    handle:id=>sound.handle(id),
    photographs:photos,observe,
    canFocus:id=>focusTargets(pilot.position,contacts(),terrain.floor).some(t=>t.id===id),
    helm:()=>{research.stop();tide.course=null;slip.stop();lens(false)},
    run:startRun,
    planDive:(phase,ground)=>{
      if(phase!==tide.phase)tide.choose(phase,pilot.position)
      if(ground) {
        research.stop()
        slip.stop()
        lens(false)
        pilot.releaseLine()
        pilot.face()
        tide.course=ground
      }
      still=false
      save()
      const crossing=ground&&tide.guidance(pilot.position)?.id==='crossing'
      ui.show(phaseNames[phase]+' · '+(ground?species[ground].name:'Tide table'),
        crossing?'Cross at 2 m. Face the marker again when it dives.':
        ground?'Follow the gold marker and ping within '+feedingRange+' m.':'Feeding grounds updated')
    },
    study:id=>{
      tide.course=null
      slip.stop()
      lens(false)
      pilot.releaseLine()
      pilot.face()
      still=false
      if(id)research.start(id)
      else research.stop()
      save()
    },
    camera:id=>{
      lens(true)
      if(id)focus(id)
    },
    photoDive:()=>{
      tide.course=null
      slip.stop()
      research.stop()
      lens(false)
      pilot.home()
      pilot.position.copy(titanic.position).setY(-8)
      pilot.ride()
      still=false
      sub.reveal=0
      survey.tracking=null
      survey.target=titanic.id
      save()
      ui.show('Blackwater dive','Three wildlife stops on the way to Titanic. Steer to take over.',4)
    },
    retake:id=>{
      renderPhoto()
      photos.record(id,canvas)
    },
    playback:play=>{
      if(play)return sound.playLog(survey.found)
      sound.stopPlayback()
      return false
    },
    teleport:()=>{
      tide.course=null
      slip.stop()
      research.stop()
      lens(false)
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
      tide.course=null
      slip.stop()
      tide.glide=false
      research.stop()
      lens(false)
      pilot.home()
      sub.watch()
      if(survey.target===titanic.id && survey.found.has(titanic.id))survey.target=survey.nearest(pilot.position)?.id??null
      if(erase) {
        survey.restore({found:[],animals:[]})
        sub.setPaint(sub.finish.id,survey)
        pilot.travel=0;pilot.deepest=-pilot.position.y
        photos.clear()
        salvage.clear()
        news.length=0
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
      case 'map':case 'help':case 'pause':case 'log':case 'album':case 'research':case 'tides':case 'streams':case 'keepsakes':
        ui.root.hidden=false
        panels.toggle(command!=='log'?command:sub.lens?'album':keep.unread?'keepsakes':'log')
        break
      case 'sound': toggleAudio();break
      case 'lights':toggleLights();break
      case 'night':toggleNight();break
      case 'lens':lens(!sub.lens);break
      case 'level':sub.watch();pilot.face();pilot.pitch=0;sub.orbit=sub.elevation=0;break
      case 'align':{
        if(sub.lens) {focus();break}
        if(pilot.cableStop) {pilot.releaseLine();break}
        const {point,watch,descending}=survey.guidance(pilot.position,wildlife.sightings)
        if(descending) {
          sub.watch()
          still=false
          pilot.ride()
          break
        }
        if(watch) {
          const {thrust,steer,tilt,heave}=controls.read()
          if(thrust||steer||tilt||heave)ui.show('Release the controls to observe','',1.8)
          else observe(watch,true)
          break
        }
        if(slip.again) {startRun(slip.again);break}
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
      case 'ping':case 'sonar':{
        if(sub.lens && command==='sonar') {capture();break}
        const prize=command==='sonar'&&survey.prize(pilot.position)
        if(prize) {recover(prize);break}
        if(survey.ping(pilot.position,wildlife.sightings)) {
          if(inDrift(pilot.position.y,pilot.position.z))pilot.releaseLine()
          sound.sonar()
          if(!research.active&&!pilot.cableStop)pod.call(pilot.position)
          if(survey.recording) {
            renderPhoto()
            photos.expose(canvas)
          }
          sea.uniforms.pulse.value.copy(survey.origin)
        } else ui.show('Sonar charging','',.67)
        break
      }
    }
    dirty=true
  }
  const controls=new Controls(canvas,pilot,sub,{
    enabled:()=>!panels.active && !lost,action,
    engage:()=>{still=false;dirty=true;sub.takeHelm(pilot)},unlockAudio:()=>sound.start(),redraw:()=>{dirty=true}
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
    tide.step(delta,pilot.position)
    const input=controls.read()
    const moving=!!(input.thrust||input.steer||input.tilt||input.heave)
    if(pilot.cableStop && (survey.target!==titanic.id || survey.tracking))pilot.releaseLine()
    if(moving&&sub.watching)sub.takeHelm(pilot)
    const steps=Math.ceil(delta*90)
    let impact=0
    const glide=tide.glide&&!sub.lens&&!sub.watching&&!still
    before.copy(pilot.position)
    slip.carry(pilot,delta,sub.lens||sub.watching)
    for(let i=0;i<steps;i++) impact=Math.max(impact,pilot.step(input,delta/steps,terrain.floor,tide.water,glide))
    if(impact>2.65**2 && time-lastBump>.8) {
      sound.contact(Math.sqrt(impact))
      lastBump=time
    }
    const open=!still&&!sub.lens&&!sub.watching&&!research.active&&!pilot.cableStop
    const comet=slip.comet
    const passage=slip.step(delta,before,pilot,open)
    if(passage)ride(passage,comet)
    for(const event of pod.step(delta,pilot,terrain.floor,sea.camera.position,!research.active&&!pilot.cableStop,sub.viewHeading,sub.lens||sub.watching?undefined:keep))company(event)
    for(const {position,force,out} of pod.splashes) {
      const {pan,level}=bearings(position)
      if(level)sound.splash(force*level,pan,out)
    }
    for(const {position} of keep.step(delta)) {
      const {pan,level}=bearings(position)
      sound.glint(pan,Math.max(.3,level))
      if(!hinted&&!keep.found.size)news.push(['Something answered your ping','Look for a golden glint.'])
      hinted=true
    }
    if(news.length&&!ui.busy)ui.show(...news.shift()!,4.6)
    const gate=open&&delta&&!ui.busy?slip.hail(pilot):undefined
    if(gate)ui.show('Slipstream · '+streams[gate].name,'Swim through the ring to ride the current.',3.4)
    const event=survey.step(delta)
    if(event) {
      const photoId=event.room?.id??event.site
      if(photoId)photos.record(photoId)
      if(event.animals.includes('aster')&&!moving&&!reduced&&!sub.firstPerson&&!sub.lens&&!research.active&&!tide.course&&pilot.speed<2.5)observe('aster',true)
      const deep=wildlife.deep.find(s=>s.position.distanceToSquared(survey.origin)<44**2)
      if(sub.lens && deep?.id==='squid')ui.show('Jewel squid','The mantle is lighting up. Take a portrait!',2.6)
      else if(deep && !event.site && !event.room && !event.animals.length)
        ui.show(subjects[deep.id].name,sub.lens?'Find the subject and hold steady.':'Wildlife contact · Open the camera to take a portrait.')
      else if(!research.active||event.site||event.room)ui.discovery(event,survey)
      else if(event.animals.length)byId('new').hidden=false
      if(event.site||event.animals.length) sound.found(event.site,event.complete,event.animals.includes('aster'))
      else if(event.feeding)sound.beacon()
      save()
    }
    if(!still&&time-lastSaved>8)save()
    sea.uniforms.time.value=time
    sea.uniforms.radius.value=survey.radius
    sea.uniforms.chorus.value=survey.complete?1:0
    sea.uniforms.night.value=clamp(sea.uniforms.night.value+(night?1:-1)*delta*.78)
    sub.charm=keep.dash
    sub.update(sea,pilot,terrain.floor,delta,time,still)
    if(sub.cockpit)sub.cockpit.root.visible=sub.inCabin&&!ui.root.hidden
    rapids.update(slip,pilot,sub,sea.camera.position,delta,time)
    wildlife.update(time,tide)
    dolphins.update(time,delta)
    salvage.update(keep,sub,delta,time)
    const nearby=wildlife.deep.find(s=>s.position.distanceToSquared(pilot.position)<34**2)
    if(nearby && !lastContact)sound.beacon()
    lastContact=!!nearby
    if(sub.lens) {
      const lock=sub.watching?focused:undefined
      const waiting=lock===research.contact&&!research.sighting
      frame=waiting?undefined:frameSubject(sea.camera,contacts(),pilot.speed,terrain.floor,lock)
      ui.finder(frame,sub.watching?(single?'Free aim':'Next subject'):'Find subject',survey.charge,waiting)
    }
    const stage=research.stage
    research.step(delta,pilot.position,pilot.speed,night,sub.lights,frame)
    encounter(time,delta)
    const target=sea.uniforms.lensTarget.value
    if(sub.lens && frame) {
      const p=frame.subject.position
      target.set(p.x,p.y,p.z,Math.min(2.2,.26*frame.range))
    } else if(slip.next) {
      // Ease the clearing in the kelp from one ring to the next.
      const {x,y,z}=slip.next.position, k=target.w?1-Math.exp(-8*delta):1
      target.set(mix(target.x,x,k),mix(target.y,y,k),mix(target.z,z,k),RING_RADIUS*1.15)
    } else target.w=0
    if(research.stage!==stage) {
      sound.beacon()
      save()
    }
    ui.research(research,sub,night,survey.charge)
    landmarks(time,survey)
    plankton.update(sea,sub,pilot.drive,delta,time,tide)
    const call=!research.active&&!tide.course&&survey.trackingCall?wildlife.sightings.find(s=>s.id==='aster')?.position:undefined
    const whale=wildlife.sightings.some(s=>s.id==='whale'&&s.position.distanceToSquared(pilot.position)<52**2)
    sound.update(pilot.speed,-pilot.position.y,-pilot.velocity.y,whale,sea.uniforms.night.value,pilot.rush,call?{
      pan:Math.sin(bearing(pilot.position,call)-sub.viewHeading),
      distance:pilot.position.distanceTo(call)
    }:undefined)
    ui.update(pilot,sub,survey,sea.camera,wildlife.sightings,time,controls.keys,nearby)
    sea.draw()
    if (!boot.hidden) {
      boot.hidden=true
      canvas.dataset.ready='true'
    }
  }

  if(import.meta.env.DEV && new URLSearchParams(location.search).has('inspect')) {
    Object.assign(window,{ expedition:{ sea,pilot,survey,sub,terrain,wildlife,controls,ui,sound,tide,get time(){return time} } })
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
