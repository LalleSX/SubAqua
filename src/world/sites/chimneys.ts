import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3 } from 'three'
import { Sculpt } from '../../render/geometry.ts'
import type { XYZ } from '../../render/model.ts'
import { rgb } from '../../render/ocean.ts'
import { mix, TAU } from '../math.ts'
import { polar, type SiteModel } from './site.ts'

const vents:XYZ[]=[[6,9,0],[-2.5,11,5.46],[-3.92,12,-4.54],[11.3,14.3,-10.65],[13.2,6.6,6.63],[-13.8,8.48,-9.6],[-8.75,5,12.4]]

function smokers(m:SiteModel, mouths:Vector3[]) {
  const geo=new BufferGeometry()
  const origin=[], seed=[]
  for(const p of mouths) for(let j=0;j<52;j++) {
    origin.push(...p.toArray())
    seed.push(m.rng(),m.rng(),m.rng())
  }
  geo.setAttribute('position',new Float32BufferAttribute(origin,3))
  geo.setAttribute('seed',new Float32BufferAttribute(seed,3))
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{time:m.ocean.uniforms.time,tide:m.ocean.uniforms.tide,viewHeight:{value:1}},
    vertexShader:`
    attribute vec3 seed;
    uniform float time;
    uniform float viewHeight;
    varying vec3 plume;
    void main() {
      float t=fract(seed.x+time*(.063+seed.z*.047));
      vec3 p=position;
      float turns=seed.y*6.283+t*6.;
      p.xz += vec2(sin(turns),cos(turns))*(.21+1.53*t)+vec2(4.1,-.53)*t*t;
      p.y+=t*16.;
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp((1.45+t*5.2)*viewHeight/max(1.,-view.z),1.,384.);
      plume=vec3(t,seed.z, -view.z);
    }`,
    fragmentShader:`
    uniform sampler2D tide;
    varying vec3 plume;
    void main() {
      vec2 uv=gl_PointCoord-.5;
      float t=plume.x;
      float mist=texture(tide,uv*.57+vec2(plume.y,t)).r;
      float opacity=(1.-smoothstep(.07,.53,length(uv)+.27*(mist-.45))) * (1.-t);
      opacity*=smoothstep(2.,6.,plume.z)*(1.-smoothstep(29.,61.,plume.z));
      vec3 shade=mix(vec3(.99,.31,.025),vec3(.008,.015,.029),smoothstep(.0,.12,t));
      gl_FragColor=vec4(shade,opacity*(.19+.23*mist));
    }`
  })
  const smoke=new Points(geo,material)
  smoke.frustumCulled=false
  m.animated.add(smoke)
  m.motion(()=>material.uniforms.viewHeight.value=m.ocean.renderer.domElement.height)
}

export function chimneys(m:SiteModel) {
  const geo=new Sculpt(),hot=new Sculpt(),rng=m.rng
  const ember=m.light(0xff5115), cracks=m.pulse(0xff4a06)
  const mouths:Vector3[]=[]
  for(const [x,h,z] of vents) {
    for(let i=0;i<17;i++) {
      const a=i*2.39, r=i===0?0:1.04+2.7*rng()
      const cx=x+Math.sin(a)*r,cz=z+Math.cos(a)*r
      const base=m.bed(cx,cz)
      const width=i===0?1.77:.39+1.24*rng()
      const height=i===0?h:(.21+rng()*.52)*h
      const count=21, rings=13
      const vein=rng()*TAU
      let prev=0
      for(let j=0;j<=rings;j++) {
        const t=j/rings, first=geo.vertices.length/3
        const rise=t*height
        const factor=1.6-.99*t+.19*Math.cos(t*7+a)+.064*Math.sin(t*21)
        const y=base+rise-.48*(1-t)
        for(let k=0;k<count;k++){
          const b=k*TAU/count
          const d=width*factor*(.91+.14*rng()+.136*Math.cos(b*5+vein))
          const rim=.16*Math.sin(3*b+t*6)+.19*rng()
          const c=rgb(0x282736).lerp(rgb(0x867976),.27*rng()+.39*t)
          if (j>rings-3) c.lerp(rgb(0xfb6030),.67*(j-rings+3)/3)
          geo.point(cx+Math.sin(b)*d,y+rim,cz+Math.cos(b)*d,c)
        }
        if(j)geo.bridge(prev,first,count)
        prev=first
        if(j%2===1 && i<10) m.solid([cx,y,cz],width*factor*.9,Math.max(height/rings*1.39,width*.54),width*factor*.9)
      }
      const top:XYZ=[cx,base+height+.05,cz]
      const mouth=width*(.61+.19*Math.cos(7+a))
      m.cyl(top,mouth,.35,ember,'y',14,mouth*.93)
      m.ring(top,mouth*.91,.091,cracks,'y',17)
      if(i<=4) m.flare([cx,top[1]+.28,cz],5.5*width,0xff5d12,i===0?1:.56)
      if(i===0) mouths.push(new Vector3(...top))
      if(i<=6) {
        const path=[]
        for(let k=0;k<=11;k++){
          const t=k/11
          const b=vein+.22*Math.sin(k*7.26)
          const d=width*(1.6-.99*t+.19*Math.cos(t*7+a))
          path.push(new Vector3(cx+d*Math.sin(b),base+t*height,cz+d*Math.cos(b)))
        }
        hot.tube(path,path.map(()=>.049+rng()*.048),[0xff6424],4)
      }
    }
  }
  // Following the fissures leads to part of the buried instrument.
  for(let i=0;i<27;i++){
    const a=TAU*i/27, path=[]
    const length=6+rng()*17
    for(let j=0;j<15;j++){
      const b=a+Math.sin(j*23.4)*.06
      const [x,,z]=polar(b,4+length*j/14,0)
      path.push(new Vector3(x,m.bed(x,z)+.086,z))
    }
    hot.tube(path,path.map((_,k)=>mix(.14,.02,k/14)),[0xff8127],5)
  }
  m.add(geo.finish(),m.ruin(0x434146),[0,0,0])
  m.add(hot.finish(),cracks,[0,0,0])
  m.ring([0,.27,0],12.31,.32,m.ruin(0xb88145),'y',92)
  m.ring([0,.54,0],12.31,.044,m.pulse(0xffb546),'y',92)
  smokers(m,mouths)
  m.plankton.vents=mouths.map(p=>m.world(p.toArray()))
}
