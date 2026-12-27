import {
  AdditiveBlending, BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector4
} from 'three'
import type { Ocean } from './ocean.ts'
import { RING_RADIUS, type Ring } from '../world/slipstreams.ts'
import { random, TAU } from '../world/math.ts'

const SLOTS=14

// Every ring is the same geometry, posed from a small table of uniforms.
// `place.w` is the time since the boat swam through, `axis.w` scales the ring.
const pose=`
#define SLOTS ${SLOTS}
uniform vec4 place[SLOTS];
uniform vec4 axis[SLOTS];
uniform vec4 ink[SLOTS];
uniform float time;
const float radius=${RING_RADIUS.toFixed(2)};
void frame(int i, out vec3 side, out vec3 up) {
  side=normalize(cross(vec3(0.,1.,0.),axis[i].xyz));
  up=cross(axis[i].xyz,side);
}
float outline(int i, float a) {
  vec4 c=place[i];
  float sway=.055*sin(a*3.+time*1.9+c.x)+.03*sin(a*8.-time*3.1+c.z);
  return radius*axis[i].w*(1.+.85*(1.-exp(-c.w*2.7)))+sway;
}
float visible(int i, vec3 p) {
  float d=distance(p,cameraPosition);
  return ink[i].a*exp(-max(0.,d-9.)*.027)*smoothstep(1.2,4.5,d)*(1.-smoothstep(-1.4,-.4,p.y));
}
`
const tube=pose+`
attribute float film;
varying vec3 facing;
varying vec3 world;
varying vec4 tint;
varying vec3 turn;
void main() {
  int i=int(position.z);
  if(ink[i].a<=0.) { gl_Position=vec4(2.,2.,2.,1.);return; }
  vec3 side,up;
  frame(i,side,up);
  float a=position.x;
  vec3 radial=side*cos(a)+up*sin(a);
  float R=outline(i,a), age=place[i].w;
  vec3 n=radial*cos(position.y)+axis[i].xyz*sin(position.y);
  float width=(.105+.028*sin(a*5.-time*2.3))*exp(-age*3.6);
  vec3 p=place[i].xyz+(film>.5?radial*R*position.y:radial*R+n*width);
  facing=film>.5?axis[i].xyz:n;
  world=p;
  turn=vec3(a,position.y,film);
  tint=vec4(ink[i].rgb,visible(i,p)*exp(-age*4.6));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const glaze=`
uniform float time;
varying vec3 facing;
varying vec3 world;
varying vec4 tint;
varying vec3 turn;
void main() {
  if(turn.z>.5) {
    float ripple=.5+.5*sin(turn.y*31.-time*4.6+2.*sin(turn.x*3.+time));
    float skin=pow(turn.y,6.)*(.17+.17*ripple)*tint.a;
    gl_FragColor=vec4(tint.rgb*skin,skin*.3);
    return;
  }
  float rim=1.-abs(dot(normalize(facing),normalize(cameraPosition-world)));
  float swirl=.5+.5*sin(turn.x*17.+turn.y*2.-time*6.4);
  gl_FragColor=vec4(tint.rgb*(.5+1.05*rim*rim+.45*swirl*swirl)*tint.a,tint.a*(.42+.45*rim));
}
`
const bubble=pose+`
attribute vec2 grain;
uniform float height;
varying vec4 tint;
varying float pixels;
void main() {
  int i=int(grain.y);
  if(ink[i].a<=0.) { gl_Position=vec4(2.,2.,2.,1.);return; }
  vec3 side,up;
  frame(i,side,up);
  // Bubbles circle the core of the ring, then scatter as the boat bursts it.
  float a=position.x+time*.09, b=position.z+time*(1.7+9.*grain.x), age=place[i].w;
  float reach=position.y*(1.+age*4.2);
  vec3 radial=side*cos(a)+up*sin(a);
  vec3 p=place[i].xyz+radial*(outline(i,a)+reach*cos(b))+axis[i].xyz*(reach*sin(b)+age*2.6);
  p.y+=age*age*1.3;
  vec4 eye=viewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*eye;
  pixels=clamp(grain.x*height/max(1.,-eye.z),1.,90.);
  gl_PointSize=pixels;
  tint=vec4(mix(ink[i].rgb,vec3(.85,1.,1.),.55),visible(i,p)*(1.-smoothstep(.35,1.25,age)));
}
`
const droplet=`
varying vec4 tint;
varying float pixels;
void main() {
  vec2 p=(gl_PointCoord-.5)*2.;
  float r=length(p);
  float edge=exp(-abs(r-.73)*max(5.,pixels*.7));
  float spec=exp(-dot(p+vec2(.31,.44),p+vec2(.31,.44))*30.);
  gl_FragColor=vec4(tint.rgb,(1.-smoothstep(.76,1.,r))*(edge*.72+spec*1.2+.1)*tint.a);
}
`

export function bubbleRings(ocean:Ocean) {
  const vectors=()=>({value:Array.from({length:SLOTS},()=>new Vector4())})
  const uniforms={...ocean.uniforms,place:vectors(),axis:vectors(),ink:vectors(),height:{value:1}}
  const positions:number[]=[], films:number[]=[], indices:number[]=[]
  const strip=(slot:number,steps:number,film:number)=>{
    const around=72
    const start=positions.length/3
    for(let i=0;i<=around;i++)for(let j=0;j<=steps;j++) {
      positions.push(TAU*i/around,film?.4+.6*j/steps:TAU*j/steps,slot)
      films.push(film)
      if(i&&j) {
        const a=start+i*(steps+1)+j, b=a-steps-1
        indices.push(b-1,a-1,b,b,a-1,a)
      }
    }
  }
  const beads:number[]=[], grains:number[]=[]
  const rng=random(7013)
  for(let slot=0;slot<SLOTS;slot++) {
    strip(slot,3,1)
    strip(slot,8,0)
    for(let i=0;i<62;i++) {
      beads.push(rng()*TAU,.12+.42*rng()**2,rng()*TAU)
      grains.push(.035+.12*rng()**3,slot)
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('film',new Float32BufferAttribute(films,1))
  geometry.setIndex(indices)
  // Keep the ring's own color in bright water, and still let it glow.
  const rings=new Mesh(geometry,new ShaderMaterial({
    name:'Bubble rings',vertexShader:tube,fragmentShader:glaze,uniforms,side:DoubleSide,forceSinglePass:true,
    transparent:true,depthWrite:false,blending:CustomBlending,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor
  }))
  const cloud=new BufferGeometry()
  cloud.setAttribute('position',new Float32BufferAttribute(beads,3))
  cloud.setAttribute('grain',new Float32BufferAttribute(grains,2))
  const bubbles=new Points(cloud,new ShaderMaterial({
    name:'Ring bubbles',vertexShader:bubble,fragmentShader:droplet,uniforms,transparent:true,depthWrite:false,blending:AdditiveBlending
  }))
  rings.frustumCulled=bubbles.frustumCulled=false
  rings.renderOrder=8
  bubbles.renderOrder=11
  ocean.dynamic.add(rings,bubbles)

  let used=0
  return {
    clear() {
      uniforms.height.value=ocean.renderer.domElement.height*.94
      for(;used>0;used--)uniforms.ink.value[used-1].w=0
      rings.visible=bubbles.visible=false
    },
    put({position:p,forward:f}:Ring,[r,g,b]:readonly number[],strength:number,scale=1,age=0) {
      if(used===SLOTS||strength<.01)return
      uniforms.place.value[used].set(p.x,p.y,p.z,age)
      uniforms.axis.value[used].set(f.x,f.y,f.z,scale)
      uniforms.ink.value[used++].set(r,g,b,strength)
      rings.visible=bubbles.visible=true
    }
  }
}
