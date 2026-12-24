import { CanvasTexture, PlaneGeometry, Vector3 } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import type { XYZ } from '../../render/model.ts'
import type { SiteModel } from './site.ts'
import { interior } from './titanic-interior.ts'

export function titanic(m:SiteModel) {
  const rust=m.ruin(0xb96236), iron=m.ruin(0x5c4239), salt=m.ruin(0xd0b994), dark=m.ruin(0x110e14)
  const hull=m.ocean.material('ruin',{double:true,pattern:`
    if(abs(vNormal.y)>.65) {
      float plank=abs(fract(localPos.x*2.35)-.5);
      float end=abs(fract(localPos.z*.18+floor(localPos.x*2.35)*.38)-.5);
      paint*=.72+.28*smoothstep(.006,.057,min(plank,end*6.));
    } else {
      vec2 side=vec2(localPos.z-.31*localPos.x,localPos.y);
      float stain=noise(side*vec2(.13,.041)+shape*.13);
      float streak=noise(side*vec2(.52,.043)+vec2(.29*stain,.33*shape));
      float oxide=.39*stain+.25*streak+.16*veins+.2*grains;
      paint=mix(paint,vec3(.57,.192,.076)*(.47+grains),smoothstep(.45,.63,oxide));
      vec2 plate=side/vec2(4.6,1.21);
      plate.x+=floor(plate.y)*.5;
      vec2 seam=abs(fract(plate+.5)-.5);
      paint*=.69+.31*smoothstep(.002,.021,min(seam.x,seam.y));
      vec2 rivet=vec2(fract(side.x*4.)-.5,(seam.y-.064)*4.84);
      paint*=1.+.47*(1.-smoothstep(.085,.16,length(rivet)))*(1.-smoothstep(8.,19.,d));
    }
    paint*=mix(.47,1.,smoothstep(0.,3.8,localPos.y));
  `})
  const skin=new Sculpt(), growth=new Sculpt()
  function rusticle([x,y,z]:XYZ,length:number) {
    const r=.036+m.rng()*.084
    growth.tube([new Vector3(x,y,z),new Vector3(x+.06*m.rng(),y-length*.37,z+.04),
      new Vector3(x-.04,y-length,z)], [r,r*(.5+m.rng()*.6),.012],
      [0x824229,m.rng()>.5?0xd58140:0xb35828,0x793222],5)
  }

  // Stations run aft from the stem, with a step down into the forward well deck.
  const beam=(d:number)=>d<7?.16+1.56*Math.sqrt((d-5)/2):d>=57?12.35:1.72+(d-7)*.34-.00465*Math.max(0,d-20)**2
  const deck=(d:number)=>d<=31?15+(7-d)*.051:10.4
  const breach=(d:number)=>d>35&&d<43 || d>89&&d<99
  const stations=[5,5.24,5.88,7]
  for(let d=9;d<=121;d+=2) {
    stations.push(d)
    if(d===31) stations.push(31.24)
  }
  const courses=[[-2,.78],[3,.94],[8,1],[-1.95,1],[-1.68,1],[0,1]]
  const colors=[0x694132,0x424044,0x554341,0xaa793d,0x806253]
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1], b=stations[i], mid=(a+b)/2
    const y=deck(a), h=deck(b), w=beam(a), v=beam(b), width=(w+v)/2
    // The survey sub can pass straight down through all three openings.
    const gap=mid>17&&mid<29?3.7:mid>65&&mid<81?6.6:mid>105&&mid<115?4.8:0
    if(b<=15) m.box([0,y/2,-mid],[2*width,y,b-a])
    else {
      m.block([0,1.05,-mid],[1.87*width,2.1,b-a],iron)
      m.box([0,1.05,-mid],[1.87*width,2.1,b-a])
    }
    for(const s of [-1,1]) {
      for(let j=1;j<courses.length;j++) {
        if(j===2 && breach(mid)) continue
        const start=skin.vertices.length/3
        for(const [d,k] of [[a,j-1],[a,j],[b,j],[b,j-1]]) {
          const [height,scale]=courses[k]
          skin.point(s*beam(d)*scale,k<3?Math.min(height,deck(d)-2.1):deck(d)+height,-d,colors[j-1])
        }
        skin.quad(start,start+1,start+2,start+3)
      }
      if(a>=15) {
        const yaw=-s*Math.atan2(v-w,b-a), length=Math.hypot(b-a,v-w)
        const bottom=breach(mid)?8:1.8
        m.box([s*width,(y+bottom)/2,-mid],[.34,y-bottom,length],[0,yaw,0])
        if(breach(mid)) m.box([s*.94*width,2.5,-mid],[.32,1,length],[0,yaw,0])
        else if(i%2===0) m.block([s*(w*.95-.1),(y+2)/2,-a],[.38,y-2,.3],rust)
      }
      const start=skin.vertices.length/3
      for(const [x,t,d] of [[s*gap,y,a],[s*w,y,a],[s*v,h,b],[s*gap,h,b]]) skin.point(x,t,-d,0x936a48)
      skin.quad(start,start+1,start+2,start+3)
      m.box([s*(width+gap)/2,(y+h)/2,-mid],[width-gap,.28,Math.hypot(b-a,h-y)],[Math.atan2(h-y,b-a),0,0])
      m.bar([s*w,y,-a],[s*v,h,-b],.145,iron)
      for(let k=0;k<6;k++) {
        const t=m.rng(), length=.15+m.rng()**3*2.7
        rusticle([s*(w+(v-w)*t+.08),y+(h-y)*t,-a+(a-b)*t],length)
      }
      if(a===31 || a>49 || (s<0 && a>=13 && a<19) || (s>0 && a>33 && a<39)) continue
      const rail=(d:number,lift:number):XYZ=>[s*(beam(d)+.14*Math.sin(d-5)*lift),deck(d)+lift*(1+.1*Math.sin(d-5)),-d]
      m.solid(rail(mid,.68),.28,.68,(b-a)*.58)
      if(a!==5.24 && a!==5.88) m.bar(rail(a,0),rail(a,1.33),.066,rust)
      for(const lift of [.4,.82,1.29]) m.bar(rail(a,lift),rail(b,lift),lift>1?.075:.044,salt)
      const top=new Vector3(...rail(a,1.29)), end=new Vector3(...rail(b,1.29))
      for(let k=0;k<4;k++) rusticle(top.clone().lerp(end,m.rng()).toArray(),.14+m.rng()**2*.79)
    }
  }
  m.add(skin.finish(),[hull,0xffffff],[0,0,0])
  m.block([0,7,-15],[beam(15)*2,14.8,.33],iron)
  m.bar([0,-1,-5],[0,15.2,-5],.18,rust,10,.27)
  m.cyl([0,14.73,-4.73],.62,.35,iron,'x')
  m.ring([0,14.73,-4.73],.55,.125,rust,'x',22)
  for(const lift of [.4,.82,1.29]) m.bar([-.16,deck(5)+lift,-5],[.16,deck(5)+lift,-5],.067,salt)

  const text=document.createElement('canvas')
  text.width=768;text.height=112
  const ctx=text.getContext('2d')!
  ctx.font='bold 104px serif'
  ctx.textAlign='center'
  ctx.fillText('T I T A N I C',384,94,733)
  const letters=m.ocean.material('ruin',{decal:new CanvasTexture(text),pattern:`
    if(texture(decal,vUv).a<.45 || grains+.37*veins<.53) discard;
    paint=vec3(.93,.73,.41)*(.55+.55*veins);
  `})
  for(const s of [-1,1]) {
    m.add(new PlaneGeometry(7.84,1.17),[letters,0xffffff],[s*(beam(15)+.04),deck(15)-.85,-15],[0,s*1.243,-s*.05])
    // Both anchors are still tucked against the hull beneath the hawse pipes.
    const x=s*beam(10)
    m.cyl([x,12.61,-10],.94,.76,dark,'x',16)
    m.ring([x+s*.43,12.61,-10],.82,.18,rust,'x',20)
    m.bar([x+s*.51,12.6,-10],[x+s*.74,8.94,-10.65],.27,iron)
    m.box([x+s*.59,10.94,-10.5],[.81,4.7,3.54],[0,-s*.328,0])
    for(const k of [-1,1]) {
      const end:XYZ=[x+s*(.74+.53*k),9.35,-10.65-1.6*k]
      m.bar([x+s*.74,8.94,-10.65],end,.32,rust)
      m.bar(end,[end[0],10.62,end[2]-.38*k],.53,iron,4,.034)
    }
    for(let d=15;d<120;d+=2.15) {
      const u=s*beam(d)
      for(const y of [6.8,9.3]) {
        if(y>deck(d)-1.9 || breach(d)) continue
        m.cyl([u,y,-d],.38,.36,rust,'x',12)
        m.cyl([u+s*.19,y,-d],.292,.04,dark,'x',12)
        rusticle([u+s*.13,y-.31,-d],.28+m.rng())
      }
    }
    for(const d of [14,22,28]) {
      const y=deck(d), u=s*(beam(d)-1.43)
      m.cyl([u,y+.43,-d],.53,1.09,iron,'y',14,.38)
      m.cyl([u,y+.97,-d],.64,.18,rust,'y',14)
      m.solid([u,y+.54,-d],.61)
    }
    m.hose([[x,13,-10],[x*.75,15.16,-11],[s*1.72,14.73,-14],[s*2.1,14.48,-20]],.125,iron)
  }
  interior(m,rusticle)
  m.add(growth.finish(),rust,[0,0,0])
  // The foremast lies across the broken bridge and its remaining window frames.
  m.bar([0,13.43,-30],[6.4,19.65,-55],.53,rust,14,.28)
  m.box([3.2,16.54,-42.5],[.88,.88,26.55],[.236,-.25,0])
  m.bar([-3,18.41,-52],[13,18.41,-48],.18,iron)
  m.box([5,18.41,-50],[16.49,.34,.34],[0,-.245,0])
  m.hose([[0,13.77,-30],[-5,11.4,-38],[-10,13,-43],[-3,18.41,-52]],.06,iron)
  for(let i=0;i<46;i++) {
    const x=(m.rng()-.5)*24, z=-121-m.rng()*4
    m.block([x,m.bed(x,z),z],[.29+m.rng()*2.2,.26+m.rng(),3.17],i%3?iron:rust,0,[m.rng()*.52,m.rng()*3,m.rng()])
  }
}
