import { Vector3 } from 'three'
import { Sculpt } from '../render/geometry.ts'
import { rgb } from '../render/ocean.ts'
import { mix, random, TAU } from './math.ts'

/** Branching gorgonians grow in a plane. Staghorns branch in every direction. */
export function branches(seed: number, fan = true, distant = false) {
  const geo = new Sculpt()
  const rng = random(seed)
  const base = rgb(0x653341), middle=rgb(0xffbfaf), tip=rgb(0xffefdf).multiplyScalar(1.38)
  const maxDepth = fan ? 4 : 2
  function limb(origin: Vector3, direction: number, depth: number, length: number, radius: number, az: number) {
    const path = [origin]
    const b = direction + (rng()-.5)*.49
    const a = depth===maxDepth ? b*.63 : b
    const side = fan ? 0 : az
    const dx = Math.sin(a)*Math.cos(side), dy = Math.cos(a), dz = Math.sin(a)*Math.sin(side)
    const mid = origin.clone().add(new Vector3(dx+(rng()-.5)*.32,dy,dz+(rng()-.5)*.32).multiplyScalar(length*.56))
    const end = origin.clone().add(new Vector3(dx,dy,dz+(rng()-.5)*.18).multiplyScalar(length))
    path.push(mid, end)
    const f = depth / maxDepth
    const col = base.clone().lerp(middle,Math.min(1,.32+1.23*f))
    const point = depth===maxDepth
    const colors = [col,point ? middle : col,point ? tip : col.clone().lerp(middle,.23)]
    const radii = [radius,radius*.87,radius*(point?.55:.71)]
    if (point && !fan) {
      path.push(end.clone().add(new Vector3(0,.026,0)))
      radii.push(radius*.27)
      colors.push(tip)
    }
    if(distant) {
      // Preserve the silhouette and growth direction with a triangular branch.
      geo.tube([origin,end],[radius*1.1,radii[2]],[col,colors[2]],3,0,point?.8:.2)
    } else geo.tube(path,radii,colors,fan?5:6,0,point?.8:.2)
    if (point) return
    const bend = .34+rng()*.49
    const shrink = .72 + rng()*.16
    limb(end,a*.76-bend,depth+1,length*shrink,radius*.73,az-.26+rng()*.43)
    limb(end,a*.77+bend*.83,depth+1,length*(.63+rng()*.32),radius*.71,az+(fan?0:1.04))
    if (rng()<.34 || depth===0) limb(mid,a*.66+(rng()>.5?1:-1)*.92,depth+1,length*.61,radius*.54,az-1.6)
  }
  if (fan) {
    for(let i=-2; i<=2; i++) limb(new Vector3(0,-.09,0),i*.56,0,.47+rng()*.09,.061,i)
  } else {
    for(let i=0; i<10; i++) {
      const t = TAU*i/10, r = rng()*.39
      limb(new Vector3(Math.sin(t)*r,-.15,Math.cos(t)*r),rng()*.95,0,.22+rng()*.34,.068+rng()*.047,Math.PI*.5-t)
    }
  }
  return geo.finish()
}

export function sponges(seed: number, distant = false) {
  const geo = new Sculpt(), rng = random(seed)
  const rings = [0,.24,.68,.92,1,1.005,.94,.75,.66]
  const profile = [.66,.93,1,.87,.96,.72,.68,.59,.013]
  const colors = [0x401c48,0xb277a2,0xf3b5ca,0xffd0db,0xfff0ce,0xfff6d8,0xc17a90,0x4a2d4d,0x160d22]
  for(let i=0;i<9;i++) {
    const a = i * 2.4
    const size = i===0 ? 1 : .44 + rng()*.52
    const r = i===0 ? 0 : .27+.15*rng()
    const sides = distant?6:11
    let prev=0
    for(let j=0; j<rings.length; j++){
      if(distant && [1,3,6,7].includes(j)) continue
      const t = rings[j]
      const start = geo.vertices.length/3
      for (let k=0;k<sides;k++) {
        const b=TAU*k/sides
        const w = (.094+size*.095)*profile[j]*(1+.045*Math.sin(b*4+a))
        const x = Math.sin(a)*r*(.8+t*.61)+Math.sin(b)*w
        const z = Math.cos(a)*r*(.8+t*.61)+Math.cos(b)*w
        const y = size*(t*1.5-.22+.032*Math.sin(b*2.0+a)+Math.cos(b+a)*.059)
        geo.point(x,y,z,colors[j],j===4||j===5 ? 1:0)
      }
      if (j) geo.bridge(prev,start,sides)
      prev=start
    }
  }
  return geo.finish()
}

export function plates(seed: number, distant = false) {
  const geo = new Sculpt(), rng = random(seed)
  const colors=[0x4d2536,0xc77863,0xed9f82,0xed9c7c,0xffdca9,0xfff4e3,0x6a3a43,0x422935]
  const sizes=[.01,.24,.57,.86,.977,1,.982,.12]
  const heights=[.07,.064,.125,.18,.19,.175,.13,-.09]
  for(let j=0;j<7;j++){
    const a = j*2.4, r=j===6?0:.35+rng()*.42
    const w= .51+rng()*.42-j*.024
    const sides=distant?11:31
    let prev=0
    for(let k=0;k<sizes.length;k++) {
      if(distant && [1,3,4,6].includes(k)) continue
      const start = geo.vertices.length/3
      for(let i=0;i<sides;i++) {
        const b=TAU*i/sides
        const f=sizes[k]
        const d=(1+.087*Math.sin(5*b+a)+.111*Math.sin(3*b-a)+.038*Math.sin(11*b+2*a))*f*w
        const height=heights[k]+d*(.105*Math.sin(b*3+a)+.076*Math.cos(b*7-a)-.24*Math.cos(b-a))
        geo.point(r*Math.sin(a)+d*Math.sin(b),j*.119+height*w-.014,r*Math.cos(a)+d*Math.cos(b),colors[k],k===5?.9:.2)
      }
      if(k) geo.bridge(start,prev,sides)
      prev=start
    }
    geo.tube([new Vector3(0,-.23,0),new Vector3(Math.sin(a)*r,.119*j,Math.cos(a)*r)],[.21,.085],[0x512d35],6)
  }
  return geo.finish()
}

export function grass(seed: number, long = false, distant = false) {
  const rng = random(seed)
  const geo = new Sculpt()
  const count = long ? 9 : distant ? 13 : 23, steps=long ? (distant?7:19) : (distant?2:4)
  for(let i=0;i<count;i++) {
    const a = rng()*TAU
    const r = rng()*(long?.34:.69)
    const rootX = r*Math.sin(a), rootZ=r*Math.cos(a)
    const size = .51+rng()*.69, wide = (long?.081:.053)*(.61+rng()*.8)
    const randomAngle = rng()*TAU
    const l=long ? .73 : .55, curve=rng()
    let prev=0
    for(let j=0;j<=steps;j++) {
      const t = j/steps
      const w = Math.max(.002,Math.pow(Math.sin(Math.PI*(.041+.959*t)),.61)*wide)
      const length = long ? t*size*3.94 : t*size*.85
      const bend = l*(t*t*curve*1.36+(long?.13*Math.sin(t*7+a)*t:0))
      const x=rootX+Math.cos(a)*bend + .12*length
      const y=length - .14 - bend*.34
      const z=rootZ+Math.sin(a)*bend
      const angle = randomAngle + t*(long?4:1.1)
      const col = rgb(0x193349).lerp(rgb(long?0xfcf285:0xa9d87c), Math.pow(t,.68))
      const pt=geo.point(x+w*Math.sin(angle),y,z+w*Math.cos(angle),col,0,t*length*.61)
      geo.point(x-w*Math.sin(angle),y,z-w*Math.cos(angle),col,0,t*length*.61)
      if(j) geo.quad(prev,prev+1,pt+1,pt)
      prev=pt
    }
  }
  return geo.finish()
}

export function giantKelp(seed: number) {
  const geo = new Sculpt(), rng=random(seed)
  const nodes=39
  const path: Vector3[] = []
  const stalk = (t: number) => new Vector3(.35*Math.sin(t*7)+t*1.2, t*12-.23,.41*Math.cos(t*10))
  for(let i=0;i<nodes;i++) {
    const t=i/(nodes-1)
    const p=stalk(t)
    path.push(p)
    if(i<2) continue
    const a = i*2.4+rng()*.76
    const length = (.8+rng()*1.04)*(1-t*.58)
    let prev=0
    for (let j=0;j<=8;j++) {
      const f=j/8
      const d=length*(1.3*f-.5*f*f)
      const x=p.x+Math.cos(a)*d+.071*Math.sin(f*8+a)
      const z=p.z+Math.sin(a)*d
      const y=p.y+length*(f*f*.85+.067*Math.sin(f*9+a))
      const wide=(.18+.08*Math.sin(6*Math.PI*f+a))*Math.sin(Math.PI*f)
      const col=rgb(0x57752f).lerp(rgb(0xf8e681),mix(t*.45,1,f))
      const h=(t+.07*f)*3
      const k=geo.point(x+wide*Math.sin(a),y+wide*.67,z-wide*Math.cos(a),col,0,h)
      geo.point(x,y-.04,z,col.clone().multiplyScalar(.82),0,h)
      geo.point(x-wide*Math.sin(a),y-wide*.76,z+wide*Math.cos(a),col,0,h)
      if(j) {
        geo.quad(prev,prev+1,k+1,k)
        geo.quad(prev+1,prev+2,k+2,k+1)
      }
      prev=k
    }
  }
  geo.tube(path,path.map((_,i)=>.045-.024*i/nodes),[0x718639],5,3)
  return geo.finish()
}
