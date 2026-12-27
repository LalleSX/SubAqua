import {
  AdditiveBlending, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Vector3
} from 'three'
import type { Ocean } from './ocean.ts'
import { random } from '../world/math.ts'

// Each strip follows a drifting grain. Wrap the head in a volume around the
// viewer and fade the whole trail together before it crosses the boundary.
const vertex=`
attribute vec4 seed;
uniform vec3 velocity;
uniform vec3 transport;
uniform vec3 hull;
uniform float time;
uniform float night;
varying vec2 lane;
varying vec3 tint;
void main() {
  vec3 box=vec3(48.,32.,48.);
  vec3 head=mod(seed.xyz*box+transport-cameraPosition,box)-box*.5;
  vec3 margin=box*.5-abs(head);
  float fade=smoothstep(0.,5.,min(margin.y,min(margin.x,margin.z)));
  float speed=length(velocity);
  vec3 along=velocity/max(.001,speed);
  vec3 across=vec3(along.z,0.,-along.x);
  float lengthM=(1.1+2.6*seed.w)*min(1.25,speed);
  float u=(position.x-1.)*lengthM;
  vec3 p=cameraPosition+head+along*u;
  float a=seed.w*73.+u*.96-time*.67;
  p+=across*(.26*sin(a))+vec3(0.,.16*cos(a*1.21),0.);
  vec3 tangent=along+across*(.25*cos(a))-vec3(0.,.194*sin(a*1.21),0.);
  vec3 wing=cross(tangent,p-cameraPosition);
  float d=distance(p,cameraPosition);
  wing/=max(.001,length(wing));
  fade*=smoothstep(3.,7.,d)*(1.-smoothstep(15.,25.,d));
  fade*=smoothstep(2.4,5.,distance(p,hull))*(1.-smoothstep(-2.,-.3,p.y));
  fade*=smoothstep(.05,.95,speed)*(.66+.34*seed.w);
  tint=mix(vec3(.8,1.3,1.24),vec3(.12,.59,1.),night)*fade;
  lane=position.xy;
  p+=wing*position.y*(.036+.0028*d);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const fragment=`
varying vec2 lane;
varying vec3 tint;
void main() {
  float core=lane.y*lane.y;
  float tip=1.-lane.x;
  float streak=exp(-core*14.)*lane.x*lane.x*.53;
  float head=exp(-core*5.-1300.*(tip-.044)*(tip-.044));
  gl_FragColor=vec4(tint,(head+streak)*smoothstep(0.,.035,tip));
}
`

export function currentTrails(ocean:Ocean,transport:Vector3) {
  const rng=random(42675)
  const geometry=new InstancedBufferGeometry()
  const positions=[],indices=[]
  for(let i=0;i<=12;i++) {
    positions.push(i/12,-1,0,i/12,1,0)
    const a=2*i
    if(i)indices.push(a-2,a-1,a,a,a-1,a+1)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.instanceCount=412
  const seeds=Float32Array.from({length:geometry.instanceCount*4},rng)
  geometry.setAttribute('seed',new InstancedBufferAttribute(seeds,4))
  const velocity=new Vector3()
  const material=new ShaderMaterial({
    name:'Current trails',vertexShader:vertex,fragmentShader:fragment,
    uniforms:{...ocean.uniforms,velocity:{value:velocity},transport:{value:transport}},
    side:DoubleSide,forceSinglePass:true,transparent:true,blending:AdditiveBlending,depthWrite:false
  })
  const mesh=new Mesh(geometry,material)
  mesh.frustumCulled=false
  mesh.renderOrder=9
  ocean.dynamic.add(mesh)
  return (water:Vector3,lens:boolean)=>{
    mesh.visible=!lens&&water.lengthSq()>.05**2
    if(mesh.visible)velocity.copy(water)
  }
}
