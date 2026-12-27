import { Vector3, type PerspectiveCamera } from 'three'
import { bearing, inDrift, type Sighting, sites, songSites, titanic, zone, OBSERVE_RANGE, PING_RANGE, PING_SPEED, SPECIES_RANGE, SITE_RANGE, species } from '../world/chart.ts'
import { ROOM_RANGE, roomHint, wreckCourse, wreckRooms } from '../world/wreck.ts'
import { clamp, DEG, heading, smooth, TAU, wrapAngle } from '../world/math.ts'
import type { Pilot } from '../world/navigation.ts'
import type { Kestrel } from '../render/kestrel.ts'
import { RECHARGE, type Discovery, type Survey } from '../survey.ts'
import { Echoes } from './echoes.ts'
import { wreckPlan } from './bathymetry.ts'
import { stars, stops, subjects, type Contact, type frameSubject } from '../world/portraits.ts'
import { migration, studies, type Research } from '../world/research.ts'
import { emblem } from './research-emblems.ts'
import { currentReading, grounds, patterns, phaseNames } from '../world/tides.ts'
import { streamIds, streams, type Slipstreams } from '../world/slipstreams.ts'
import { GLINT_TIME, type Keepsake, type Keepsakes } from '../world/keepsakes.ts'
import './hud.css'

const aqua = '#70ffe8', gold = '#ffdb72'
export const byId = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T
function label(el:Element,value:string) {
  if(el.textContent!==value) el.textContent=value
}
const directions = ['N','NE','E','SE','S','SW','W','NW']

function compass(ctx: CanvasRenderingContext2D, angle: number, target?: number) {
  const width=ctx.canvas.offsetWidth, height=ctx.canvas.offsetHeight
  const factor=width>300?3.28:2.59
  const h=angle/DEG
  ctx.setTransform(ctx.canvas.width/width,0,0,ctx.canvas.height/height,ctx.canvas.width*.5,0)
  ctx.clearRect(-width*.5,0,width,height)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  const first=Math.floor(h/5)*5-75
  for(let i=first;i<=first+150;i+=5) {
    const x=(i-h)*factor
    const major=i%15===0, dir=i%45===0
    const strong=Math.abs(x)<20
    const value=(i+720)%360
    ctx.globalAlpha=clamp((width*.5-Math.abs(x))/(width*.19))
    ctx.fillStyle=dir?'#fff':major?'#e7f8ff':'#ddf8ffbb'
    if(major) {
      ctx.font=dir?'700 '+(strong?17:14)+'px "Space Grotesk",sans-serif':'500 11px "Plex Mono",monospace'
      ctx.fillText(dir?directions[value/45]:String(value),x,12)
    }
    ctx.fillRect(x-(dir?.9:.55),26,dir?1.8:1.1,dir?11:major?8:4)
  }
  ctx.globalAlpha=1
  ctx.fillStyle=aqua
  ctx.beginPath()
  ctx.moveTo(0,39);ctx.lineTo(-4.5,46);ctx.lineTo(4.5,46);ctx.fill()
  if (target!==undefined) {
    const x=wrapAngle(target-angle)/DEG*factor
    if(Math.abs(x)>14&&Math.abs(x)<width*.48) {
      ctx.save()
      ctx.translate(x,39);ctx.rotate(Math.PI*.25)
      ctx.fillStyle=gold
      ctx.fillRect(-3,-3,6,6)
      ctx.restore()
    }
  }
}

function radar(ctx: CanvasRenderingContext2D,pilot:Pilot,survey:Survey,yaw:number,animals:Sighting[],t:number,deep?:Contact) {
  const size=ctx.canvas.width
  const rad=size*.425
  ctx.setTransform(1,0,0,1,size/2,size/2)
  ctx.clearRect(-size*.5,-size*.5,size,size)
  const circle=(r:number,stroke:string,line=1.6)=>{
    ctx.beginPath();ctx.arc(0,0,r,0,TAU)
    ctx.lineWidth=line
    ctx.strokeStyle=stroke
    ctx.stroke()
  }
  circle(rad+13,'#c7ffff60',1.8)
  circle(rad,'#6dfbe670',2)
  circle(rad*.68,'#b1fffe3f')
  circle(rad*.34,'#b1fffe3f')
  ctx.fillStyle='#bcffff25'
  ctx.fillRect(-rad,0,rad*2,1.5)
  ctx.fillRect(0,-rad,1.5,rad*2)
  for(let k=0;k<72;k++) {
    ctx.save()
    ctx.rotate(k*TAU/72-yaw)
    ctx.fillStyle=k%9===0?'#d6fffcdb':'#ccffff68'
    ctx.fillRect(-1,-rad-10,2,k%9===0?13:6)
    ctx.restore()
  }
  ctx.save()
  ctx.rotate(-yaw)
  ctx.translate(0,-rad+21)
  ctx.rotate(yaw)
  ctx.fillStyle='#f8feff'
  ctx.font='700 25px "Space Grotesk",sans-serif'
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillText('N',0,0)
  ctx.restore()
  const sweep=t*.82
  const grad=ctx.createConicGradient(sweep,0,0)
  grad.addColorStop(0,'#2dffe800')
  grad.addColorStop(.775,'#32ffe500')
  grad.addColorStop(1,'#52ffe855')
  ctx.fillStyle=grad
  ctx.beginPath();ctx.arc(0,0,rad,0,TAU);ctx.fill()
  ctx.lineWidth=2;ctx.strokeStyle='#83ffdf99'
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(rad*Math.cos(sweep),rad*Math.sin(sweep));ctx.stroke()
  const unit=rad/PING_RANGE
  const plot=(p:Vector3)=>{
    const x=p.x-pilot.position.x,z=p.z-pilot.position.z
    return [(x*Math.cos(yaw)+z*Math.sin(yaw))*unit,(z*Math.cos(yaw)-x*Math.sin(yaw))*unit]
  }
  ctx.save()
  ctx.beginPath();ctx.arc(0,0,rad,0,TAU);ctx.clip()
  if(pilot.position.y< -3700) {
    const [x,y]=plot(titanic.position)
    wreckPlan(ctx,x,y,unit,survey,yaw)
  }
  if(survey.radius>0){
    ctx.save()
    const [x,y]=plot(survey.origin)
    ctx.translate(x,y)
    circle(survey.radius*unit,aqua,4)
    ctx.restore()
  }
  const research=survey.research
  const tide=survey.tide
  const slip=survey.streams
  const assigned=!!(research.active||tide.course||slip.active||slip.course)
  const tracked=assigned?undefined:survey.contact(pilot.position,animals)
  if(!research.active&&pilot.position.y> -100)for(const id of grounds) {
    const ground=tide.grounds[id]
    const chosen=id===tide.course
    const echoed=survey.expanded&&Math.min(PING_RANGE,survey.elapsed*PING_SPEED)>survey.origin.distanceTo(ground)
    if(!chosen&&!echoed)continue
    const [x,y]=plot(ground)
    const scale=chosen?Math.min(1,(rad-20)/Math.max(1,Math.hypot(x,y))):1
    ctx.save()
    ctx.translate(x*scale,y*scale)
    circle(16+Math.sin(4*t)*3,chosen?gold:aqua,3.8)
    if(chosen) {ctx.fillStyle=gold;ctx.fillRect(-5,-5,10,10)}
    ctx.restore()
  }
  if(research.active==='passage') {
    ctx.beginPath()
    for(let i=0;i<=24;i++) {
      migration.getPointAt(i/24,projected)
      const [x,y]=plot(projected)
      ctx.lineTo(x,y)
    }
    ctx.strokeStyle='#ffdb7299'
    ctx.lineWidth=3
    ctx.setLineDash([6,7])
    ctx.stroke()
    ctx.setLineDash([])
  }
  if(slip.active) {
    const {lane,rings}=streams[slip.active]
    ctx.beginPath()
    for(let i=Math.max(0,slip.metre-24);i<Math.min(lane.length,slip.metre+150);i+=4) {
      const [x,y]=plot(lane[i].position)
      ctx.lineTo(x,y)
    }
    ctx.strokeStyle='#7bf4df80'
    ctx.lineWidth=3
    ctx.stroke()
    for(let i=Math.min(rings.length,slip.index+7)-1;i>=slip.index;i--) {
      const [x,y]=plot(rings[i].position)
      ctx.save()
      ctx.translate(x,y)
      if(i===slip.index)circle(10,gold,4)
      else circle(6,aqua,2.8)
      ctx.restore()
    }
  } else if(!research.active&&pilot.position.y> -150)for(const id of streamIds) {
    const gate=streams[id].rings[0].position, chosen=slip.course===id
    if(!chosen&&pilot.position.distanceToSquared(gate)>60**2)continue
    const [x,y]=plot(gate)
    const scale=chosen?Math.min(1,(rad-18)/Math.max(1,Math.hypot(x,y))):1
    ctx.save()
    ctx.translate(x*scale,y*scale)
    circle(11,chosen?gold:'#7bf4dfc0',2.8)
    circle(5,chosen?gold:'#7bf4dfc0',2.8)
    ctx.restore()
  }
  for(const a of animals){
    const [x,y]=plot(a.position)
    if(a===tracked) {
      const scale=Math.min(1,(rad-12)/Math.max(1,Math.hypot(x,y)))
      ctx.save();ctx.translate(x*scale,y*scale);circle(13,gold,3.8);ctx.restore()
    }
    if(pilot.position.distanceToSquared(a.position)>PING_RANGE**2 || x*x+y*y<24**2) continue
    const echo=survey.expanded&&survey.elapsed*PING_SPEED>survey.origin.distanceTo(a.position)
    ctx.fillStyle=a.id==='aster'?gold:survey.animals.has(a.id)?'#91ebe56b':echo?'#d3fffb':'#67ffe5ba'
    ctx.beginPath();ctx.arc(x,y,a.id==='aster'?8:echo?4.7:3.1,0,TAU);ctx.fill()
  }
  for(const item of survey.keepsakes.adrift) {
    const age=survey.keepsakes.echo(item)
    if(age<0)continue
    const [x,y]=plot(item.position), r=11+5*Math.exp(-(age%1.5)*3)
    ctx.save()
    ctx.translate(x,y)
    ctx.globalAlpha=1-smooth(GLINT_TIME-1.6,GLINT_TIME,age)
    ctx.fillStyle=gold
    ctx.beginPath()
    for(let i=0;i<8;i++) {
      const a=i*TAU/8, reach=i%2?r*.3:r
      ctx.lineTo(Math.sin(a)*reach,-Math.cos(a)*reach)
    }
    ctx.fill()
    ctx.restore()
  }
  if(deep) {
    const [x,y]=plot(deep.position)
    const pulse=survey.radius>deep.position.distanceTo(survey.origin)
    const color=survey.portraits.has(deep.id)?aqua:gold
    const scale=Math.max(1,33/Math.max(1,Math.hypot(x,y)))
    ctx.save()
    ctx.translate(x*scale,y*scale)
    circle(pulse?12:9,color,3)
    ctx.fillStyle=color
    ctx.beginPath();ctx.arc(0,0,3,0,TAU);ctx.fill()
    ctx.restore()
  }
  for(const s of sites){
    const [x,y]=plot(s.position)
    const length=Math.hypot(x,y)
    const known=survey.found.has(s.id)
    const active=!assigned&&!tracked&&survey.target===s.id&&!(s===titanic&&known&&!survey.wreckComplete&&pilot.position.y< -3740)
    if(!active && pilot.position.distanceToSquared(s.position)>PING_RANGE**2) continue
    const f=Math.min(1,(rad-7)/Math.max(1,length))
    ctx.save()
    ctx.translate(x*f,y*f);ctx.rotate(Math.PI*.25)
    ctx.lineWidth=active?3.6:2.6
    ctx.strokeStyle=known?aqua:active?gold:'#f0fbffb0'
    ctx.strokeRect(-7,-7,14,14)
    if(active) {
      ctx.fillStyle=known?aqua:gold
      ctx.fillRect(-4,-4,8,8)
    }
    ctx.restore()
  }
  if(research.active) {
    const [x,y]=plot(research.origin)
    const size=Math.hypot(x,y)
    const scale=clamp(size,32,rad-16)/Math.max(size,1)
    ctx.save()
    ctx.translate(x*scale,y*scale)
    circle(11+Math.sin(t*5)*2,gold,3)
    ctx.fillStyle=gold
    ctx.fillRect(-4,-4,8,8)
    ctx.restore()
  }
  ctx.restore()
  if(tide.water.lengthSq()>.05**2) {
    ctx.save()
    ctx.rotate(Math.atan2(tide.water.x,-tide.water.z)-yaw)
    ctx.strokeStyle=aqua
    ctx.lineWidth=4
    ctx.beginPath()
    for(const y of [-32,-42]) {
      ctx.moveTo(-9,y+6);ctx.lineTo(0,y);ctx.lineTo(9,y+6)
    }
    ctx.stroke()
    ctx.restore()
  }
  ctx.fillStyle='#f1ffff'
  ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(13,13);ctx.lineTo(0,7);ctx.lineTo(-13,13);ctx.closePath();ctx.fill()
  if(survey.charge<1) {
    ctx.beginPath();ctx.arc(0,0,rad+13,-Math.PI*.5,TAU*survey.charge-Math.PI*.5)
    ctx.strokeStyle=aqua;ctx.lineWidth=5;ctx.stroke()
  }
}

const projected=new Vector3(), mast=new Vector3()
export class Instruments {
  root=byId('hud')
  private echoes=new Echoes(this.root)
  private compass=byId<HTMLCanvasElement>('compass').getContext('2d')!
  private radar=byId<HTMLCanvasElement>('radar').getContext('2d')!
  private toast=byId('toast')
  private noticeUntil=0
  private warned=false
  private lastTick=-1
  private keycaps=Array.from(document.querySelectorAll('.hotkeys.keys kbd'))
  private marker=byId('waypoint')
  private prompt=byId('prompt')
  private range=byId('range')
  private target=byId('target')
  private study=byId('study')
  private strip=byId('run')
  private ring=-1
  private cue=byId<HTMLButtonElement>('study-cue')
  private tide=byId('tide')
  private drift=this.tide.querySelector('i')!
  constructor() {
    for(const depth of stops) {
      const tick=document.createElement('i')
      tick.style.top=100*depth/-titanic.position.y+'%'
      this.marker.prepend(tick)
    }
  }
  research(r:Research,sub:Kestrel,night:boolean,charge:number) {
    const id=r.active
    if(!id) {
      if(!this.study.hidden) {
        this.study.hidden=true
        this.root.classList.remove('studying')
      }
      return
    }
    if(this.study.hidden || this.study.dataset.id!==id) {
      this.study.dataset.id=id
      byId('study-patch').innerHTML=emblem(id,false)
      this.study.hidden=false
      this.root.classList.add('studying')
    }
    const cue=r.cue(sub.lens,night,sub.lights)
    label(byId('study-title'),studies[id].name+' · '+(r.stage+1)+'/3')
    const action=cue.action
    const keys=cue.rise?['E','RT']:action==='ping'?(sub.lens?['X','L3']:['F','A']):action==='night'?['N','↓']:
      action==='lights'?['L','X']:action==='lens'?['T','R3']:action==='align'?['G','LB']:action==='sonar'?['F','A']:[]
    if(this.cue.dataset.action!==(action??'research'))this.cue.dataset.action=action??'research'
    const charging=action==='ping' && charge<1
    if(this.cue.disabled!==charging)this.cue.disabled=charging
    label(this.cue.children[0]!,keys[0]??'')
    label(this.cue.children[1]!,keys[1]??'')
    label(this.cue.children[2]!,this.cue.disabled?'Sonar ready in '+Math.ceil((1-charge)*RECHARGE)+' s':cue.text)
    this.study.classList.toggle('ready',!!cue.ready)
    this.study.style.setProperty('--observed',Math.round(cue.fill*100)+'%')
  }
  private run(s:Slipstreams) {
    const id=s.active, strip=this.strip
    if(strip.hidden===!!id) {
      strip.hidden=!id
      this.root.classList.toggle('running',!!id)
      this.ring=-1
    }
    if(!id||this.ring===s.index)return
    this.ring=s.index
    const {name,rings}=streams[id]
    label(strip.children[0],name)
    strip.children[1].innerHTML=rings.map((_,i)=>'<i class="'+(i>s.index?'':i===s.index?'next':
      (s.caught[i]?'caught':'missed')+(i===s.index-1?' fresh':''))+'"></i>').join('')
    strip.ariaLabel=name+' · Ring '+(s.index+1)+' of '+rings.length+' · '+s.rings+' caught'
  }
  finder(frame:ReturnType<typeof frameSubject>,focus:string,charge:number,waiting:boolean) {
    byId('finder').classList.toggle('ready',!!frame?.score)
    label(byId('species'),frame?subjects[frame.subject.id].name:'Wildlife camera')
    label(byId('rating'),frame?stars(frame.score):'')
    const response=byId<HTMLButtonElement>('response')
    const cue=frame?.cue
    response.hidden=!cue
    if(cue) {
      const ping=frame.subject.id==='squid'
      response.disabled=ping && charge<1
      response.dataset.action=ping?'ping':'lights'
      label(response.querySelector('.keys')!,ping?'X':'L')
      label(response.querySelector('.pad')!,ping?'L3':'X')
      label(response.querySelector('span')!,response.disabled?'Charging · '+Math.ceil((1-charge)*RECHARGE)+' s':cue)
    }
    const tip=frame?.hint===cue&&cue?'':frame?.hint||'In focus'
    label(byId('advice').querySelector('span')!,frame?Math.round(frame.range)+' m'+(tip?' · '+tip:''):
      waiting?'Watching the drift for wing lights':'Aim at wildlife or find a subject nearby')
    label(byId('focus'),focus)
  }
  show(title:string,detail='',duration=3.1) {
    const heading=document.createElement('b')
    heading.textContent=title
    this.toast.replaceChildren(heading,detail)
    this.toast.classList.add('active')
    this.noticeUntil=performance.now()+duration*1000
  }
  get busy() { return this.noticeUntil>0 }
  clearNotice(now:number) {
    if(this.noticeUntil && now>this.noticeUntil) {
      this.toast.classList.remove('active')
      this.noticeUntil=0
    }
  }
  audio(on:boolean) {
    document.getElementById('speaker')!.setAttribute('href',on?'#i-sound':'#i-mute')
    document.querySelector('[data-action="sound"]')!.setAttribute('aria-pressed',String(on))
  }
  discovery(result:Discovery,survey:Survey) {
    const site=sites.find(s=>s.id===result.site)
    const names=result.animals.map(id=>species[id].name)
    const tally=survey.phrases+' / '+songSites.length+' song sites'
    if(result.complete) this.show('The song is complete','A ninth voice is circling the Orrery. Follow the call.',7)
    else if(result.animals.includes('aster')) this.show('Aster whale recorded','Aster hull unlocked. Choose it in the pause menu.',6)
    else if(result.feeding&&!site) {
      const {ground,phase}=result.feeding
      const count=survey.tide.log.size
      this.show(species[ground].name+' · '+phaseNames[phase],survey.tide.complete?'Tide log complete · Neap hull unlocked':
        'Tide table · '+count+' / '+patterns.length+' observations',4)
    }
    else if(result.room) {
      if(survey.wreckComplete)this.show('Wreck survey complete','Liner hull unlocked. Choose it in the pause menu.',6)
      else this.show(result.room.name+' recorded',survey.rooms.size+' / '+wreckRooms.length+' rooms · '+roomHint(survey.origin,survey.nextRoom!),6)
    }
    else if(site===titanic) this.show(site.name+' surveyed',survey.nextRoom?'Wreck survey · '+wreckCourse(survey.origin,survey.nextRoom).hint:'See your photographs in the wreck log.',6)
    else if(site) {
      const face=document.documentElement.classList.contains('controller')?'LB':matchMedia('(pointer:coarse)').matches?'Tap the diamond':'G'
      const detail=survey.phrases===1 && survey.next && !survey.tracking?face+' to face '+survey.next.name:names.length?names.length+' new species':'Photo on chart'
      const log=result.feeding?survey.tide.complete?' · Neap hull unlocked':' · Tide log '+survey.tide.log.size+'/'+patterns.length:''
      this.show(site.name+' surveyed',tally+' · '+detail+log,5)
    }
    else if(survey.tide.course) {
      const t=survey.tide, ground=survey.tide.course
      const gap=Math.round(survey.origin.distanceTo(t.grounds[ground]))
      this.show(species[ground].name+' · '+phaseNames[t.phase],gap+' m away · '+t.guidance(survey.origin)!.name)
    }
    else if(names.length) {
      const key=document.documentElement.classList.contains('controller')?'R3':matchMedia('(pointer:coarse)').matches?'Tap the camera':'T'
      this.show(names.length===1?'New species':names.length+' new species',
        names.length>2?'Field log updated · '+key+' for wildlife portraits':names.join(' · '),4)
    }
    else if(inDrift(survey.origin.y,survey.origin.z))this.show('Siphonophore Drift','Each chain is a colony. Watch the light travel down its length.')
    else if(survey.trackingCall) this.show('Whale song','Follow the call and ping within '+SPECIES_RANGE+' m')
    else if(survey.tracking && survey.animals.has(survey.tracking))
      this.show(species[survey.tracking].name,'Stop within '+OBSERVE_RANGE+' m to observe')
    else if(survey.tracking) this.show('Wildlife signal','Follow the marker and ping within '+SPECIES_RANGE+' m')
    else if(survey.next===titanic && survey.found.has(titanic.id) && survey.origin.y<= -3740 && survey.nextRoom) {
      const room=survey.nextRoom, waypoint=wreckCourse(survey.origin,room)
      if(waypoint===room)this.show(room.name+' · Scan within '+ROOM_RANGE+' m',roomHint(survey.origin,room),5)
      else this.show(waypoint.name,waypoint.hint,5)
    }
    else if(survey.next) this.show(survey.next.name,Math.round(survey.next.position.distanceTo(survey.origin))+' m away · Scan within '+SITE_RANGE+' m')
    else this.show('Sonar clear','No new contacts in scan range')
    if(names.length||site||result.room) byId('new').hidden=false
  }

  recovered({name}:Keepsake,{found,listed,complete}:Keepsakes) {
    const open=document.documentElement.classList.contains('controller')?'D-pad right':matchMedia('(pointer:coarse)').matches?'Tap the book':'J'
    if(complete)this.show(name,open+' to read the letter',6)
    else this.show(name+' recovered',found.size+' / '+listed.length+' keepsakes · '+open+' to read its story',5)
    byId('new').hidden=false
  }

  update(pilot:Pilot,sub:Kestrel,survey:Survey,camera:PerspectiveCamera,animals:Sighting[],time:number,keys:Set<string>,deep?:Contact){
    if(this.root.hidden)return
    const p=pilot.position, tide=survey.tide
    this.run(survey.streams)
    // HUD units differ from canvas pixels on high-resolution monitors.
    const w=this.root.clientWidth,h=this.root.clientHeight
    if(pilot.obstructed<.2) this.warned=false
    if(pilot.obstructed>1.3&&!this.warned&&!pilot.atEdge&&!this.noticeUntil) {
      this.show('Path blocked','Change depth or steer around the obstacle.',2.6)
      this.warned=true
    }
    const {point:target,near,heard,descending,watch}=survey.guidance(p,animals)
    const yaw=sub.viewHeading
    this.marker.classList.toggle('descent',!!descending)
    this.marker.classList.toggle('feeding',!!tide.course)
    const prize=survey.prize(p)
    const inRange=!!prize||!!((near||heard||inDrift(p.y,p.z)) && survey.charge===1)
    const wildlife=deep&&!pilot.cableStop
    const again=!watch&&!descending&&!!survey.streams.again
    const ride=pilot.cableStop?'Stop cable':'Ride to '+pilot.nextStop+' m'
    this.prompt.hidden=!inRange&&!watch&&!descending&&!wildlife&&!again
    this.prompt.children[0].toggleAttribute('hidden',!inRange)
    this.prompt.children[1].toggleAttribute('hidden',!watch&&!descending&&!again)
    this.prompt.children[2].toggleAttribute('hidden',!wildlife)
    if(descending||watch||again)label(this.prompt.children[1].querySelector('span')!,watch?'Observe '+species[watch].name:again?'Run again':ride)
    const align=this.marker.querySelector('button')!
    const action=descending?ride:watch?'Observe '+species[watch].name:again?'Run again':'Face waypoint'
    if(align.ariaLabel!==action){align.ariaLabel=action;align.title=action+' · G'}
    if(inRange) label(this.prompt.querySelector('span')!,prize?'Recover '+prize.name.toLowerCase():heard?(target?.id==='aster'?'Identify the call':'Identify wildlife'):
      near?.id==='feeding'?'Log '+phaseNames[survey.tide.phase].toLowerCase()+' · '+near.name:
      near?'Scan '+near.name:pilot.cableStop?'Stop & ping':'Light the drift')
    if(!target) this.marker.hidden=true
    else if(descending) {
      // Beyond the camera's far plane the projected diamond would point
      // sideways. Show the full water column with the sub's depth instead.
      this.marker.hidden=false
      this.marker.classList.remove('off')
      this.marker.classList.toggle('visited',survey.found.has(titanic.id))
      this.marker.style.removeProperty('transform')
      this.marker.style.setProperty('--progress',100*p.y/titanic.position.y+'%')
      const next=pilot.cableStop??pilot.nextStop
      label(this.target,deep?subjects[deep.id].name:next===-titanic.position.y?titanic.name:'Photo stop · '+next+' m')
      const gap=deep?deep.position.y-p.y:0
      const distance=deep&&Math.abs(gap)>5?(gap>0?'Rise ↑ ':'Dive ↓ ')+Math.round(Math.abs(gap))+' m':
        deep?Math.round(deep.position.distanceTo(p))+' m away':'Dive ↓ '+Math.round(p.y+next)+' m'
      label(this.range,distance)
    } else {
      projected.copy(target.position).project(camera)
      const range=p.distanceTo(target.position), dz=target.position.y-p.y
      const px=projected.x,py=-projected.y
      const rear=!Number.isFinite(px+py)||projected.z>1||projected.z< -1
      const limit=Math.min(.86,1-(tide.course?128:68)/w)
      const top=Math.max(-.67,2*(w<760&&h>590?150:86)/h-1)
      const off=rear || Math.abs(px)>limit || py<top || py>.65 || (Math.abs(px)>.62 && py>.43)
      // The ping can succeed while the site is still below the keel. Keep
      // a bearing to tap until the pilot can see what they're recording.
      // A bubble ring marks itself while it is in view.
      const marked=target.id==='ring'||target.id==='gate'&&range<26
      this.marker.hidden=marked?!off:!!(near || heard) && (range<4 || (!off && Math.abs(dz)<7))
      let x=px,y=py
      if(off) {
        const angle=wrapAngle(bearing(p,target.position)-yaw)
        x=rear?(angle<0?-limit:limit):clamp(px,-limit,limit)
        y=rear?clamp(-dz/Math.max(.01,range)*.72,top,.55):clamp(py,top,.52)
        if(Math.abs(x)>.62) y=Math.min(.35,y)
        this.marker.style.setProperty('--angle',Math.atan2(rear?y:py-y,rear?x:px-x)+'rad')
      }
      if(sub.sub.root.visible && camera.position.y<0) {
        // Float the tag above the sail when looking straight at the objective.
        // Widen the exclusion area on portrait displays and when zoomed in.
        const width=clamp( .33 / (camera.aspect * sub.zoom),.18,.54)
        const lift=1-smooth(width,width+.17,Math.abs(x))
        const hull=sub.sub.root
        mast.set(.41,1.94,.22).applyQuaternion(hull.quaternion).add(hull.position).project(camera)
        const ceiling=Math.min(-mast.y-94/h,-.13-.19*(1-smooth(17,35,range)))
        if(ceiling<top && y>ceiling && lift>.5) {
          x=(x<0?-1:1)*Math.min(limit,width+.1)
        } else y-=lift*Math.max(0,y-Math.max(top,ceiling))
      }
      // Keep the new bearing legible while the previous scan is still on screen.
      const notice=this.noticeUntil?this.toast:survey.research.active?this.study:survey.streams.active?this.strip:null
      if(notice && y<0 && Math.abs(x)*w<notice.offsetWidth+120) {
        const clearance=notice.offsetTop+notice.offsetHeight+(off?20:48)
        y=Math.max(y,Math.min(0,2*clearance/h-1))
      }
      this.marker.classList.toggle('off',off)
      this.marker.classList.toggle('visited',survey.found.has(target.id))
      this.marker.style.transform='translate3d('+Math.round((1+x)*w*.5)+'px,'+Math.round((1+y)*h*.5)+'px,0)'
      label(this.target,'name' in target?target.name:survey.animals.has(target.id)?species[target.id].name:target.id==='aster'?'Whale song':'Wildlife signal')
      const vertical=target.id==='entry'||target.id==='bow'
      const depth=Math.abs(dz)>6||vertical?(dz>0?'↑':'↓')+Math.round(Math.abs(dz))+' m':''
      label(this.range,vertical?(dz>0?'Rise ':'Dive ')+depth:off&&depth?depth:Math.round(range)+' m'+(depth?'  '+depth:''))
    }
    this.root.classList.toggle('pilot',sub.inCabin)
    this.root.classList.toggle('watching',sub.watching)
    if(byId('finder').hidden===sub.lens) {
      byId('finder').hidden=!sub.lens
      this.root.classList.toggle('lens',sub.lens)
      this.root.querySelector('.tools [data-action=lens]')!.setAttribute('aria-pressed',String(sub.lens))
    }
    byId('reticle').hidden=!sub.inCabin
    if(time>this.lastTick && time-this.lastTick<1/30) return
    this.lastTick=time
    byId('boundary').hidden=!pilot.atEdge
    label(byId('region'),zone(p.x,p.z,p.y))
    this.tide.hidden=p.y<=-100||!!pilot.cableStop
    if(!this.tide.hidden) {
      const name=phaseNames[tide.phase], reading=currentReading(tide.water)
      label(this.tide.children[1],name)
      label(this.tide.children[2],reading+(tide.course||tide.remaining<=10?' · '+tide.remaining+'s':''))
      this.drift.hidden=!tide.glide||sub.watching||sub.lens
      const description='Open tide table · '+name+' · '+reading+' · '+phaseNames[tide.next]+' in '+tide.remaining+' s'
      if(this.tide.ariaLabel!==description)this.tide.ariaLabel=description
    }
    label(byId('depth'),(-p.y).toFixed(1))
    label(byId('speed'),pilot.speed.toFixed(1))
    if(sub.lens)return
    this.echoes.update(survey,camera,animals,p,w,h)
    for(const k of this.keycaps) k.classList.toggle('on',keys.has('Key'+k.textContent))
    compass(this.compass,yaw,descending?0:target?bearing(p,target.position):undefined)
    this.compass.canvas.setAttribute('aria-label','Heading '+heading(yaw)+' degrees')
    radar(this.radar,pilot,survey,yaw,animals,time,deep)
  }
}
