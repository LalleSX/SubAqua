import { Group, Mesh, Vector3 } from 'three'
import { Sculpt } from '../render/geometry.ts'
import { rgb, type Ocean } from '../render/ocean.ts'
import { mix, smooth, TAU } from './math.ts'

const { cos, sin, PI }=Math

// Keep the mantle, fins and light organs on the same stroke. The outer
// wing lags behind the shoulder, and the trailing edge behind the leading one.
const stroke=`
  float span=clamp((abs(p.x)-.48)/3.48,0.,1.);
  float beat=1.48*time-1.42*span+p.z*.47;
  float angle=sign(p.x)*pow(span,1.43)*(.52*sin(beat)+.09);
  mat2 bend=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  p.xy=bend*p.xy;
  n.xy=bend*n.xy;
  float streamer=smoothstep(1.47,5.6,-p.z);
  p.x+=streamer*.77*sin(1.43*time+p.z*1.35);
  p.y+=streamer*.48*sin(1.81*time+p.z*2.15);
`

function mantle() {
  const g=new Sculpt()
  const sides=48
  for(let i=-56;i<=56;i++) {
    const span=sin(i*PI/112), u=Math.abs(span)
    const x=3.96*span, back=Math.exp(-((x/.91)**2))
    const tip=Math.sqrt(1-u)
    const nose=1.72-2.87*u**1.66+.6*tip*smooth(.82,1,u)
    const tail=-1.15+.38*sin(PI*u)-.94*back
    const thickness=.47*back+.136*(1-u)**.75
    const start=g.vertices.length/3
    for(let j=0;j<sides;j++) {
      const a=j*TAU/sides, chord=.5-.5*cos(a)
      const z=mix(nose,tail,chord)
      const y=thickness*sin(a)*(1.31-.82*chord)+.06*tip*cos(a)+.11*u*u
      const tint=rgb(0x0b154a).lerp(rgb(0x39499b),u).lerp(rgb(0x4089a4),smooth(.1,-.62,sin(a)))
      g.point(x,y,z,tint,Math.abs(x),chord)
    }
    if(i> -56)g.bridge(start,start-sides,sides)
  }
  return g.finish()
}

const emerge=`
  // Fade from the gloom without sorting translucent layers against moonbells.
  if(base.r<1. && base.r<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
`

const markings=emerge+`
  // MSAA can extrapolate a narrow edge past its endpoints at a pixel center.
  float x=clamp(vUv.x,0.,3.96), chord=clamp(vUv.y,0.,1.);
  float ripple=cos(3.21*time-2.34*x-4.1*chord);
  float crest=pow(.5+.5*ripple,5.);
  float wing=smoothstep(.5,.93,x);
  float rib=pow(.5+.5*cos(68.*x+chord*14.),6.)*wing;
  float margin=exp(-chord*64.)+exp((chord-1.)*39.);
  float lace=exp(-55.*abs(chord-.84-.035*cos(4.5*x)));
  vec3 iris=mix(vec3(.05,.87,1.),vec3(.82,.35,1.),smoothstep(.24,.76,chord));
  paint*=.73+.26*noise(localPos.xz*4.2)+.32*rib;
  paint+=iris*(margin*.71+lace*.25+.16*fresnel+.13*crest*emission);
  // The bands follow the chord all the way around the wing, so the same
  // signal remains visible from below when the ray banks.
  float beads=0.;
  for(int j=0;j<4;j++) {
    float row=float(j);
    float col=x*(3.25+row*.7)+.33*row;
    float k=floor(col+.5);
    float arch=.16+.18*row+.058*sin(k*.66+row);
    vec2 delta=vec2(col-k,(chord-arch)*6.);
    float r=length(delta)*(.88+.29*cos(k*1.6+row));
    beads+=.71*(1.-smoothstep(.12,.23,r))+.29*exp(-r*r*5.);
  }
  beads*=wing*(1.-smoothstep(3.37,3.83,x));
  float spine=exp(-14.*x)*smoothstep(.1,.45,chord);
  paint=mix(paint,iris,beads*.56+spine*.56);
  float pulse=emission*(.56+1.15*crest);
  paint+=vec3(.44,.55,.72)*beads*pulse;
  glow=.27+.17*exposure+.37*margin+.36*beads+(.3*margin+.34*wing+.48*beads)*pulse;
  if(localPos.y<-.12 && x<.72) {
    float slit=pow(.5+.5*cos(27.*(localPos.z+.79*x*x)),5.);
    float gills=smoothstep(.22,.31,x)*(1.-smoothstep(.55,.65,x))*smoothstep(-.2,.03,localPos.z)*(1.-smoothstep(.9,1.1,localPos.z));
    paint*=1.-.84*slit*gills;
  }
`

function features() {
  const g=new Sculpt()
  for(const s of [-1,1]) {
    g.ellipsoid(.53*s,.36,1.01,.184,.174,.26,0x080826)
    g.ellipsoid(.57*s,.433,1.077,.132,.122,.177,0x4fe6e9)
    g.ellipsoid(.586*s,.466,1.101,.103,.119,.133,0x050319)
    g.ellipsoid(.616*s,.537,1.18,.032,.031,.04,0xffffff,5,8)
    const horn=[], widths=[], colors=[]
    for(let j=0;j<=18;j++) {
      const t=j/18
      horn.push(new Vector3(s*(.55+.24*sin(t*3.47)),.06-.22*sin(t*3.88),1.25+.94*t))
      widths.push(.196*(1-t**1.12)+.009)
      colors.push(rgb(0x182475).lerp(rgb(0x56f7ff),t))
    }
    g.tube(horn,widths,colors,12)
  }
  const tail=[], radii=[], colors=[]
  for(let i=0;i<=52;i++) {
    const t=i/52
    tail.push(new Vector3(.26*sin(5*t)*t,.05-.34*sin(t*4.6),-1.34-t*4.35))
    radii.push(.14*(1-t)**3+.023)
    colors.push(rgb(0x194783).lerp(rgb(0xba93ff),t))
  }
  g.tube(tail,radii,colors,9)
  for(const s of [-1,1]) {
    for(let i=0;i<tail.length;i++) {
      const t=i/(tail.length-1), p=tail[i]
      const width=.014+.31*sin(t*PI)**1.4*(1+.28*cos(t*17))
      for(let j=0;j<=4;j++) {
        const f=j/4, turn=t*TAU+.37
        const k=g.point(p.x+s*f*width*cos(turn),p.y+s*f*width*sin(turn),p.z,
          rgb(0x363896).lerp(rgb(0x72f4ff),f**3))
        if(i&&j)g.quad(k-6,k-1,k,k-5)
      }
    }
  }
  g.ellipsoid(...tail.at(-1)!.toArray(),.067,.067,.126,0x9bfaff)
  return g.finish()
}

export function buildVeilRay(ocean:Ocean) {
  const root=new Group(), ray=new Group()
  const wings=ocean.material('animal',{motion:stroke,pattern:markings,gloss:.18})
  const detail=ocean.material('animal',{motion:stroke,double:true,pattern:emerge+`
    float tail=smoothstep(1.47,4.,-localPos.z);
    glow=.62+.24*fresnel+tail*(.18+.61*emission);
  `})
  detail.uniforms.base=wings.uniforms.base
  detail.uniforms.emission=wings.uniforms.emission
  ray.add(new Mesh(mantle(),wings),new Mesh(features(),detail))
  root.add(ray)
  const update=(time:number,reveal:number,flare:number)=>{
    ray.visible=reveal>0
    wings.uniforms.base.value.setScalar(smooth(.02,.36,reveal))
    wings.uniforms.emission.value=flare
    const turn=1-reveal
    ray.rotation.set(.64+.13*cos(.54*time)-turn*.57,.66+.16*sin(.36*time)+turn*.81,-.15+.15*sin(.47*time)+turn*.48,'ZXY')
    ray.position.set(0,-turn*3.1,-turn*5)
  }
  return {root,update}
}
