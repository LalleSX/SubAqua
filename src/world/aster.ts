import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group,
  Mesh, Points, ShaderMaterial, Vector3
} from 'three'
import { Sculpt } from '../render/geometry.ts'
import type { Ocean } from '../render/ocean.ts'
import { whale } from './animals.ts'
import { sites, type Sighting } from './chart.ts'
import { clamp, random, smooth, TAU } from './math.ts'

const motion=`
  float wave = time * .89 - p.z * .37;
  float flex = smoothstep(0.,13.,p.z);
  p.y += 1.86*flex*sin(wave);
  p.x += flex*(.68*sin(wave*.71) - 1.44*flex);
  p.y += smoothstep(1.7,7.,abs(p.x))*.93*sin(time*1.14-abs(p.x)*.47);
  n.z += n.y*flex*.51*cos(wave);
`

const constellations=`
  vec3 q=localPos;
  float pulse=.5+.5*cos(time*2.35-q.z*.94);
  float stars=noise(vec2(q.z,q.y)+abs(q.x)*.34);
  float whorls=sin(q.z*1.44 + sin(q.y*4.) + abs(q.x)*.87 + time*.56);
  float ripple=smoothstep(.57,.94,whorls);
  float flecks=smoothstep(.61,.7,stars+.12*ripple);
  float stripe=sin(q.z*1.49+.93*cos(q.x*1.8))*.24+.21;
  float lines=1.-smoothstep(.007,.077,abs(stripe-q.y));
  float gold=clamp(flecks*(.61+.4*pulse)+lines,0.,1.);
  vec3 back=mix(vec3(.021,.087,.33),vec3(.09,.45,.58),.56*ripple+.38*stars);
  paint=mix(back,vec3(.28,.92,1.),smoothstep(.16,1.3,-q.y));
  paint=mix(paint,vec3(1.,.72,.23),gold);
  glow=.35+.95*fresnel+.33*pulse*stars+1.79*gold;
`

function streamers(){
  const silk=new Sculpt()
  for (const side of [-1,1]) {
    // Filaments extend from the pectoral fins and the tips of the flukes.
    for(let i=0;i<6;i++) {
      const fluke=i>=4
      const length=fluke?5.4+(i-4)*2:6+i*1.02
      const path=Array.from({length:28},(_,j)=>{
        const t=j/27
        const x=fluke?3.16+.42*(i-4)+.94*t:4.57+.14*i+t*(1.73+i*.59)
        const y=(fluke?.5:-1.56)+t*(.86*Math.cos(t*6+i)-.68*i)
        return new Vector3(side*x,y,(fluke?9.34:0)+t*length)
      })
      silk.tube(path,path.map((_,j)=>.094*(1-j/28)),[i%2?0x66edff:0xffba57],6)
    }
    for(let i=0;i<18;i++){
      const t=i/17
      const r=.084+.042*Math.sin(Math.PI*t)
      const x=1.77*Math.sqrt(1-(t-.37)**2*1.72)
      silk.ellipsoid(side*x,.27+.31*Math.cos(t*TAU),-5.4+9*t,r,r,r,0xffcf5a,5,8)
    }
    silk.ellipsoid(side*1.728,-.282,-4.58,.184,.131,.187,0xffde81,7,12)
  }
  return silk.finish()
}

/** The animal that answers the complete song only enters after the last
 * survey. Its orbit goes over the bearings, clear of the mechanical rings. */
export function aster(ocean:Ocean,sightings:Sighting[]) {
  const root=new Group()
  const animal=new Mesh(whale(),ocean.material('animal',{motion,pattern:constellations,double:true,gloss:.48}))
  const veil=new Mesh(streamers(),ocean.material('emitter',{motion,emission:1.9,double:true}))
  root.add(animal,veil)
  const seeds=new BufferGeometry()
  const rng=random(696)
  const dots=[]
  for(let i=0;i<630;i++) dots.push(rng(),rng()*TAU,rng())
  seeds.setAttribute('position',new Float32BufferAttribute(dots,3))
  const wake=new Points(seeds,new ShaderMaterial({
    uniforms:ocean.uniforms,
    vertexShader:`
      uniform float time;
      varying float strength;
      varying float blue;
      void main(){
        float t=fract(position.x+time*.158);
        float angle=position.y+t*1.51;
        vec3 p=vec3(cos(angle)*(2.2+position.z*2.31+t*2.3),sin(angle)*2.+sin(t*8.+time),t*21.-5.);
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(122.*position.z/max(1.,-v.z),1.,12.);
        blue=position.z;
        strength=(.68+.31*sin(angle*13.+time*2.3))*sin(t*3.14159)*smoothstep(2.,6.,-v.z)*(1.-smoothstep(28.,67.,-v.z));
      }`,
    fragmentShader:`
      varying float strength;
      varying float blue;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        gl_FragColor=vec4(mix(vec3(.21,.76,1.),vec3(1.,.8,.42),blue),strength*exp(-dot(uv,uv)*11.));
      }`,
    transparent:true,blending:AdditiveBlending,depthWrite:false
  }))
  wake.frustumCulled=false
  root.add(wake)
  root.name='Aster whale'
  root.scale.setScalar(1.63)
  ocean.dynamic.add(root)
  const sighting:Sighting={id:'aster',position:root.position}
  const center=sites.find(s=>s.id==='orrery')!.position
  const spine=new Vector3(), clearance=new Vector3()
  let start:number|undefined
  return (time:number)=>{
    const awake=ocean.uniforms.chorus.value>0
    if(awake && start===undefined){
      sightings.push(sighting)
      start=time
    } else if(!awake && start!==undefined) {
      sightings.splice(sightings.indexOf(sighting),1)
      start=undefined
    }
    root.visible=false
    if(start===undefined)return
    const a=(time-start)*.136
    root.position.set(center.x+Math.sin(a)*21,center.y+18+Math.sin(a*2)*3.2,center.z-Math.cos(a)*15)
    root.rotation.set(.24*Math.cos(a*2),-Math.atan2(21*Math.cos(a),-15*Math.sin(a)),-.18+.08*Math.cos(a*2),'YXZ')
    // Bank away before the long body reaches a hovering pilot. Measure the
    // closest point along the spine so the tail also clears the canopy.
    spine.set(0,0,1).applyQuaternion(root.quaternion)
    clearance.subVectors(root.position,ocean.uniforms.hull.value)
    clearance.addScaledVector(spine,clamp(-clearance.dot(spine),-11.6,17.4))
    const gap=clearance.length()
    if(gap<14) {
      const arc=1-smooth(2,14,gap)
      clearance.y+=1.2*arc
      root.position.addScaledVector(clearance.normalize(),7.2*arc)
      root.rotateZ(.19*arc*(clearance.x*spine.z-clearance.z*spine.x))
    }
    root.visible=root.position.distanceToSquared(ocean.camera.position)<100**2
  }
}
