import { CatmullRomCurve3, Vector3 } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import { rgb } from '../../render/ocean.ts'
import { mix, random, TAU } from '../math.ts'
import { polar, type SiteModel } from './site.ts'

export function grove(m:SiteModel) {
  const stalks=new Sculpt(), lamps=new Sculpt(), veins=new Sculpt()
  const rng=m.rng
  const olive=rgb(0x736c1e), gold=rgb(0xffbf2f), lemon=rgb(0xffed8a)
  for(let i=0;i<69;i++){
    const a=TAU*(i+rng()*.66)/17, r=i<17?6.6+rng()*3.26:10+rng()*12
    const [x,,z]=polar(a,r,0)
    const bed=m.bed(x,z), h=Math.min(-m.scene.position.y-bed-1.42,8+rng()*12.5)
    const sway=.72+rng()*1.41
    const vine=new CatmullRomCurve3([
      new Vector3(x,bed-.5,z),
      new Vector3(x+.47,bed+h*.23,z-.12),
      new Vector3(x-.49*Math.sin(a),bed+h*.55,z+.44),
      new Vector3(x+.59,bed+h*.73,z+.17),
      new Vector3(x-sway*Math.sin(a),bed+h*.962,z-sway*Math.cos(a)),
      new Vector3(x-1.81*sway*Math.sin(a),bed+h*.84,z-1.82*sway*Math.cos(a))
    ])
    const path=vine.getPoints(26)
    stalks.tube(path,path.map((_,j)=>.164-.0046*j),[0x4c3a21,0x453917,0x596728,0x8a9129],7)
    for(let j=3;j<=26;j++) {
      const t=j/26, p=path[j], angle=i*.321+j*2.39
      const length=(1.87-.69*t)*(.81+.61*rng())
      let prev=0
      for(let k=0;k<=7;k++){
        const f=k/7, bend=f*(.93+.37*t), u=angle+f*.42
        const w=Math.sin(f*Math.PI)*(.13+.14*length)
        const centerX=p.x+length*Math.sin(u)*bend, centerZ=p.z+length*Math.cos(u)*bend
        const y=p.y+length*(.83*f-.57*f*f+.11*Math.sin(f*3+i))
        const col=olive.clone().lerp(lemon,.27+.34*f+.06*Math.sin(angle))
        const start=stalks.point(centerX+w*Math.cos(u),y+.54*w,centerZ-w*Math.sin(u),col,0,.27*f)
        stalks.point(centerX,y-.088*w,centerZ,col.clone().multiplyScalar(.78),0,.27*f)
        stalks.point(centerX-w*Math.cos(u),y-.44*w,centerZ+w*Math.sin(u),col,0,.27*f)
        if(k){stalks.quad(prev,prev+1,start+1,start);stalks.quad(prev+1,prev+2,start+2,start+1)}
        prev=start
      }
      if(j!==26 && (j%5!==0||rng()<.35)) continue
      const size=(j===26?.42:.25)*(.6+rng()*.7)
      const center=p.clone().add(new Vector3(.087,-size*1.77,.04))
      veins.tube([p,center],[.044,.022],[0xe3aa38],5)
      lamps.ellipsoid(center.x,center.y,center.z,size*.68,size,size*.68,lemon.clone().lerp(gold,rng()),6,9)
      // Looped petal veins surround the seed.
      for(let v=0;v<4;v++){
        const b=v*TAU/4
        const lines=Array.from({length:6},(_,k)=>{
          const phi=k*Math.PI/5
          return center.clone().add(new Vector3(.72*size*Math.sin(phi)*Math.cos(b),size*1.1*Math.cos(phi),.72*size*Math.sin(phi)*Math.sin(b)))
        })
        veins.tube(lines,lines.map(()=>.019),[0xad6016],4)
      }
      m.flare(center.toArray(),size*8.15,0xffa126,.53)
    }
  }
  m.add(stalks.finish(),[m.ocean.material('plant',{double:true}),0xffffff],[0,0,0])
  const lantern=m.ocean.material('emitter',{kelp:true,pattern:`
    glow*=.78+.22*sin(time*1.73+worldPos.y*.73+worldPos.z*.53);
  `})
  m.motion((_,active,complete)=>lantern.uniforms.emission.value=complete?2.45:active?1.95:1.27)
  m.add(lamps.finish(),[lantern,0xffb43b],[0,0,0])
  m.add(veins.finish(),[m.ocean.material('reef',{kelp:true}),0xc89142],[0,0,0])
}

// Banks of columnar basalt and anemones around the upwelling. The colony
// itself moves freely above them, leaving a broad, unobstructed central pool.
export function drift(m:SiteModel) {
  const stone=new Sculpt(), polyps=new Sculpt()
  const rng=random(6364)
  const ledges:Vector3[]=[]
  for(let i=0;i<19;i++) {
    const a=i/19*TAU
    const [x,,z]=polar(a,16+m.rng()*11,0)
    const h=(9+m.rng()*13)*(.65-.42*Math.cos(a))
    for(let k=0;k<8;k++) {
      const radius=.959+m.rng()*1.86
      const xx=x+m.rng()*7-3.5,zz=z+m.rng()*7-3.5,bed=m.bed(xx,zz)
      const height=h*(.51+m.rng()*.65)+2
      const phase=rng()*TAU
      const color=rgb(0x343862).lerp(rgb(0x693985),.47*rng())
      const sides=6+Math.floor(rng()*3)
      const faces=Array.from({length:sides},()=>.89+rng()*.23)
      const lean=(rng()-.5)*.51
      let prev=0
      for(const [t,w] of [[-1.6,1.21],[.26,1.06],[.72,.91],[.914,.91],[.96,.79],[1,.77],[1.04,.56],[1.05,.001]]){
        const ring=stone.vertices.length/3
        for(let l=0;l<sides;l++){
          const b=phase+TAU*l/sides
          const d=radius*w*faces[l]*(.95+rng()*.1)
          const y=bed+height*Math.max(t,0)+Math.min(t,0)+d*lean*Math.cos(b)+rng()*.23
          const paint=color.clone().lerp(rgb(0x8c83c5),Math.max(0,t-.65)*1.76*rng())
          stone.point(xx+d*Math.sin(b),y,zz+d*Math.cos(b),paint,Math.max(0,t-.94)*9)
        }
        if(t>0)stone.bridge(prev,ring,sides)
        prev=ring
      }
      m.box([xx,bed+height*.52,zz],[radius*1.52,height*1.05,radius*1.52],[0,phase,0])
      if(k%2===0) ledges.push(new Vector3(xx,bed+height*1.045,zz))
    }
  }
  m.add(stone.finish(),[m.ocean.material('ruin',{pattern:`
    float lichen=noise(p.xz*.19+p.y*.23);
    paint=mix(paint,vec3(.39,.21,.69),lichen*vUv.x);
    glow+=.71*vUv.x*lichen;
  `}),0xffffff],[0,0,0])
  for(let i=0; i<234+ledges.length; i++){
    const a=m.rng()*TAU,r=3.7+m.rng()*21
    const [x,y,z]=i<234?polar(a,r,m.bed(Math.sin(a)*r,Math.cos(a)*r)):ledges[i-234].toArray()
    const height=.53+m.rng()*(i<234?2.2:1.04)
    const blue=m.rng()
    const c=rgb(0x30ccee).lerp(rgb(0xfa52ff),blue)
    for(let j=0;j<12;j++){
      const b=j*2.4, radial=m.rng()*.71
      const length=height*(.45+m.rng()*.46)
      const pts=Array.from({length:6},(_,k)=>{
        const t=k*.2
        return new Vector3(x+radial*Math.sin(b)*(.42+t)+.28*t*Math.sin(t*5+b),y+t*length-.11,z+radial*Math.cos(b)*(.42+t))
      })
      polyps.tube(pts,pts.map((_,k)=>mix(.078,.018,k/5)),pts.map((_,k)=>rgb(0x24103d).lerp(c,k*k/25)),4,0,1.1)
    }
    if(i%3===0) m.flare([x,y+.77*height,z],height*1.34,blue<.5?0x37cdff:0xf052ff,.46)
  }
  const flex=m.ocean.material('reef',{motion:`
    p.xz += uv.x * uv.x * vec2(.154*cos(time*1.46+p.z),.14*sin(time*1.25+p.x));
  `,pattern:`
    // At partially covered MSAA pixels the UV can extrapolate past zero.
    // Avoid feeding pow a negative base and contaminating the bloom pass.
    glow += 1.76 * pow(clamp(vUv.x,0.,1.1),4.)*(.72+.28*cos(time*1.7+p.x+p.z));
  `})
  m.add(polyps.finish(),[flex,0xffffff],[0,0,0])
}
