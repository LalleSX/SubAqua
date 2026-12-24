import type { Finish, XYZ } from '../../render/model.ts'
import type { SiteModel } from './site.ts'

export function interior(m:SiteModel,rusticle:(at:XYZ,length:number)=>void) {
  const brass=m.ruin(0xe4ae5e), rust=m.ruin(0xb96236), steel=m.ruin(0x515669)
  const iron=m.ruin(0x613c31), ivory=m.ruin(0xdbcda5), oak=m.ruin(0x8c4d2e), soot=m.ruin(0x201e24)
  const panel=(at:XYZ,size:XYZ,paint:Finish,angle?:XYZ)=>{
    m.block(at,size,paint,0,angle)
    m.box(at,size,angle)
  }

  // Coamings frame real openings through the deck above the hold and boilers.
  for(const [d,w,length,y] of [[23,3.7,12,14.2],[110,4.8,10,10.4]]) {
    const pitch=d===23?-.051:0
    for(const s of [-1,1]) {
      panel([s*w,y+.17,-d],[.24,.63,length],rust,[pitch,0,0])
      panel([0,y+.17+s*length*.5*pitch,-d-s*length*.5],[w*2,.63,.24],iron)
      m.bar([s*w,y+.48-pitch*length*.5,-d+length*.5],[s*w,y+.48+pitch*length*.5,-d-length*.5],.1,brass)
      for(let j=0;j<14;j++) rusticle([s*w,y,-d+(m.rng()-.5)*length],.25+m.rng()*1.4)
    }
  }

  // The split plates curl away from two cross-passages through the hull.
  for(const s of [-1,1]) {
    for(const [d,x] of [[35,10.2],[43,11.5],[89,12.35],[99,12.35]]) {
      const toward=d===35||d===89?-1:1
      for(let k=0;k<5;k++) {
        const angle=(.25+m.rng()*.95)*toward*s
        const reach=.45+m.rng()*1.46
        const p:XYZ=[s*x+Math.sin(angle)*reach*toward*.5,3.62+k*.98,-d+Math.cos(angle)*toward*reach*.5]
        panel(p,[.11,1.02,reach],k%2?steel:rust,[.13,angle,.24*m.rng()])
        rusticle(p,.4+m.rng())
      }
    }

    // Steel frames, steam pipes, and jumbled, banded cargo in the forward hold.
    for(const [d,width] of [[18,4.8],[24,6.4],[30,8.4],[46,10],[54,10],[62,10]]) {
      const x=s*width, y=d<31?13.5:9.9
      panel([x,(y+2)*.5,-d],[.36,y-2,.46],steel)
      m.bar([x,7.3,-d],[s*Math.max(3.75,width*.65),y,-d],.15,rust,5)
      if(s>0&&d>=30) panel([0,y,-d],[width*2,.28,.46],iron)
      if(d<31 || d>46) {
        const w=d<31?2:3.3, h=1.5+m.rng()*1.8, u=x-s*(w*.55+.21)
        panel([u,2.1+h*.5,-d],[w,h,3.7],oak)
        for(const j of [-1,1]) {
          m.block([u,2.1+h*.5,-d+j*1.25],[w+.08,h+.07,.14],steel)
          m.block([u,2.1+h*.5,-d+j*1.89],[.17,Math.hypot(w,h),.1],iron,0,[0,0,Math.atan2(w,h)])
        }
      }
    }
    for(const x of [3.7,4.25]) {
      m.cyl([x*s,9.43,-47],.23,34,steel,'z',10)
      for(let d=31;d<65;d+=4) m.cyl([x*s,9.43,-d],.31,.17,rust,'z',10)
    }
  }

  // Broken bridge and covered promenade. A double-height aisle connects the
  // wheelhouse to the open stairwell, with exposed galleries on either side.
  for(const s of [-1,1]) {
    panel([s*7.26,14.06,-45],[6.68,7.2,.35],iron)
    for(const y of [12.4,15.57]) for(let i=0;i<4;i++) {
      const x=s*(4.84+i*1.57)
      m.block([x,y,-44.8],[1.26,1.84,.12],soot)
      m.block([x,y-.97,-44.64],[1.5,.15,.38],ivory)
      for(let k=0;k<4;k++) rusticle([x+m.rng()-.5,y+.93,-44.65],.3+m.rng()*1.2)
    }
    for(const [a,b] of [[45,65],[65,81],[81,101]]) {
      const gap=a===65?7:0
      panel([s*(gap+11)*.5,17.74,-(a+b)/2],[11-gap,.35,b-a],steel)
      m.block([s*10.86,17.5,-(a+b)/2],[.52,.47,b-a],ivory)
    }
    for(let d=45;d<=101;d+=4) {
      const x=s*10.37
      if(d!==57&&d!==89) {
        panel([x,14,-d],[.34,7.2,.4],ivory)
        m.bar([x,15.77,-d],[x-s*2,17.61,-d],.16,rust,5)
      }
      if(d===101) break
      if(d<53 || (d>61&&d<85) || d>93) {
        panel([x,11,-d-2],[.2,1.32,4],iron)
        m.block([x,11.7,-d-2],[.4,.15,4],brass)
      }
      m.block([x,16.3,-d-2],[.36,.21,4],ivory)
      if(m.rng()>.27) m.block([x,16.9,-d-2],[.19,1.24,.15],rust,0,[.1,0,0])
      for(let k=0;k<8;k++)rusticle([x,16.3,-d-4*m.rng()],.31+m.rng()**3*1.96)
    }
    for(const d of [49,61,83,95]) {
      // The arms of the empty davits still hang over the boat deck.
      const x=s*9.76, tip=s*(11.7+m.rng()*2)
      m.cyl([x,18.55,-d],.42,1.41,iron,'y',10,.26)
      m.hose([[x,18,-d],[x,20.72,-d],[tip,21.5,-d],[tip,20.78,-d]],.17,rust,false,12,6)
      m.box([x,19.18,-d],[.55,2.88,.5])
      m.box([(x+tip)/2,21.2,-d],[Math.abs(tip-x),.61,.43])
      m.cyl([tip,20.65,-d],.25,.25,steel,'z',9)
      m.hose([[tip,20.4,-d],[tip+.35,19.22,-d-.21],[tip-.14,17.1,-d+.18]],.044,iron,false,9,5)
    }
    const x=s*5.7
    m.cyl([x,11.34,-48],.3,1.8,brass,'y',12,.21)
    m.cyl([x,12.24,-48],.78,.41,brass,'z',20)
    m.cyl([x,12.24,-47.77],.65,.06,ivory,'z',20)
    m.bar([x,12.24,-47.66],[x-s*.36,12.64,-47.66],.067,soot)
    m.box([x,11.75,-48],[1.22,2.59,.55])
    for(const d of [54,89]) {
      // Ventilators and the buckled covers of the skylights.
      panel([s*4.8,18.19,-d],[4.3,.57,6.6],rust)
      m.block([s*4.8,18.5,-d],[3.92,.1,6.2],soot)
      for(let j=-4;j<=4;j++) if(m.rng()>.18) {
        m.block([s*4.8,18.63,-d+j*.68],[4.1,.12,.43],iron,0,[m.rng()*.82,.06,0])
      }
      const u=s*7.42
      m.cyl([u,18.92,-d-2],.54,2.04,ivory,'y',14)
      m.cyl([u,19.96,-d-1.6],.56,1.35,rust,'z',14,.93)
      m.cyl([u,19.96,-d-.92],.79,.05,soot,'z',14)
      m.box([u,19.29,-d-1.69],[1.23,2.78,1.54])
    }
  }

  // Remnants of the patterned linoleum and the two stair flights around
  // the open shaft. The undercroft beneath the clock remains navigable.
  const tile=m.ocean.material('ruin',{pattern:`
    vec2 grid=(localPos.xz+vec2(.5,0.))*.97;
    vec2 f=abs(fract(grid)-.5);
    float edge=max(f.x,f.y);
    float star=min(f.x,f.y)+edge*.36;
    float border=abs(abs(localPos.x)-6.);
    float ink=step(star,.19)+step(.399,edge)*step(edge,.45)+step(border,.31);
    paint=mix(paint,vec3(.11,.205,.207),min(1.,ink)*smoothstep(.19,.62,shape+.14*grains));
  `})
  m.block([0,2.137,-80],[22,.055,36],[tile,0xd7b881])
  for(const s of [-1,1]) {
    const x=s*4.85
    for(let i=0;i<32;i++) {
      const y=2.2+i*.26, z=-65.6-i*.485
      m.block([x,y,z],[3.59,.3,.53],i%7===1?iron:oak)
      m.block([x,y+.14,z+.24],[3.6,.083,.086],brass)
      if(i%2===0) {
        const u=x-s*1.67
        m.bar([u,y,z],[u,y+1.23,z],.081,steel,6)
        m.ring([u,y+.67,z-.44],.39,.047,brass,'x',9)
      }
    }
    panel([x,6.17,-73.14],[3.6,.38,17.64],iron,[.492,0,0])
    const u=x-s*1.67
    m.bar([u,3.4,-65.6],[u,11.56,-80.67],.133,brass)
    m.box([u,7.48,-73.14],[.24,1.32,17.34],[.492,0,0])
    m.cyl([u,2.99,-65.31],.32,1.64,oak,'y',8,.19)
    m.orb([u,3.84,-65.31],[.32,.32,.32],brass,10)
    for(const d of [65,81]) {
      const p=6.9*s
      panel([p,13.93,-d],[.62,7.54,.6],oak)
      m.block([p,17.41,-d],[1.05,.51,1.04],brass)
      m.bar([p,15.05,-d],[p*.62,17.64,-d],.19,brass,6)
    }
    m.bar([s*6.96,17.9,-65],[s*6.96,17.9,-81],.21,rust)
    for(let d=66;d<=80;d+=3) {
      m.hose([[s*6.9,17.9,-d],[s*6.2,19.15,-d-.21],[s*(3+m.rng()*2),20.01,-d+.55]],.094,iron,false,6,6)
    }
  }
  panel([0,13.08,-81.4],[13.74,9,.62],oak)
  m.block([0,9.84,-80.99],[14.2,.52,.34],brass)
  m.cyl([0,13.72,-80.99],2.14,.36,brass,'z',30)
  m.cyl([0,13.72,-80.8],1.84,.16,ivory,'z',30)
  m.ring([0,13.72,-80.64],1.91,.068,oak,'z',30)
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6
    m.block([1.51*Math.sin(a),13.72+1.51*Math.cos(a),-80.67],[.13,.37,.11],iron,0,[0,0,-a])
  }
  m.bar([0,13.72,-80.56],[.91,14.15,-80.56],.079,iron)
  m.bar([0,13.72,-80.56],[1.09,12.98,-80.56],.063,iron)
  for(let i=0;i<40;i++)rusticle([m.rng()*13-6.5,17.4,-80.94],.25+m.rng()**2*2.7)

  // Pillars and battered dinner tables frame the central aisle.
  for(const s of [-1,1]) {
    for(const d of [61,66,79,84,89,99]) {
      const x=8.85*s
      m.cyl([x,6.1,-d],.38,8.2,ivory,'y',10,.32)
      m.box([x,6.1,-d],[.82,8.2,.82])
      for(const y of [2.4,9.9]) {
        m.cyl([x,y,-d],.76,.42,brass,'y',8,.66)
        m.cyl([x,y+.32,-d],.58,.21,oak,'y',10)
      }
      m.bar([x,8,-d],[x*.66,10.2,-d],.19,ivory,6)
    }
    for(const d of [83,88,100]) {
      const x=s*(5.2+m.rng()*1.34)
      m.cyl([x,2.94,-d],.32,1.56,oak,'y',10,.21)
      m.cyl([x,3.7,-d],1.79,.19,oak,'y',16)
      m.cyl([x,3.83,-d],1.76,.094,ivory,'y',16)
      m.box([x,3.01,-d],[3.32,1.86,3.32])
      for(let i=0;i<5;i++) {
        const a=i*1.26, u=Math.sin(a), v=Math.cos(a)
        if(m.rng()>.32) m.cyl([x+u*1.32,3.91,-d+v*1.32],.32,.055,ivory,'y',9)
        if(m.rng()<.41) continue
        m.block([x+u*2.09,3.02,-d+v*2.09],[.86,.19,.95],iron,0,[0,a,.1])
        m.block([x+u*2.54,3.24,-d+v*2.54],[.88,2.14,.16],oak,0,[0,a,.08])
        m.solid([x+u*2.54,3.26,-d+v*2.54],.41,1.09,.34)
      }
    }
  }

  // Furnace doors and riveted steam drums remain visible through the break.
  for(const s of [-1,1]) {
    for(const d of [105,115]) {
      const x=s*7.64
      m.cyl([x,5.51,-d],3.44,6.32,steel,'z',20)
      m.box([x,5.51,-d],[6.35,6.35,6.34])
      for(const k of [-1,1]) {
        const z=-d+k*3.22
        m.cyl([x,5.51,z],3.41,.2,iron,'z',24)
        m.ring([x,5.51,z+k*.11],3.01,.14,rust,'z',22)
        for(let i=-1;i<2;i++) {
          const u=x+i*1.7
          m.cyl([u,4.44,z+k*.31],.72,.44,soot,'z',12)
          m.ring([u,4.44,z+k*.51],.69,.097,brass,'z',12)
          m.bar([u-.24,4.44,z+k*.54],[u+.24,4.44,z+k*.54],.077,rust,6)
        }
        m.cyl([x,6.76,z+k*.44],.57,.79,steel,'z',12)
      }
      m.hose([[x,8.2,-d],[x,9.21,-d],[s*3.74,9.44,-d],[s*3.62,7.45,-d]],.26,rust,false,9,7)
      m.box([s*3.65,8.37,-d],[.54,2.04,.53])
    }
    for(let i=0;i<10;i++) {
      const x=s*(2.85+i*.97), z=-121-m.rng()*3.92
      m.bar([x,10.2,-120.88],[x+.48*m.rng(),9+m.rng()*2,z],.12,rust,5)
      rusticle([x,10.01,-121],.36+m.rng()*2.36)
    }
  }
}
