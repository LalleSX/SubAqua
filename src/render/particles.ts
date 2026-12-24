import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3
} from 'three'
import { Ocean } from './ocean.ts'
import type { Kestrel } from './kestrel.ts'
import { random, TAU, clamp, smooth } from '../world/math.ts'

const vertex = `
attribute vec3 data;
varying vec3 tint;
varying vec2 particle;
uniform float height;
void main(){
  vec4 eye = modelViewMatrix*vec4(position,1.);
  gl_Position = projectionMatrix * eye;
  float size = data.x*height/max(1.,-eye.z);
  gl_PointSize = clamp(size,1.,192.);
  tint = color * data.z * min(1.,size);
  particle = vec2(data.y,gl_PointSize);
}
`
const fragment = `
varying vec3 tint;
varying vec2 particle;
void main() {
  vec2 p = (gl_PointCoord-.5)*2.;
  float r = length(p);
  float mask = 1.-smoothstep(.76,1.,r);
  float alpha = mask;
  if (particle.x<.5) {
    alpha *= .22+.78*exp(-r*r*5.);
  } else if (particle.x<1.5) {
    // Thin Fresnel rim and a pair of specular highlights on a water bubble.
    float edge = exp(-abs(r-.73)*max(6.,particle.y*.74));
    float spec = exp(-dot(p+vec2(.31,.44),p+vec2(.31,.44))*34.);
    float base = exp(-dot(p-vec2(.29,.48),p-vec2(.29,.48))*12.);
    alpha = mask*(edge*.51+spec*1.41+base*.34+.045);
  } else {
    alpha *= .73*exp(-r*r*6.)+.27*exp(-r*r*1.9);
  }
  gl_FragColor = vec4(tint,alpha);
}
`
type Bubble = { p: Vector3, v: Vector3, age: number, life: number, size: number }
const current = new Vector3()
const rng=random(1248)

export class Plankton {
  private geo = new BufferGeometry()
  private material = new ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms:{height:{value:1}},
    transparent:true,blending:AdditiveBlending,depthWrite:false,vertexColors:true
  })
  private water = Array.from({length:2600},()=>({x:rng()*56,y:rng()*56,z:rng()*56,r:.019+rng()**4*.067,t:rng()*TAU}))
  private plumes = Array.from({length:445},(_,i)=>({x:rng()-.5,z:rng()-.5,y:rng(),r:rng()*.18+.043,speed:.054+rng()*.082, vent:i%7}))
  private wake:Bubble[]=[]
  private release = 0
  private count = 0
  private positions = new Float32BufferAttribute(new Float32Array(4000*3),3)
  private colors = new Float32BufferAttribute(new Float32Array(4000*3),3)
  private params = new Float32BufferAttribute(new Float32Array(4000*3),3)
  vents: Vector3[]=[]
  glows: { p: Vector3, size: number, tint: number, light: number }[]=[]

  constructor(ocean: Ocean) {
    this.geo.setAttribute('position',this.positions)
    this.geo.setAttribute('color',this.colors)
    this.geo.setAttribute('data',this.params)
    const points = new Points(this.geo,this.material)
    points.frustumCulled=false
    points.renderOrder=10
    ocean.dynamic.add(points)
  }
  private put(x:number,y:number,z:number,r:number,type:number,opacity:number,tint:number) {
    this.positions.setXYZ(this.count,x,y,z)
    this.params.setXYZ(this.count,r,type,opacity)
    this.colors.setXYZ(this.count,(tint>>16&255)/255,(tint>>8&255)/255,(tint&255)/255)
    this.count++
  }

  update(ocean: Ocean, sub: Kestrel, throttle: number, dt:number, t:number) {
    const eye=ocean.camera.position
    const engine=sub.sub.root
    const {night,radius,pulse}=ocean.uniforms
    const glow=Math.max(night.value,.72*smooth(135,500,-eye.y))
    this.count=0
    this.material.uniforms.height.value = ocean.renderer.domElement.height*.94
    const wrap=(v:number)=>v-Math.floor(v/56+.5)*56
    for(const f of this.water){
      const x=wrap(f.x + t*.086+Math.sin(f.t+t*.38)*.33-eye.x)
      const y=wrap(f.y+t*.042+Math.cos(f.t+t*.29)*.23-eye.y)
      const z=wrap(f.z+t*.017-eye.z)
      const d=Math.hypot(x,y,z)
      if(d>27||d<1.4||y+eye.y>-.36) continue
      const intensity=(.24+.17*Math.sin(f.t+t*.8))*(1-smooth(8,27,d))*smooth(1.4,5,d)
      const px=x+eye.x,py=y+eye.y,pz=z+eye.z
      if(glow>0) {
        // Disturbed plankton flash as the pulse reaches them and fade behind
        // it. Measure the wave from its launch point even if the sub turns.
        const offset=radius.value-Math.hypot(px-pulse.value.x,py-pulse.value.y,pz-pulse.value.z)
        const wave=radius.value>0?smooth(-1,1,offset)*(1-smooth(1,21,offset)):0
        const shine=glow*(wave+.17+.39*Math.max(0,Math.sin(t*1.6+f.t))**6)
        this.put(px,py,pz,f.r*(1+shine*2.7),0,intensity*(1+shine*5.7),f.t>4.8?0x8c87ff:0x42ebff)
      } else this.put(px,py,pz,f.r,0,intensity,0xb7faff)
    }
    const drive=clamp(Math.abs(throttle))
    if(engine.visible) {
      this.release+=dt*(18+110*drive)
      while(this.release>=1 && this.wake.length<390) {
        this.release--
        const rnd=rng(), side=rng()>.5 ? 1 : -1
        const p=new Vector3(1.325*side+(rng()-.5)*.49,-.13+(rng()-.5)*.51,1.77)
        const v=new Vector3((rng()-.5)*.39,.24+rng()*.45, (.34+4.4*drive)*(.56+rng()*.83))
        p.applyQuaternion(engine.quaternion).add(engine.position)
        v.applyQuaternion(engine.quaternion)
        this.wake.push({ p,v,age:0,life:1.04+rng()*.87,size:.025+rnd**2*.114 })
      }
      for(const s of [-1,1]){
        current.set(s*1.33,-.148,1.79).applyQuaternion(engine.quaternion).add(engine.position)
        this.put(current.x,current.y,current.z,1.53,2,.19+.27*drive,0x24cdff)
        current.set(s*.8,.58,1.415).applyQuaternion(engine.quaternion).add(engine.position)
        this.put(current.x,current.y,current.z,.61,2,.69,0xff3d1e)
      }
      current.set(-.408,1.41,.229).applyQuaternion(engine.quaternion).add(engine.position)
      this.put(current.x,current.y,current.z,.69,2,.23+.8*Math.max(0,Math.sin(t*4.29))**7,0xff3316)
    }
    for(let i=this.wake.length-1;i>=0;i--) {
      const b=this.wake[i]
      b.age+=dt
      if(b.age>=b.life || b.p.y>-.13){this.wake.splice(i,1);continue}
      b.p.addScaledVector(b.v,dt)
      b.v.y+=.36*dt
      b.v.z*=Math.exp(-dt*.48)
      b.v.x*=Math.exp(-dt*.48)
      const light=glow*(1-b.age/b.life)*drive
      const x=b.p.x+Math.sin(b.age*5+b.size*40)*.066
      this.put(x,b.p.y,b.p.z,b.size*(1+b.age*.47),1,(1-b.age/b.life)*.97,0xa7fbff)
      if(light>.02) this.put(x,b.p.y,b.p.z,b.size*4.2,2,light*.86,0x24eeff)
    }

    const sources = [[-6.15,-16,-7],[6.68,-16,-17],[1,-19,-44],[-89,-20,17],[83,-29,-45],[99,-28,-36],[12,-110,-204]]
    for(const f of this.plumes) {
      const source=this.vents[f.vent]
      const vent=source && eye.distanceToSquared(source)<65**2
      const [x,y,z]=vent?source.toArray():sources[f.vent]
      const u=(f.y+t*f.speed)%1
      const p=current.set(x+f.x*(.52+u*1.88)+Math.sin(t+u*12)*.19,y+u*(vent?26:14),z+f.z*(.6+u*1.74))
      const d=eye.distanceToSquared(p)
      if(d>49**2||p.y>-.2)continue
      this.put(p.x,p.y,p.z,f.r*(vent?1.86:.66),1,(1-u)*.74*(1-smooth(20,49,Math.sqrt(d))),vent?0xffba70:0xbcedff)
    }
    for(const {p,size,tint,light} of this.glows) {
      const d=eye.distanceTo(p)
      if(d<76) this.put(p.x,p.y,p.z,size,2,light*(1-smooth(13,76,d)),tint)
    }
    this.geo.setDrawRange(0,this.count)
    this.positions.needsUpdate=this.colors.needsUpdate=this.params.needsUpdate=true
  }
}
