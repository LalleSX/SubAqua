import { bearing, chartUV, chartView, RADIUS, sites, songSites, species, titanic, type Species, SITE_RANGE, SPECIES_RANGE } from '../world/chart.ts'
import type { Pilot } from '../world/navigation.ts'
import { finishes, finishGoal, type Kestrel } from '../render/kestrel.ts'
import type { Quality } from '../render/ocean.ts'
import type { Photographs } from '../photos.ts'
import type { Survey } from '../survey.ts'
import { PHRASE_TIME } from '../audio.ts'
import { heading } from '../world/math.ts'
import { byId } from './instruments.ts'
import { desktop } from '../desktop.ts'
import { paintChart } from './bathymetry.ts'
import { illustration } from './illustrations.ts'
import { ROOM_RANGE, roomHint, wreckCourse, wreckRooms, type WreckRoom } from '../world/wreck.ts'
import { wreckProfile } from './wreck-profile.ts'
import { divePrint, fieldPrint, specimens } from './dive-print.ts'
import { names, portraitKey, PRISM_GOAL, stars, subjects, type Subject } from '../world/portraits.ts'
import { evidenceKey, migration, studies, studyIds, type Study } from '../world/research.ts'
import { emblem } from './research-emblems.ts'
import { currentReading, phaseNames, phases, grounds, patterns, tideKey, feedingRange, Tide, type Ground, type Phase } from '../world/tides.ts'
import { tidePlot } from './tide-plot.ts'
import { COMET_GOAL, streamIds, streams, streamStars, type StreamId } from '../world/slipstreams.ts'
import type { KeepsakeId } from '../world/keepsakes.ts'
import './panels.css'

type Page = 'pause'|'map'|'log'|'help'|'confirm'|'picture'|'wreck'|'album'|'print'|'research'|'portfolio'|'tides'|'streams'|'keepsakes'
type PanelActions = {
  onPause: (paused:boolean)=>void
  onChange: ()=>void
  reset:(erase:boolean)=>void
  teleport:()=>void
  photoDive:()=>void
  study:(id:Study|null)=>void
  planDive:(phase:Phase,ground?:Ground)=>void
  run:(id:StreamId)=>void
  exhibit:(view:HTMLCanvasElement,id:KeepsakeId,yaw:number,known:boolean)=>void
  handle:(id:KeepsakeId)=>void
  camera:(id?:Subject)=>void
  canFocus:(id:Subject)=>boolean
  helm:()=>void
  quality:(mode?:Quality)=>Quality
  sound:(change?:boolean)=>boolean
  night:(change?:boolean)=>boolean
  view:()=>void
  lamps:()=>void
  photo:()=>void
  photographs:Photographs
  retake:(id:string)=>void
  observe:(id:Species,start?:boolean)=>boolean
  playback:(play:boolean)=>boolean
  limited:()=>boolean
}
const icon=(name:string)=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
const button=(id:string,title:string,symbol?:string,style='')=>'<button class="'+style+'" data-id="'+id+'">'+(symbol?icon(symbol):'')+title+'</button>'
const two=(n:number)=>String(n).padStart(2,'0')
const indexOf=(speciesKey:Species)=>Object.keys(species).indexOf(speciesKey)
const legend = [
  ['Y','Tide table'],['O','Slipstreams'],['U','Keepsakes'],
  ['T','Wildlife camera'],['F','Capture in camera'],['X','Ping in camera'],['G','Find a subject in camera'],
  ['W S','Forward / reverse'],['A D','Turn left / right'],['Q E','Dive / rise'],['Shift','Boost'],['Drag','Steer and pitch'],['I K','Pitch up / down'],['R','Level out'],['Scroll','Zoom'],
  ['Right drag','Orbit camera'],['G','Face waypoint'],['F','Sonar, scan, recover'],['L','Headlights'],['C','Change view'],['M','Dive chart'],['J','Field log'],['V','Sound'],['N','Day / night'],['H','Hide instruments'],['P','Save a photo'],['Esc','Pause / resume']
]
const controllerLegend=[
  ['R3','Wildlife camera'],['A','Capture in camera'],['L3','Ping in camera'],['LB','Find a subject in camera'],
  ['Left stick','Thrust and steer'],['Right stick','Steer and pitch'],['LT RT','Dive / rise'],['RB','Boost'],
  ['LB','Face waypoint'],['A','Sonar, scan, recover'],['B','Level out'],['X','Headlights'],['Y','Change view'],
  ['←','Dive chart'],['→','Field log'],['↑','Hide instruments'],['↓','Day / night'],['Menu','Pause / resume'],
  ['Select','Controls'],['D-pad','Navigate menus']
]

export class Panels {
  private dialog=byId<HTMLDialogElement>('panel')
  private content=byId('content')
  private page:Page='pause'
  private chosen=0
  private room?:WreckRoom
  private specimen:Species='manta'
  private subject:Subject='comb'
  private study:Study='wheel'
  private phase:Phase='flood'
  private ground:Ground='shoal'
  private stream:StreamId='arch'
  private keepsake:KeepsakeId='teapot'
  private yaw=0
  private turntable=0
  private pilot:Pilot
  private survey:Survey
  private sub:Kestrel
  private actions:PanelActions
  private playbackTimer=0
  private gamepadHelp=false

  constructor(pilot:Pilot,survey:Survey,sub:Kestrel,actions:PanelActions) {
    this.pilot=pilot; this.survey=survey; this.sub=sub; this.actions=actions
    this.dialog.addEventListener('close',()=>{
      this.stopSong()
      actions.onPause(false)
    })
    desktop?.onFullscreen(()=>{
      if(!this.dialog.open||this.page!=='pause') return
      const focused=document.activeElement instanceof HTMLElement?document.activeElement.dataset.id:undefined
      this.render()
      if(focused) this.content.querySelector<HTMLButtonElement>('[data-id="'+focused+'"]')?.focus()
    })
    this.content.addEventListener('click',e=>{
      const b=(e.target as Element).closest('button')
      const id=b?.dataset.id
      if (!id) return
      if(id.startsWith('phase-')||id.startsWith('ground-')) {
        if(id.startsWith('phase-'))this.phase=id.slice(6) as Phase
        else this.ground=id.slice(7) as Ground
        this.tideTable()
        this.content.querySelector<HTMLButtonElement>('[data-id="'+id+'"]')!.focus({preventScroll:true})
        return
      }
      if(id.startsWith('stream-')) {
        this.stream=id.slice(7) as StreamId
        this.streamTable()
        this.content.querySelector<HTMLButtonElement>('[data-id="'+id+'"]')!.focus({preventScroll:true})
        return
      }
      if(id.startsWith('keepsake-')) {
        this.keepsake=id.slice(9) as KeepsakeId
        this.keepsakeDetail()
        if(this.survey.keepsakes.found.has(this.keepsake))actions.handle(this.keepsake)
        return
      }
      if(id.startsWith('site-')) {
        this.chosen=Number(id.slice(5))
        this.chartDetail()
        return
      }
      if(id.startsWith('room-')) {
        this.room=wreckRooms[Number(id.slice(5))]
        this.wreckDetail()
        return
      }
      if(id.startsWith('animal-')) {
        this.specimen=id.slice(7) as Species
        this.logDetail()
        return
      }
      if(id.startsWith('subject-')) {
        this.subject=id.slice(8) as Subject
        this.albumDetail()
        return
      }
      if(id.startsWith('study-')) {
        this.study=id.slice(6) as Study
        this.render()
        this.content.querySelector<HTMLButtonElement>('[data-id="'+id+'"]')!.focus()
        return
      }
      if(id.startsWith('paint-')) {
        this.sub.setPaint(id.slice(6),this.survey)
        actions.onChange()
      }
      switch(id) {
        case 'song':
          if(this.playbackTimer) this.stopSong()
          else if(actions.playback(true)) {
            const bars=this.content.querySelectorAll<HTMLElement>('.melody .heard')
            const label=byId('song-label')
            label.textContent='Stop playback'
            for(const [i,bar] of bars.entries()) bar.style.setProperty('--delay',i*PHRASE_TIME+'s')
            byId('song').classList.add('playing')
            this.playbackTimer=window.setTimeout(()=>this.stopSong(),(bars.length*PHRASE_TIME+1.25)*1000)
          }
          return
        case 'resume':this.dialog.close();return
        case 'input-guide':this.gamepadHelp=!this.gamepadHelp;break
        case 'pause':case 'log':case 'help':case 'map':case 'confirm':case 'wreck':case 'album':case 'print':case 'research':case 'portfolio': this.open(id);return
        case 'tides':case 'streams':case 'keepsakes':this.open(id);return
        case 'dash': {
          const c=this.survey.keepsakes
          c.dash=c.dash===this.keepsake?null:this.keepsake
          actions.onChange()
          this.keepsakeDetail()
          this.content.querySelector<HTMLButtonElement>('[data-id=dash]')!.focus()
          return
        }
        case 'near':
          actions.helm()
          this.survey.tracking=null
          this.survey.target=this.survey.keepsakes.listed.find(k=>k.id===this.keepsake)!.near
          actions.onChange()
          this.dialog.close()
          return
        case 'track-gate':
          actions.helm()
          this.survey.streams.course=this.stream
          actions.onChange()
          this.dialog.close()
          return
        case 'run':actions.run(this.stream);this.dialog.close();return
        case 'wait-tide':case 'track-ground':
          actions.planDive(this.phase,id==='track-ground'?this.ground:undefined)
          this.dialog.close()
          return
        case 'glide':
          this.survey.tide.glide=!this.survey.tide.glide
          actions.onChange()
          break
        case 'begin':actions.study(this.study);this.dialog.close();return
        case 'ray-study':this.open('research','veil');return
        case 'suspend':actions.study(null);this.dialog.close();return
        case 'photo-dive':actions.photoDive();this.dialog.close();return
        case 'lens':actions.camera();this.dialog.close();return
        case 'focus':actions.camera(this.subject);this.dialog.close();return
        case 'seek':
          actions.helm()
          this.survey.tracking=this.subject as Species
          actions.onChange()
          this.dialog.close()
          return
        case 'home':case 'reset':actions.reset(id==='reset');this.dialog.close();return
        case 'teleport':
          actions.teleport()
          this.dialog.close()
          return
        case 'track': {
          const site=sites[this.chosen]
          actions.helm()
          this.survey.tracking=null
          this.survey.target=site.id
          actions.onChange()
          this.dialog.close()
          return
        }
        case 'picture':this.open('picture');return
        case 'chart':{
          this.page=this.room?'wreck':'map'
          this.render()
          this.content.querySelector<HTMLButtonElement>('[data-id=picture]')?.focus()
          return
        }
        case 'retake':
          if(this.nearChosen()) actions.retake(this.photoSite.id)
          this.open('picture')
          return
        case 'download':{
          const link=document.createElement('a')
          if(this.page==='print'||this.page==='portfolio') {
            link.href=byId<HTMLCanvasElement>('plate').toDataURL('image/png')
            link.download=this.page==='portfolio'?'SubAqua-Reef-Naturalist.png':'SubAqua-Blackwater.png'
            link.click()
            return
          }
          const key=this.page==='research'?evidenceKey(this.study):this.page==='album'?portraitKey(this.subject):this.photoSite.id
          const url=actions.photographs.get(key)
          if(url){
            link.href=url
            link.download='SubAqua-'+key+'.jpg'
            link.click()
          }
          return
        }
        case 'follow':
          actions.helm()
          this.survey.tracking=this.survey.tracking===this.specimen?null:this.specimen
          actions.onChange()
          this.dialog.close()
          return
        case 'observe':
          actions.helm()
          if(actions.observe(this.specimen,true))this.dialog.close()
          return
        case 'clear': actions.helm();this.survey.tracking=null;this.survey.target=null;actions.onChange();this.dialog.close();return
        case 'lights':actions.lamps();break
        case 'sound':actions.sound(true);break
        case 'night':actions.night(true);break
        case 'camera':actions.view();this.dialog.close();return
        case 'photo':actions.photo();this.dialog.close();return
        case 'quit':
          actions.onChange()
          desktop?.quit()
          return
        case 'fullscreen':
          if(desktop) desktop.setFullscreen(!desktop.fullscreen())
          else if(document.fullscreenElement) void document.exitFullscreen().catch(()=>{})
          else void document.documentElement.requestFullscreen().catch(()=>{})
          return
      }
      this.render()
      this.content.querySelector<HTMLButtonElement>('[data-id="'+id+'"]')?.focus()
    })
    this.content.addEventListener('change',e=>{
      if(e.target instanceof HTMLSelectElement) actions.quality(e.target.value as Quality)
    })
  }
  private stopSong() {
    if(!this.playbackTimer) return
    clearTimeout(this.playbackTimer)
    this.playbackTimer=0
    this.actions.playback(false)
    const song=document.getElementById('song')
    if(song) {
      song.classList.remove('playing')
      byId('song-label').textContent=this.survey.complete?'Play the song':'Play echoes'
    }
  }
  get active() { return this.dialog.open }

  toggle(page:Page) {
    if(this.dialog.open&&this.page===page) this.dialog.close()
    else this.open(page)
  }

  open(page: Page,study?:Study) {
    this.stopSong()
    const previous=this.page
    this.page=page
    if(page==='tides') {
      const {tide}=this.survey
      this.phase=tide.phase
      this.ground=tide.course??tide.nearby(this.pilot.position)??'shoal'
    }
    if(page==='streams') {
      const slip=this.survey.streams, p=this.pilot.position
      const range=(id:StreamId)=>streams[id].rings[0].position.distanceTo(p)
      this.stream=slip.active??slip.course??slip.again??[...streamIds].sort((a,b)=>range(a)-range(b))[0]
    }
    const {keepsakes}=this.survey, fresh=page==='keepsakes'&&keepsakes.unread
    if(page==='keepsakes') {
      this.keepsake=keepsakes.unread??[...keepsakes.found].at(-1)??'teapot'
      this.yaw=.5
      keepsakes.unread=null
      byId('new').hidden=true
    }
    if(page==='help')this.gamepadHelp=document.documentElement.classList.contains('controller')
    if(page==='map') {
      this.room=undefined
      const current=this.pilot.position.y< -3700?titanic:sites[0]
      this.chosen=sites.indexOf(this.survey.next??current)
    }
    if(page==='wreck') {
      this.chosen=sites.indexOf(titanic)
      const last=Array.from(this.survey.rooms).at(-1)
      this.room=wreckRooms.find(r=>r.id===last)??wreckRooms[0]
      byId('new').hidden=true
    }
    if(page==='log') {
      byId('new').hidden=true
      this.specimen=this.survey.subject??Array.from(this.survey.animals).at(-1)??'manta'
    }
    if(page==='album') {
      byId('new').hidden=true
      this.subject=Array.from(this.survey.portraits.keys()).at(-1)??'comb'
    }
    if(page==='research' && previous!=='portfolio') {
      const r=this.survey.research
      this.study=study??r.encounter??studyIds.find(id=>r.steps[id]===1||r.steps[id]===2)??
        studyIds.find(id=>r.steps[id]<3)??'wheel'
      byId('new').hidden=true
    }
    this.render()
    if(!this.dialog.open) {
      this.actions.onPause(true)
      this.dialog.showModal()
    } else byId('panel-title').focus()
    this.dialog.scrollTop=0
    if(fresh)this.actions.handle(fresh)
  }

  private header(title:string,overline:string) {
    return '<div class="overline">'+icon('mark')+overline+'</div><h1 tabindex="-1" id="panel-title">'+title+'</h1>'
  }

  private render() {
    this.dialog.dataset.page=this.page
    const a=this.actions, survey=this.survey, tide=survey.tide
    switch(this.page) {
      case 'pause':
        this.content.innerHTML=this.header('Dive paused','SubAqua')+
          '<p>Explore the reef and use sonar within '+SITE_RANGE+' m of each site. Your field log follows you between dives.</p>'+
          '<div class="panel-row">'+button('resume','Resume dive','play','primary')+button('help','Controls','keyboard')+'</div>'+
          '<div class="panel-row">'+button('map','Dive chart','map')+button('log','Field log','log')+'</div>'+
          '<div class="panel-row">'+button('tides','Tides · '+phaseNames[tide.phase],'tides')+
          button('streams','Slipstreams'+(survey.streams.stars?' · '+survey.streams.stars+' ★':''),'rings')+'</div>'+
          '<div class="panel-row">'+button('research','Research','route')+
          button('keepsakes','Keepsakes'+(survey.keepsakes.found.size?' · '+survey.keepsakes.found.size+' / '+survey.keepsakes.listed.length:''),'glint')+'</div>'+
          '<div class="settings">'+
          this.paintOptions()+
          '<label>Graphics<select aria-label="Graphics quality">'+['high','balanced','low'].map(m=>'<option value="'+m+'"'+(m===a.quality()?' selected':'')+'>'+m[0].toUpperCase()+m.slice(1)+'</option>').join('')+'</select></label>'+
          '<div class="switches">'+button('sound',a.sound()?'Sound on':'Sound off',a.sound()?'sound':'mute')+
          button('lights',this.sub.lights?'Lights on':'Lights off','light')+
          '<button data-id="night" aria-label="Night dive" aria-pressed="'+a.night()+'">'+
          icon(a.night()?'moon':'sun')+(a.night()?'Night':'Day')+'</button></div></div>'+
          '<div class="panel-row">'+button('camera',this.sub.firstPerson?'Chase view':'Pilot view','helm')+button('photo','Save photo','camera')+
          (desktop||document.fullscreenEnabled?button('fullscreen','<span class="sr">'+(desktop?.fullscreen()?'Windowed':'Fullscreen')+'</span>','expand','compact'):'')+'</div>'+
          '<div class="minor-row">'+button('home','Return to reef')+button('confirm','Reset expedition')+(desktop?button('quit','Quit game'):'')+'</div>'+
          (a.limited()?'<p class="small">Storage is unavailable. Progress lasts until you close this page.</p>':'')
        break
      case 'confirm':
        this.content.innerHTML=this.header('Reset expedition?','Start over')+
          '<p>This clears surveyed sites, research, tide observations, slipstream runs, keepsakes, wreck records, photographs, wildlife entries, unlocks and dive statistics on this device.</p>'+
          '<div class="panel-row">'+button('pause','Keep my log',undefined,'primary')+button('reset','Reset expedition',undefined,'danger')+'</div>'
        break
      case 'help':
        this.content.innerHTML=this.header('Pilot controls','Kestrel 07')+
          '<p>Hold Rise at the surface to peek above the waves. Release to look underwater again. Tap the gold marker to turn toward it. Ping within '+SITE_RANGE+' m of a site to survey it. Each ping records wildlife within '+SPECIES_RANGE+' m. Use the chart to change course.</p>'+
          '<div class="help-grid">'+(this.gamepadHelp?controllerLegend:legend).map(([key,title])=>
            '<div><span>'+key.split(/ (?=[A-Z]{1,2}$)/).map(k=>'<kbd>'+k+'</kbd>').join('')+'</span>'+title+'</div>').join('')+'</div>'+
          '<p class="small">'+(this.gamepadHelp?'In menus, use the D-pad to move, A to select and B to close. The bumpers step through all choices. Use A to cycle graphics quality.':
            (desktop?'While you dive the mouse steers directly, and Esc pauses to free the pointer. F11 or Alt+Enter switches between fullscreen and a window.':
            'On touchscreens, push the stick beyond its rim to boost. Drag the water to aim, change depth with the arrows and tap sonar to scan. In fullscreen the mouse steers directly, and Esc pauses to free the pointer.'))+'</p>'+
          '<div class="panel-row">'+button('resume','Resume dive',undefined,'primary')+button('input-guide',this.gamepadHelp?'Keyboard':'Gamepad')+button('pause','Settings')+'</div>'
        break
      case 'tides':this.tideTable();break
      case 'streams':this.streamTable();break
      case 'keepsakes':this.keepsakePage();break
      case 'map':{
        const view=chartView(this.pilot.position)
        this.content.innerHTML=this.header('Dive chart',survey.found.size+' of '+sites.length+' sites surveyed')+
          '<div class="map-body"><div class="chart'+(view.radius>RADIUS?' wide':'')+'"><canvas id="chart" role="img" aria-label="Depth contours, your location, and the route to the selected site"></canvas>'+
          sites.map((s,i)=>{
            const [x,y]=chartUV(s.position.x,s.position.z,view)
            return '<button class="pin '+(survey.found.has(s.id)?'known':'')+'" aria-label="'+s.name+'" style="left:'+100*x+'%;top:'+100*y+'%" data-id="site-'+i+'">'+
              (s===titanic?'<span class="pin-label">Titanic</span>':'')+
              (survey.found.has(s.id)?icon('check'):two(i+1))+'</button>'
          }).join('')+'</div><div class="site-detail"><div id="chart-detail"></div><div class="panel-row">'+button('track','Set course','route','primary')+'</div>'+
          '<div id="shortcut"><div class="panel-row">'+button('photo-dive','Start photo dive','camera')+'</div>'+
          '<div class="panel-row">'+button('teleport','Teleport to wreck','depth')+'</div></div></div></div>'+
          '<div class="minor-row">'+button('log','Field log','log')+button('research','Research','route')+
          button('tides','Tide table','tides')+button('streams','Slipstreams','rings')+
          (survey.target||survey.tracking||survey.research.active||tide.course||survey.streams.course?button('clear','Clear waypoint'):'')+'</div>'
        this.chartDetail()
        break
      }
      case 'wreck':{
        const next=survey.nextRoom
        this.content.innerHTML=this.header('RMS Titanic','Wreck log · '+survey.rooms.size+' / '+wreckRooms.length+' rooms')+
          '<div id="profile"></div><div class="rooms">'+wreckRooms.map((r,i)=>
            '<button data-id="room-'+i+'" aria-label="'+r.name+(survey.rooms.has(r.id)?', recorded':'')+'">'+
            two(i+1)+(survey.rooms.has(r.id)?icon('check'):'')+'</button>').join('')+'</div>'+
          '<div id="room-detail" aria-live="polite"></div>'+
          '<div class="survey-status">'+(next?'Next · '+(survey.found.has(titanic.id)?next.name+' · Scan within '+ROOM_RANGE+' m':'Survey the bow'):'Survey complete · Liner hull unlocked')+'</div>'+
          '<div class="panel-row">'+button('map','Dive chart','map')+
          (next&&(survey.target!==titanic.id||survey.tracking)?button('track','Follow survey','route','primary'):button('resume','Resume dive','play','primary'))+'</div>'
        this.wreckDetail()
        break
      }
      case 'picture':{
        const site=this.photoSite
        this.content.innerHTML=this.header(site.name,'Chart photograph')+
          '<div id="print"></div>'+this.photoNotice()+'<p>'+site.note+'</p>'+
          '<div class="panel-row">'+button('chart',this.room?'Wreck log':'Back to chart',this.room?'log':'map')+
          button('download','Save image','download','primary')+'</div>'+
          (this.nearChosen()?'<div class="minor-row">'+button('retake','Replace with current view','camera')+'</div>':'')
        this.placePhoto(byId('print'))
        break
      }
      case 'portfolio':case 'print':{
        const reef=this.page==='portfolio'
        const back=reef?button('research','Back to research','log'):button('album','Back to album','camera')
        const print=reef?fieldPrint:divePrint
        this.content.innerHTML=(reef?this.header('Field print',survey.research.rank):this.header('Dive print','Blackwater collection'))+
          '<canvas id="plate" role="img" aria-label="Three '+(reef?'research':'blackwater')+' portraits with depth and star ratings"></canvas>'+
          '<div class="panel-row">'+back+button('download','Save print','download','primary')+'</div>'
        const plate=byId<HTMLCanvasElement>('plate')
        const download=this.content.querySelector<HTMLButtonElement>('[data-id=download]')!
        download.disabled=true
        void print(plate,survey,a.photographs).then(()=>{download.disabled=false},()=>{
          const error=document.createElement('p')
          error.textContent=reef?'Could not open the set. Check the three research photos and repeat any study with a missing image.':
            'Could not open the set. Check the three images in the album and retake any missing portraits.'
          plate.replaceWith(error)
        })
        break
      }
      case 'research':this.researchPanel();break
      case 'album':{
        const available=names.filter(id=>(id!=='aster'||survey.complete)&&(id!=='veil'||survey.portraits.has('veil')))
        const photos=a.photographs
        const count=specimens.filter(id=>survey.portraits.has(id)&&photos.get(portraitKey(id))).length
        this.content.innerHTML=this.header('Wildlife album',survey.portraits.size+' / '+available.length+' portraits')+
          '<div class="album-body"><div class="sheet">'+available.map(id=>{
            const shot=survey.portraits.get(id)
            const src=shot&&photos.get(portraitKey(id))
            const known=shot||survey.animals.has(id as Species)||'depth' in subjects[id]
            return '<button class="tile" data-id="subject-'+id+'" aria-label="'+(known?subjects[id].name:'Unknown '+two(available.indexOf(id)+1))+'">'+
              (src?'<img alt="" src="'+src+'">':illustration(id))+
              (shot?'<span>'+stars(shot.stars)+'</span>':'')+'</button>'
          }).join('')+'</div><div id="subject-detail"></div></div>'+
          '<div class="survey-status"><span>'+(survey.prism?'Prism hull unlocked · Choose it in Pause':survey.perfect+' / '+PRISM_GOAL+' three-star portraits to unlock Prism')+'</span>'+
          (count===specimens.length?button('print','Dive print','expand'):'<span>'+count+' / 3 blackwater photos for a dive print</span>')+'</div>'+
          '<div class="panel-row">'+button('log','Field log','log')+button('research','Research','route')+button('lens','Open camera','camera','primary')+'</div>'
        this.albumDetail()
        break
      }
      case 'log':{
        const r=survey.research, featured=r.active??r.encounter??studyIds.find(id=>r.evidence[id])??'wheel'
        this.content.innerHTML='<div class="log-heading">'+this.header('Field log',survey.animals.size+' of '+(Object.keys(species).length-(survey.complete?0:1))+' species')+
          button('research',emblem(featured,!!r.evidence[featured])+'Research')+'</div>'+
          '<div class="collection">'+Object.entries(species).filter(([id])=>id!=='aster'||survey.complete).map(([id,item])=>{
            const known=survey.animals.has(id as Species)
            return '<button class="tile '+(known?'recorded':'')+'" data-id="animal-'+id+'">'+illustration(id as Species)+'<span>'+(known?item.name:'Unknown '+two(indexOf(id as Species)+1))+'</span></button>'
          }).join('')+'</div><div id="log-entry"></div>'+
          this.song()+
          '<div class="stats"><span>'+survey.found.size+' / '+sites.length+' sites</span><span>'+Math.round(this.pilot.travel)+' m traveled</span><span>'+this.pilot.deepest.toFixed(1)+' m deepest</span></div>'+
          '<div class="panel-row">'+button('map','Site notes','map')+
          button('album','Album','camera')+button('keepsakes','Keepsakes','glint')+
          (survey.rooms.size||survey.found.has(titanic.id)?button('wreck','Wreck log','depth'):'')+
          button('resume','Resume dive','play','primary')+'</div>'
        this.logDetail()
        break
      }
    }
  }

  private keepsakePage() {
    const c=this.survey.keepsakes, {found,listed,complete}=c
    this.content.innerHTML=this.header('Keepsakes','From the Marigold · '+found.size+' / '+listed.length)+
      '<div class="keep-body"><canvas id="exhibit" width="440" height="440" role="img"></canvas><section id="keepsake" aria-live="polite"></section></div>'+
      '<div class="shelf">'+listed.map((k,i)=>'<button class="tile" data-id="keepsake-'+k.id+'" aria-label="'+
        (found.has(k.id)?k.name:'Missing keepsake '+(i+1))+'"><canvas width="108" height="108"></canvas></button>').join('')+'</div>'+
      '<div class="survey-status"><span>'+(complete?'Everything is home.':c.adrift[0].id==='bottle'?'One more thing has turned up.':
        'Ping and watch for a glint, or stop beside the dolphins and let them lead.')+'</span>'+
        '<span>'+icon(complete?'check':'lock')+'Marigold hull'+(complete?' unlocked':'')+'</span></div>'+
      '<div class="panel-row">'+button('log','Field log','log')+button('resume','Resume dive','play','primary')+'</div>'
    for(const [i,view] of this.content.querySelectorAll<HTMLCanvasElement>('.shelf canvas').entries())
      this.actions.exhibit(view,listed[i].id,.5,found.has(listed[i].id))
    this.keepsakeDetail()
  }
  private keepsakeDetail() {
    const c=this.survey.keepsakes, index=c.listed.findIndex(k=>k.id===this.keepsake), item=c.listed[index]
    const known=c.found.has(item.id), riding=c.dash===item.id
    for(const tile of this.content.querySelectorAll('.shelf button'))
      tile.setAttribute('aria-pressed',String(tile.getAttribute('data-id')==='keepsake-'+item.id))
    byId('exhibit').ariaLabel=known?item.name:'Outline of a missing keepsake'
    byId('keepsake').innerHTML='<div class="overline">'+(known?item.owner:'Still out there')+'</div>'+
      '<h2>'+(known?item.name:'Keepsake '+two(index+1))+'</h2><p>'+(known?item.note:item.hint)+'</p><div class="panel-row">'+
      (known?'<button data-id="dash" aria-pressed="'+riding+'">'+icon(riding?'check':'helm')+(riding?'On the dash':'Put on the dash')+'</button>':
        button('near','Set course to '+sites.find(s=>s.id===item.near)!.name,'route'))+'</div>'
    this.exhibit(item.id,known)
  }
  /** Turns slowly on its own. Drag to look at the other side. */
  private exhibit(id:KeepsakeId,known:boolean) {
    cancelAnimationFrame(this.turntable)
    const view=byId<HTMLCanvasElement>('exhibit'), pace=matchMedia('(prefers-reduced-motion: reduce)').matches?0:.55
    let last=performance.now(), drawn=NaN, held=false
    view.onpointerdown=e=>{held=true;view.setPointerCapture(e.pointerId)}
    view.onpointermove=e=>{if(held)this.yaw+=e.movementX*.012}
    view.onlostpointercapture=()=>{held=false}
    const turn=(now:number)=>{
      if(!held)this.yaw+=pace*Math.min(.1,Math.max(0,now-last)/1000)
      last=now
      if(this.yaw!==drawn)this.actions.exhibit(view,id,this.yaw,known)
      drawn=this.yaw
      this.turntable=requestAnimationFrame(next=>{if(this.dialog.open&&view.isConnected)turn(next)})
    }
    turn(last)
  }

  private streamTable() {
    const slip=this.survey.streams, id=this.stream, {name,region,note,length,rings}=streams[id]
    const best=slip.best[id], gate=rings[0].position
    this.content.innerHTML=this.header('Slipstreams',slip.stars+' / '+streamIds.length*3+' stars')+
      '<p>Swim through a gate to catch the current, then follow the bubble rings. Your best run returns as an echo to race.</p>'+
      '<div class="tide-body"><canvas id="stream-chart" role="img" aria-label="The path of '+name+' on the dive chart"></canvas>'+
      '<section class="courses">'+streamIds.map((s,i)=>'<button class="ground" data-id="stream-'+s+'" aria-pressed="'+(s===id)+'">'+
        '<b>'+(i+1)+'</b><span>'+streams[s].name+'<small>'+streams[s].region+'</small></span>'+
        '<em>'+stars(streamStars(s,slip.best[s]?.rings??0))+'</em></button>').join('')+'</section></div>'+
      '<p class="tide-hint"><strong>'+name+'</strong> '+note+'</p>'+
      '<div class="survey-status"><span>'+(best?'Best '+best.rings+' / '+rings.length+' rings':rings.length+' rings · '+Math.round(length)+' m')+
        ' · Gate '+Math.round(this.pilot.position.distanceTo(gate))+' m away in '+region+'</span>'+
        '<span>'+icon(slip.comet?'check':'lock')+(slip.comet?'Comet hull unlocked':'Comet hull · '+slip.stars+' / '+COMET_GOAL+' stars')+'</span></div>'+
      '<div class="panel-row">'+button('track-gate','Set course','route')+
      button('run',slip.active===id?'Restart run':best?.echo.length?'Race your echo':'Start run','play','primary')+'</div>'
    paintChart(byId<HTMLCanvasElement>('stream-chart'),this.pilot,gate,this.survey,{stream:id})
  }

  private tideTable() {
    const tide=this.survey.tide, phase=this.phase, id=this.ground, p=this.pilot.position
    const live=phase===tide.phase
    const preview=live?tide:new Tide()
    if(!live)preview.choose(phase,p)
    const names={shoal:'Silver sprat',turtle:'Jade turtles',jelly:'Moonbells'}
    const notes={
      shoal:{low:'The school rests beyond Coral Arch.',flood:'The school packs tightly beneath Coral Arch.',high:'Sprat rise into the sunlit channel.',ebb:'The silver school turns back out to sea.'},
      turtle:{low:'The turtles feed at the west edge of the grove.',flood:'Follow the grazers along the south side of the kelp.',high:'The grazers spread out in the eastern kelp.',ebb:'Look along the northern kelp line as the water draws out.'},
      jelly:{low:'Look for a loose cloud northwest of the drift.',flood:'The bells gather on the east side of the drift.',high:'Moonbells fan out over the shallower shelf.',ebb:'Watch the western stream of glowing bells at night.'}
    }
    this.content.innerHTML='<div class="forecast-header"><div>'+this.header('Tide table','Dive planner')+'</div>'+
      '<div><strong>'+phaseNames[tide.phase]+' · '+currentReading(tide.water)+'</strong><br>'+phaseNames[tide.next]+' in '+tide.remaining+' s</div></div>'+
      tidePlot(tide.position,phases.indexOf(phase))+
      '<div class="phases">'+phases.map(s=>{
        const total=grounds.filter(g=>tide.log.has(tideKey(s,g))).length
        return '<button data-id="phase-'+s+'" aria-pressed="'+(s===phase)+'">'+phaseNames[s]+
          (total===grounds.length?icon('check'):total?'<small>'+total+'/3</small>':'')+'</button>'
      }).join('')+'</div>'+
      '<div class="tide-body"><canvas id="tide-chart" role="img" aria-label="'+phaseNames[phase]+' currents and course to '+names[id]+'"></canvas>'+
      '<section><div class="ground-title"><strong>Feeding grounds</strong><span>'+icon(tide.complete?'check':'lock')+
      ' Neap hull · '+tide.log.size+' / '+patterns.length+'</span></div>'+
      grounds.map((g,i)=>{
        const point=preview.grounds[g], recorded=tide.log.has(tideKey(phase,g))
        return '<button class="ground" data-id="ground-'+g+'" aria-pressed="'+(g===id)+'">'+
          '<b>'+(i+1)+'</b>'+illustration(g)+'<span>'+names[g]+'<small>'+Math.round(p.distanceTo(point))+' m away · '+Math.round(-point.y)+' m deep</small></span>'+
          (recorded?'<em>'+icon('check')+' Logged</em>':'')+'</button>'
      }).join('')+'</section></div>'+
      '<p class="tide-hint"><strong>'+phaseNames[phase]+' · '+currentReading(preview.sample(preview.grounds[id],p.clone()))+'</strong> '+notes[id][phase]+
      (tide.complete?' All tides logged. Choose Neap in the pause menu.':' Ping within '+feedingRange+' m to log this tide.')+'</p>'+
      '<div class="trim"><button data-id="glide" aria-pressed="'+tide.glide+'"><i></i>Free drift</button>'+
      '<span>'+(tide.glide?'Ride the current at idle. The camera holds position.':'Kestrel holds position when you release thrust.')+'</span></div>'+
      '<div class="panel-row">'+(live?button('resume','Resume dive','play'):button('wait-tide','Wait for '+phaseNames[phase].toLowerCase(),'tides'))+
      (p.y<=-100?button('home','Return to reef','up','primary'):button('track-ground',live?'Track '+names[id].toLowerCase():'Wait & track','route','primary'))+'</div>'
    paintChart(byId<HTMLCanvasElement>('tide-chart'),this.pilot,preview.grounds[id],this.survey,{forecast:preview})
  }

  private researchPanel() {
    const r=this.survey.research, id=this.study, data=studies[id]
    const active=r.active===id, stage=r.steps[id], complete=stage===3
    const shot=r.evidence[id], photos=this.actions.photographs, key=evidenceKey(id)
    const src=shot&&photos.get(key)
    const printable=studyIds.every(s=>r.evidence[s]&&photos.get(evidenceKey(s)))
    const point=id==='passage'?migration.getPointAt(complete?0:r.travel):data.origin
    const distance=Math.round(this.pilot.position.distanceTo(point))
    const location=distance+' m away · '+Math.round(-point.y)+' m deep'
    const action=complete?'Repeat study':stage?'Resume study':'Start study'
    this.content.innerHTML=this.header('Reef research',r.rank+' · '+r.total+' / 3 badges')+
      '<div class="studies">'+studyIds.map(s=>'<button data-id="study-'+s+'" aria-pressed="'+(s===id)+'">'+
        emblem(s,!!r.evidence[s])+'<span>'+studies[s].name+'<small>'+
        (s===r.active?'Tracking':r.steps[s]===3?'Complete':r.steps[s]+' / 3')+'</small></span></button>').join('')+'</div>'+
      '<div class="brief"><figure>'+(complete && src?
        '<img src="'+src+'" alt="Your photograph of '+data.animal+'"><figcaption>'+stars(shot.stars)+' &nbsp; '+shot.depth+' m</figcaption>':
        '<canvas id="habitat" aria-label="Dive chart showing '+data.place+'"></canvas><figcaption>'+location+'</figcaption>')+'</figure>'+
      '<section><div class="overline">'+data.place+'</div><h2>'+data.name+'</h2>'+
      '<p>'+(complete?data.note:data.brief)+'</p><ol>'+data.steps.map((text,i)=>
        '<li class="'+(stage>i?'done':stage===i?'current':'')+'"><b>'+(stage>i?icon('check'):i+1)+'</b>'+text+'</li>'
      ).join('')+'</ol>'+
      (shot&&(!src||photos.isTemporary(key))?'<p class="photo-notice">'+(src?'Photo available this session only.':'Image unavailable. Repeat the study to take another.')+'</p>':'')+
      '</section></div>'+
      (!complete&&shot?'<aside class="past-study">'+(src?'<img src="'+src+'" alt="Previous observation">':'')+
        '<p>'+data.note+'</p></aside>':'')+
      (printable?button('portfolio','Reef naturalist · Field print','expand'):'')+
      '<div class="panel-row">'+button('log','Field log','log')+
      (src?button('download','Save photo','download'):'')+
      (active?button('suspend','Pause study')+button('resume','Continue','play','primary'):button('begin',action,'route','primary'))+'</div>'
    if(!complete||!src)paintChart(byId<HTMLCanvasElement>('habitat'),this.pilot,point,this.survey,{study:id})
  }

  private albumDetail() {
    const id=this.subject, data=subjects[id], a=this.actions
    const shot=this.survey.portraits.get(id), key=portraitKey(id), photo=shot&&a.photographs.get(key)
    const known=shot||this.survey.animals.has(id as Species)||'depth' in data
    const nearby=a.canFocus(id)
    for(const item of this.content.querySelectorAll('.sheet button'))
      item.setAttribute('aria-pressed',String(item.getAttribute('data-id')==='subject-'+id))
    const note=shot?data.note:'depth' in data?'Ride the cable to '+data.depth+' m and look north. '+data.tip+' for a three-star portrait.':
      'Approach the signal, then open the camera. Center the animal and hold still for three stars.'
    byId('subject-detail').innerHTML='<div class="overline">'+(shot?stars(shot.stars)+' · '+shot.depth+' m':'depth' in data?'Blackwater · '+data.depth+' m':'Reef wildlife')+'</div>'+
      '<h2>'+(known?data.name:'Unidentified contact')+'</h2>'+
      (photo?'<img alt="Your portrait of '+data.name+'" src="'+photo+'">':'')+
      (shot&&!photo?'<p class="photo-notice">Image unavailable. Match this score to replace it.</p>':
        photo&&a.photographs.isTemporary(key)?'<p class="photo-notice">This image lasts for this session only.</p>':'')+
      '<p>'+note+'</p><div class="panel-row">'+
      (nearby?button('focus','Frame subject','camera'):id==='veil'?button('ray-study','Veil ray study','route'):
        'depth' in data?button('photo-dive','Start photo dive','depth'):button('seek','Track signal','route'))+
      (photo?button('download','<span class="sr">Save image</span>','download','compact'):'')+'</div>'
  }

  private paintOptions() {
    const color=(hex:number)=>'#'+hex.toString(16).padStart(6,'0')
    return '<div class="paints" role="group" aria-label="Hull finish"><span>Hull<span>'+this.sub.finish.name+'</span></span>'+
      finishes.map(f=>{
        const locked=finishGoal(f.id,this.survey)
        const selected=f===this.sub.finish
        const title=locked??f.name
        return '<button data-id="paint-'+f.id+'" aria-label="'+title+'" title="'+title+'"'+
          ' aria-pressed="'+selected+'"'+(locked?' disabled':'')+' style="--hull:'+color(f.body)+';--pod:'+color(f.pods)+'">'+
          (locked?icon('lock'):selected?icon('check'):'')+'</button>'
      }).join('')+'</div>'
  }

  private song() {
    const {found,complete}=this.survey, on=this.actions.sound()
    const count=this.survey.phrases
    const bars=songSites.map(site=>'<span class="'+(found.has(site.id)?'heard':'')+'">'+
      site.phrase.map(note=>'<i style="height:'+(6+note*.85)+'px"></i>').join('')+'</span>').join('')
    const label=!count?'Scan a reef site to hear its echo':!on?'Sound off':complete?'Play the song':'Play echoes'
    return '<div id="song"><button data-id="song"'+(!count||!on?' disabled':'')+'>'+
      icon('play')+'<span id="song-label">'+label+'</span>'+
      '<span class="melody" aria-hidden="true">'+bars+'</span>'+
      '<span class="tally">'+count+' / '+songSites.length+'</span></button></div>'
  }

  private get photoSite() { return this.room??sites[this.chosen] }
  private get photoRange() { return this.room?ROOM_RANGE:SITE_RANGE }
  private nearChosen() {
    const site=this.photoSite
    return (this.room?this.survey.rooms:this.survey.found).has(site.id)&&
      site.position.distanceTo(this.pilot.position)<=this.photoRange
  }
  private photoNotice() {
    const photos=this.actions.photographs, id=this.photoSite.id
    let message
    if(!photos.get(id)) {
      message='No photo available.'
      if(!this.nearChosen())message+=' Return within '+this.photoRange+' m to log a new view.'
    } else if(photos.isTemporary(id)) {
      message=this.page==='picture'?'Photo storage is full or unavailable. This image lasts for this session only.':
        'Photo available this session only. Open it to save a copy.'
    } else return ''
    return '<p class="photo-notice">'+message+'</p>'
  }
  private photoButton() {
    if(this.actions.photographs.get(this.photoSite.id))
      return '<button data-id="picture" id="proof" aria-label="View chart photograph">'+icon('expand')+'</button>'
    return this.nearChosen()?button('retake','Log current view','camera'):''
  }
  private placePhoto(frame:HTMLElement) {
    const site=this.photoSite
    const src=this.actions.photographs.get(site.id)
    if(!src)return
    const image=new Image()
    image.alt='Your view of '+site.name
    image.src=src
    frame.prepend(image)
  }
  private wreckDetail() {
    const room=this.room!, known=this.survey.rooms.has(room.id)
    byId('profile').innerHTML=wreckProfile(this.survey.rooms,room.id)
    for(const [i,b] of this.content.querySelectorAll('.rooms button').entries())
      b.setAttribute('aria-pressed',String(wreckRooms[i]===room))
    byId('room-detail').innerHTML=(known?this.photoButton():'')+
      '<div><div class="overline">'+(known?'Recorded':'Uncharted')+' · 3,809 m</div>'+
      '<h2>'+room.name+'</h2>'+(known?this.photoNotice():'')+
      '<p>'+(known?room.note:roomHint(this.pilot.position,room))+'</p></div>'
    if(byId('proof'))this.placePhoto(byId('proof'))
  }
  private chartDetail() {
    const site=sites[this.chosen]
    const known=this.survey.found.has(site.id)
    const next=site===titanic && known && this.pilot.position.y<= -3740 && this.survey.nextRoom
    const destination=next?wreckCourse(this.pilot.position,next):site
    const p=destination.position,dist=this.pilot.position.distanceTo(p)
    const signal=this.survey.complete && !this.survey.animals.has('aster') && site.id==='orrery'
    // Temporary playtest shortcut. Keep Set course as the normal descent.
    byId('shortcut').hidden=site!==titanic
    this.content.querySelector('[data-id=track]')!.innerHTML=icon('route')+(signal?'Track the call':next?'Follow survey':'Set course')
    const angle=heading(bearing(this.pilot.position,p))
    paintChart(byId<HTMLCanvasElement>('chart'),this.pilot,p,this.survey,{stream:'all'})
    for(const pin of this.content.querySelectorAll('button.pin')) {
      pin.setAttribute('aria-pressed',String(pin.getAttribute('data-id')==='site-'+this.chosen))
    }
    byId('chart-detail').innerHTML='<div class="overline">'+two(this.chosen+1)+' &nbsp; '+site.region+'</div>'+
      '<h2>'+site.name+'</h2>'+
      (known?this.photoButton()+this.photoNotice():'')+
      '<div class="coords">'+(next?destination.name+'<br>':'')+Math.round(dist)+' m away · '+angle+'° · '+(-p.y).toFixed(0)+' m deep</div>'+
      (known?'<em>'+icon('check')+' Surveyed</em>':'')+'<p>'+(signal?'A ninth voice is circling above the rings. Follow the moving marker and ping within '+SPECIES_RANGE+' m to identify it.':known?site.note:site.hint)+'</p>'+
      (site===titanic?button('wreck','Wreck log · '+this.survey.rooms.size+' / '+wreckRooms.length,'log'):'')
    if(byId('proof'))this.placePhoto(byId('proof'))
  }
  private friendship() {
    const {named,ridden}=this.survey.pod
    return named?' They have a name for you now. Ping in the shallows and they will come.':
      ridden>=1?' You have traveled '+Math.round(ridden)+' m together.':''
  }
  private logDetail() {
    const known=this.survey.animals.has(this.specimen), data=species[this.specimen]
    for(const item of this.content.querySelectorAll('.tile')) item.setAttribute('aria-pressed',String(item.getAttribute('data-id')==='animal-'+this.specimen))
    const waters: Record<Species,string>={
      aster:'above the rings in the Midnight Rift',manta:'above Coral Arch',tang:'near the shallow coral',banner:'in the reef channel',shoal:'under the rippled surface',
      dolphin:'just under the surface of the reef. They come to a ping',turtle:'among the kelp in Lantern Grove',whale:'in the channel above Whalefall',jelly:'inside Moonbell Drift',lantern:'in the waters around the Orrery'
    }
    const watch=known&&this.actions.observe(this.specimen)
    const follow=this.survey.tracking===this.specimen?'Stop tracking':known?'Track again':this.specimen==='aster'?'Track call':'Track signal'
    byId('log-entry').innerHTML='<div class="entry-title"><h2>'+(known?data.name:'Unidentified contact')+'</h2>'+
      (watch?button('observe','Observe','camera'):button('follow',follow,'route'))+'</div><p>'+
      (known?data.note+(this.specimen==='aster'?' The matching hull finish is now in the pause menu.':this.specimen==='dolphin'?this.friendship():''):
        'Look '+waters[this.specimen]+'. Ping within '+SPECIES_RANGE+' m to record a sighting.')+'</p>'
  }
}
