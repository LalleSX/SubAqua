import { Vector3 } from 'three'
import { Sculpt } from '../render/geometry.ts'
import { rgb } from '../render/ocean.ts'
import { random, smooth, TAU } from './math.ts'
import type { Species } from './chart.ts'

type Section = [z: number, xRadius: number, yRadius: number, centerHeight?: number]
function spindle(g: Sculpt, sections: Section[], sides: number, dorsal: number, belly: number) {
  let prev = 0
  for (const [z,w,h,y=0] of sections) {
    const k=g.vertices.length/3
    for(let i=0;i<sides;i++){
      const a=i*TAU/sides
      const color=rgb(dorsal).lerp(rgb(belly),smooth(.21,-.57,Math.sin(a)))
      g.point(w*Math.cos(a),y+h*Math.sin(a),z,color)
    }
    if(prev || k) g.bridge(prev,k,sides)
    prev=k
  }
}

// A membrane with a curved leading edge and a lighter ventral surface.
function fin(g: Sculpt, sections: Section[], s: number, color: number, light: number, height = .08) {
  let prev = 0
  const sides=12
  for(let i=0; i<sections.length; i++) {
    const [x,width,y,z=0]=sections[i]
    const start=g.vertices.length/3
    for(let j=0;j<sides;j++){
      const a=j*TAU/sides
      const dy=Math.sin(a)
      g.point(x*s,y+dy*width*height,z+width*Math.cos(a),dy>=0?color:light)
    }
    if(i>0) {
      if(s>0) g.bridge(start,prev,sides)
      else g.bridge(prev,start,sides)
    }
    prev=start
  }
}

export function manta() {
  const g=new Sculpt()
  const back=0x143047, belly=0xdaefe3
  spindle(g,[[-1.53,.045,.045],[-1.4,.62,.173],[-1.18,.87,.31],[-.65,1.05,.44],[-.09,1,.48],[.51,.757,.353],[.97,.45,.225],[1.51,.09,.056]],26,back,belly)
  for(const s of [-1,1]){
    fin(g,[[.33,1.23,.04,-.03],[.89,1.28,.02,-.04],[1.49,1.145,.011,-.014],[2.28,.81,.066,.059],[3.1,.55,.16,.135],[3.8,.24,.31,.32],[4.32,.014,.45,.67]],s,back,belly,.23)
    // Paired cephalic fins, eyes, shoulder blazes and gill slits.
    g.tube([new Vector3(.69*s,.04,-1.05),new Vector3(.8*s,.065,-1.53),new Vector3(.82*s,.04,-1.91),new Vector3(.67*s,.098,-2.16),new Vector3(.52*s,.16,-2.28)],
      [.207,.183,.141,.082,.016],[back,back,0x446172,0xaacccd,belly],12)
    g.ellipsoid(.874*s,.041,-1.12,.122,.125,.186,0x07121a,8,12)
    g.ellipsoid(.948*s,.066,-1.16,.057,.044,.061,0x80e5eb,6,8)
    for(let k=0;k<5;k++) {
      const z=-.82+k*.177, y=-.35-Math.sin(k*.61)*.073
      g.tube([new Vector3(.22*s,y-.03,z),new Vector3(.41*s,y,z-.025),new Vector3(.58*s,y+.069,z+.04)],[.01,.024,.009],[0x2d4556],5)
    }
    for(let j=0;j<3;j++){
      const k=g.vertices.length/3, a=j*.17
      g.point(s*(.29+a),.43,-.75,0x89b3be)
      g.point(s*.92,.28,-1.02+a,0xb7e6ed)
      g.point(s*(1.84+a),.216,-.44,0x79959f)
      g.point(s*1.23,.294,-.32+a,0xb7e6ed)
      g.quad(k,k+1,k+2,k+3)
    }
  }
  g.tube([new Vector3(0,0,1.2),new Vector3(0,-.04,1.96),new Vector3(0,-.15,3.55),new Vector3(0,-.26,5.23)],[.093,.062,.032,.006],[back],7)
  g.tube([new Vector3(0,.14,.95),new Vector3(0,.45,1.23),new Vector3(0,.505,1.34)],[.19,.084,.013],[back],8)
  return g.finish()
}

export const mantaMotion = `
  float t=time*1.56 + m[3].z*.034;
  float span=abs(p.x)/4.3;
  float wingTime=t-span*1.65+p.z*.29;
  float bend=1.48*pow(span,1.74)*sin(wingTime);
  p.y += bend;
  n.x -= n.y * sign(p.x)*(.58*pow(span,.74)*sin(wingTime)-.54*pow(span,1.74)*cos(wingTime));
  p.y += smoothstep(1.,5.,p.z)*.32*sin(t-p.z);
  p.x += smoothstep(1.,5.,p.z)*.27*sin(t*.71-p.z*.7);
`

export const mantaPattern = `
  float flank = abs(localPos.x);
  float mask = smoothstep(.5,1.2,flank)*(1.-smoothstep(3.,4.1,flank));
  float pattern = noise(localPos.xz*1.81);
  float spots = smoothstep(.62,.67,pattern+.12*noise(localPos.xz*.78));
  if(localPos.y<0.) {
    paint *= 1.-.77*spots*mask;
  } else {
    paint += vec3(.08,.27,.32)*mask*(.3+.7*pattern);
    paint += vec3(.46,.61,.66)*mask*spots;
  }`

export function whale() {
  const g=new Sculpt(), dark=0x345169, pale=0xadc2c0
  spindle(g,[[-8.3,.28,.13,-.39],[-8.18,.74,.36,-.39],[-7.6,1.09,.73,-.37],[-6.3,1.44,1.19,-.28],[-4.5,1.73,1.44,-.16],[-2.8,1.83,1.6,-.06],[-1.1,1.74,1.61],[.64,1.61,1.47],[2.18,1.38,1.31],[3.86,.99,1],[5.16,.691,.78],[6.36,.41,.58],[7.6,.27,.39],[8.49,.37,.28],[8.85,.064,.03]],34,dark,pale)
  const rng=random(247)
  for(const s of [-1,1]) {
    fin(g,[[1.25,1.04,-.37,-2.81],[1.9,.78,-.52,-2.49],[3.1,.71,-1.07,-1.7],[4.37,.516,-1.43,-.73],[5.04,.24,-1.62,.038],[5.22,.024,-1.72,.44]],s,dark,pale,.28)
    fin(g,[[0,.54,0,8.16],[.73,1.1,.022,8.42],[1.63,.994,.12,8.66],[2.47,.72,.24,9],[3.28,.39,.39,9.43],[3.78,.057,.64,9.84]],s,dark,pale,.22)
    g.ellipsoid(s*1.682,-.278,-4.58,.156,.12,.17,0x0b161f)
    g.tube([new Vector3(0,-.375,-8.32),new Vector3(s*.81,-.49,-8.135),new Vector3(s*1.2,-.54,-7.3),new Vector3(s*1.51,-.47,-6.14),new Vector3(s*1.7,-.39,-4.63)],[.032,.04,.055,.047,.03],[0x1e3547],6)
    for(let i=0; i<25;i++){
      const x=rng()*.91,z=-8.19+rng()*1.23
      g.ellipsoid(s*x,.092+(z+7.61)*.36-.18*x,z,.075,.075,.11,0x61878c,4,6)
    }
  }
  g.tube([new Vector3(0,1.16,2.38),new Vector3(0,1.63,2.74),new Vector3(0,1.83,3.26)],[.397,.234,.021],[dark],10)
  return g.finish()
}
export const whaleMotion = `
  float stroke=time*.99-p.z*.32;
  p.y += 1.75*smoothstep(1.,9.,p.z)*sin(stroke);
  p.x += .47*smoothstep(-1.,9.,p.z)*sin(time*.55-p.z*.28);
  p.y += smoothstep(1.7,5.,abs(p.x))*.29*sin(time*1.2);
`
export const whalePattern = `
  float grey=noise(localPos.xz*.25+localPos.y*.22);
  paint *= .73+.53*grey;
  if(localPos.z<-2. && localPos.y<-.65) {
    float slits=sin(localPos.x*18./(1.+.096*(localPos.z+3.)));
    paint *= .79+.16*slits;
  }`

export function turtle() {
  const g=new Sculpt()
  g.ellipsoid(0,.085,0,.891,.402,1.115,0x4a692b,15,28)
  g.ellipsoid(0,-.096,0,.85,.195,1.056,0xe3bd6e,9,24)
  g.ellipsoid(0,.025,-.997,.236,.214,.532,0x758749)
  g.ellipsoid(0,.125,-1.328,.259,.234,.336,0x92a751,10,16)
  g.ellipsoid(0,.014,-1.398,.205,.135,.28,0xffdb94)
  for(const s of [-1,1]) {
    g.ellipsoid(s*.205,.183,-1.47,.048,.057,.061,0x141817,7,10)
    g.ellipsoid(s*.222,.201,-1.48,.018,.024,.029,0xe5f6db,5,7)
    fin(g,[[.45,.242,-.019,-.676],[.81,.27,.02,-.748],[1.25,.25,.03,-.698],[1.53,.168,-.016,-.513],[1.75,.026,-.074,-.218]],s,0x88aa5a,0xe6bf6c,.33)
    fin(g,[[.417,.153,-.054,.72],[.79,.172,-.071,.93],[.93,.105,-.077,1.171],[.99,.024,-.11,1.28]],s,0x938443,0xedc678,.48)
  }
  return g.finish()
}
export const turtleMotion = `
  float span = smoothstep(.57,1.8,abs(p.x))*(1.-smoothstep(-.35,.4,p.z));
  float beat = time*2.45 + m[3].x*.24 - span*.6;
  p.y += span*.62*sin(beat);
  p.z += span*.37*cos(beat);
  p.y += smoothstep(.65,1.26,p.z)*.08*sin(beat);
`
export const turtlePattern = `
  vec3 q = localPos;
  if(q.y>-.025 && abs(q.x)<.904 && q.z<1.12 && q.z> -1.08) {
    vec2 h = q.xz * vec2(3.2,2.7);
    vec2 s = vec2(1.,1.732);
    vec2 a = mod(h,s)-s*.5, b = mod(h-s*.5,s)-s*.5;
    vec2 d = abs(dot(a,a)<dot(b,b)?a:b);
    float edge=max(dot(d,normalize(vec2(1.,1.732))),d.x);
    paint=mix(vec3(.26,.35,.095)+noise(h*.19)*vec3(.31,.22,.02),vec3(.96,.75,.32),smoothstep(.41,.49,edge));
  } else if(paint.r>.28) {
    paint *= .61 + .55*smoothstep(.22,.37,noise(q.xz*1.61+q.y*2.));
  }`

export function fish(id: Species) {
  const g=new Sculpt()
  const slim=id==='shoal'||id==='lantern', banner=id==='banner'
  const color=id==='tang'?0xffa710:banner?0xfffbc7:id==='lantern'?0x586299:0x729ebc
  const bottom=id==='tang'?0xffda19:0xe6fcff
  const h=slim?.096:banner?.289:.244
  const sides=slim?6:9
  spindle(g,[[-.56,.006,.009,-.026],[-.454,.06,h*.47],[-.313,.094,h*.862],[-.09,.113,h],[.09,.094,h*.867],[.253,.061,h*.5],[.383,.032,.043]],sides,color,bottom)
  const tailColor=slim?0x728da7:0xffb716
  const finHeight=slim?.13:.225
  for(const s of [-1,1]) {
    const k=g.vertices.length/3
    g.point(0,s*.035,.315,tailColor)
    g.point(0,s*finHeight,.633,tailColor)
    g.point(0,s*finHeight*.38,.587,tailColor)
    g.point(0,0,.53,tailColor)
    g.point(0,0,.357,tailColor)
    g.quad(k,k+1,k+2,k+4)
    g.indices.push(k+2,k+3,k+4)
    if (!slim) {
      g.ellipsoid(.092*s,h*.22,-.325,.024,.038,.038,0x0d1523,4,6)
      const j=g.vertices.length/3
      g.point(s*.107,0,-.165,0xe68c16)
      g.point(s*.177,-.108,.136,0xffd956)
      g.point(s*.096,-.091,-.073,0xfabf44)
      g.indices.push(j,j+1,j+2)
    }
  }
  const i=g.vertices.length/3
  g.point(0,h*.78,-.31,color)
  g.point(0,h*(banner?1.7:1.32),-.027,slim?color:0xffcc34)
  g.point(0,h*.86,.216,slim?color:0xff9b0a)
  g.point(0,h*.4,.195,color)
  g.quad(i,i+1,i+2,i+3)
  if (banner) g.tube([new Vector3(0,.35,-.066),new Vector3(0,.508,.138),new Vector3(0,.566,.54),new Vector3(0,.464,.88)],[.046,.028,.018,.002],[0xfffdee],4)
  return g.finish()
}

export const swim = `
  float phase=time*6.6 + m[3].x*1.76 + m[3].z*.64;
  p.x += (.024+.15*smoothstep(-.05,.75,p.z))*sin(phase-p.z*4.8);
  n.z += n.x * .21*cos(phase-p.z*4.8);
`
export const markings: Partial<Record<Species,string>> = {
  tang: `
    if (localPos.x*localPos.x<.012 && localPos.z>.22 && localPos.z<.34) paint *= vec3(.38,.24,.14);
    if(paint.r>.8) {
      float line=sin(localPos.y*112.+localPos.z*5.+sin(localPos.z*13.));
      paint.g+=.072*line;
      glow+=.21;
    }`,
  banner: `
    float band = localPos.z - localPos.y*.38;
    if((abs(band+.304)<.076 || abs(band-.058)<.106) && localPos.y<.395) paint = vec3(.038,.061,.092);
    if(localPos.z>.145 && localPos.y<.34) paint = vec3(1.,.693,.079);`,
  lantern: `
    float spots = smoothstep(.47,.86,cos(localPos.z*45.))*(1.-smoothstep(.009,.032,abs(localPos.y+.037)));
    glow+=spots*2.; paint=mix(paint,vec3(.17,.95,1.),spots);`
}

export function moonbell() {
  const g=new Sculpt(), rng=random(33)
  const sides=42
  let prev=0
  for(let i=0;i<=10;i++) {
    const t=i*.1, angle=t*1.88
    const start=g.vertices.length/3
    for(let j=0;j<sides;j++){
      const a=j*TAU/sides
      const scallop=Math.cos(a*11)*.043*t*t
      const r=Math.sin(angle)*(.97+scallop)
      g.point(Math.sin(a)*r,Math.cos(angle)*.79+scallop,Math.cos(a)*r,rgb(0x70eeff).lerp(rgb(0xb673ff),t),t,a)
    }
    if(i) g.bridge(start,prev,sides)
    prev=start
  }
  for(let j=0;j<21;j++){
    const a=TAU*j/21, len=.97+rng()*2.36, r=.37+rng()*.57
    const path=[], radii=[]
    for(let i=0;i<=12;i++){
      const u=i/12
      path.push(new Vector3(r*Math.sin(a)+u*.22*Math.sin(10*u+a),.03-u*len,r*Math.cos(a)+u*.15*Math.cos(8*u)))
      radii.push((.031+.041*(1-r))*(1-.89*u))
    }
    g.tube(path,radii,[0x97e9f9,0xcac1ff,0xa27bff],4,0,-1)
  }
  return g.finish()
}
export const bellMotion = `
  float beat = time*2.7 + m[3].x;
  p.xz *= 1.+(.11-.086*p.y)*sin(beat+p.y);
  p.y += .091*cos(beat);
  float sweep = smoothstep(0.,2.8,-p.y);
  p.x += sweep*(.26*sin(beat*.66+p.y*2.4)+.43);
  p.z += sweep*.29*cos(beat*.81+p.y*2.6);
`
export const bellPattern = `
  float filaments = pow(.5+.5*cos(vUv.y*11.),12.);
  float light = .81 + .26*sin(time*2.7+p.x);
  float rim = smoothstep(.88,1.,vUv.x);
  glow = (.51 + .8*rim + .78*filaments + .76*fresnel)*light;
  alpha = vUv.x<0. ? .76 : .27+.35*fresnel+.30*filaments+.44*rim;
`
