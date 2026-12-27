import { CatmullRomCurve3, Vector3 } from 'three'
import { PING_SPEED } from './chart.ts'
import { clamp, smooth } from './math.ts'
import { validPortrait, type Contact, type Portrait, type frameSubject } from './portraits.ts'

export const studies={
  wheel:{
    name:'Silver wheel', place:'Sunlit Reef', animal:'Silver sprat', subject:'shoal',
    origin:new Vector3(0,-15,-15),
    brief:'Ping the shoal in front of Coral Arch. Keep it in the viewfinder as the fish turn together and form a ring.',
    steps:['Ping the school within 25 m','Watch the sprat gather for 4 s','Photograph the silver flash · 2★'],
    note:'The outer fish bank first. A band of silver races round the wheel as each row turns its flank toward the light.'
  },
  passage:{
    name:'The green passage', place:'Reef to Lantern Grove', animal:'Jade turtle · Tag 07', subject:'turtle',
    origin:new Vector3(0,-16,9),
    brief:'Look for the amber tag. Follow this turtle past the ridge into the kelp. If you fall behind, it circles back.',
    steps:['Frame tag 07 for 2 s within 15 m','Follow within 24 m to the grove','Photograph the feeding dive · 2★'],
    note:'Tag 07 skirted the ridge, then slowed at the kelp line. Each time she dipped her head, her front flippers swept back to hold her in place.'
  },
  veil:{
    name:'A light in the veil', place:'Moonbell Drift', animal:'Veil ray', subject:'veil',
    origin:new Vector3(-30,-40,-136),
    brief:'Look between the moonbells at night. Approach quietly and switch off the headlights. Sonar sends the ray back into hiding.',
    steps:['Visit the drift at night within 25 m','Wait in darkness for 5 s · 7–25 m','Photograph the glowing wings · 2★'],
    note:'First a pair of lights, then a whole constellation. A wave of blue passed down both wings. Between signals the ray almost vanished among the bells.'
  }
} as const
export type Study=keyof typeof studies
export const studyIds=Object.keys(studies) as Study[]
export const evidenceKey=(id:Study)=>'study-'+id
const ranks=['Observer','Reef scout','Field biologist','Reef naturalist']
type Frame=ReturnType<typeof frameSubject>
type ResearchSave={
  active:Study|null
  steps:Record<Study,number>
  travel:number
  evidence:Partial<Record<Study,Portrait>>
}
export type Cue={text:string,fill:number,action?:'night'|'lights'|'ping'|'lens'|'align'|'sonar',ready?:boolean,rise?:boolean}

// The high ridge west of Lantern Grove blocks a straight swim to the kelp.
export const migration=new CatmullRomCurve3([
  studies.passage.origin,new Vector3(11,-9,19),new Vector3(23,-7,31),
  new Vector3(33,-8,42),new Vector3(48,-10,47),new Vector3(62,-11,47)
])
const routeLength=migration.getLength()
const displaySeconds=7
const cycleSeconds=12
const quietSeconds=5

export class Research {
  active:Study|null=null
  steps={wheel:0,passage:0,veil:0}
  evidence:ResearchSave['evidence']={}
  travel=0
  contact:Contact={id:'shoal',position:new Vector3()}
  private linger:Study|null=null
  private echo=0
  private hold=0
  private cycle=0
  private disturbed=0
  private near=false
  private inRange=false
  private calm=false
  private dark=false
  private watching=false
  private focused=false
  private waited=0
  private orbit=0
  private crossing={id:'crossing',name:'Reef crossing',position:new Vector3()}
  private across=false
  private rise=false
  get encounter() {return this.active??this.linger}
  get stage() {return this.active?this.steps[this.active]:0}
  get total() {return Object.keys(this.evidence).length}
  get rank() {return ranks[this.total]}
  get origin() {return this.contact.position}
  get point() {
    if(this.across)return this.crossing
    return this.active?{id:'research',name:studies[this.active].animal,position:this.origin}:undefined
  }
  get formation() {return this.steps.wheel>=2?1:this.hold/4}
  get reveal() {return smooth(2.5,quietSeconds,this.hold)}
  get visible() {return !!this.encounter && (this.encounter!=='veil'||this.reveal>.02)}
  get sighting() {
    // Keep focus on the drift, but don't rate an empty frame as the ray fades.
    if(!this.encounter || this.encounter==='veil'&&(!this.dark||this.reveal<.9))return
    return this.contact
  }
  get flash() {
    return this.encounter && this.steps[this.encounter]>=2 ?
      smooth(0,.6,this.cycle)*(1-smooth(displaySeconds-.55,displaySeconds,this.cycle)):0
  }
  get circling() {return this.waited}
  get bearing() {return this.orbit}
  get ready() {
    return this.stage===2 && this.inRange && this.calm && this.focused && this.flash>.4 &&
      (this.active!=='veil'||this.hold>=quietSeconds)
  }

  start(id:Study) {
    this.stop()
    this.active=id
    if(this.steps[id]===3) {
      this.steps[id]=0
      if(id==='passage')this.travel=0
    }
    const {subject,origin}=studies[id]
    this.contact={id:subject,position:origin.clone()}
    if(id==='passage')migration.getPointAt(this.travel,this.origin)
  }
  stop() {
    this.active=this.linger=null
    this.across=this.rise=false
    this.echo=this.hold=this.cycle=this.disturbed=this.waited=this.orbit=0
    this.near=this.inRange=this.calm=this.dark=this.watching=this.focused=false
  }

  ping(p:Vector3) {
    const d=p.distanceTo(this.origin)
    if(this.active==='wheel'&&this.stage===0&&d<=25)this.echo=Math.max(.01,d/PING_SPEED)
    if(this.encounter==='veil'&&d<=50)this.startle()
  }
  private startle() {
    this.disturbed=2.5
    this.cycle=0
    this.dark=false
    this.focused=false
  }
  lightChanged(night:boolean,lights:boolean) {
    if(this.encounter==='veil' && this.hold>2.5 && (!night||lights))this.startle()
  }

  step(dt:number,p:Vector3,speed:number,night:boolean,lights:boolean,frame:Frame) {
    const id=this.encounter
    if(!id||dt<=0)return
    const d=p.distanceTo(this.origin)
    if(!this.active && d>45) {this.stop();return}
    const stage=this.steps[id]
    // A direct descent from the far side of the reef points into the ridge.
    // Finish the shallow crossing before switching back to the animal's depth.
    const gap=Math.hypot(p.x-this.origin.x,p.z-this.origin.z)
    this.across=!!this.active && gap>(this.across?18:35)
    this.rise=this.across&&p.y< -2.6
    if(this.across)this.crossing.position.copy(this.origin).setY(-2)
    this.near=d<=(id==='passage'&&stage===1?24:id==='passage'?15:25)
    this.inRange=this.near && d>=(id==='passage'?3:7)
    this.calm=speed<=1.5
    this.watching=frame?.subject===this.contact
    this.focused=this.watching && (frame?.score??0)>=2
    const observing=this.inRange && this.calm && this.focused
    if(id==='wheel') {
      if(stage===0 && this.echo>0) {
        this.echo=Math.max(0,this.echo-dt)
        if(!this.echo)this.steps.wheel=1
      } else if(stage===1) {
        this.hold=clamp(this.hold+dt*(observing?1:-.65),0,4)
        if(this.hold===4)this.steps.wheel=2
      }
    } else if(id==='passage') {
      if(stage===0) {
        this.hold=observing?this.hold+dt:0
        if(this.hold>=2)this.steps.passage=1
      } else if(stage===1) {
        if(this.near)this.travel=clamp(this.travel+dt*2.85/routeLength)
        this.waited=clamp(this.waited+dt*(this.near?-1:1))
        this.orbit+=dt*.84
        migration.getPointAt(this.travel,this.origin)
        this.origin.x+=this.waited*1.35*Math.sin(this.orbit)
        this.origin.z+=this.waited*1.35*Math.cos(this.orbit)
        if(this.travel===1)this.steps.passage=2
      } else this.origin.y=migration.points.at(-1)!.y-this.flash*(1.55+.18*Math.sin(this.cycle*4))
    } else {
      this.disturbed=Math.max(0,this.disturbed-dt)
      if(!stage && night && this.near)this.steps.veil=1
      if(this.hold>2.5 && this.dark && (!night||lights||d<7||speed>4))this.startle()
      this.dark=night&&!lights&&this.inRange&&this.calm&&!this.disturbed
      this.hold=this.dark?Math.min(quietSeconds,this.hold+dt):Math.max(0,this.hold-5*dt)
      if(this.hold<quietSeconds) {this.cycle=0;return}
      if(stage===1)this.steps.veil=2
    }
    if(this.steps[id]>=2)this.cycle=(this.cycle+dt)%cycleSeconds
  }

  cue(lens:boolean,night:boolean,lights:boolean):Cue {
    const id=this.active!, stage=this.stage
    if(lens&&(!this.near||this.across))return {text:'Exit camera to navigate',fill:0,action:'lens'}
    if(this.rise)return {text:'Rise to 2 m to clear the reef',fill:0,rise:true}
    if(this.across)return {text:'Face crossing · Stay shallow',fill:0,action:'align'}
    if(!this.near)return {text:id==='passage'&&stage===1?'Catch up with tag 07 · 24 m':studies[id].place+' · '+(-this.origin.y).toFixed(0)+' m deep',fill:id==='passage'?this.travel:0,action:'align'}
    if(id==='wheel'&&!stage)return this.echo?{text:'Echo returning',fill:0}:{text:'Ping the silver sprat',fill:0,action:'ping'}
    if(id==='passage'&&stage===1)return lens?{text:'Exit camera to follow',fill:this.travel,action:'lens'}:
      {text:'Follow tag 07 · '+Math.floor(100*this.travel)+'%',fill:this.travel,action:'align'}
    if(!this.inRange)return {text:'Back away · Give them room',fill:0}
    if(id==='veil') {
      if(!night)return {text:'Switch to night',fill:0,action:'night'}
      if(lights)return {text:'Turn off headlights',fill:0,action:'lights'}
      if(this.disturbed)return {text:'Startled · Stay quiet',fill:0}
      if(this.calm&&this.hold<quietSeconds)return {text:'Keep still · No sonar',fill:this.hold/quietSeconds}
    }
    if(!this.calm)return {text:'Release thrust · Hold steady',fill:0}
    if(!lens)return {text:'Open the wildlife camera',fill:0,action:'lens'}
    if(!this.watching)return {text:'Frame '+studies[id].animal,fill:0,action:'align'}
    if(!this.focused)return {text:'Improve framing · 2★ needed',fill:0}
    if(stage<2)return id==='wheel'?{text:'Watch the school turn',fill:this.formation}:{text:'Reading tag 07',fill:this.hold/2}
    if(this.ready) {
      const what=id==='wheel'?'silver flash':id==='veil'?'wing lights':'feeding dive'
      return {text:'Capture '+what+' · '+Math.ceil(displaySeconds-this.cycle)+' s',fill:1-this.cycle/displaySeconds,action:'sonar',ready:true}
    }
    return {text:'Watch for the next display',fill:clamp((this.cycle-displaySeconds)/(cycleSeconds-displaySeconds))}
  }

  record(shot:Portrait) {
    const id=this.active
    if(!id||!this.ready||this.contact.id!==shot.id||!validPortrait(shot,false)||shot.stars<2)return false
    this.evidence[id]=shot
    this.steps[id]=3
    this.across=this.rise=false
    this.linger=id
    this.active=null
    return true
  }
  save():ResearchSave {
    return {active:this.active,steps:{...this.steps},travel:this.travel,evidence:{...this.evidence}}
  }
  restore(data?:ResearchSave) {
    this.stop()
    this.evidence={}
    for(const id of studyIds) {
      const shot=data?.evidence?.[id]
      if(shot && shot.id===studies[id].subject && validPortrait(shot,false) && shot.stars>=2)this.evidence[id]=shot
      const step=data?.steps?.[id]
      this.steps[id]=step===1||step===2?step:step===3&&this.evidence[id]?3:0
    }
    this.travel=this.steps.passage>=2?1:this.steps.passage===1&&Number.isFinite(data?.travel)?clamp(data!.travel):0
    if(data?.active&&studyIds.includes(data.active)&&this.steps[data.active]<3)this.start(data.active)
  }
}
