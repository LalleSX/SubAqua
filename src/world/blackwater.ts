import { SphereGeometry, Vector3, type Material } from 'three'
import { paint, Sculpt } from '../render/geometry.ts'
import { Model, type XYZ } from '../render/model.ts'
import { rgb, type Ocean } from '../render/ocean.ts'
import { mix, TAU } from './math.ts'

const { sin, cos, PI } = Math
const origin:XYZ = [0,0,0]

// All three swim along +X. Keep the angular samples aligned across sections so
// the light organs and teeth can follow the same contours as the body.
function loft(g:Sculpt, steps:number, sides:number, point:(i:number,a:number)=>void) {
  for(let i=0;i<=steps;i++) {
    const start=g.vertices.length/3
    for(let j=0;j<sides;j++) point(i,TAU*j/sides)
    if(i) g.bridge(start,start-sides,sides)
  }
}

function fin(g:Sculpt, surface:(t:number,reach:number)=>XYZ, base:number, edge:number) {
  for(let i=0;i<=32;i++) {
    for(let j=0;j<=6;j++) {
      const t=i/32, reach=j/6
      const k=g.point(...surface(t,reach),rgb(base).lerp(rgb(edge),reach**2),t,reach)
      if(i && j) g.quad(k-8,k-1,k,k-7)
    }
  }
}

function eyes(m:Model, skin:Material, light:Material, [x,y,z]:XYZ, r:number, iris:number, slit:number) {
  for(const s of [-1,1]) {
    m.orb([x,y,s*z],[r*1.12,r*1.13,r*.72],[skin,0x0c0a23])
    const lens=paint(new SphereGeometry(1,36,24),p=>{
      const rays=.5+.5*cos(19*Math.atan2(p.y,p.x))
      return rgb(iris).multiplyScalar(.22+.39*Math.abs(p.z)+.29*rays)
    })
    m.add(lens.scale(r,r,r*.65),[light,iris],[x,y,s*(z+.28*r)])
    m.orb([x+.07*r,y,s*(z+.53*r)],[r*.82,r*slit,r*.61],[skin,0x030314])
    m.orb([x+.3*r,y+.26*r,s*(z+1.09*r)],[r*.16,r*.16,r*.08],[light,0xeaffff],10)
  }
}

function comb(ocean:Ocean) {
  const m=new Model(), bell=new Sculpt(), rows=new Sculpt(), streamers=new Sculpt()
  const motion=`
    float wave=time*1.36-p.x*2.3;
    float tail=smoothstep(.04,3.8,-p.x);
    p.yz*=1.+.066*sin(wave);
    p.y+=(.09+.35*tail)*sin(wave*.84);
    p.z+=tail*.32*cos(wave);
  `
  const glass=ocean.material('animal',{motion,transparent:true,double:true,pattern:`
    float canal=pow(.5+.5*cos(vUv.y),18.);
    float flecks=smoothstep(.72,.86,noise((localPos.xy+localPos.z*.45)*26.));
    glow=.54+.42*canal+fresnel+flecks;
    alpha=.22+.26*canal+.53*fresnel+.24*flecks;
  `})
  const spectra=ocean.material('animal',{motion,pattern:`
    float beat=8.7*vUv.x+time*1.57+vUv.y;
    vec3 hues=.5+.5*cos(beat+vec3(.0,4.19,2.1));
    float cilia=smoothstep(-.4,.4,cos(161.*vUv.x-time*7.));
    paint=vec3(.07,.12,.19)+hues*hues;
    glow=(1.08+1.5*cilia)*(.74+.26*sin(beat*2.))*(.2+.8*emission);
    paint=mix(vec3(.18,.5,.75),paint,emission);
  `})
  const opal=ocean.material('animal',{motion,pattern:`
    glow=.83+.36*sin(localPos.x*3.1+time*2.)+.54*fresnel;
  `})
  function lobe(t:number,a:number) {
    const r=(.015+sin(PI*t)**.66)*(1.55-.69*t)*(.95+.05*cos(8*a))
    return new Vector3(3.21-3.66*t+.24*cos(a*4)*t*t,r*sin(a),r*cos(a))
  }
  loft(bell,36,64,(i,a)=>{
    const t=1-i/36, v=lobe(t,a)
    bell.point(v.x,v.y,v.z,rgb(0x49fffe).lerp(rgb(0x7758fe),t),t,8*a)
  })
  // Eight ribbons of beating comb plates. The underside shows through the jelly.
  for(let j=0;j<8;j++) {
    const a=TAU*j/8
    for(let i=0;i<=48;i++) {
      const t=.045+.91*i/48, start=rows.vertices.length/3
      for(let k=0;k<6;k++) {
        const b=TAU*k/6, v=lobe(t,a+.061*sin(b))
        rows.point(v.x,v.y+.025*sin(a)*cos(b),v.z+.025*cos(a)*cos(b),0xffffff,t,2.7*j)
      }
      if(i) rows.bridge(start-6,start,6)
    }
    const path=[], radii=[]
    for(let i=0;i<=32;i++) {
      const t=i/32, r=.12+.37*sin(PI*t)
      path.push(new Vector3(2.56-2.67*t,r*sin(a+.7*t),r*cos(a+.7*t)))
      radii.push(.014+.018*sin(PI*t))
    }
    streamers.tube(path,radii,[0x40f2ff],6)
  }
  for(const s of [-1,1]) {
    for(let j=0;j<4;j++) {
      const path=[], radii=[]
      for(let i=0;i<=54;i++) {
        const t=i/54, wave=7*t+j*1.34
        const x=.26-(4.13-.63*j)*t
        const y=s*(.44+.21*cos(wave)+t*.29*sin(wave*.62))
        const z=sin(wave)*(.29+.13*t)
        path.push(new Vector3(x,y,z))
        radii.push((j===0?.054:.034)*(1-.62*t))
        if(!j && i%4===0) {
          streamers.ellipsoid(x,y,z,.071,.061,.061,0xf6adff,4,7)
          streamers.tube([path[i],new Vector3(x-.18,y+s*.12,z),new Vector3(x-.35,y+s*.14,z+.09)],
            [.025,.019,.005],[0x82c9ff],4)
        }
      }
      streamers.tube(path,radii,[j%2?0xa669ff:0x47ddff],6)
    }
  }
  m.add(bell.finish(),[glass,0xffffff],origin)
  m.add(rows.finish(),[spectra,0xffffff],origin)
  m.add(streamers.finish(),[opal,0xffffff],origin)
  m.orb([1.41,0,0],[1.23,.14,.14],[opal,0xff739b])
  m.orb([2.42,0,0],[.32,.19,.19],[opal,0xffed96])
  return {root:m.finish(),lights:[spectra]}
}

function squid(ocean:Ocean) {
  const m=new Model(), mantle=new Sculpt(), wings=new Sculpt(), arms=new Sculpt(), jewels=new Sculpt()
  const motion=`
    float extension=smoothstep(.6,4.3,p.x);
    p.yz*=1.+extension*emission*.72;
    float wave=time*1.93-p.x*3.+p.z*1.5;
    p.y+=extension*(.32*sin(wave)+.11*cos(time*2.+p.y*4.));
    p.z+=extension*.36*cos(.82*wave+p.y);
    p.yz*=1.+.067*sin(time*3.+p.x)*smoothstep(.2,1.3,-p.x);
  `
  const skin=ocean.material('animal',{motion,pattern:`
    glow=.36+.41*exposure+.56*fresnel;
  `})
  const light=ocean.material('animal',{motion,pattern:`
    glow=(.95+emission*3.1)*(1.+.42*cos(localPos.x*4.+time*4.));
  `})
  const veil=ocean.material('animal',{motion,transparent:true,double:true,pattern:`
    float cells=noise((localPos.xy+localPos.z*.54)*21.);
    paint*=.74+.24*cells;
    glow=.64+.18*exposure+.72*fresnel+emission*(.93+.37*cos(localPos.x*4.+time*4.));
    alpha=.42+.27*cells+.36*fresnel;
  `})
  const fins=ocean.material('animal',{motion:motion+`
    p.z+=.42*uv.y*sin(p.x*3.9-time*3.6);
  `,double:true,transparent:true,pattern:`
    float rays=pow(.5+.5*cos(125.66*vUv.x),7.);
    glow=.61+.42*rays+.4*fresnel;
    alpha=.54+.22*rays+.25*vUv.y;
  `})
  const radius=(t:number)=>.05+.79*sin(PI*t**1.46)**.61
  loft(mantle,40,36,(i,a)=>{
    const t=i/40, x=-3.78+t*3.74, r=radius(t)
    mantle.point(x,r*sin(a),r*cos(a),rgb(0xff8912).lerp(rgb(0xf41c13),.5+.47*sin(a)))
  })
  m.orb([-1.57,0,0],[1.44,.43,.43],[skin,0xd50418])
  m.orb([.22,0,0],[.82,.64,.65],[skin,0xe82c10])
  m.ring([-.47,0,0],.603,.078,[skin,0xff751c],'x')
  eyes(m,skin,light,[.31,.026,.55],.37,0x20ebe7,.62)
  for(const s of [-1,1]) {
    fin(wings,(t,v)=>{
      const fan=sin(PI*t)**.58
      return [-3.76+2.54*t-.51*fan*v,s*(radius(.679*t)*.62+v*1.16*fan),.18*fan*(1-v)]
    },0xd3182b,0xff9623)
    for(let j=0;j<4;j++) {
      const a=j*.78-.93
      for(let i=0;i<17;i++) {
        const t=.165+i*.043+.02*(j%2), r=radius(t), size=.016+.045*(.5+.5*sin(i*1.6+j))
        jewels.ellipsoid(-3.78+t*3.74,r*sin(a),s*r*cos(a),size,size,size,j%2?0xffbd3e:0xff6040,4,6)
      }
    }
  }
  for(let j=0;j<10;j++) {
    const club=j>=8, a=club?(j===8?1.32:4.44):j*TAU/8
    const path=[], radii=[], colors=[]
    for(let i=0;i<=32;i++) {
      const t=i/32, spread=.32+.91*t+.28*sin(6.6*t+.6*j)*t
      const x=.62+t*(club?3.47:1.88+.48*sin(4.5*j))
      const y=spread*sin(a)+t*.29*cos(t*9+j)
      const z=spread*cos(a)
      const pad=club?.137*Math.exp(-((t-.895)**2)*370):0
      const r=(club?.084:.148)*(1-.8*t)+pad
      path.push(new Vector3(x,y,z))
      radii.push(r)
      colors.push(rgb(0xff4515).lerp(rgb(0xffb436),t))
      if(i%3===0 && (!club || t>.81)) {
        jewels.ellipsoid(x,y-.88*r*sin(a),z-.88*r*cos(a),r*.45,r*.45,r*.45,0xffde9c,4,6)
      }
    }
    arms.tube(path,radii,colors,8)
  }
  m.add(arms.finish(),[skin,0xffffff],origin)
  m.add(mantle.finish(),[veil,0xffffff],origin)
  m.add(wings.finish(),[fins,0xffffff],origin)
  m.add(jewels.finish(),[light,0xffffff],origin)
  return {root:m.finish(),lights:[light,veil,skin,fins]}
}

function angler(ocean:Ocean) {
  const m=new Model(), body=new Sculpt(), teeth=new Sculpt(), fins=new Sculpt()
  const motion=`
    float tail=smoothstep(.35,3.8,-p.x);
    p.z+=tail*.46*sin(time*2.7+p.x*1.41);
    float jaw=smoothstep(.72,2.33,p.x)*(1.-smoothstep(-.97,-.45,p.y));
    p.y+=.21*jaw*sin(time*1.72);
    float stalk=smoothstep(.71,1.27,p.y)*smoothstep(.59,2.6,p.x);
    p.x+=.12*stalk*sin(time*2.1);
    p.z+=.24*stalk*cos(time*1.68);
  `
  const skin=ocean.material('animal',{motion,pattern:`
    float grain=noise((localPos.xy+localPos.z*.63)*14.);
    float flecks=smoothstep(.73,.88,grain);
    paint*=.74+.37*grain+.54*flecks;
    glow=.23+.47*exposure+.48*fresnel;
    vec3 toBulb=localPos-vec3(2.84,1.63,0.);
    paint+=vec3(.035,.46,.39)*max(0.,1.-length(toBulb)*.46);
  `})
  const rays=ocean.material('animal',{motion:motion+`
    p.z+=.11*uv.y*sin(p.x*3.+time*2.9);
  `,double:true,pattern:`
    float rib=pow(.5+.5*cos(vUv.x*50.265),5.);
    glow=.37+.46*rib+.36*vUv.y;
    paint*=.66+.48*rib;
  `})
  const light=ocean.material('animal',{motion,pattern:`
    glow=1.04+.46*sin(localPos.x*3.1+time*2.)+emission*1.35;
  `})
  const halo=ocean.material('animal',{motion,transparent:true,pattern:`
    glow=1.6+emission*1.3;
    alpha=(.26+.51*emission)*pow(max(0.,dot(n,eye)),4.);
  `})
  // Roll the outer skin back into the throat. Each section gives the center,
  // height, width and tint. The V at each corner leaves the jaw open in profile.
  const sections:[number,number,number,number,number][]=[
    [-2.64,-.05,.03,.03,0x3271ac],[-2.35,-.05,.28,.19,0x235795],
    [-1.98,-.1,.42,.33,0x22367a],[-1.42,-.22,.93,.72,0x1b326a],
    [-.86,-.24,1.33,1.02,0x232e64],[-.18,-.21,1.54,1.27,0x24316e],
    [.48,-.18,1.56,1.37,0x24366f],[.85,-.22,1.4,1.3,0x28457b],
    [1.01,-.33,1.23,1.21,0x333673],[1.08,-.48,1.07,1.13,0x734c96],
    [1.03,-.48,.97,1.04,0xb64c79],[.78,-.47,.85,.93,0x591342],
    [.44,-.43,.67,.67,0x230728],[.09,-.46,.01,.01,0x090521]
  ]
  function jaw(a:number) {
    return Math.abs(sin(a))**1.5*(1.17-.26*sin(a))
  }
  loft(body,sections.length-1,48,(i,a)=>{
    const [x,y,h,w,tint]=sections[i]
    const chin=jaw(a)*Math.max(0,1-Math.abs(9-i)*.32)
    body.point(x+chin,y+h*sin(a),w*cos(a),tint)
  })
  for(const s of [-1,1]) {
    const lip:XYZ[]=[]
    for(let i=0;i<=24;i++) {
      const a=s*PI*i/24
      lip.push([1.08+jaw(a),-.48+1.062*sin(a),1.127*cos(a)])
      if(i<2 || i>22) continue
      const x=1.055+jaw(a), y=-.48+sin(a), z=1.068*cos(a)
      const length=(i%2?.54:.32)*Math.abs(sin(a))**.35
      teeth.tube([
        new Vector3(x,y,z),new Vector3(x+.02,y-s*length*.38,z*.95),
        new Vector3(x-.17,y-s*length,z*.85)
      ],[.064,.043,.004],[0x572c56,0x988593,0xacb7c8],6)
    }
    m.hose(lip,.099,[skin,0x734493],false,48)
    fin(fins,(t,v)=>{
      const x=-1.87+t*1.84
      return [x-v*.54,s*(.42+.94*t+v*(.17+.74*sin(PI*t))-.11*cos(t*16*PI)*v)-.2,.09*v]
    },0x261d65,0x3d97d4)
    fin(fins,(t,v)=>[-.28-v*(.55+.58*sin(PI*t)),.02-.6*t-v*t*.58,s*(1.17+.47*v)],0x391963,0x338dc5)
    for(let i=0;i<=12;i++) {
      const j=2+Math.floor(i/3), t=(i%3)/3, a=sections[j], b=sections[j+1]
      const x=mix(a[0],b[0],t), dy=.12+.34*sin(i*.245)
      const y=mix(a[1],b[1],t)+dy
      const z=mix(a[3],b[3],t)*Math.sqrt(1-(dy/mix(a[2],b[2],t))**2)
      const r=.034+.035*sin(i*.2)
      m.orb([x,y,s*z],[r*1.25,r,r],[light,0x2defe6],8)
    }
    m.hose([[.25,.25,1.3*s],[.25,-.24,1.37*s],[.44,-.67,1.3*s],[.62,-.85,1.12*s]],.042,[skin,0x111546],false,14,6)
    m.hose([[.56,.54,1.08*s],[.83,.93,.84*s],[1.17,.92,.62*s],[1.39,.53,.42*s]],.12,[skin,0x403b71],false,14)
  }
  fin(fins,(t,v)=>[-2.2-v*(1.81-.35*sin(t*PI)+.083*cos(t*PI*16)),(t-.5)*(.44+1.89*v)-.07,0],0x302772,0x49b8dd)
  m.add(body.finish(),[skin,0xffffff],origin)
  m.add(fins.finish(),[rays,0xffffff],origin)
  m.add(teeth.finish(),[light,0xffffff],origin)
  eyes(m,skin,light,[1.02,.58,.923],.286,0xffb620,.73)
  m.hose([[.56,1.19,0],[.87,2.03,0],[1.7,2.61,0],[2.65,2.35,0],[2.84,1.63,0]],.069,[skin,0x51bdb3])
  m.orb([2.84,1.63,0],[.227,.289,.227],[light,0x76fff8])
  m.orb([2.84,1.63,0],[.67,.67,.67],[halo,0x25ffd3])
  return {root:m.finish(),lights:[light,halo]}
}

export function buildBlackwater(ocean:Ocean, id:'comb'|'squid'|'angler') {
  const {root,lights}={comb,squid,angler}[id](ocean)
  const pitch={comb:.61,squid:-.21,angler:.04}[id]
  const yaw={comb:-.24,squid:-.32,angler:-.46}[id]
  const update=(time:number,response:number)=>{
    for(const light of lights)light.uniforms.emission.value=response
    root.rotation.set((id==='comb'?.63:.12)*sin(.43*time),yaw+.15*sin(.57*time),pitch+.075*cos(.82*time),'YXZ')
  }
  return {root,update}
}
