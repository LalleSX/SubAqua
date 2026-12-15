import { Sculpt } from '../../render/geometry.ts'
import type { XYZ } from '../../render/model.ts'
import { TAU } from '../math.ts'
import { polar, type SiteModel } from './site.ts'

export function court(m:SiteModel) {
  const marble=m.ruin(0xe0d5ae), limestone=m.ruin(0xb7b9a2), bronze=m.ruin(0xc89142), basalt=m.ruin(0x46525b)
  const grout=m.ruin(0x20323a)
  const light=m.pulse(0xffbf4f)
  // The buried step courses are built deep enough to meet the sloping bank.
  for(let i=0;i<3;i++) {
    const radius=14.75-1.11*i
    const top=.54+i*.365
    m.cyl([0,top-3,0],radius,6,limestone,'y',48)
    m.ring([0,top-.12,0],radius,.12,basalt,'y',48)
  }
  for(let i=0;i<24;i++) {
    const a=TAU*i/24
    m.box(polar(a,10.88,-1.7),[3,5.9,3.8],[0,a,0])
    m.box(polar(a,13.16,-2.14),[3.55,5.5,2.7],[0,a,0])
  }
  m.box([0,-1.7,0],[15.4,5.93,15.4])
  m.cyl([0,1.28,0],7.81,.12,basalt,'y',64)
  for(const r of [2.41,5.68,6.11,7.23,7.66]) m.ring([0,1.35,0],r,.059,bronze,'y',72)

  // A seven-point brass star inlaid into the pavement. Its eighth light is central.
  const floor=new Sculpt()
  for(let i=0;i<7;i++){
    const a=TAU*i/7
    const first=floor.vertices.length/3
    for(const [delta,len] of [[0,0],[.44,2.39],[0,5.64],[-.44,2.39]]) {
      const [x,y,z]=polar(a+delta,len,1.357)
      floor.point(x,y,z,len===5.64?0xffdc7d:len===0?0xffc239:0x9c6632)
    }
    floor.quad(first,first+1,first+2,first+3)
    const p=polar(a,6.67,1.36)
    m.ring(p,.41,.097,bronze,'y')
    m.orb(p,[.313,.103,.313],light)
    m.flare(p,2.3,0xff9836,.59)
  }
  m.add(floor.finish(),bronze,[0,0,0])
  m.cyl([0,1.41,0],1.13,.14,bronze,'y')
  m.orb([0,1.53,0],[.763,.184,.763],light)
  m.flare([0,1.72,0],5.3,0xffab42)

  const piers=[12,12,10,5,8,12,12,12,9,4,12,12,7,5]
  for(let i=0;i<piers.length;i++){
    const a=TAU*i/piers.length, [x,,z]=polar(a,10.64,0), h=piers[i]
    const whole=h===12
    m.block([x,1.64,z],[2.67,.68,2.67],limestone,.1,[0,a,0])
    m.cyl([x,2.083,z],1.21,.29,basalt,'y',20)
    m.cyl([x,2.34,z],1.136,.247,marble,'y',22,.992)
    m.cyl([x,h*.5+1.18,z],.979,h-2.37,marble,'y',32,.787)
    m.box([x,h*.5+1,z],[1.84,h-1.67,1.84],[0,a,0])
    for(let k=0;k<14;k++){
      const l=k*TAU/14
      const u=Math.cos(l),v=Math.sin(l)
      m.bar([x+u*.973,2.42,z+v*.973],[x+u*.79,h-.154-m.rng()*(whole?.05:.83),z+v*.79],.094,limestone,6,.067)
    }
    for(let y=3.12;y<h-.1;y+=2.09) m.ring([x,y,z],.978-(y-2.42)*.021,.052,grout,'y',22)
    if(whole) {
      m.cyl([x,12,z],.875,.36,limestone,'y',24,1.247)
      m.ring([x,11.72,z],.877,.086,bronze,'y',24)
      m.block([x,12.41,z],[2.71,.56,2.71],marble,.11,[0,a,0])
      m.box([x,12.36,z],[2.56,.66,2.56],[0,a,0])
      if(piers[(i+1)%piers.length]===12) {
        const angle=a+Math.PI/piers.length
        const beam=polar(angle,10.4,13.37)
        m.block(beam,[6.68,1.4,2.11],limestone,.08,[0,angle,0])
        m.box(beam,[6.68,1.4,2.11],[0,angle,0])
        m.block(polar(angle,10.4,13.955),[6.91,.191,2.38],marble,.065,[0,angle,0])
        for(let j=-4;j<=4;j++){
          const [sx,,sz]=beam
          m.block([sx+j*.68*Math.cos(angle),12.98,sz-j*.68*Math.sin(angle)],[.38,.44,2.23],bronze,.047,[0,angle,0])
        }
      }
    } else {
      for(let j=0;j<7;j++){
        const pos:XYZ=[x+m.rng()-.5,h-.23+m.rng()*.49,z+m.rng()-.5]
        m.block(pos,[.59,.48,.59],limestone,.056,[m.rng(),m.rng(),.2])
      }
    }
  }

  // Broken drums and frieze fragments from the fallen side of the court.
  for(const [x,z,r,length] of [[13,8,-.94,6.13],[-9,-13,1.31,7.13],[6,-13,.34,4],[12,-8,.9,5.2]]) {
    const y=m.bed(x,z)+.48
    const p:XYZ=[x,y,z]
    m.bar([x-Math.sin(r)*length/2,y,z-Math.cos(r)*length/2],[x+Math.sin(r)*length/2,y,z+Math.cos(r)*length/2],.97,marble,20,.82)
    m.box(p,[1.72,1.74,length],[0,r,0])
  }
  for(let i=0;i<77;i++){
    const a=m.rng()*TAU,r=15+m.rng()*5.56
    const [x,,z]=polar(a,r,0)
    m.block([x,m.bed(x,z),z],[.44+m.rng()*1.28,.32+m.rng()*.54,1.16],i%4?marble:limestone,0,[m.rng(),a,m.rng()])
  }
}
