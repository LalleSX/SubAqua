import { Ocean, rgb } from '../render/ocean.ts'
import { branches, giantKelp, grass, plates, sponges } from './coral.ts'
import { seabed, sites, trench, trenchDistance } from './chart.ts'
import { random, TAU, noise, smooth } from './math.ts'
import type { Terrain } from './terrain.ts'

const palettes = [
  [0xff4a37,0xff7553,0xff9750,0xff485c,0xfe363e],
  [0xff8d13,0xffbe29,0xffd871,0xff7655,0xffab21],
  [0x9648fb,0xff80fb,0xca58ed,0xe044ff,0xa389ff],
  [0xff5398,0xff4266,0xff936a,0xff4c8f,0xeb4c79],
  [0x32e6cf,0x63ffe5,0x51c4ed,0x1af1ea,0x92feff],
]
export function plantReef(ocean: Ocean, ground: Terrain) {
  const rng = random(87945), batch=ground.patches
  const soft=ocean.material('plant',{double:true})
  const coral=ocean.material('reef',{double:true})
  const types=[branches(61),branches(121,false),plates(212),sponges(88)]
  const grasses=[grass(62),grass(50,true),giantKelp(85)]
  batch.simplify(types[0],branches(61,true,true))
  batch.simplify(types[1],branches(121,false,true))
  batch.simplify(types[2],plates(212,true))
  batch.simplify(types[3],sponges(88,true))
  batch.simplify(grasses[0],grass(62,false,true))
  batch.simplify(grasses[1],grass(50,true,true))
  const plant=(type: number, x: number, y: number, z: number, size: number, tone: number, angle: number, lean=0)=>{
    const tint=rgb(palettes[tone][Math.floor(rng()*5)]).multiplyScalar(.91+rng()*.16)
    const w=size*(.87+rng()*.31)
    batch.put(types[type],coral,tint, type===0 ? 57:44,x,y,z,w,size,w,angle,(rng()-.5)*.24,lean)
  }
  const seaweed=(type: number,x: number,y: number,z: number,s: number)=>{
    const c = type===2 ? 0x9dab66 : rng()>.48 ? 0x54d9ae : 0x99de87
    batch.put(grasses[type],soft,c,[34,55,78][type],x,y,z,s,s*(.63+rng()*.65),s,rng()*TAU)
  }

  for (const {x,y,z,size} of ground.ledges) {
    const near=Math.abs(x)<20 && z>-43 && z<14
    const light=smooth(-77,-15,y)
    if (rng() > (near?.96:.61)*(.4+.6*light)) continue
    const a= rng()*TAU
    const s = size*(.43+.56*rng())
    const tint = noise(x*.13+34,z*.13-24)
    const tone = light<.4 ? (rng()>.5?4:2) : tint<.34 ? 2 : tint<.49 ? 0 : tint<.63 ? 1 : 3
    if(rng()<.54) {
      const t=rng()
      const type=t<.18?0:t<.46?1:t<.85?2:3
      plant(type,x,y-.08,z,s,tone,type===0?a*.42-1.04:a,(rng()-.5)*.43)
    } else if (light>.24) {
      seaweed(rng()>.89?1:0,x,y-.05,z,s)
    }
  }

  for(let i=0;i<5150;i++){
    const near=i<410
    const x=(rng()-.5)*(near?58:397),z=(rng()-.5)*(near?66:397)-(near?14:69)
    if (Math.abs(x)<3.8 && z>-41 && z<9) continue
    if(trenchDistance(x,z)<trench.rim+2) continue
    const y=seabed(x,z)
    if(y<-61 && rng()>.17) continue
    if(noise(x*.12,z*.12)<.31 && !near) continue
    const size=.39+rng()*.72
    for(let j=0;j<(near?6:4);j++){
      const tx=x+(rng()-.5)*2.8,tz=z+(rng()-.5)*2.8
      seaweed(rng()>.92 ? 1 : 0,tx,seabed(tx,tz)-.03,tz,size*(.58+rng()*.63))
    }
    if(!near && rng()>.85) plant(Math.floor(rng()*4),x,y,z,size,y<-55?4:Math.floor(rng()*4),rng()*TAU)
  }
  // Strong, separated silhouettes at the mouth of the lagoon.
  for(const [type,x,y,z,size,tone,yaw,roll] of [
    [0,-5.7,-16.1,-.8,1.72,0,.47,-.26],[1,-5.4,-17.2,.23,1.35,1,.4,.14],
    [3,-4.7,-18.48,1.2,1.18,2,.22,-.15],[2,-5.6,-17.8,-1.7,1.2,3,1,-.11],
    [0,-6.8,-16.3,-6.2,1.3,1,-.42,-.19],[1,-7.2,-16.2,-5.6,1.46,3,1,0],
    [0,6.6,-16.73,-3.3,1.82,3,-.48,.41],[2,5.64,-17.95,-1.1,1.05,1,1,0],
    [3,5.11,-18.45,-2.36,1.48,0,1,.29],[1,4.96,-18.55,.61,1.51,2,2,.12],
    [0,8.8,-15.99,-10.4,1.87,0,.31,.05],[0,9.3,-14.5,-11.3,1.4,1,-.35,.17],
    [0,-9,-18.25,-13.8,1.66,3,.43,.12],[3,-7.7,-18.52,-12.1,1.3,0,.24,.1]
  ]) plant(type,x,y,z,size,tone,yaw,roll)

  // Overhanging growth on each side of the arch. These attachment points
  // are sampled from its exposed faces, leaving the central channel clear.
  const coralRng=random(531)
  for(const {x,y,z,front,side} of ground.archLedges) {
    const n=front?1:-1
    const type=coralRng()
    const size=.64+coralRng()*.93
    const color=side>0?0xfd5857:0xff9b37
    if(type<.54) {
      batch.put(types[2],coral,coralRng()>.55?color:0xff7091,49,x,y,z-n*.27,size,size,size,coralRng()*TAU)
    } else {
      const t=type>.78?3:0
      batch.put(types[t],coral,t===3?0xb889fe:color,55,x,y,z-n*.13,size,size,size,coralRng()*.79-.4,n*.97,-side*.54)
    }
  }

  const forest=sites[1].position
  for(let i=0;i<430;i++){
    const a=rng()*TAU, r=7+rng()**.87*54
    const x=forest.x+Math.sin(a)*r,z=forest.z+Math.cos(a)*r
    if (r>21 && noise(x*.057,z*.057)<.37) continue
    const y=seabed(x,z)
    seaweed(2,x,y-.27,z,Math.min(-y/15,.6+rng()*1.04))
    for (let k=0;k<4;k++) {
      const tx=x+(rng()-.5)*4, tz=z+(rng()-.5)*4
      seaweed(1,tx,seabed(tx,tz),tz,.7+rng()*.72)
    }
  }
  for(const [x,z,s] of [[-12,-6,.92],[-15,-10,1.17],[-12.6,-10,.85],[-14,-8,1.06],[13,-14,1.15],[16,-15,.82],[17,-12,1.04],[-8,-24,.64],[11,-23,.86]]){
    seaweed(2,x,seabed(x,z),z,s)
  }
}
