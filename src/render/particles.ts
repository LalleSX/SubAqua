import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3
} from 'three'
import { Ocean } from './ocean.ts'
import type { Kestrel } from './kestrel.ts'
import type { Tide } from '../world/tides.ts'
import { currentTrails } from './current-trails.ts'
import water from './water.glsl?raw'
import { random, TAU, clamp, smooth } from '../world/math.ts'
import { drift as bloom, trench } from '../world/chart.ts'

const vertex = water + `
attribute vec3 data;
varying vec3 tint;
varying vec2 particle;
uniform float height;
uniform float snow;
void main(){
  vec4 eye = modelViewMatrix*vec4(position,1.);
  gl_Position = projectionMatrix * eye;
  float size = data.x*height/max(1.,-eye.z);
  tint = color * data.z * min(1.,size);
  if(data.y<.5 && snow>0.) {
    float spot = lampLight(position)*snow;
    tint = mix(tint,vec3(.82,.97,1.)*data.z,clamp(spot*1.6,0.,1.))*(1.+spot*1.8);
    // Keep fine snow visible at low resolution without brightening distant flakes.
    size = mix(size,max(3.2,size*1.28),snow);
  }
  gl_PointSize = clamp(size,1.,192.);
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
const speck=random(3098)
const swarm=Array.from({length:360},()=>{
  const a=speck()*TAU,r=Math.sqrt(speck())*12
  return {x:r*Math.cos(a),z:r*Math.sin(a),y:(speck()-.5)*8,phase:speck()*TAU,size:speck()*.11+.05}
})
// Reserve space for four deep colonies in addition to the snow and wake.
const capacity=7000

export class Plankton {
  private geo = new BufferGeometry()
  private material:ShaderMaterial
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  private transport=new Vector3()
  private trails?:ReturnType<typeof currentTrails>
  private settled=0
  private water = Array.from({length:2600},()=>({x:rng()*56,y:rng()*56,z:rng()*56,r:.019+rng()**4*.067,t:rng()*TAU}))
  private plumes = Array.from({length:445},(_,i)=>({x:rng()-.5,z:rng()-.5,y:rng(),r:rng()*.18+.043,speed:.054+rng()*.082, vent:i%7}))
  private wake:Bubble[]=[]
  private release = 0
  private count = 0
  private positions = new Float32BufferAttribute(new Float32Array(capacity*3),3)
  private colors = new Float32BufferAttribute(new Float32Array(capacity*3),3)
  private params = new Float32BufferAttribute(new Float32Array(capacity*3),3)
  vents: Vector3[]=[]
  glows: { p: Vector3, size: number, tint: number, light: number }[]=[]

  constructor(ocean: Ocean) {
    if(!this.reduced)this.trails=currentTrails(ocean,this.transport)
    this.material=new ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,uniforms:{...ocean.uniforms,height:{value:1},snow:{value:0}},
      transparent:true,blending:AdditiveBlending,depthWrite:false,vertexColors:true
    })
    this.geo.setAttribute('position',this.positions)
    this.geo.setAttribute('color',this.colors)
    this.geo.setAttribute('data',this.params)
    const points = new Points(this.geo,this.material)
    points.frustumCulled=false
    points.renderOrder=10
    ocean.dynamic.add(points)
  }
  /** A cloud of bubbles below the surface, optionally pulled down by a plunge. */
  burst(p:Vector3,count:number,spread:number,sink=0) {
    for(let i=0;i<count&&this.wake.length<620;i++) {
      const a=rng()*TAU, r=Math.sqrt(rng())*spread, u=rng()
      this.wake.push({
        p:new Vector3(p.x+Math.sin(a)*r,Math.min(-.16,p.y-u*spread*.8),p.z+Math.cos(a)*r),
        v:new Vector3(Math.sin(a)*spread*.7,sink*u+.2*rng(),Math.cos(a)*spread*.7),
        age:0,life:.7+rng()*1.3,size:.02+rng()**2*.1
      })
    }
  }
  private put(x:number,y:number,z:number,r:number,type:number,opacity:number,tint:number) {
    this.positions.setXYZ(this.count,x,y,z)
    this.params.setXYZ(this.count,r,type,opacity)
    this.colors.setXYZ(this.count,(tint>>16&255)/255,(tint>>8&255)/255,(tint&255)/255)
    this.count++
  }

  // Sample only the stretch of each drifting colony within sight. Index the
  // bells by world depth so the chains stay continuous as the sub descends.
  private colonies(eye:Vector3,time:number,pulse:Vector3,radius:number) {
    const t=this.reduced?0:time
    for(let j=0;j<4;j++) {
      const start=Math.floor((-eye.y-44)/.43)
      for(let i=start;i<start+206;i++) {
        const depth=i*.43, phase=depth*.112+3.8*j+t*.14
        const envelope=smooth(bloom.top,bloom.top+48,depth)*(1-smooth(bloom.bottom-48,bloom.bottom,depth))
        if(!envelope)continue
        const y=-depth+.54*Math.sin(phase*1.7)
        const x=trench.x-19+12*j+6*Math.cos(phase)+2.4*Math.sin(phase*1.62)
        const z=trench.z-14-3*j+6*Math.sin(phase*.82)+2*Math.cos(phase*1.14)
        const distance=eye.distanceTo(current.set(x,y,z))
        if(distance>46)continue
        const strand=Math.sin(phase*.79+2*j)
        const tail=smooth(-.86,-.24,strand)
        const edge=envelope*(1-smooth(24,46,distance))*smooth(1,5,distance)
        const age=radius>0?radius-pulse.distanceTo(current):-2
        const wave=smooth(-1,1,age)*(1-smooth(4,44,age))
        const light=.44+1.5*Math.max(0,Math.sin(.21*i-t*1.9))**6+wave*2.5
        const size=.24+.41*tail+.09*Math.sin(phase*4)+.09*Math.cos(i*4.64)
        const tint=j%2?0x8c79ff:0x26e6fd
        this.put(x,y,z,size,2,edge*light*(.28+tail),tint)
        if(tail>.08) {
          const sway=(.44+.68*tail)*Math.sin(phase*2.7+t*.47+i*.37)
          this.put(x+sway*.5,y-.1,z+.41*tail,size*.8,2,edge*tail*(light+.19),j%2?0xcf72ff:0x457eff)
          this.put(x+sway,y-.24,z+.72*tail,size*.47,2,edge*tail*(light+.34),j%2?0xff9764:0x5dffc1)
          if(i%4===0)this.put(x,y,z,size*4.6,2,edge*tail*light*.15,tint)
        }
      }
    }
  }

  private moonbells(eye:Vector3,tide:Tide,time:number,light:number) {
    const center=tide.grounds.jelly
    if(!light||eye.distanceToSquared(center)>52**2)return
    const t=this.reduced?0:time
    const flow=Math.abs(tide.flow)
    for(const f of swarm) {
      const a=f.phase+t*.31
      const x=center.x+f.x*(1-.45*flow)+.67*Math.sin(a)
      const z=center.z+f.z*(.8+.51*flow)+.94*Math.cos(a)
      const y=center.y+f.y+1.35*Math.sin(f.x*.45+f.z*.21+t*.39)
      const d=eye.distanceTo(current.set(x,y,z))
      if(d<3||d>35)continue
      const shimmer=Math.max(0,Math.sin(t*1.65+f.phase+z*.44))**6
      const weight=light*smooth(3,8,d)*(1-smooth(17,35,d))
      const tint=f.phase<2?0xa295ff:0x47eeff
      this.put(x,y,z,f.size,2,weight*(.58+1.58*shimmer),tint)
      if(shimmer>.1)this.put(x,y,z,f.size*4.2,2,weight*shimmer*.25,tint)
    }
  }

  update(ocean: Ocean, sub: Kestrel, throttle: number, dt:number, t:number, tide:Tide) {
    const eye=ocean.camera.position
    const engine=sub.sub.root
    const {night,radius,pulse}=ocean.uniforms
    const glow=Math.max(night.value,.72*smooth(135,500,-eye.y))
    const snow=smooth(150,300,-eye.y)*(1-smooth(3575,3700,-eye.y))
    const drift=this.reduced?0:snow
    this.settled+=dt*.15*drift
    const flowing=!this.reduced&&tide.water.lengthSq()>0
    if(flowing)this.transport.addScaledVector(tide.water,dt)
    this.trails?.(tide.water,sub.lens)
    this.count=0
    this.material.uniforms.height.value = ocean.renderer.domElement.height*.94
    this.material.uniforms.snow.value=snow
    const wrap=(v:number)=>v-Math.floor(v/56+.5)*56
    for(const f of this.water){
      const y=wrap(f.y+t*.042-this.settled+Math.cos(f.t+t*.29)*.23-eye.y)
      const shear=drift && drift*2.7*Math.sin((eye.y+y)*.16+t*.105)
      // Use each grain's world depth so the shallow current gives way to
      // deep snow without shifting the whole field as the camera descends.
      const reef=smooth(-145,-98,y+eye.y)
      const x=wrap(f.x+t*.086+Math.sin(f.t+t*.38)*.33+shear+this.transport.x*reef-eye.x)
      const z=wrap(f.z+t*.017-.46*shear+this.transport.z*reef-eye.z)
      const d=Math.hypot(x,y,z)
      if(d>27||d<1.4||y+eye.y>-.36) continue
      const intensity=(.24+.17*Math.sin(f.t+t*.8)+snow*.08)*(1-smooth(8+8*snow,27,d))*smooth(1.4,5,d)
      const px=x+eye.x,py=y+eye.y,pz=z+eye.z
      if(glow>0) {
        // Disturbed plankton flash as the pulse reaches them and fade behind
        // it. Measure the wave from its launch point even if the sub turns.
        let wave=0
        if(radius.value>0) {
          const offset=radius.value-Math.hypot(px-pulse.value.x,py-pulse.value.y,pz-pulse.value.z)
          wave=smooth(-1,1,offset)*(1-smooth(1,21,offset))
        }
        const shine=glow*(wave+.17+.39*Math.max(0,Math.sin(t*1.6+f.t))**6)
        this.put(px,py,pz,f.r*(1+shine*2.7),0,intensity*(1+shine*5.7),f.t>4.8?0x8c87ff:0x42ebff)
      } else this.put(px,py,pz,f.r,0,intensity,0xb7faff)
    }
    this.moonbells(eye,tide,t,night.value*(sub.lens ? .46 : 1))
    if(-eye.y>bloom.top-44 && -eye.y<bloom.bottom+44)this.colonies(eye,t,pulse.value,radius.value)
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
      if(flowing)b.p.addScaledVector(tide.water,dt*.7)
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
      if(flowing)p.addScaledVector(tide.water,u*u*(vent?4:3))
      const d=eye.distanceToSquared(p)
      if(d>49**2||p.y>-.2)continue
      this.put(p.x,p.y,p.z,f.r*(vent?1.86:.66),1,(1-u)*.74*(1-smooth(20,49,Math.sqrt(d))),vent?0xffba70:0xbcedff)
    }
    for(const {p,size,tint,light} of this.glows) {
      const d=eye.distanceTo(p)
      if(d<76) this.put(p.x,p.y,p.z,size,2,light*(1-smooth(13,76,d)),tint)
    }
    this.geo.setDrawRange(0,this.count)
    for(const attr of [this.positions,this.colors,this.params]) {
      attr.addUpdateRange(0,this.count*3)
      attr.needsUpdate=true
    }
  }
}
