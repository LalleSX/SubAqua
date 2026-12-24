import { bearing, chartUV, sites, species, type Species, SITE_RANGE, SPECIES_RANGE } from '../world/chart.ts'
import type { Pilot } from '../world/navigation.ts'
import { finishes, type Kestrel } from '../render/kestrel.ts'
import type { Quality } from '../render/ocean.ts'
import type { Photographs } from '../photos.ts'
import type { Survey } from '../survey.ts'
import { PHRASE_TIME } from '../audio.ts'
import { heading } from '../world/math.ts'
import { byId } from './instruments.ts'
import { desktop } from '../desktop.ts'
import { paintChart } from './bathymetry.ts'
import { illustration } from './illustrations.ts'
import './panels.css'

type Page = 'pause'|'map'|'log'|'help'|'confirm'|'picture'
type PanelActions = {
  onPause: (paused:boolean)=>void
  onChange: ()=>void
  reset:(erase:boolean)=>void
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
  ['W S','Forward / reverse'],['A D','Turn left / right'],['Q E','Dive / rise'],['Shift','Boost'],['Drag','Steer and pitch'],['I K','Pitch up / down'],['R','Level out'],['Scroll','Zoom'],
  ['Right drag','Orbit camera'],['G','Face waypoint'],['F','Sonar and scan'],['L','Headlights'],['C','Change view'],['M','Dive chart'],['J','Field log'],['V','Sound'],['N','Day / night'],['H','Hide instruments'],['P','Save a photo'],['Esc','Pause / resume']
]
const controllerLegend=[
  ['Left stick','Thrust and steer'],['Right stick','Steer and pitch'],['LT RT','Dive / rise'],['RB','Boost'],
  ['LB','Face waypoint'],['A','Sonar and scan'],['B','Level out'],['X','Headlights'],['Y','Change view'],
  ['←','Dive chart'],['→','Field log'],['↑','Hide instruments'],['↓','Day / night'],['Menu','Pause / resume'],
  ['Select','Controls'],['D-pad','Navigate menus']
]

export class Panels {
  private dialog=byId<HTMLDialogElement>('panel')
  private content=byId('content')
  private page:Page='pause'
  private chosen=0
  private specimen:Species='manta'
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
      if(id.startsWith('site-')) {
        this.chosen=Number(id.slice(5))
        this.chartDetail()
        return
      }
      if(id.startsWith('animal-')) {
        this.specimen=id.slice(7) as Species
        this.logDetail()
        return
      }
      if(id.startsWith('paint-')) {
        this.sub.setPaint(id.slice(6),this.survey.animals.has('aster'))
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
        case 'pause':case 'log':case 'help':case 'map':case 'confirm': this.open(id);return
        case 'home':case 'reset':actions.reset(id==='reset');this.dialog.close();return
        case 'track': {
          const site=sites[this.chosen]
          this.sub.watch()
          this.survey.tracking=null
          this.survey.target=site.id
          actions.onChange()
          this.dialog.close()
          return
        }
        case 'picture':this.open('picture');return
        case 'chart':{
          this.page='map'
          this.render()
          this.content.querySelector<HTMLButtonElement>('[data-id=picture]')?.focus()
          return
        }
        case 'retake':
          if(this.nearChosen()) actions.retake(sites[this.chosen].id)
          this.open('picture')
          return
        case 'download':{
          const site=sites[this.chosen], url=actions.photographs.get(site.id)
          if(url){
            const link=document.createElement('a')
            link.href=url
            link.download='SubAqua-'+site.id+'.jpg'
            link.click()
          }
          return
        }
        case 'follow':
          this.sub.watch()
          this.survey.tracking=this.specimen
          actions.onChange()
          this.dialog.close()
          return
        case 'observe':
          if(actions.observe(this.specimen,true))this.dialog.close()
          return
        case 'clear': this.sub.watch();this.survey.tracking=null;this.survey.target=null;actions.onChange();this.dialog.close();return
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

  open(page: Page) {
    this.stopSong()
    this.page=page
    if(page==='help')this.gamepadHelp=document.documentElement.classList.contains('controller')
    if(page==='map') this.chosen=Math.max(0,sites.findIndex(s=>s.id===this.survey.target))
    if(page==='log') {
      byId('new').hidden=true
      this.specimen=this.survey.subject??Array.from(this.survey.animals).at(-1)??'manta'
    }
    this.render()
    if(!this.dialog.open) {
      this.actions.onPause(true)
      this.dialog.showModal()
    } else byId('panel-title').focus()
    this.dialog.scrollTop=0
  }

  private header(title:string,overline:string) {
    return '<div class="overline">'+icon('mark')+overline+'</div><h1 tabindex="-1" id="panel-title">'+title+'</h1>'
  }

  private render() {
    this.dialog.dataset.page=this.page
    const a=this.actions, survey=this.survey
    switch(this.page) {
      case 'pause':
        this.content.innerHTML=this.header('Dive paused','SubAqua')+
          '<p>Explore the reef and use sonar within '+SITE_RANGE+' m of each site. Your field log follows you between dives.</p>'+
          '<div class="panel-row">'+button('resume','Resume dive','play','primary')+button('help','Controls','keyboard')+'</div>'+
          '<div class="panel-row">'+button('map','Dive chart','map')+button('log','Field log','log')+'</div>'+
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
          '<p>This clears surveyed sites, chart photographs, wildlife entries, unlocks and dive statistics on this device.</p>'+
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
      case 'map':
        this.content.innerHTML=this.header('Dive chart',survey.found.size+' of '+sites.length+' sites surveyed')+
          '<div class="map-body"><div class="chart"><canvas id="chart" role="img" aria-label="Depth contours, your location, and the route to the selected site"></canvas>'+
          sites.map((s,i)=>{
            const [x,y]=chartUV(s.position.x,s.position.z)
            return '<button class="pin '+(survey.found.has(s.id)?'known':'')+'" aria-label="'+s.name+'" style="left:'+100*x+'%;top:'+100*y+'%" data-id="site-'+i+'">'+(survey.found.has(s.id)?icon('check'):two(i+1))+'</button>'
          }).join('')+'</div><div class="site-detail"><div id="chart-detail"></div><div class="panel-row">'+button('track','Set course','route','primary')+'</div></div></div>'+
          '<div class="minor-row">'+button('log','Field log','log')+(survey.target||survey.tracking?button('clear','Clear waypoint'):'')+'</div>'
        this.chartDetail()
        break
      case 'picture':{
        const site=sites[this.chosen]
        this.content.innerHTML=this.header(site.name,'Chart photograph')+
          '<div id="print"></div><p>'+site.note+'</p>'+
          '<div class="panel-row">'+button('chart','Back to chart','map')+
          button('download','Save image','download','primary')+'</div>'+
          (this.nearChosen()?'<div class="minor-row">'+button('retake','Replace with current view','camera')+'</div>':'')+
          (a.photographs.limited?'<p class="small">Photo storage is full or unavailable. New images last until this page is closed.</p>':'')
        this.placePhoto(byId('print'))
        break
      }
      case 'log':
        this.content.innerHTML=this.header('Field log',survey.animals.size+' of '+(Object.keys(species).length-(survey.complete?0:1))+' species recorded')+
          '<div class="collection">'+Object.entries(species).filter(([id])=>id!=='aster'||survey.complete).map(([id,item])=>{
            const known=survey.animals.has(id as Species)
            return '<button class="tile '+(known?'recorded':'')+'" data-id="animal-'+id+'">'+illustration(id as Species)+'<span>'+(known?item.name:'Unknown '+two(indexOf(id as Species)+1))+'</span></button>'
          }).join('')+'</div><div id="log-entry"></div>'+
          this.song()+
          '<div class="stats"><span>'+survey.found.size+' / '+sites.length+' sites</span><span>'+Math.round(this.pilot.travel)+' m traveled</span><span>'+this.pilot.deepest.toFixed(1)+' m deepest</span></div>'+
          '<div class="panel-row">'+button('map','Site notes','map')+button('resume','Resume dive','play','primary')+'</div>'
        this.logDetail()
        break
    }
  }

  private paintOptions() {
    const color=(hex:number)=>'#'+hex.toString(16).padStart(6,'0')
    return '<div class="paints" role="group" aria-label="Hull finish"><span>Hull<span>'+this.sub.finish.name+'</span></span>'+
      finishes.map(f=>{
        const locked=f.id==='aster'&&!this.survey.animals.has('aster')
        const selected=f===this.sub.finish
        const title=locked?'Follow the final call to unlock this finish':f.name
        return '<button data-id="paint-'+f.id+'" aria-label="'+title+'" title="'+title+'"'+
          ' aria-pressed="'+selected+'"'+(locked?' disabled':'')+' style="--hull:'+color(f.body)+';--pod:'+color(f.pods)+'">'+
          (locked?icon('lock'):selected?icon('check'):'')+'</button>'
      }).join('')+'</div>'
  }

  private song() {
    const {found,complete}=this.survey, on=this.actions.sound()
    const bars=sites.map(site=>'<span class="'+(found.has(site.id)?'heard':'')+'">'+
      site.phrase.map(note=>'<i style="height:'+(6+note*.85)+'px"></i>').join('')+'</span>').join('')
    const label=!found.size?'Scan a site to hear its echo':!on?'Sound off':complete?'Play the song':'Play echoes'
    return '<div id="song"><button data-id="song"'+(!found.size||!on?' disabled':'')+'>'+
      icon('play')+'<span id="song-label">'+label+'</span>'+
      '<span class="melody" aria-hidden="true">'+bars+'</span>'+
      '<span class="tally">'+found.size+' / '+sites.length+'</span></button></div>'
  }

  private nearChosen() {
    const site=sites[this.chosen]
    return this.survey.found.has(site.id)&&site.position.distanceTo(this.pilot.position)<=SITE_RANGE
  }
  private placePhoto(frame:HTMLElement) {
    const site=sites[this.chosen]
    const src=this.actions.photographs.get(site.id)
    if(!src)return
    const image=new Image()
    image.alt='Your view of '+site.name
    image.src=src
    frame.prepend(image)
  }
  private chartDetail() {
    const site=sites[this.chosen], p=site.position
    const dist=this.pilot.position.distanceTo(p)
    const known=this.survey.found.has(site.id)
    const signal=this.survey.complete && !this.survey.animals.has('aster') && site.id==='orrery'
    this.content.querySelector('[data-id=track]')!.innerHTML=icon('route')+(signal?'Track the call':'Set course')
    const picture=known&&this.actions.photographs.get(site.id)
    const angle=heading(bearing(this.pilot.position,p))
    paintChart(byId<HTMLCanvasElement>('chart'),this.pilot,p)
    for(const pin of this.content.querySelectorAll('button.pin')) {
      pin.setAttribute('aria-pressed',String(pin.getAttribute('data-id')==='site-'+this.chosen))
    }
    byId('chart-detail').innerHTML='<div class="overline">'+two(this.chosen+1)+' &nbsp; '+site.region+'</div>'+
      '<h2>'+site.name+'</h2>'+
      (picture?'<button data-id="picture" id="proof" aria-label="View chart photograph">'+icon('expand')+'</button>':
        this.nearChosen()?button('retake','Log current view','camera'):'')+
      '<div class="coords">'+Math.round(dist)+' m away · '+angle+'° · '+(-p.y).toFixed(0)+' m deep</div>'+
      (known?'<em>'+icon('check')+' Surveyed</em>':'')+'<p>'+(signal?'A ninth voice is circling above the rings. Follow the moving marker and ping within '+SPECIES_RANGE+' m to identify it.':known?site.note:site.hint)+'</p>'
    if(picture)this.placePhoto(byId('proof'))
  }
  private logDetail() {
    const known=this.survey.animals.has(this.specimen), data=species[this.specimen]
    for(const item of this.content.querySelectorAll('.tile')) item.setAttribute('aria-pressed',String(item.getAttribute('data-id')==='animal-'+this.specimen))
    const waters: Record<Species,string>={
      aster:'above the rings in the Midnight Rift',manta:'above Coral Arch',tang:'near the shallow coral',banner:'in the reef channel',shoal:'under the rippled surface',
      turtle:'among the kelp in Lantern Grove',whale:'in the channel above Whalefall',jelly:'inside Moonbell Drift',lantern:'in the waters around the Orrery'
    }
    const watch=known&&this.actions.observe(this.specimen)
    byId('log-entry').innerHTML='<div class="entry-title"><h2>'+(known?data.name:'Unidentified contact')+'</h2>'+
      (known?watch?button('observe','Observe','camera'):'':button('follow',this.specimen==='aster'?'Track call':'Track signal','route'))+'</div><p>'+
      (known?data.note+(this.specimen==='aster'?' The matching hull finish is now in the pause menu.':''):
        'Look '+waters[this.specimen]+'. Ping within '+SPECIES_RANGE+' m to record a sighting.')+'</p>'
  }
}
