import { CanvasTexture, Group, Mesh, PlaneGeometry, Vector3 } from 'three'
import { Cockpit } from './cockpit.ts'
import { type Finish, Model } from './model.ts'
import { rgb, type Ocean } from './ocean.ts'
import { TAU, DEG, clamp, damp, ease, mix, smooth, wrapAngle } from '../world/math.ts'
import { bearing, OBSERVE_RANGE, seabed } from '../world/chart.ts'
import type { Bathymetry, Pilot } from '../world/navigation.ts'
import type { Survey } from '../survey.ts'
import { COMET_GOAL } from '../world/slipstreams.ts'
import type { KeepsakeId } from '../world/keepsakes.ts'

export const finishes=[
  {id:'sunbeam',name:'Sunbeam',body:0xffac07,pods:0xffc117,trim:0xe57902},
  {id:'coral',name:'Coral',body:0xfb4133,pods:0xff7652,trim:0xb12a22},
  {id:'lagoon',name:'Lagoon',body:0x12d4b8,pods:0x53efdd,trim:0x078178},
  {id:'glacier',name:'Glacier',body:0xe0f3ff,pods:0xbcd8ed,trim:0x2d679a},
  {id:'aster',name:'Aster',body:0x1b3c9f,pods:0x128cc2,trim:0xffb93c},
  {id:'liner',name:'Liner',body:0x091427,pods:0xf7a644,trim:0xffbe47},
  {id:'prism',name:'Prism',body:0x6233aa,pods:0x32ffe1,trim:0xfc86db},
  {id:'neap',name:'Neap',body:0x062b86,pods:0x0adebc,trim:0xff7049},
  {id:'comet',name:'Comet',body:0x11143f,pods:0xc4f1ff,trim:0x2fd3f5},
  {id:'marigold',name:'Marigold',body:0xf47b0c,pods:0x1f7a4a,trim:0xfff0c9}
]
// Hull patterns compiled into the body's shader.
const patterns={LINER:'liner',PRISM:'prism',NEAP:'neap',COMET:'comet',MARIGOLD:'marigold'}

export function finishGoal(id:string,survey?:Survey) {
  if(id==='aster'&&!survey?.animals.has('aster'))return 'Follow the final call to unlock this finish'
  if(id==='liner'&&!survey?.wreckComplete)return 'Map all five Titanic rooms to unlock Liner'
  if(id==='prism'&&!survey?.prism)return 'Take three different three-star portraits to unlock Prism'
  if(id==='neap'&&!survey?.tide.complete)return 'Log each feeding ground on all four tides to unlock Neap'
  if(id==='comet'&&!survey?.streams.comet)return 'Earn '+COMET_GOAL+' stars in the slipstreams to unlock Comet'
  if(id==='marigold'&&!survey?.keepsakes.complete)return 'Bring home everything the crew lost to unlock Marigold'
}

// Model space keeps the gilt stripe level with the hull as the sub banks
// and the Aster flecks fixed to the enamel as light travels to the stern.
const livery=`
  #ifdef LINER
    float y=localPos.y;
    float edge=max(.004,.5*fwidth(y));
    paint=mix(vec3(.81,.062,.032),paint,smoothstep(-.24-edge,-.24+edge,y));
    paint=mix(paint,vec3(1.,.93,.78),smoothstep(.48-edge,.48+edge,y));
    float stripe=1.-smoothstep(.03-edge,.03+edge,abs(y-.38));
    paint=mix(paint,vec3(1.,.69,.2),stripe);
    glow+=.35*stripe;
  #elif defined(PRISM)
    float wave=localPos.y-.24*sin(localPos.z*2.+time*.8);
    vec3 spectrum=.55+.45*cos(2.2*wave+.8*localPos.z+vec3(0.,2.,4.)+time*.64);
    float band=1.-smoothstep(.032,.068,abs(abs(wave)-.23));
    paint=mix(paint,spectrum,.25+.54*fresnel+.21*band);
    glow+=band*1.6+.24*fresnel;
  #elif defined(NEAP)
    vec3 q=localPos;
    float level=q.y-.32*sin(2.9*q.z+1.8*q.x)-.10*cos(4.9*q.x-2.1*q.z);
    paint=mix(paint,vec3(.02,.81,.74),smoothstep(.0,1.42,level));
    // Draw every fourth contour as a brighter index line, like a depth chart.
    float depth=level*4.6-.81;
    float indexLine=1.-smoothstep(.1,.45,abs(fract(depth*.25+.5)-.5)*4.);
    float edge=max(.01,.6*fwidth(depth));
    float width=.054+.049*indexLine;
    float line=1.-smoothstep(width-edge,width+edge,abs(fract(depth+.5)-.5));
    line*=1.-smoothstep(.24,.62,edge);
    paint=mix(paint,vec3(.48,1.,.92),line*(.56+.44*indexLine));
    glow+=line*(.51+.91*indexLine);
  #elif defined(COMET)
    // White heat at the bow breaks into tails of different lengths.
    vec3 q=localPos;
    float around=atan(q.y,q.x)*3.5014;
    float seed=fract(sin(floor(around)*41.3)*917.);
    float strand=1.-smoothstep(.16,.62,abs(fract(around)-.5)*2.);
    float tail=clamp(exp(-(q.z+.62)*(.42+1.3*seed)),0.,1.);
    float spark=pow(fract(seed-q.z*.34+time*(.5+.45*seed)),14.)*strand;
    float heat=smoothstep(-.42,-1.02,q.z);
    paint=mix(paint,mix(vec3(.05,.52,1.),vec3(.62,1.,1.),tail*tail),strand*tail);
    paint=mix(paint,vec3(.86,1.,1.),max(heat,spark));
    glow+=1.5*strand*tail+.5*heat+1.6*spark+.24*fresnel;
  #elif defined(MARIGOLD)
    // Rows of petals open from the bow, each one tucked under the row ahead.
    vec3 q=localPos;
    float around=atan(q.x,q.y+.08)*2.2282;
    float along=(q.z+2.3)*2.35;
    float row=floor(along)-1., u=0., tip=0.;
    for(int i=0;i<2;i++) {
      u=fract(around+.5*mod(row,2.))*2.-1.;
      tip=row+1.+.78*sqrt(max(0.,1.-u*u))-along;
      if(tip>0.)break;
      row+=1.;
    }
    float vein=.5+.5*cos(u*19.);
    float shade=smoothstep(0.,1.15,tip);
    paint=mix(vec3(1.,.70,.10),vec3(.93,.31,.02),shade);
    paint=mix(paint,vec3(.50,.09,.02),smoothstep(.72,1.5,tip)*.8);
    paint*=.93+.1*vein*(1.-shade);
    float edge=max(.02,.7*fwidth(along));
    float rim=1.-smoothstep(.05,.05+edge*1.6,tip);
    paint=mix(paint,vec3(1.,.93,.55),rim*(1.-smoothstep(.3,.8,edge)));
    glow+=.16*rim+.1*fresnel;
  #else
  if(emission>0.) {
    vec3 q=localPos;
    float flow=.5+.5*cos(time*2.35-q.z*4.8);
    float stars=noise(vec2(q.z,q.y)*7.+abs(q.x)*3.2);
    float pinstripe=.35+.16*sin(4.3*q.z+q.x*q.x);
    float curve=1.-smoothstep(.01,.04,abs(q.y-pinstripe));
    float gold=max(curve,smoothstep(.72,.83,stars)*(.66+.34*flow));
    paint=mix(paint,vec3(.11,.85,1.),.39*stars+.2*fresnel);
    paint=mix(paint,vec3(1.,.72,.23),gold);
    glow+=.14*flow+.39*fresnel+1.4*gold;
  }
  #endif
`

function stencil(ocean: Ocean, text: string) {
  const img = document.createElement('canvas')
  img.width=512
  img.height=192
  const ctx=img.getContext('2d')!
  ctx.fillStyle = '#172734'
  ctx.font = 'italic 900 166px sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(text,256,106,492)
  return ocean.material('label',{decal:new CanvasTexture(img),gloss:.12,double:true})
}

function buildSub(ocean: Ocean) {
  const model = new Model()
  const enamel=ocean.material('machine',{gloss:.39})
  const painted=ocean.material('machine',{gloss:.13})
  const metal=ocean.material('machine',{gloss:.6})
  const glass=ocean.material('glass',{gloss:.9})
  const led=ocean.material('emitter',{emission:2.08})
  const lamps=ocean.material('emitter',{emission:2.8})
  const cool=ocean.material('emitter',{emission:1.55})
  const body=ocean.material('machine',{gloss:.39,pattern:livery})
  const pods=ocean.material('machine',{gloss:.39,pattern:livery})
  const trim=ocean.material('machine',{gloss:.13})
  const gold: Finish=[body,0xffffff], lemon: Finish=[pods,0xffffff], amber: Finish=[trim,0xffffff]
  const white: Finish=[enamel,0xfff0cc], steel: Finish=[metal,0x597789], silver: Finish=[metal,0xadc2c0]
  const black: Finish=[painted,0x0b1522], slate: Finish=[painted,0x1e3040], rubber: Finish=[painted,0x060e15]
  const glassBlue: Finish=[glass,0x0d3345], neon: Finish=[cool,0x39f6ff], signal: Finish=[led,0xff3020]
  const root = new Group()
  const fans: Group[] = []
  const number=stencil(ocean,'07')

  // Pressure capsule and the stepped fairing around its forward observation dome.
  model.shell([[-1.95,.01],[-1.84,.5],[-1.48,.85],[-1.05,1],[-.65,1.08],[.1,1.12],[.78,1.08],[1.26,.98],[1.61,.71],[1.76,.49],[1.78,.01]], [0,0,0],black,.86)
  model.orb([0,.076,-.93],[1.068,.92,1.27],glassBlue,56)
  model.shell([[-.85,1.061],[-.826,1.097],[-.77,1.115],[-.64,1.117],[-.62,1.09]],[0,.055,0],slate,.867)
  model.shell([[-.76,1.112],[-.74,1.135],[-.61,1.14],[-.57,1.116]],[0,.055,0],lemon,.867)
  model.shell([[-.625,1.088],[-.57,1.129],[-.38,1.145],[.18,1.151],[.61,1.13],[1.02,1.055],[1.28,.96],[1.46,.86],[1.62,.724],[1.72,.588],[1.73,.468]],[0,.032,0],gold,.878)
  model.shell([[-.48,1.139],[-.47,1.147],[-.32,1.156],[-.305,1.148]],[0,.032,0],white,.878)
  model.shell([[.8,1.09],[.83,1.101],[.86,1.088]],[0,.032,0],amber,.879)
  model.shell([[1.19,1.0],[1.21,1.01],[1.24,.993],[1.25,.98]],[0,.032,0],slate,.879)
  model.orb([0,-.55,-.13],[1.02,.52,1.75],slate,36)
  model.orb([0,-.57,-1.34],[.82,.234,.78],gold,34)
  model.hose([[-1.04,-.25,-.53],[-1.03,-.33,-1.14],[-.7,-.42,-1.85],[0,-.44,-2.085],[.7,-.42,-1.85],[1.03,-.33,-1.14],[1.04,-.25,-.53]],.047,rubber)
  model.hose([[0,.998,-.81],[0,.93,-1.4],[0,.69,-1.89],[0,.21,-2.196],[0,-.43,-2.06]],.028,slate)

  // Stern access hatch with a thick blue inspection port and a bolted flange.
  const portY=.045
  model.cyl([0,portY,1.705],.543,.135,black,'z',56)
  model.ring([0,portY,1.762],.502,.052,slate)
  model.cyl([0,portY,1.779],.47,.05,steel,'z',56)
  model.ring([0,portY,1.804],.39,.047,black)
  model.orb([0,portY,1.795],[.369,.369,.115],glassBlue,40)
  model.ring([0,portY,1.852],.344,.013,neon)
  for(let i=0;i<12;i++){
    const a=TAU*(i+.5)/12
    model.cyl([Math.sin(a)*.45,portY+Math.cos(a)*.45,1.812],.022,.03,silver,'z',6)
  }
  for(const s of [-1,1]){
    model.block([s*.546,portY,1.72],[.113,.28,.126],slate,.034)
    model.cyl([s*.554,portY,1.796],.027,.255,steel,'y',10)
    // Engine nacelles are separate from the hull, hung from dark cross beams.
    const x=s*1.325, y=-.148
    model.block([s*1.09,-.18,.34],[.6,.41,1.94],slate,.13)
    model.shell([[-1.08,.015],[-1.044,.18],[-.93,.285],[-.66,.35],[-.5,.373],[.85,.424],[1.25,.465],[1.41,.462],[1.55,.45],[1.58,.36]], [x,y,0],lemon)
    model.shell([[-.53,.378],[-.48,.39],[-.305,.394],[-.295,.383]],[x,y,0],black)
    model.shell([[.54,.425],[.55,.431],[.74,.441],[.76,.427]],[x,y,0],white)
    model.ring([x,y,.93],.433,.022,slate)
    model.ring([x,y,1.39],.458,.031,black)
    model.cyl([x,y,1.56],.465,.27,black,'z',48)
    model.ring([x,y,1.66],.453,.029,steel)
    model.ring([x,y,1.687],.403,.026,neon)
    model.ring([x,y,1.684],.357,.019,steel)
    model.cyl([x,y,1.698],.334,.012,rubber,'z',40)
    const fan = new Model()
    for(let i=0;i<8;i++){
      const a=i/8*TAU
      fan.block([Math.sin(a)*.195,Math.cos(a)*.195,0],[.083,.235,.044],steel,.019,[.27,0,-a+.26])
    }
    fan.cyl([0,0,.033],.132,.083,slate,'z',24,.11)
    fan.orb([0,0,.072],[.083,.083,.045],silver,16)
    const prop=fan.finish()
    prop.position.set(x,y,1.723)
    fans.push(prop)
    root.add(prop)
    // Stabilizers and navigation lamps on the outer edge.
    model.block([s*1.67,-.116,.61],[.51,.091,.93],gold,.04,[0,s*.18,0])
    model.block([s*1.89,-.115,.63],[.078,.115,.48],slate,.035)
    model.orb([s*1.893,-.106,.833],[.043,.044,.094],s<0?signal:[led,0x16ffaa],14)
    model.block([s*1.32,.236,.74],[.15,.095,.79],slate,.036)
    for (let k=0;k<4;k++) model.block([s*1.32,.288,.53+k*.125],[.129,.019,.052],steel,.008)
    model.cyl([s*1.327,y,-1.03],.179,.21,slate,'z')
    model.cyl([s*1.327,y,-1.139],.15,.033,[lamps,0xfffed8],'z')
    model.ring([s*1.327,y,-1.154],.16,.025,silver)
    model.hose([[s*1.08,.16,-.71],[s*1.32,.33,-.28],[s*1.34,.33,.13],[s*1.18,.19,.31]],.034,steel)
    // Shoulder window, serial stencil, engine cabling and the pressure rails.
    model.cyl([s*1.067,.31,-.057],.293,.106,black,'x',36)
    model.ring([s*1.115,.31,-.057],.258,.034,silver,'x')
    model.orb([s*1.119,.31,-.057],[.08,.235,.235],glassBlue,28)
    model.hose([[s*.82,.71,-.51],[s*.827,.795,-.46],[s*.83,.834,-.25],[s*.78,.811,.64],[s*.75,.721,.94],[s*.72,.602,1.005]],.028,slate)
    model.hose([[s*.76,-.28,1.4],[s*.885,-.46,1.67],[s*1.04,-.49,1.6],[s*1.1,-.38,1.32]],.036,black)
    model.hose([[s*.683,-.73,-1.19],[s*.72,-1.066,-1.38],[s*.74,-1.169,-.91],[s*.74,-1.169,.895],[s*.71,-1.1,1.13],[s*.69,-.61,1.28]],.068,steel)
    model.bar([s*.74,-1.179,-1.04],[s*.74,-1.179,1.01],.08,rubber,12)
    model.block([s*.693,-.89,.322],[.084,.517,.29],slate,.04,[.11,0,0])
    model.block([s*.739,.533,1.316],[.338,.193,.139],slate,.046,[-.51,s*.65,0])
    model.block([s*.791,.577,1.387],[.265,.088,.062],signal,.03,[-.51,s*.65,0])
    for(let j=0;j<4;j++) {
      const t = .454+j*.085
      model.block([s*1.14*Math.cos(t),.032+1.009*Math.sin(t),.48],[.073,.04,.32],black,.014,[.06,s*.074,s*t])
    }
  }
  // Instrument pod, recovery handles, acoustic aerials and collision beacon.
  model.block([0,.981,-.07],[1.03,.22,1.088],slate,.10)
  model.block([0,1.101,-.13],[.912,.235,.936],gold,.115)
  model.cyl([0,1.239,-.169],.369,.093,black)
  model.cyl([0,1.289,-.169],.31,.064,steel,'y',36)
  model.cyl([0,1.325,-.169],.272,.028,lemon,'y',36)
  model.hose([[-.155,1.343,-.188],[-.136,1.415,-.188],[.136,1.415,-.188],[.155,1.343,-.188]],.025,slate)
  model.block([0,1.102,.356],[.637,.137,.164],black,.043)
  model.block([0,1.107,.436],[.392,.043,.027],neon,.01)
  model.cyl([.414,1.228,.22],.077,.21,slate)
  model.cyl([.414,1.563,.22],.016,.677,black,'y',10,.011)
  model.orb([.414,1.909,.22],[.033,.043,.033],signal,12)
  model.cyl([-.408,1.254,.229],.113,.161,black)
  model.cyl([-.408,1.361,.229],.086,.072,signal)
  model.orb([-.408,1.398,.229],[.087,.058,.087],signal,14)
  model.cyl([-.408,1.444,.229],.056,.02,steel)
  model.block([0,.926,1.014],[.696,.134,.512],lemon,.049,[.309,0,0])
  const decal = new Mesh(new PlaneGeometry(.667,.41),number)
  decal.position.set(0,.996,1.038)
  decal.rotation.x=-Math.PI*.5+.309
  root.add(decal)
  model.finish(root)
  return {root, fans, lamps,body,pods,trim}
}

const desired = new Vector3(), backward = new Vector3()
export class Kestrel {
  sub: ReturnType<typeof buildSub>
  finish=finishes[0]
  orbit = 0
  elevation = 0
  zoom = 1
  firstPerson = false
  lens = false
  cockpit?: Cockpit
  lights = true
  reveal = 1
  /** The keepsake on the dash. */
  charm: KeepsakeId|null = null
  private arm = 1
  private clearance = 0
  private tight = false
  get inCabin() { return !this.lens && (this.firstPerson||this.tight) }
  private lastHeading = 0
  private bank = 0
  private subject?:Vector3
  private watchTime=0
  private pan=0
  private tilt=0
  private framing=0
  private steady=matchMedia('(prefers-reduced-motion: reduce)').matches

  watch(point?:Vector3) {
    this.subject=point
    this.watchTime=point?11:0
  }
  get watching() {return !!this.subject}

  takeHelm(pilot:Pilot) {
    // Through the lens, thrust should approach the subject in the viewfinder.
    if(this.lens && this.subject) {
      pilot.aim(this.pan,this.tilt)
      this.pan=this.tilt=this.framing=0
    }
    this.watch()
  }

  // Keep the helm fixed during a wildlife observation. Pan on the shorter
  // arc, leave room for both silhouettes, then ease back behind the boat.
  private track(pilot:Pilot,dt:number) {
    if(this.subject && (this.lens?this.subject.distanceToSquared(pilot.position)>OBSERVE_RANGE**2:(this.watchTime-=dt)<=0))this.watch()
    const p=pilot.position,q=this.subject
    const yaw=q?wrapAngle(bearing(p,q)-pilot.heading):0
    const tilt=q?Math.atan2(q.y-p.y,Math.hypot(q.x-p.x,q.z-p.z))-pilot.pitch:0
    const error=wrapAngle(yaw-this.pan)
    const rate=q?2.45:3.74
    this.pan=wrapAngle(this.pan+clamp(damp(0,error,5.25,dt),-rate*dt,rate*dt))
    this.tilt=damp(this.tilt,tilt,4.2,dt)
    this.framing=damp(this.framing,q?1:0,3.8,dt)
    if(!q&&Math.abs(this.pan)+Math.abs(this.tilt)+this.framing<.0005)this.pan=this.tilt=this.framing=0
  }

  constructor(ocean: Ocean) {
    this.sub = buildSub(ocean)
    this.setPaint(this.finish.id)
    ocean.dynamic.add(this.sub.root)
  }

  setPaint(id:unknown,survey?:Survey) {
    this.finish=finishes.find(f=>f.id===id&&!finishGoal(f.id,survey))??finishes[0]
    const body=this.sub.body
    for(const [define,finish] of Object.entries(patterns)) {
      const on=this.finish.id===finish
      if(!!body.defines[define]===on)continue
      body.defines[define]=on
      body.needsUpdate=true
    }
    for(const part of ['body','pods','trim'] as const) {
      const {uniforms}=this.sub[part]
      uniforms.base.value.copy(rgb(this.finish[part]))
      uniforms.emission.value=this.finish.id==='aster'?.21:0
    }
  }

  update(ocean: Ocean, pilot: Pilot, bed: Bathymetry, dt: number, time: number, still: boolean) {
    const { camera, uniforms } = ocean
    const {root, fans, lamps} = this.sub
    if(!still) this.reveal = damp(this.reveal,0,3.8,dt)
    const bob = Math.sin(time*1.32)*.055
    const yaw = pilot.heading + this.reveal*.61
    const pitch = pilot.pitch + Math.sin(time*.78)*.012
    this.bank = damp(this.bank,pilot.bank,5,dt)
    root.position.copy(pilot.position)
    root.position.y += bob
    root.rotation.set(pitch,-yaw,this.bank+Math.sin(time*.94)*.014,'YXZ')
    uniforms.hull.value.copy(root.position)
    uniforms.forward.value.set(0,0,-1).applyQuaternion(root.quaternion)
    uniforms.rightWing.value.set(1,0,0).applyQuaternion(root.quaternion)
    uniforms.lamps.value = this.lights?1:0
    lamps.uniforms.emission.value = this.lights?2.8:.11
    fans[0].rotation.z += (1.1 + pilot.drive*18)*dt
    fans[1].rotation.z = -fans[0].rotation.z

    this.track(pilot,dt)
    const angle = pilot.heading+this.orbit+this.pan
    const camPitch = clamp(pilot.pitch + this.elevation+this.tilt,-1.38,1.38)
    const lift=ease(pilot.peek)
    if (!this.firstPerson&&!this.lens) {
      const p=pilot.position
      const portrait=1-smooth(.4,.91,camera.aspect)
      const surface=1-smooth(1.7,6.6,-p.y)
      const lengthWanted=this.zoom*mix(12.54,11.67,this.reveal)*(1+portrait*.36)*(1-surface*.16)
      // Shorten the boom on a steep descent before pushing the lens against
      // the surface. Keep enough distance to fit both nacelles on screen.
      const above=(-.55-p.y)/Math.max(.01,Math.sin(.21-camPitch))
      const distance=mix(lengthWanted,Math.min(lengthWanted,Math.max(above,9.25*(1+portrait*.36))),
        smooth(.14,.55,-camPitch))
      const x=-Math.sin(angle), z=Math.cos(angle)
      const vertical=Math.max(-1.5,camPitch-mix(.425,.279,this.reveal)-.22*this.framing)
      const probe=(angle:number)=>{
        angle=clamp(angle,-1.47,1.27)
        const ahead=Math.cos(angle)*distance
        const floor=seabed(p.x+x*ahead,p.z+z*ahead)+.97
        const lift=clamp(-Math.sin(angle)*distance,Math.min(floor-p.y,distance*.68),-.55-p.y)
        const v=-Math.asin(lift/distance)
        backward.set(x*Math.cos(v),-Math.sin(v),z*Math.cos(v))
        desired.copy(p).addScaledVector(backward,distance)
        return bed.cameraReach(p,desired)
      }
      // Look over a ledge or duck under the arch before zooming in. Penalize
      // large changes and sign reversals to prevent oscillation in a passage.
      let reach=probe(vertical), best=reach, offset=0
      if(reach<.87) {
        for(const candidate of [-.21,.21,-.43,.43,-.68]) {
          const score=probe(vertical+candidate)-.34*Math.abs(candidate)-.12*Math.abs(candidate-this.clearance)
          if(score>best) { best=score;offset=candidate }
        }
      }
      this.clearance=dt?damp(this.clearance,offset,8,dt):offset
      if(reach<.87||Math.abs(this.clearance)>.001) reach=probe(vertical+this.clearance)
      this.arm=dt?Math.min(reach,damp(this.arm,reach,5,dt)):reach
      const length=distance*this.arm
      const boom=-Math.asin(backward.y)
      this.tight=length<(this.tight?7.2:5.7)||boom-camPitch>(this.tight?.26:.39)
      camera.position.copy(p).addScaledVector(backward,length)
      camera.position.y+=bob*.33
      root.visible=!this.tight
      const framing=mix(.22,.192,this.reveal)+portrait*.035+.036*this.framing
      const aim=clamp(camPitch-.084,boom-.08,boom+framing)
      camera.rotation.set(aim,-angle,this.bank*.055,'YXZ')
    }
    if(this.inCabin||this.lens) {
      // Look through the canopy when a rock or the surface blocks the view.
      // Restore chase view automatically when the boom has room again.
      camera.position.copy(root.position).addScaledVector(uniforms.forward.value,.56)
      camera.position.y+=.21
      root.visible=false
      camera.rotation.set(camPitch,-angle,this.bank*.42,'YXZ')
    }
    // Keep room for fins on a phone held upright. Widen the view in fast water.
    const zoom=this.lens?Math.min(1.32,camera.aspect*Math.tan(camera.fov*DEG*.5)/.57):this.steady?1:1-.13*ease(pilot.rush)
    if(camera.zoom!==zoom) {
      camera.zoom=zoom
      camera.updateProjectionMatrix()
    }
    if(lift>0) {
      // Keep the horizon in reach even if the bow was steeply pitched on ascent.
      camera.position.y=mix(camera.position.y,1.32+bob,lift)
      const look=clamp(.035+pilot.pitch*.34+this.elevation,-1.38,1.38)
      camera.rotation.x=mix(camera.rotation.x,look,lift)
    }
    if(this.inCabin) {
      this.cockpit??=new Cockpit(ocean)
      this.cockpit.root.visible=true
      this.cockpit.update(ocean,pilot,this.lights,dt,time,this.charm)
    } else if(this.cockpit) this.cockpit.root.visible=false
    this.lastHeading = angle
    camera.updateMatrixWorld()
  }
  get viewHeading() { return this.lastHeading }
}
