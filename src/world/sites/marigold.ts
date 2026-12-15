import { CanvasTexture, Mesh, PlaneGeometry } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import type { Finish, XYZ } from '../../render/model.ts'
import { TAU } from '../math.ts'
import type { SiteModel } from './site.ts'

export function marigold(m:SiteModel) {
  m.scene.rotation.set(-.234,-.24,-.202,'YXZ')
  const salt=m.ruin(0xd0c49f), steel=m.ruin(0x596976), tar=m.ruin(0x151f2c)
  const rust=m.ruin(0xab4930), trim=m.ruin(0xeca44b), glass=m.ruin(0x092331)
  const hull = m.ocean.material('ruin',{double:true,pattern:`
    vec2 side = localPos.zy;
    float streak=noise(side*vec2(.72,.098));
    float flakes=noise(side*vec2(2.4,.53));
    paint = mix(paint, vec3(.54,.185,.064),smoothstep(.59,.82,streak+.24*flakes));
    if(localPos.y<.85) paint=mix(paint,vec3(.11,.246,.14),.44*streak);
  `})
  const stations=[
    // station, half beam, sheer
    [-17.2,.09,6.51],[-15.3,1.77,6.04],[-12.6,3.35,5.49],[-9,4.27,5.11],
    [-6.4,4.61,4.91],[-2.2,4.73,4.88],[4,4.76,4.88],[9,4.55,4.91],[12.9,3.84,5.01],[14.5,2.01,5.12],[14.91,.05,5.12]
  ]
  const sections=[[-3.4,.2],[-1.42,.65],[1,.93],[1.38,.95],[3.69,1],[4.02,1],[4.58,1],[4.75,.978]]
  const paint=[0x4f3027,0x90412e,0xd4592a,0x243849,0xdec7a0,0x24485b,0x9b4833]
  const skin=new Sculpt()
  for(let i=1;i<stations.length;i++){
    const [z0,b0,y0]=stations[i-1], [z1,b1,y1]=stations[i]
    for(const s of [-1,1]){
      const vertex=(k:number,j:number,color:number) => {
        const [z,b,y]=stations[k], [h,width]=sections[j]
        skin.point(s*b*width,h<1.38?h:h+y-4.9,z,color)
      }
      for(let j=0;j<sections.length-1;j++){
        const start=skin.vertices.length/3
        vertex(i-1,j,paint[j]);vertex(i-1,j+1,paint[j]);vertex(i,j+1,paint[j]);vertex(i,j,paint[j])
        skin.quad(start,start+1,start+2,start+3)
      }
      const bow:XYZ=[s*b0,y0-.15,z0], end:XYZ=[s*b1,y1-.15,z1]
      m.bar(bow,end,.104,steel)
      // Some guard rails are missing where the hull tore open.
      if ((s<0 && (i===6 || i===7)) || i===9) continue
      m.bar(bow,[s*b0,y0+.91,z0],.055,rust)
      for (const h of [.46,.91]) m.bar([s*b0,y0+h,z0],[s*b1,y1+h,z1],.047,salt)
    }
    const start=skin.vertices.length/3
    for(const [x,y,z] of [[-b0,y0,z0],[b0,y0,z0],[b1,y1,z1],[-b1,y1,z1]]) skin.point(x,y-.15,z,0x90684c)
    skin.quad(start,start+1,start+2,start+3)
    const deck=(y0+y1)/2-.15
    m.box([0,deck-3.49,(z0+z1)/2],[b0+b1,7,z1-z0])
  }
  m.add(skin.finish(),[hull,0xffffff],[0,0,0])

  // Portholes, fenders, mooring posts and the faded ship's name.
  const text=document.createElement('canvas')
  text.width=768;text.height=112
  const ctx=text.getContext('2d')!
  ctx.fillStyle='#ffedb5'
  ctx.font='700 91px sans-serif'
  ctx.textAlign='center'
  ctx.fillText('M A R I G O L D',384,91,730)
  const letters=m.ocean.material('ruin',{decal:new CanvasTexture(text),pattern:`
    if (texture(decal,vUv).a<.45 || noise(p.zy*1.58)<.19) discard;
    paint=vec3(.96,.91,.73);
  `})
  for(const s of [-1,1]) {
    const name=new Mesh(new PlaneGeometry(5.24,.78),letters)
    name.position.set(s*4.74,2.8,.65)
    name.rotation.y=s*Math.PI/2
    m.scene.add(name)
    for (const z of [-11.3,-9.6,-7.7,-5.7,-3.76,5.3,7.23,9.3,11.4]) {
      const i=stations.findIndex(([k])=>k>z)
      const [a,b,y]=stations[i-1], [c,d]=stations[i]
      const x=s*(b+(d-b)*(z-a)/(c-a))*.986
      m.cyl([x,y-2.03,z],.41,.2,tar,'x',22)
      m.ring([x+.12*s,y-2.03,z],.376,.068,trim,'x',24)
      m.cyl([x+s*.131,y-2.03,z],.32,.014,glass,'x',20)
    }
    for(const z of [-6.28,7.9]){
      const x=s*4.74
      m.ring([x,3.49,z],.63,.179,tar,'x',24)
      m.hose([[x,3.96,z],[s*4.57,5.63,z+.3],[s*3.86,5,z+.49]],.056,rust)
    }
    for (const z of [-10.2,10.9]) {
      m.cyl([s*2.7,5.2,z],.22,.95,steel)
      m.cyl([s*2.7,5.7,z],.34,.08,steel)
    }
  }

  // Two deckhouses. The side passage and the space under the bow rigging stay open.
  const room=(at:XYZ,size:XYZ,color:Finish)=>{
    m.block(at,size,color,.14)
    m.box(at,size)
  }
  room([0,6.24,2.49],[5.77,3.2,10.8],salt)
  room([0,7.85,2.4],[6.68,.22,11.79],rust)
  room([0,9.06,-.4],[5.9,2.33,5.42],salt)
  room([0,10.28,-.45],[6.74,.33,6.24],steel)
  for(const s of [-1,1]) {
    for(let i=0;i<4;i++) {
      m.block([s*2.964,9.29,-2.36+i*1.28],[.1,1.14,1.07],glass)
      m.block([s*2.914,6.66,-1.97+i*1.97],[.12,.93,1.15],glass)
    }
    m.block([s*2.91,6.04,6.19],[.16,2.49,1.32],rust,.065)
    m.cyl([s*3.025,6.62,6.19],.29,.077,glass,'x',16)
    m.ring([s*3.065,6.62,6.19],.271,.042,trim,'x',18)
    m.bar([s*3.19,7.94,-3.21],[s*3.19,8.85,-3.21],.046,steel)
    m.bar([s*3.19,8.85,-3.21],[s*3.19,8.85,7.96],.052,steel)
    for(let z=-2; z<8.5; z+=2) m.bar([s*3.19,7.94,z],[s*3.19,8.85,z],.045,rust)
  }
  for(let i=-2;i<=2;i++) m.block([i*1.12,9.28,-3.134],[.94,1.14,.122],glass)
  for(const y of [5.15,7.22,8.34,9.99]) m.block([0,y,y<8?2.54:-.42],y<8?[5.92,.1,10.95]:[6.04,.1,5.49],rust)
  for(let i=0;i<12;i++){
    m.bar([-.4,5.03+i*.41,7.99],[.4,5.03+i*.41,7.99],.042,steel)
  }
  for (const s of [-1,1]) m.bar([s*.4,4.81,7.99],[s*.4,10.05,7.99],.057,steel)
  m.cyl([0,10.42,5.44],1.27,5.03,rust,'y',28,1.13)
  m.cyl([0,11.4,5.44],1.23,.86,salt)
  m.cyl([0,12.72,5.44],1.18,.92,tar)
  m.cyl([0,13.21,5.44],1.25,.17,steel)
  m.cyl([0,13.31,5.44],1.01,.04,tar)
  m.box([0,10.69,5.44],[2.25,5.28,2.25])

  // The winch cables still sag from the foremast to the bow.
  m.bar([0,5,-8.7],[.52,17,-8.1],.24,rust,12,.092)
  m.box([.26,11,-8.4],[.4,12,.4],[.05,0,-.044])
  m.bar([-3.45,14.61,-8.24],[3.92,14.61,-8.24],.1,steel)
  for(const s of [-1,1]){
    m.hose([[s*3.21,14.61,-8.24],[s*2.21,9.9,-11.2],[s*1.17,6.03,-15.86]],.036,tar)
    m.hose([[.52,16.91,-8.14],[s*1.74,12.51,-5.3],[s*2.75,10.39,-2.8]],.037,tar)
  }
  m.hose([[.52,16.91,-8.14],[0,14.04,-3.6],[0,14.76,.18]],.044,tar)
  m.cyl([0,12.5,.18],.099,4.6,rust)
  m.bar([-1.81,13.6,.18],[1.81,13.6,.18],.11,salt)
  m.orb([.52,17,-8.1],[.14,.22,.14],m.pulse(0xff984d))
  m.flare([.52,17,-8.1],2.5,0xff682f)

  for(let i=0;i<44;i++) {
    const a=TAU*m.rng(),z=-6+m.rng()*12
    const x=Math.sign(Math.cos(a))*(3.11+1.23*m.rng())
    for(let k=0;k<6;k++) {
      const y=4.81+m.rng()*.39
      m.bar([x,4.62,z],[x+.32*Math.sin(k),y+.32,z+.33*Math.cos(k)],.077,m.reef(i%2?0xfb7b43:0xce64a7),6,.021)
    }
  }
}
