import { CanvasTexture, PlaneGeometry, Vector3 } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import type { Finish, XYZ } from '../../render/model.ts'
import { TAU } from '../math.ts'
import type { SiteModel } from './site.ts'

export function stern(m:SiteModel) {
  const shell=m.ruin(0x584344), rust=m.ruin(0xb3592d), iron=m.ruin(0x3e3332)
  const salt=m.ruin(0xbca385), brass=m.ruin(0xc49356), black=m.ruin(0x171820)
  const slab=(at:XYZ,size:XYZ,paint:Finish,tilt?:XYZ)=>{
    m.block(at,size,paint,0,tilt)
    m.box(at,size,tilt)
  }
  const crust=new Sculpt()
  function fringe(a:XYZ,b:XYZ,count:number) {
    const start=new Vector3(...a),end=new Vector3(...b)
    for(let i=0;i<count;i++) {
      const p=start.clone().lerp(end,m.rng())
      const r=.036+.115*m.rng(), h=.13+2.42*m.rng()**3
      crust.tube([p,p.clone().add(new Vector3(.06,-h*.35,0)),p.clone().add(new Vector3(0,-h,.07))],
        [r,r*.76,.012],[0x622814,0xbb5c2c,0x793824],5)
    }
  }

  // Torn plates, exposed frames and the split double bottom at the break.
  slab([0,.6,-155],[25.6,1.8,34],iron)
  for(let i=0;i<52;i++) {
    const x=m.rng()*26-13, z=-128-9*m.rng()
    m.block([x,.11,z],[.34+m.rng()*2,.14+m.rng()*.51,3.8],i%3?iron:rust,0,[m.rng()*.32,m.rng()*3,.14])
  }
  for(const s of [-1,1]) {
    for(let i=0;i<9;i++) {
      const x=s*(4+i*1.1), d=131+m.rng()*5, h=1.6+m.rng()**2*5
      m.bar([x,.9,-140],[x+s*m.rng(),h,-d],.22,iron,5,.11)
      slab([x,h*.5,-(d+140)/2],[1.18,.24,Math.hypot(140-d,h)],i%2?rust:shell,[-Math.atan2(h,140-d),0,.41*m.rng()])
    }
    // Both sides have an open cross-passage through the torn cargo hold.
    for(const d of [140,145,150,155,159,168,171]) {
      const x=s*12.7, h=9+5*m.rng(), lean=(m.rng()-.5)*.24
      slab([x,h*.5,-d],[.48,h,.63],rust,[0,0,lean])
      m.bar([x,1.6,-d],[s*10.8,4.6,-d],.22,iron)
      const tip=x-Math.sin(lean)*h*.5
      m.bar([tip,h,-d],[tip+s*.76,h+.6,-d+m.rng()*2],.18,iron,6,.086)
    }
    for(const [d,h,span] of [[147,4,18],[155,8,7],[169.9,10,4.3]]) {
      slab([s*12.64,h*.5,-d],[.28,h,span],shell)
    }
    slab([s*11.16,10.88,-163.5],[3.75,.41,17],shell,[.12,0,-s*.13])
    fringe([s*12.98,9.7,-155],[s*12.98,11.67,-172],41)
    for(let i=0;i<6;i++) {
      const d=157+i*2.5
      m.bar([s*9.24,10.35+.12*(d-157),-d],[s*12.85,10.07+.12*(d-157),-d],.15,rust)
    }
    m.hose([[s*13,10,-155],[s*14.1,8.52,-162],[s*12.9,11.75,-171]],.087,iron)

    // Reciprocating engines. The crossheads and connecting rods are exposed
    // between the A-frames, above each of the two wing shafts.
    const x=s*7
    slab([x,2.4,-148.5],[6.3,1.9,19.5],shell)
    m.cyl([x,4.1,-149],.63,20,iron,'z',16)
    m.cyl([x,4.1,-139],1.22,.42,rust,'z',20)
    m.cyl([x,4.1,-138.76],.83,.12,black,'z',20)
    for(let j=0;j<10;j++) {
      const a=TAU*j/10
      m.cyl([x+Math.cos(a),4.1+Math.sin(a),-138.76],.087,.16,brass,'z',6)
    }
    for(let i=0;i<4;i++) {
      const z=-141.8-4.45*i, r=[1.54,1.83,2.07,2.07][i]
      const h=14.85-(s<0&&i>1?1.57:0)
      m.box([x,h*.5+1.6,z],[5.41,h-2.25,4.49])
      for(const side of [-1,1]) {
        m.bar([x+side*2.55,3.2,z],[x+side*1.31,h-3.1,z],.41,iron,6,.26)
        m.bar([x+side*2.11,6.1,z],[x+side*1.65,h-5,z-2.2],.14,rust)
        m.cyl([x+side*1.02,9.35,z],.16,5.55,brass,'y',8)
      }
      const crank=x+1.2*Math.sin(i*1.57+s)
      m.cyl([x,4.1,z],1.53,.61,shell,'z',16)
      m.bar([crank,4.4,z+.37],[x,7.88,z],.37,rust,10,.23)
      m.cyl([crank,4.4,z+.51],.51,.58,brass,'z',12)
      m.block([x,7.88,z],[2.43,.97,1.26],shell)
      m.cyl([x,9.7,z],.42,3.81,salt,'y',12)
      m.cyl([x,h-1.6,z],r,3.36,shell,'y',20)
      for(const y of [h-3.1,h-.26,h]) m.cyl([x,y,z],r+.16,.22,rust,'y',20)
      m.cyl([x,h+.14,z],r*.78,.21,iron,'y',20)
      for(let j=0;j<12;j++) {
        const a=TAU*j/12
        m.cyl([x+r*Math.cos(a),h+.16,z+r*Math.sin(a)],.102,.22,brass,'y',6)
      }
      m.hose([[x,h-.6,z],[x-s*2,h-.6,z],[x-s*2.55,h-1.1,z],[x-s*2.58,9,z]],.26,rust,false,12)
      fringe([x-s*r,h-3.19,z-.85],[x-s*r,h-3.19,z+.85],9)
    }
    for(const y of [6.45,8.75]) {
      m.bar([s*4.32,y,-139],[s*4.32,y,-158.3],.21,rust)
      for(const z of [-141,-147,-153,-157]) m.cyl([s*4.32,y,z],.32,.22,iron,'z',10)
      const z=y<7?-144:-152
      m.cyl([s*3.93,y,z],.15,1.02,iron,'x',10)
      m.ring([s*3.45,y,z],.61,.086,rust,'x',16)
      for(let i=0;i<3;i++) {
        const a=Math.PI*i/3
        m.bar([s*3.45,y-.61*Math.sin(a),z-.61*Math.cos(a)],[s*3.45,y+.61*Math.sin(a),z+.61*Math.cos(a)],.06,brass,5)
      }
      m.solid([s*3.61,y,z],.29,.68,.68)
    }
    slab([s*5.45,10,-148.5],[3.34,.26,19.3],iron)
    fringe([s*3.77,10,-139],[s*3.77,10,-158],39)
    m.hose([[s*10.8,2,-140],[s*10.81,10.4,-140],[s*10.19,12,-141.31],[s*10.35,12,-151],[s*9.1,12,-155]],.46,rust)
    m.box([s*10.72,6.6,-140],[.91,9.5,.91])
    m.box([s*10.3,12,-147.5],[.92,.93,15])
  }
  // A buckled catwalk spans the engines. Leave the space aft of it
  // completely open so the sub can surface between the cylinder heads.
  slab([0,10.64,-143],[8.46,.29,1.9],iron,[0,0,.14])
  fringe([-4.16,10.05,-142.1],[4.16,11.21,-142.1],19)
  for(const z of [-142.1,-143.9]) {
    m.box([.12,11.22,z],[8.02,1.12,.17],[0,0,.14])
    for(const x of [-3.8,-1.9,0,1.9,3.8]) {
      const y=10.64+x*.14
      m.bar([x,y,z],[x+.26,y+1.14,z],.081,rust)
    }
    m.hose([[-3.54,11.25,z],[-.61,11.05,z],[.26,11.78,z],[4.06,12.31,z]],.068,salt)
  }

  // The counter curves up over the screws. Its underside is open all the
  // way from the steering post to the tops of the wing propeller blades.
  const skin=new Sculpt()
  const stations=[[172,12.95,0],[174,12.4,4],[177,11.43,7.94],[181,9.93,9.13],
    [184,8.18,9.59],[186,6.49,9.82],[187.6,4.39,10.15],[188.64,2.35,10.43],[189,0,10.52]]
  for(let i=1;i<stations.length;i++) {
    const [a,w,y]=stations[i-1], [b,v,h]=stations[i]
    const mid=(a+b)*.5
    m.box([0,7+(y+h)*.25,-mid],[w+v,14-(y+h)*.5,b-a])
    for(const [j,color] of [0x815339,0x312c29].entries()) {
      const k=skin.vertices.length/3, u=j?y:14, t=j?h:14
      for(const [x,l,d] of [[-w,u,a],[w,u,a],[v,t,b],[-v,t,b]]) skin.point(x,l,-d,color)
      skin.quad(k,k+1,k+2,k+3)
    }
    for(const s of [-1,1]) {
      const bands=[0,12.98,13.3,14]
      for(const [j,color] of [0x564144,0xb98545,0x7d6250].entries()) {
        const k=skin.vertices.length/3
        for(const [d,u,l] of [[a,w,j?bands[j]:y],[a,w,bands[j+1]],[b,v,bands[j+1]],[b,v,j?bands[j]:h]]) {
          skin.point(s*u,l,-d,color)
        }
        skin.quad(k,k+1,k+2,k+3)
      }
      m.bar([s*w,y,-a],[s*v,h,-b],.17,iron)
      m.bar([s*w,14,-a],[s*v,14,-b],.124,rust)
      fringe([s*w,14,-a],[s*v,14,-b],12)
      if(s>0&&i>2&&i<6) continue
      const r=15.34-.18*Math.cos(a)
      m.bar([s*w,14,-a],[s*w,r,-a],.082,rust)
      for(const drop of [.73,0]) m.bar([s*w,r-drop,-a],[s*v,15.34-.18*Math.cos(b)-drop,-b],.063,salt)
      m.solid([s*(v+w)*.5,14.58,-mid],.28+Math.abs(w-v)*.5,.75,(b-a)*.53)
    }
  }
  m.add(skin.finish(),shell,[0,0,0])
  slab([0,7.57,-172],[25.88,12.83,.38],shell)
  for(let i=-5;i<=5;i++) {
    const x=2.3*i
    m.block([x,7.66,-171.74],[.21,12.55,.29],iron)
    if(i===5) break
    m.cyl([x+1.15,11.4,-171.79],.46,.16,black,'z',14)
    m.ring([x+1.15,11.4,-171.69],.46,.079,rust,'z',12)
  }
  for(let i=0;i<3;i++) {
    const y=3.4+i*.44
    m.hose([[-12,y,-171.5],[2,y,-171.5],[6,y+.94,-171.5],[7,y+4.8,-171.5],[9,y+6,-171.5]],.16,i%2?brass:rust)
  }
  fringe([-12.9,13.8,-171.67],[12.9,13.8,-171.67],66)
  for(const s of [-1,1]) {
    // Steam winches, fairleads and the snapped after docking bridge.
    const x=s*5
    slab([x,14.64,-179],[4.4,1.27,2.3],iron)
    m.cyl([x,15.46,-179],.82,3.84,shell,'x',16)
    for(const t of [-1,1]) {
      m.cyl([x+t*1.57,15.46,-179],1.12,.34,rust,'x',18)
      m.cyl([x+t*2.07,15.46,-179],.48,.78,brass,'x',12)
      m.cyl([s*3.7+t*.61,14.59,-185],.41,1.24,iron,'y',12)
      m.cyl([s*3.7+t*.61,15.24,-185],.53,.19,rust,'y',12)
    }
    m.box([x,15.46,-179],[4.41,1.86,1.83])
    m.box([s*3.7,14.68,-185],[2.15,1.37,.91])
    for(let j=0;j<11;j++) m.cyl([x-.94+j*.18,15.46,-179],.91,.132,iron,'x',16)
    m.hose([[x,16.23,-179],[x+s*.42,14.13,-181],[s*4.88,14.09,-185],[s*3.7,14.2,-185.47]],.093,shell)
    for(let i=0;i<4;i++) {
      const u=s*(2.5+i*2.4),h=17.36-u*.17
      slab([u,(h+14)*.5,-174],[.35,h-14,.38],rust)
    }
    m.bar([s*2.41,17.42-s*.45,-174],[s*11.35,17.34-s*1.93,-174],.22,iron)
    for(let i=0;i<6;i++) {
      const d=172.8+i*2.1, k=stations.findIndex(([z])=>z>d)
      const [a,w]=stations[k-1], [b,v]=stations[k]
      const u=w+(v-w)*(d-a)/(b-a)
      m.cyl([s*u,11.94,-d],.38,.29,rust,'x',14)
      m.cyl([s*(u+.17),11.94,-d],.285,.14,black,'x',14)
    }
  }
  slab([0,17.36,-174],[21.5,.32,2.11],iron,[0,0,-.17])
  fringe([-10.6,19.16,-173],[10.6,15.56,-173],44)
  m.add(crust.finish(),rust,[0,0,0])

  const sign=document.createElement('canvas')
  sign.width=768;sign.height=224
  const ctx=sign.getContext('2d')!
  ctx.textAlign='center'
  ctx.font='bold 114px serif'
  ctx.fillText('T I T A N I C',384,105,734)
  ctx.font='bold 66px serif'
  ctx.fillText('L I V E R P O O L',384,194,734)
  const letters=m.ocean.material('ruin',{decal:new CanvasTexture(sign),pattern:`
    if(texture(decal,vUv).a<.45 || grains+.37*veins<.53) discard;
    paint=vec3(.93,.73,.41)*(.55+.55*veins);
  `})
  const name=new PlaneGeometry(6.52,1.91,32,1)
  const pos=name.getAttribute('position')
  for(let i=0;i<pos.count;i++) {
    const x=Math.abs(pos.getX(i))
    pos.setZ(i,-(.153*Math.min(2.35,x)+.51*Math.max(0,x-2.35)))
  }
  m.add(name,[letters,0xffffff],[0,11.88,-189.06],[0,Math.PI,0])

  // Sweep a foil section out from the hub, twisting and thinning it towards
  // the rounded blade tips. The two outboard screws have opposite pitches.
  const blades=new Sculpt()
  const bronze=m.ocean.material('ruin',{double:true,gloss:.51,pattern:`
    float patina=smoothstep(.51,.68,.58*shape+.23*veins+.19*grains);
    paint=mix(vColor,vec3(.061,.244,.191),patina)*(.61+.78*grains);
  `})
  for(const s of [-1,0,1]) {
    const x=s*7.42,y=s?4.13:3.72,z=s?-182.85:-183.97,r=s?3.79:2.86
    m.cyl([x,y,z+6],.54,12,iron,'z',14)
    m.box([x,y,z+6],[1.11,1.11,12])
    m.cyl([x,y,z],.92,1.92,[bronze,0xc6893d],'z',24)
    m.cyl([x,y,z-1.22],.42,.77,[bronze,0xe4ac61],'z',16,.84)
    m.box([x,y,z-.32],[1.87,1.88,2.45])
    if(s) {
      m.bar([x,y,-180],[s*9.4,9.23,-179.3],.36,rust,10,.58)
      m.box([s*8.41,6.76,-179.65],[.87,5.61,.86],[.13,0,-s*.37])
    }
    for(let k=0;k<3;k++) {
      const a=k*TAU/3+.26+s*.48,c=Math.cos(a),b=Math.sin(a)
      for(let j=0;j<15;j++) {
        const t=Math.sin(Math.PI*j/30), span=r*(.16+.84*t)
        const chord=.31*r*Math.sqrt(1-(1.4*t-.4)**2)*(.54+.72*t)
        const twist=(s||1)*(.73-.48*t), sweep=(s||1)*.16*r*t*t
        const start=blades.vertices.length/3
        for(let l=0;l<12;l++) {
          const u=TAU*l/12, v=chord*Math.cos(u), w=.24*Math.sqrt(1-t)*Math.sin(u)
          const offset=sweep+v*Math.cos(twist)-w*Math.sin(twist)
          blades.point(x+c*span-b*offset,y+b*span+c*offset,z+v*Math.sin(twist)+w*Math.cos(twist),j<2?0xa8662f:0xd9a05c)
        }
        if(j) blades.bridge(start-12,start,12)
      }
      const tip=blades.point(x+c*r-b*(s||1)*.16*r,y+b*r+c*(s||1)*.16*r,z,0xd9a05c)
      for(let l=0;l<12;l++) blades.indices.push(tip-12+l,tip-12+(l+1)%12,tip)
      m.box([x+c*r*.57,y+b*r*.57,z],[.86*r,.51*r,1.02],[0,0,a])
    }
  }
  m.add(blades.finish(),[bronze,0xffffff],[0,0,0])
  m.cyl([0,5.04,-186.45],.56,10.29,rust)
  slab([0,4.76,-188.81],[.81,8.77,5.1],shell,[.13,0,0])
  for(const y of [1.32,3.49,5.66,7.83]) {
    m.cyl([0,y,-186.45],.83,.57,iron)
    m.block([0,y,-188.7],[.98,.32,4.77],rust)
  }
}
