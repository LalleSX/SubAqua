import { CatmullRomCurve3, Vector3 } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import type { XYZ } from '../../render/model.ts'
import { rgb } from '../../render/ocean.ts'
import { smooth, TAU } from '../math.ts'
import type { SiteModel } from './site.ts'

export function whalefall(m:SiteModel) {
  m.scene.rotation.y=1.29
  const ivory=m.ruin(0xf2e5b6), ochre=m.ruin(0xb9a172), dark=m.ruin(0x675341)
  const frame=new Sculpt()
  // The rib cage is tilted downslope. The articulated spine follows its crown
  // and sinks back into the sand at the tail.
  const crown=(z:number)=>.84+9.32*Math.exp(-((z-.32)**2)/116)
  for(let i=0;i<30;i++){
    const z=-9.2+1.16*i
    const y=crown(z)+m.bed(0,z), x=.28*Math.sin(i*.48)
    const w=1.11-smooth(8,30,i)*.76
    m.cyl([x,y,z],w*.72,.89,ivory,'z',11)
    m.cyl([x,y,z+.48],w*.764,.183,ochre,'z',11)
    m.cyl([x,y,z-.48],w*.764,.184,ochre,'z',11)
    m.bar([x,y+.47*w,z],[x+.09,y+w*1.67,z+.46],.34*w,ivory,8,.112*w)
    m.solid([x,y,z],w*.81,w*1.04,.76)
    for(const s of [-1,1]) {
      m.bar([x+s*.37*w,y,z],[x+s*w*1.4,y-.46,z-.07],w*.39,ivory,9,.227*w)
      if(i<2 || i>=16 || (i===6 && s>0)) continue
      const r=2.86+2.94*Math.sin((i-1)/15*Math.PI)
      const foot=m.bed(s*r*.76,z-.24)
      const broken=(i===11 && s<0)||(i===3 && s>0)
      const arc=new CatmullRomCurve3([
        new Vector3(x+s*w*.9,y-.13,z),new Vector3(s*r*.67,y-1.09,z+.12),
        new Vector3(s*r,y*.67+foot*.33,z+.24),new Vector3(s*r*.972,y*.35+foot*.65,z+.33),
        new Vector3(s*r*.73,foot-.51,z+.12)
      ])
      const path=arc.getPoints(20).slice(0,broken?10:21)
      frame.tube(path,path.map((_,j)=>.32-.11*j/20+.085*Math.cos(j*.46)),
        path.map((_,j)=>rgb(0xf8e8b6).multiplyScalar(.69+.19*Math.sin(j/9)+.12*m.rng())),10)
      for(let j=0;j<path.length;j+=2) m.solid(path[j].toArray(),.31)
      if(broken) m.orb(path.at(-1)!.toArray(),[.22,.31,.22],dark)
    }
  }
  m.add(frame.finish(),ivory,[0,0,0])
  // Skull, eye sockets, long tapered jaws and a pair of collapsed flippers.
  const nose=-11.2, root=m.bed(0,nose)+2.05
  m.orb([0,root,nose],[3.07,2.01,2.71],ochre,32)
  m.solid([0,root,nose],3.16,2.16,2.93)
  for (const s of [-1,1]){
    m.orb([s*2.41,root+.31,nose],[1.24,1.56,2.08],ivory)
    m.orb([s*3.47,root+.63,nose-.41],[.19,.616,.78],dark)
    m.ring([s*3.51,root+.65,nose-.41],.733,.14,ivory,'x')
    const beak:XYZ[]=[[s*2.35,root+1.13,nose],[s*1.47,root+1.69,-13.02],[s*.89,root+.78,-16.92],[s*.26,root-.79,-22]]
    m.hose(beak,.44,ivory)
    const jaw:XYZ[]=[[s*2.58,root,nose],[s*3.58,root-.91,-14.13],[s*2.76,root-1.58,-18.48],[s*.38,root-1.44,-22.3]]
    m.hose(jaw,.365,ivory)
    for(const pts of [beak,jaw]) {
      for(const p of new CatmullRomCurve3(pts.map(k=>new Vector3(...k))).getPoints(15)) m.solid(p.toArray(),.44)
    }
    const a:XYZ=[s*6,m.bed(s*6,-7.7),-7.7], b:XYZ=[s*9.74,m.bed(s*9.74,-4.41),-4.41]
    m.bar(a,b,.622,ivory,12,.491)
    m.orb(b,[.78,.74,.72],ochre)
    for(let i=0;i<5;i++){
      const x=s*(10+i*1.32),z=.9-i*.56
      m.bar(b,[x,m.bed(x,z),z],.15,ivory,8,.062)
    }
  }
  for(let i=0;i<64;i++){
    const angle=m.rng()*TAU,r=5.1+4*m.rng(),z=(m.rng()-.5)*25
    const x=(i%2===0?1:-1)*r
    for(let j=0;j<5;j++){
      const ox=x+.51*Math.cos(j+angle),oz=z+.48*Math.sin(j+angle)
      const y=m.bed(ox,oz),h=.39+m.rng()*.87
      m.bar([ox,y-.08,oz],[ox+.06,y+h,oz],.078,ivory,6,.053)
      m.orb([ox+.06,y+h,oz],[.133,.176,.133],m.pulse(0x5cfdd7),8)
    }
    if(i%3===0) m.flare([x,m.bed(x,z)+1,z],3.1,0x32f9c4,.44)
  }
}
