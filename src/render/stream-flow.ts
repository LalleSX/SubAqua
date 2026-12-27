import {
  AdditiveBlending, BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, FloatType,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, RGBAFormat, ShaderMaterial, Vector2, Vector3
} from 'three'
import type { Ocean } from './ocean.ts'
import type { Kestrel } from './kestrel.ts'
import { streamIds, streams, type StreamId } from '../world/slipstreams.ts'
import { random } from '../world/math.ts'

// Ribbons run along a lane stored one metre per texel. Their place in the
// lane is fixed to the world, so the window around the boat only fades them.
const vertex=`
attribute vec4 seed;
uniform highp sampler2D lanes;
uniform int row;
uniform float count;
uniform vec2 span;
uniform float strength;
uniform float time;
uniform float night;
uniform vec3 hull;
varying vec2 ribbon;
varying vec3 tint;
vec3 along(float s) {
  s=clamp(s,0.,count-1.001);
  int i=int(s);
  return mix(texelFetch(lanes,ivec2(i,row),0).xyz,texelFetch(lanes,ivec2(i+1,row),0).xyz,fract(s));
}
void main() {
  float range=span.y-span.x;
  float s=mod(seed.x*count+time*(8.+9.*seed.w)-span.x,range);
  float fade=smoothstep(0.,9.,s)*(1.-smoothstep(range-18.,range,s))*strength;
  float u=max(0.,span.x+s+(position.x-1.)*(2.4+4.2*seed.w));
  vec3 t=normalize(along(u+.7)-along(u-.7));
  vec3 side=normalize(cross(vec3(0.,1.,0.),t));
  float a=seed.y*6.2832+u*.052+.4*sin(time*.6+seed.z*9.);
  vec3 p=along(u)+(side*cos(a)+cross(t,side)*sin(a))*mix(1.7,4.9,seed.z);
  float d=distance(p,cameraPosition);
  fade*=smoothstep(1.5,5.5,d)*(1.-smoothstep(38.,78.,d))*smoothstep(1.2,2.6,distance(p,hull));
  fade*=1.-smoothstep(-1.6,-.3,p.y);
  vec3 wing=cross(t,p-cameraPosition);
  p+=wing/max(.001,length(wing))*position.y*(.028+.0023*d);
  tint=mix(vec3(.72,1.24,1.2),vec3(.2,.72,1.1),night)*fade;
  ribbon=position.xy;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const fragment=`
varying vec2 ribbon;
varying vec3 tint;
void main() {
  float core=exp(-ribbon.y*ribbon.y*9.);
  float tip=1.-ribbon.x;
  gl_FragColor=vec4(tint,core*ribbon.x*ribbon.x*smoothstep(0.,.06,tip)*.62);
}
`

export function streamFlow(ocean:Ocean) {
  const width=Math.max(...streamIds.map(id=>streams[id].lane.length))
  const data=new Float32Array(width*streamIds.length*4)
  streamIds.forEach((id,row)=>streams[id].lane.forEach(({position},i)=>position.toArray(data,(row*width+i)*4)))
  const lanes=new DataTexture(data,width,streamIds.length,RGBAFormat,FloatType)
  lanes.needsUpdate=true

  const geometry=new InstancedBufferGeometry()
  const positions:number[]=[], indices:number[]=[]
  for(let i=0;i<=10;i++) {
    positions.push(i/10,-1,0,i/10,1,0)
    const a=2*i
    if(i)indices.push(a-2,a-1,a,a,a-1,a+1)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.instanceCount=900
  const rng=random(9127)
  geometry.setAttribute('seed',new InstancedBufferAttribute(Float32Array.from({length:geometry.instanceCount*4},rng),4))
  const span=new Vector2()
  const uniforms={...ocean.uniforms,lanes:{value:lanes},row:{value:0},count:{value:1},span:{value:span},strength:{value:0}}
  const mesh=new Mesh(geometry,new ShaderMaterial({
    name:'Slipstream',vertexShader:vertex,fragmentShader:fragment,uniforms,
    side:DoubleSide,forceSinglePass:true,transparent:true,blending:AdditiveBlending,depthWrite:false
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=9
  mesh.visible=false
  ocean.dynamic.add(mesh)
  return (id:StreamId|undefined,from:number,to:number,strength:number)=>{
    mesh.visible=!!id&&strength>.01
    if(!id)return
    const {length}=streams[id].lane
    uniforms.row.value=streamIds.indexOf(id)
    uniforms.count.value=length
    uniforms.strength.value=strength
    span.set(Math.max(0,from),Math.min(length-1,to))
  }
}

const SAMPLES=40
const at=new Vector3(), next=new Vector3(), wing=new Vector3(), view=new Vector3()
/** Twin vapour trails from the nacelles while the current has hold of the boat. */
export function wakeRibbons(ocean:Ocean) {
  const history=[-1,1].map(()=>Array.from({length:SAMPLES},()=>new Vector3()))
  const geometry=new BufferGeometry()
  const positions=new Float32BufferAttribute(new Float32Array(SAMPLES*2*2*3),3)
  const uv:number[]=[], indices:number[]=[]
  for(let side=0;side<2;side++)for(let i=0;i<SAMPLES;i++) {
    uv.push(i/(SAMPLES-1),-1,i/(SAMPLES-1),1)
    const a=(side*SAMPLES+i)*2
    if(i)indices.push(a-2,a-1,a,a,a-1,a+1)
  }
  geometry.setAttribute('position',positions)
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const strength={value:0}
  const mesh=new Mesh(geometry,new ShaderMaterial({
    name:'Slipstream wake',uniforms:{strength},
    vertexShader:'varying vec2 ribbon; void main() { ribbon=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader:`
      uniform float strength;
      varying vec2 ribbon;
      void main() {
        float core=exp(-ribbon.y*ribbon.y*7.);
        float tail=1.-ribbon.x;
        gl_FragColor=vec4(mix(vec3(.2,.9,1.),vec3(.95,1.15,1.1),core*tail),core*tail*tail*strength);
      }`,
    side:DoubleSide,forceSinglePass:true,transparent:true,blending:AdditiveBlending,depthWrite:false
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=9
  mesh.visible=false
  ocean.dynamic.add(mesh)
  let clock=0
  return (sub:Kestrel,rush:number,dt:number)=>{
    const hull=sub.sub.root
    const shown=rush>.02&&hull.visible
    clock+=dt
    const shift=shown&&mesh.visible&&clock>.016
    if(shift)clock=0
    for(const [s,trail] of history.entries()) {
      if(shift)trail.unshift(trail.pop()!)
      trail[0].set(s?1.33:-1.33,-.148,1.72).applyQuaternion(hull.quaternion).add(hull.position)
      if(!mesh.visible)for(const p of trail)p.copy(trail[0])
    }
    mesh.visible=shown
    if(!shown)return
    strength.value=rush*.5
    for(const [s,trail] of history.entries())for(let i=0;i<SAMPLES;i++) {
      at.copy(trail[i])
      next.copy(trail[Math.min(SAMPLES-1,i+1)])
      if(i===SAMPLES-1)next.copy(at).multiplyScalar(2).sub(trail[i-1])
      view.subVectors(ocean.camera.position,at)
      wing.subVectors(at,next).cross(view).normalize()
      const reach=.05+.13*i/SAMPLES, k=(s*SAMPLES+i)*2
      positions.setXYZ(k,at.x-wing.x*reach,at.y-wing.y*reach,at.z-wing.z*reach)
      positions.setXYZ(k+1,at.x+wing.x*reach,at.y+wing.y*reach,at.z+wing.z*reach)
    }
    positions.needsUpdate=true
  }
}
