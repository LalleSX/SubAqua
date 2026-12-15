import { bearing, chartUV, sites, species, type Species, SITE_RANGE, SPECIES_RANGE } from '../world/chart.ts'
import type { Pilot } from '../world/navigation.ts'
import type { Kestrel } from '../render/kestrel.ts'
import type { Quality } from '../render/ocean.ts'
import type { Survey } from '../survey.ts'
import { heading } from '../world/math.ts'
import { byId } from './instruments.ts'
import { paintChart } from './bathymetry.ts'
import { illustration } from './illustrations.ts'
import './panels.css'

type Page = 'pause'|'map'|'log'|'help'|'confirm'
type PanelActions = {
  onPause: (paused:boolean)=>void
  onChange: ()=>void
  reset:(erase:boolean)=>void
  quality:(mode?:Quality)=>Quality
  sound:(change?:boolean)=>boolean
  view:()=>void
  lamps:()=>void
  photo:()=>void
  limited:boolean
}
const icon=(name:string)=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
const button=(id:string,title:string,symbol?:string,style='')=>'<button class="'+style+'" data-id="'+id+'">'+(symbol?icon(symbol):'')+title+'</button>'
const two=(n:number)=>String(n).padStart(2,'0')
const indexOf=(speciesKey:Species)=>Object.keys(species).indexOf(speciesKey)
const legend = [
  ['W S','Forward / reverse'],['A D','Turn left / right'],['Q E','Dive / rise'],['Shift','Boost'],['Drag','Steer and pitch'],['I K','Pitch up / down'],['R','Level out'],['Scroll','Zoom'],
  ['Right drag','Orbit camera'],['F','Sonar and scan'],['L','Headlights'],['C','Change view'],['M','Dive chart'],['J','Field log'],['V','Sound'],['H','Hide instruments'],['P','Save a photo'],['Esc','Pause / resume']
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

  constructor(pilot:Pilot,survey:Survey,sub:Kestrel,actions:PanelActions) {
    this.pilot=pilot; this.survey=survey; this.sub=sub; this.actions=actions
    this.dialog.addEventListener('close',()=>actions.onPause(false))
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
      switch(id) {
        case 'resume':this.dialog.close();return
        case 'pause':case 'log':case 'help':case 'map':case 'confirm': this.open(id);return
        case 'home':case 'reset':actions.reset(id==='reset');this.dialog.close();return
        case 'track': {
          const site=sites[this.chosen]
          this.survey.target=site.id
          actions.onChange()
          this.dialog.close()
          return
        }
        case 'clear': this.survey.target=null;actions.onChange();this.dialog.close();return
        case 'lights':actions.lamps();break
        case 'sound':actions.sound(true);break
        case 'camera':actions.view();this.dialog.close();return
        case 'photo':actions.photo();this.dialog.close();return
        case 'fullscreen':
          if(document.fullscreenElement) void document.exitFullscreen().catch(()=>{})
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
  get active() { return this.dialog.open }

  toggle(page:Page) {
    if(this.dialog.open&&this.page===page) this.dialog.close()
    else this.open(page)
  }

  open(page: Page) {
    this.page=page
    if(page==='map') this.chosen=Math.max(0,sites.findIndex(s=>s.id===this.survey.target))
    if(page==='log') {
      byId('new').hidden=true
      this.specimen=Array.from(this.survey.animals).at(-1)??'manta'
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
          '<label>Graphics<select aria-label="Graphics quality">'+['high','balanced','low'].map(m=>'<option value="'+m+'"'+(m===a.quality()?' selected':'')+'>'+m[0].toUpperCase()+m.slice(1)+'</option>').join('')+'</select></label>'+
          '<div>'+button('sound',a.sound()?'Sound on':'Sound off',a.sound()?'sound':'mute')+button('lights',this.sub.lights?'Lights on':'Lights off','light')+'</div></div>'+
          '<div class="panel-row">'+button('camera',this.sub.firstPerson?'Chase view':'Pilot view','helm')+button('photo','Save photo','camera')+
          (document.fullscreenEnabled?button('fullscreen','<span class="sr">Fullscreen</span>','expand','compact'):'')+'</div>'+
          '<div class="minor-row">'+button('home','Return to reef')+button('confirm','Reset expedition')+'</div>'+
          (a.limited?'<p class="small">Storage is unavailable. Progress lasts until you close this page.</p>':'')
        break
      case 'confirm':
        this.content.innerHTML=this.header('Reset expedition?','Start over')+
          '<p>This clears your survey sites, wildlife entries and dive statistics on this device.</p>'+
          '<div class="panel-row">'+button('pause','Keep my log',undefined,'primary')+button('reset','Reset expedition',undefined,'danger')+'</div>'
        break
      case 'help':
        this.content.innerHTML=this.header('Pilot controls','Kestrel 07')+
          '<p>Follow the gold marker and ping within '+SITE_RANGE+' m of a site to survey it. Every ping also records wildlife within '+SPECIES_RANGE+' m. Use the chart to change course.</p>'+
          '<div class="help-grid">'+legend.map(([key,title])=>'<div><span>'+key.split(/ (?=[A-Z]$)/).map(k=>'<kbd>'+k+'</kbd>').join('')+'</span>'+title+'</div>').join('')+'</div>'+
          '<p class="small">On touchscreens, steer with the stick, drag the water to aim, and use the arrows for depth. Tap the sonar button to ping.</p>'+
          '<div class="panel-row">'+button('resume','Resume dive','play','primary')+button('pause','Settings')+'</div>'
        break
      case 'map':
        this.content.innerHTML=this.header('Dive chart',survey.found.size+' of '+sites.length+' sites surveyed')+
          '<div class="map-body"><div class="chart"><canvas id="chart" role="img" aria-label="Depth contours, your location, and the route to the selected site"></canvas>'+
          sites.map((s,i)=>{
            const [x,y]=chartUV(s.position.x,s.position.z)
            return '<button class="pin '+(survey.found.has(s.id)?'known':'')+'" aria-label="'+s.name+'" style="left:'+100*x+'%;top:'+100*y+'%" data-id="site-'+i+'">'+(survey.found.has(s.id)?icon('check'):two(i+1))+'</button>'
          }).join('')+'</div><div class="site-detail"><div id="chart-detail"></div><div class="panel-row">'+button('track','Set course','route','primary')+'</div></div></div>'+
          '<div class="minor-row">'+button('log','Field log','log')+(survey.target ? button('clear','Clear waypoint'):'')+'</div>'
        this.chartDetail()
        break
      case 'log':
        this.content.innerHTML=this.header('Field log',survey.animals.size+' of '+Object.keys(species).length+' species recorded')+
          '<div class="collection">'+Object.entries(species).map(([id,item])=>{
            const known=survey.animals.has(id as Species)
            return '<button class="tile '+(known?'recorded':'')+'" data-id="animal-'+id+'">'+illustration(id as Species)+'<span>'+(known?item.name:'Unknown '+two(indexOf(id as Species)+1))+'</span></button>'
          }).join('')+'</div><div id="log-entry"></div>'+
          '<div class="stats"><span>'+survey.found.size+' / '+sites.length+' sites</span><span>'+Math.round(this.pilot.travel)+' m traveled</span><span>'+this.pilot.deepest.toFixed(1)+' m deepest</span></div>'+
          '<div class="panel-row">'+button('map','Site notes','map')+button('resume','Resume dive','play','primary')+'</div>'
        this.logDetail()
        break
    }
  }

  private chartDetail() {
    const site=sites[this.chosen], p=site.position
    const dist=this.pilot.position.distanceTo(p)
    const known=this.survey.found.has(site.id)
    const angle=heading(bearing(this.pilot.position,p))
    paintChart(byId<HTMLCanvasElement>('chart'),this.pilot,p)
    for(const pin of this.content.querySelectorAll('button.pin')) {
      pin.setAttribute('aria-pressed',String(pin.getAttribute('data-id')==='site-'+this.chosen))
    }
    byId('chart-detail').innerHTML='<div class="overline">'+two(this.chosen+1)+' &nbsp; '+site.region+'</div>'+
      '<h2>'+site.name+'</h2><div class="coords">'+Math.round(dist)+' m away · '+angle+'° · '+(-p.y).toFixed(0)+' m deep</div>'+
      (known?'<em>'+icon('check')+' Surveyed</em>':'')+'<p>'+(known?site.note:site.hint)+'</p>'
  }
  private logDetail() {
    const known=this.survey.animals.has(this.specimen), data=species[this.specimen]
    for(const item of this.content.querySelectorAll('.tile')) item.setAttribute('aria-pressed',String(item.getAttribute('data-id')==='animal-'+this.specimen))
    const waters: Record<Species,string>={
      manta:'above Coral Arch',tang:'near the shallow coral',banner:'in the reef channel',shoal:'under the rippled surface',
      turtle:'among the kelp in Lantern Grove',whale:'in the channel above Whalefall',jelly:'inside Moonbell Drift',lantern:'in the waters around the Orrery'
    }
    byId('log-entry').innerHTML='<h2>'+(known?data.name:'Unidentified contact')+'</h2><p>'+
      (known?data.note:'Look '+waters[this.specimen]+'. Ping within '+SPECIES_RANGE+' m to record a sighting.')+'</p>'
  }
}
