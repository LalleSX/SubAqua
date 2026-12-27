import { CatmullRomCurve3, Group, LatheGeometry, Mesh, MeshBasicMaterial, Vector2, Vector3, type BufferGeometry, type Material } from 'three'
import { Sculpt } from './geometry.ts'
import { type Finish, Model, type XYZ } from './model.ts'
import type { Ocean } from './ocean.ts'
import { DEG, mix, TAU } from '../world/math.ts'
import type { KeepsakeId } from '../world/keepsakes.ts'

type Part='paint'|'metal'|'glass'
type Kit=Record<Part,Material>
type Draw=(m:Model,paint:(tint:number)=>Finish,metal:(tint:number)=>Finish,glass:(tint:number)=>Finish)=>void

const brass=0xe8a03c, gilt=0xffcf74, copper=0xd9703a, chrome=0xc3d6de, ink=0x10161d, cream=0xfff1d6

function turned(m:Model,finish:Finish,profile:[radius:number,height:number][],at:XYZ=[0,0,0],tilt?:XYZ,sides=40) {
  m.add(new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)),sides),finish,at,tilt)
}
/** A curved tube with its own thickness at every point of the path. */
function tapered(m:Model,[material,tint]:Finish,path:XYZ[],radii:number[],steps=20,sides=14) {
  const line=new CatmullRomCurve3(path.map(p=>new Vector3(...p))), shape=new Sculpt()
  const widths=Array.from({length:steps+1},(_,i)=>{
    const u=i/steps*(radii.length-1), k=Math.min(radii.length-2,Math.floor(u))
    return mix(radii[k],radii[k+1],u-k)
  })
  shape.tube(line.getPoints(steps),widths,[tint],sides)
  m.add(shape.finish(),[material,tint],[0,0,0])
}

// Every piece stands on y=0 and is about a metre across.
const drawings:Record<KeepsakeId,Draw>={
  teapot(m,paint,metal) {
    const enamel=paint(cream), cobalt=paint(0x1d50c4)
    turned(m,enamel,[[0,.02],[.27,.02],[.34,.07],[.43,.19],[.455,.32],[.42,.46],[.31,.57],[.21,.6]])
    turned(m,enamel,[[.232,.59],[.21,.635],[.12,.685],[0,.705]])
    m.orb([0,.745,0],[.058,.05,.058],cobalt,16)
    m.ring([0,.03,0],.28,.026,cobalt,'y',40)
    m.ring([0,.6,0],.226,.022,cobalt,'y',40)
    tapered(m,enamel,[[.34,.24,0],[.54,.3,0],[.62,.48,0],[.77,.6,0]],[.13,.09,.062,.05])
    m.ring([.775,.605,0],.05,.016,cobalt,'x',18)
    m.hose([[-.37,.48,0],[-.6,.54,0],[-.71,.38,0],[-.6,.2,0],[-.41,.18,0]],.036,cobalt)
    m.hose([[-.5,.54,.02],[-.3,.68,.04],[-.02,.74,.05]],.009,metal(brass),false,16,5)
  },
  spyglass(m,paint,metal,glass) {
    const at=(t:number):XYZ=>[mix(-.68,.74,t),mix(.3,.09,t),0]
    m.bar(at(0),at(.44),.15,paint(0x6a3119),24,.128)
    m.bar(at(.42),at(.74),.108,metal(brass),24,.1)
    m.bar(at(.72),at(1),.08,metal(gilt),24,.076)
    for(const [t,r] of [[0,.155],[.03,.155],[.43,.134],[.73,.11],[.985,.084]])
      m.bar(at(t),at(t+.028),r,metal(brass),24)
    m.bar(at(-.004),at(.01),.128,glass(0x7fe4ff),24)
    m.bar(at(1.005),at(1.03),.062,paint(ink),18)
  },
  mug(m,paint) {
    turned(m,paint(0x2a72ea),[[0,0],[.25,0],[.285,.03],[.3,.1],[.3,.6],[.282,.6],[.27,.09],[0,.07]])
    m.ring([0,.603,0],.291,.016,paint(cream),'y',40)
    turned(m,paint(cream),[[.3035,.27],[.306,.28],[.306,.44],[.3035,.45]])
    m.hose([[.28,.49,0],[.47,.49,0],[.54,.33,0],[.46,.17,0],[.28,.16,0]],.042,paint(0x2a72ea))
    // Three dots of cobalt glaze, each a little lower than the last.
    for(const [i,y] of [.4,.36,.32].entries()) {
      const a=(-26+26*i)*DEG
      m.orb([Math.sin(a)*.305,y,Math.cos(a)*.305],[.026,.026,.026],paint(0x123c9e),10)
    }
  },
  compass(m,paint,metal) {
    for(const s of [-1,1]) {
      m.block([s*.62,.07,0],[.44,.045,.28],paint(0x7a3b1c),.02,[0,0,-s*.12])
      m.block([s*.9,.035,0],[.2,.045,.28],paint(0x7a3b1c),.02)
      for(const x of [.62,.76])m.cyl([s*x,.1-(x-.5)*.13,0],.02,.03,metal(brass),'y',10)
    }
    turned(m,metal(brass),[[0,0],[.42,0],[.47,.05],[.47,.2],[.44,.235],[.405,.235],[.4,.19],[0,.19]])
    m.cyl([0,.193,0],.392,.008,paint(cream),'y',40)
    for(let i=0;i<32;i++) {
      const a=i*TAU/32, long=i%8===0?.1:i%4===0?.07:.036, r=.375-long/2
      m.block([Math.sin(a)*r,.199,-Math.cos(a)*r],[i%8===0?.026:.013,.004,long],paint(i?ink:0xd3341f),0,[0,-a,0])
    }
    // East of north, straight at the Orrery.
    const lean=27*DEG
    m.bar([0,.217,0],[Math.sin(lean)*.29,.217,-Math.cos(lean)*.29],.03,paint(0xf2412b),6,.003)
    m.bar([0,.217,0],[-Math.sin(lean)*.27,.217,Math.cos(lean)*.27],.03,paint(0x274059),6,.003)
    m.orb([0,.222,0],[.034,.024,.034],metal(gilt),12)
  },
  collar(m,paint,metal) {
    const strap=Array.from({length:19},(_,i):XYZ=>{
      const a=(28+i*17)*DEG
      return [Math.sin(a)*.4,.075+.03*Math.sin(a*2),Math.cos(a)*.4]
    })
    m.hose(strap,.05,paint(0xe8322b),false,64,10)
    for(let i=2;i<18;i+=3)m.orb([strap[i][0]*1.12,strap[i][1]+.012,strap[i][2]*1.12],[.021,.021,.021],metal(gilt),8)
    const [x,y,z]=strap[0]
    for(const s of [-1,1]) {
      m.bar([x+.02,y+s*.075,z+.03],[x-.13,y+s*.075,z+.08],.016,metal(brass))
      m.bar([x+.02-(s>0?.15:0),y-.08,z+(s>0?.08:.03)],[x+.02-(s>0?.15:0),y+.08,z+(s>0?.08:.03)],.016,metal(brass))
    }
    m.ring([-.13,.055,.45],.05,.014,metal(brass),'x',18)
    m.cyl([-.16,.035,.62],.15,.024,metal(gilt),'y',32)
    m.ring([-.16,.048,.62],.127,.011,metal(brass),'y',32)
    m.orb([.12,.095,.56],[.096,.092,.096],metal(brass),18)
    m.ring([.12,.095,.56],.096,.013,metal(gilt),'y',24)
    m.block([.12,.03,.6],[.016,.05,.12],paint(ink))
  },
  whale(m,paint,metal) {
    const wood=paint(0x3a78dc)
    tapered(m,wood,[[-.62,.42,0],[-.52,.44,0],[-.24,.45,0],[.12,.45,0],[.42,.5,0],[.62,.62,0],[.72,.73,0]],[.02,.2,.285,.25,.14,.075,.045],30,20)
    m.orb([-.2,.35,0],[.4,.19,.22],paint(cream),24)
    for(const s of [-1,1]) {
      m.orb([.8,.79,s*.15],[.1,.028,.19],wood,14)
      m.orb([-.18,.31,s*.29],[.13,.028,.13],wood,14)
      m.orb([-.45,.48,s*.196],[.03,.034,.02],paint(ink),10)
      for(const x of [-.36,.2]) {
        m.cyl([x,.115,s*.24],.115,.06,paint(0xf0482f),'z',22)
        m.cyl([x,.115,s*.275],.035,.03,metal(gilt),'z',12)
      }
    }
    for(const x of [-.36,.2])m.cyl([x,.115,0],.022,.5,metal(brass),'z',8)
    m.block([-.08,.17,0],[.66,.06,.2],paint(0x9a5a2c),.02)
    // A child's idea of a constellation.
    for(const [x,z,r] of [[-.44,.05,.034],[-.32,-.07,.042],[-.2,.08,.036],[-.08,-.03,.046],[.04,.09,.034],[.14,-.06,.04],[.27,.03,.034],[.4,-.02,.028]]) {
      const top=.45+Math.sqrt(Math.max(.001,(x<-.1?.283:.283-(x+.1)*.27)**2-z*z))+(x>.2?(x-.2)*.24:0)
      for(const turn of [0,TAU/8])m.block([x,top,z],[r*1.55,.014,r*1.55],paint(0xffd43f),0,[0,turn,0])
    }
    m.hose([[-.62,.4,0],[-.76,.16,.05],[-.86,.03,.2],[-.8,.02,.42],[-.62,.02,.5]],.012,paint(cream),false,30,6)
    m.orb([-.6,.045,.51],[.05,.045,.05],paint(0xf0482f),12)
  },
  music(m,paint,metal) {
    const wood=paint(0x8c4a26), dark=paint(0x55260f)
    m.block([0,.03,0],[.92,.06,.62],dark,.02)
    m.block([0,.2,.28],[.86,.3,.05],wood,.012)
    m.block([0,.2,-.28],[.86,.3,.05],wood,.012)
    for(const s of [-1,1])m.block([s*.405,.2,0],[.05,.3,.54],wood,.012)
    m.block([0,.21,0],[.76,.02,.52],metal(0xc98a35))
    m.block([0,.6,-.44],[.9,.6,.05],wood,.02,[-.34,0,0])
    m.block([0,.6,-.41],[.74,.45,.02],paint(0x1f5f74),.01,[-.34,0,0])
    for(const [x,y] of [[-.2,.7],[.02,.56],[.22,.66]])
      for(const turn of [0,TAU/8])m.block([x,y,-.43+(y-.6)*-.34+.05],[.075,.075,.014],metal(gilt),0,[-.34,0,turn])
    m.cyl([-.04,.31,-.06],.105,.52,metal(brass),'x',28)
    for(let i=0;i<44;i++) {
      const a=i*2.4, x=-.28+(i*.61803%1)*.48
      m.orb([x,.31+Math.sin(a)*.108,-.06+Math.cos(a)*.108],[.012,.012,.012],metal(0xfff0c0),6)
    }
    m.block([-.04,.275,.17],[.5,.03,.09],metal(chrome),.008)
    for(const x of [-.2,-.03,.13])m.block([x,.285,.09],[.03,.014,.13],metal(chrome))
    m.bar([.43,.26,0],[.58,.26,0],.02,metal(brass))
    m.bar([.57,.26,0],[.57,.42,.06],.018,metal(brass))
    m.orb([.63,.42,.06],[.055,.04,.04],paint(cream),14)
  },
  helmet(m,paint,metal,glass) {
    const shell=metal(copper), trim=metal(brass)
    turned(m,trim,[[.34,0],[.54,.01],[.62,.07],[.6,.13],[.5,.2],[.4,.3],[.37,.34]])
    m.orb([0,.66,0],[.44,.45,.44],shell,40)
    m.ring([0,.34,0],.385,.035,trim,'y',44)
    for(let i=0;i<12;i++) {
      const a=(i+.5)*TAU/12
      m.cyl([Math.sin(a)*.555,.12,Math.cos(a)*.555],.032,.06,metal(gilt),'y',8)
    }
    const port=(angle:number,r:number,lift:number)=>{
      const out=new Vector3(Math.sin(angle)*Math.cos(lift),Math.sin(lift),Math.cos(angle)*Math.cos(lift))
      const at=(d:number):XYZ=>[out.x*d,.66+out.y*d,out.z*d]
      m.bar(at(.36),at(.465),r*1.18,trim,28)
      m.bar(at(.46),at(.474),r*.9,glass(0x6fd9ee),28)
      const side=new Vector3(Math.cos(angle),0,-Math.sin(angle)), up=new Vector3().crossVectors(out,side)
      for(let i=0;i<8;i++) {
        const a=(i+.5)*TAU/8, [x,y,z]=at(.468)
        const u=Math.cos(a)*r*1.04, v=Math.sin(a)*r*1.04
        m.orb([x+side.x*u+up.x*v,y+up.y*v,z+side.z*u+up.z*v],[.02,.02,.02],metal(gilt),6)
      }
      for(const k of [-.45,0,.45]) {
        const [x,y,z]=at(.492), h=Math.sqrt(1-k*k)*r
        m.bar([x+side.x*k*r-up.x*h,y-up.y*h,z+side.z*k*r-up.z*h],[x+side.x*k*r+up.x*h,y+up.y*h,z+side.z*k*r+up.z*h],.014,trim,6)
      }
    }
    port(0,.19,0)
    port(1.45,.13,.06)
    port(-1.45,.13,.06)
    port(0,.1,.95)
    m.cyl([0,1.12,-.06],.07,.1,trim,'y',14)
    m.hose([[0,1.02,-.24],[.02,1.13,-.42],[.14,.8,-.66],[.34,.22,-.72],[.6,.05,-.6]],.045,paint(0x27343b),false,30,10)
    m.bar([-.26,.98,-.2],[-.4,1.1,-.28],.045,trim)
  },
  gramophone(m,paint,metal) {
    const wood=paint(0x8f3d1f)
    m.block([0,.04,0],[.9,.08,.9],paint(0x5a2412),.02)
    m.block([0,.2,0],[.8,.26,.8],wood,.03)
    m.block([0,.34,0],[.86,.04,.86],paint(0x5a2412),.015)
    for(const s of [-1,1])m.block([s*.402,.2,0],[.012,.14,.5],metal(brass),0)
    m.block([0,.2,.402],[.5,.14,.012],metal(brass),0)
    m.cyl([0,.385,.04],.35,.03,paint(0x14181c),'y',44)
    for(const r of [.18,.23,.28,.325])m.ring([0,.401,.04],r,.004,paint(0x3a444c),'y',44)
    m.cyl([0,.403,.04],.115,.006,paint(0xf4532f),'y',28)
    m.cyl([0,.42,.04],.014,.04,metal(gilt),'y',10)
    // The horn opens toward the listener, with a petal edge.
    const flare:[number,number][]=[[.045,0],[.055,.16],[.08,.32],[.135,.48],[.235,.62],[.38,.72],[.52,.77],[.6,.785]]
    turned(m,metal(brass),flare,[-.02,.7,-.36],[.92,0,0],48)
    for(let i=0;i<12;i++) {
      const a=i*TAU/12, line=flare.map(([r,y]):XYZ=>{
        const p=new Vector3(Math.sin(a)*(r+.004),y,Math.cos(a)*(r+.004)).applyAxisAngle(new Vector3(1,0,0),.92)
        return [p.x-.02,p.y+.7,p.z-.36]
      })
      m.hose(line,.009,metal(gilt),false,20,5)
    }
    m.hose([[-.02,.72,-.34],[-.02,.6,-.46],[-.02,.46,-.44],[.02,.44,-.3]],.045,metal(gilt),false,24,10)
    m.hose([[.24,.44,-.26],[.27,.52,-.18],[.24,.5,.02],[.17,.43,.1]],.018,metal(chrome),false,20,8)
    m.cyl([.24,.4,-.27],.05,.09,metal(brass),'y',16)
    m.bar([.4,.2,-.18],[.56,.2,-.18],.018,metal(chrome))
    m.bar([.55,.2,-.18],[.55,.05,-.12],.016,metal(chrome))
    m.orb([.61,.05,-.12],[.055,.035,.035],paint(ink),12)
  },
  bell(m,paint,metal) {
    turned(m,metal(brass),[[0,.86],[.1,.86],[.2,.82],[.26,.72],[.285,.5],[.34,.27],[.45,.1],[.53,.02],[.52,0],[.46,.02],[.36,.16],[.27,.34],[.22,.6],[0,.76]],[0,0,0],undefined,52)
    for(const [y,r] of [[.06,.508],[.3,.334],[.35,.32],[.68,.276]])m.ring([0,y,0],r,.014,metal(gilt),'y',52)
    m.hose([[-.11,.85,0],[-.1,1,0],[0,1.06,0],[.1,1,0],[.11,.85,0]],.034,metal(gilt),false,24,10)
    m.bar([0,.74,0],[.05,.09,.02],.022,paint(0x3c4a52))
    m.orb([.055,.06,.02],[.08,.08,.08],paint(0x3c4a52),16)
    m.hose([[.055,0,.02],[.1,-.06,.1],[.3,.03,.42],[.52,.02,.62]],.02,paint(cream),false,24,6)
    // Raised letters read as a worn band from any distance.
    for(let i=0;i<8;i++) {
      const a=(i-3.5)*13*DEG, r=.303
      m.block([Math.sin(a)*r,.48,Math.cos(a)*r],[.034+.018*(i%3),.085,.022],metal(gilt),.006,[0,a,0])
    }
  },
  camera(m,paint,metal,glass) {
    const hide=paint(0x2a2024), plate=metal(chrome)
    m.block([0,.27,0],[.78,.4,.26],hide,.04)
    m.block([0,.5,0],[.8,.08,.28],plate,.025)
    m.block([0,.055,0],[.8,.05,.28],plate,.02)
    m.block([.02,.58,0],[.22,.1,.2],plate,.02)
    m.block([.02,.585,.102],[.15,.055,.01],glass(0x7ddcf2),.004)
    m.cyl([.02,.27,.19],.19,.14,plate,'z',36)
    m.cyl([.02,.27,.28],.165,.08,paint(ink),'z',36)
    m.ring([.02,.27,.32],.15,.018,plate,'z',36)
    m.orb([.02,.27,.3],[.125,.125,.05],glass(0x5cc4ff),24)
    for(const x of [-.3,.29])m.cyl([x,.555,0],.062,.05,plate,'y',20)
    m.cyl([.17,.555,.03],.028,.05,metal(brass),'y',12)
    // Flash gun, with a polished dish.
    m.bar([-.45,.02,.02],[-.45,.7,.02],.05,paint(ink),16)
    m.block([-.42,.05,.02],[.12,.05,.1],plate,.01)
    turned(m,metal(0xeef8ff),[[.03,0],[.12,.03],[.2,.1],[.235,.17]],[-.45,.76,.02],[Math.PI/2,0,0],36)
    m.ring([-.45,.76,.19],.235,.012,plate,'z',36)
    m.orb([-.45,.76,.09],[.05,.05,.07],paint(0xfff7dc),14)
    m.hose([[.4,.48,0],[.56,.34,.06],[.6,.06,.22],[.36,.025,.44],[-.06,.025,.5],[-.36,.03,.36],[-.4,.3,.08],[-.4,.48,0]],.02,paint(0x7a3b1c),false,50,7)
  },
  bottle(m,paint,metal,glass) {
    m.cyl([0,.4,0],.083,.6,paint(cream),'y',20)
    m.ring([0,.4,0],.086,.016,paint(0xf2512e),'y',24)
    m.cyl([0,1.16,0],.055,.13,paint(0xb8814c),'y',14)
    turned(m,glass(0x4fe0a4),[[0,.02],[.12,.02],[.165,.03],[.18,.07],[.18,.66],[.16,.75],[.09,.87],[.066,.95],[.064,1.08],[.08,1.085],[.08,1.13],[.064,1.135]])
    m.ring([0,1.02,0],.068,.01,metal(brass),'y',20)
  }
}

const blank:Kit={paint:new MeshBasicMaterial(),metal:new MeshBasicMaterial(),glass:new MeshBasicMaterial()}
const shapes=new Map<KeepsakeId,[BufferGeometry,Part][]>()
function shape(id:KeepsakeId) {
  let list=shapes.get(id)
  if(!list) {
    const m=new Model()
    drawings[id](m,tint=>[blank.paint,tint],tint=>[blank.metal,tint],tint=>[blank.glass,tint])
    const parts=Object.keys(blank) as Part[]
    list=(m.finish().children as Mesh[]).map(({geometry,material})=>[geometry,parts.find(p=>blank[p]===material)!])
    shapes.set(id,list)
  }
  return list
}

/** The same shape can lie on the reef, turn in the log and ride on the dash. */
export function buildKeepsake(id:KeepsakeId,kit:Kit) {
  const root=new Group()
  root.name='Keepsake · '+id
  for(const [geometry,part] of shape(id))root.add(new Mesh(geometry,kit[part]))
  return root
}

const clear='alpha=.34+.6*fresnel; paint*=1.25; glow+=.16+.5*fresnel;'
// Polished metal mirrors the bright water above it and the dark bed below.
const polish=`
  float up=reflect(-eye,n).y;
  float shine=smoothstep(-.5,.35,up)*.55+smoothstep(.42,.98,up)*.75;
  paint*=mix(vec3(.2,.2,.3),vec3(1.),shine);
  paint+=.3*pow(fresnel,1.5)*vec3(.5,.8,.9);
`
/** Lit by the reef, tarnished, with a dusting of silt on every upward face. */
export function wetKit(ocean:Ocean):Kit {
  const silt=`
    float dust=smoothstep(.35,.95,n.y)*smoothstep(.34,.72,noise(localPos.xz*.9+localPos.y*.3));
    paint=mix(paint,vec3(.5,.52,.42),.5*dust);
    glow+=.06;
  `
  const tarnish=`
    float bloom=smoothstep(.55,.78,noise(localPos.xy*.62+localPos.z*.41)+.12*(1.-n.y));
    paint=mix(paint,vec3(.12,.42,.36),.55*bloom);
  `
  return {
    paint:ocean.material('animal',{double:true,gloss:.34,pattern:silt}),
    metal:ocean.material('animal',{double:true,gloss:.85,pattern:polish+tarnish+silt}),
    glass:ocean.material('animal',{double:true,gloss:.9,transparent:true,pattern:clear})
  }
}
/** Cleaned up, and lit by the cabin. */
export function dryKit(ocean:Ocean):Kit {
  return {
    paint:ocean.material('machine',{double:true,gloss:.34}),
    metal:ocean.material('machine',{double:true,gloss:.7,pattern:polish}),
    glass:ocean.material('machine',{double:true,gloss:.9,transparent:true,pattern:clear})
  }
}
