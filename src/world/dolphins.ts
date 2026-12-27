import { CatmullRomCurve3, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, Vector4 } from 'three'
import { Sculpt } from '../render/geometry.ts'
import type { Ocean } from '../render/ocean.ts'
import type { Plankton } from '../render/particles.ts'
import { clamp, random, smooth, TAU } from './math.ts'
import type { Dolphin, Pod } from './pod.ts'

type Rib=[z:number,width:number,height:number,center:number]
const ribs:Rib[]=[
  [-1.64,.012,.01,-.088],[-1.6,.045,.031,-.086],[-1.46,.063,.045,-.08],[-1.3,.082,.063,-.071],[-1.22,.112,.098,-.053],
  [-1.15,.166,.162,-.018],[-1.04,.223,.226,.014],[-.88,.268,.27,.016],[-.62,.313,.315,.004],[-.26,.337,.344,0],
  [.1,.322,.334,.004],[.45,.262,.284,.013],[.8,.178,.212,.025],[1.1,.104,.147,.035],[1.34,.056,.098,.041],[1.55,.031,.058,.044],[1.68,.01,.02,.044]
]
type Foil=[span:number,chord:number,z:number]
const flipper:Foil[]=[[0,.13,-.65],[.15,.137,-.61],[.31,.113,-.53],[.46,.074,-.42],[.56,.034,-.33],[.6,.005,-.28]]
const dorsal:Foil[]=[[-.08,.29,0],[.05,.238,.045],[.15,.17,.122],[.24,.11,.212],[.32,.062,.3],[.375,.027,.37],[.395,.004,.405]]
const fluke:Foil[]=[[0,.125,1.55],[.09,.17,1.59],[.23,.145,1.66],[.39,.103,1.75],[.53,.055,1.86],[.61,.007,1.95]]

function foil(g:Sculpt,sections:Foil[],thickness:number,tint:number,at:(span:number,rise:number)=>[number,number]) {
  const sides=14
  for(const [i,[span,chord,z]] of sections.entries()) {
    const start=g.vertices.length/3
    for(let j=0;j<sides;j++) {
      const a=j*TAU/sides, c=Math.cos(a)
      // Blunt along the leading edge, sharp along the trailing one.
      g.point(...at(span,Math.sin(a)*chord*thickness*(1-.62*c)),z+c*chord,tint)
    }
    if(i)g.bridge(start-sides,start,sides)
  }
}

function dolphin() {
  const g=new Sculpt(), rings=66, sides=32
  const girth=new CatmullRomCurve3(ribs.map(([z,w,h])=>new Vector3(z,w,h)))
  const spine=new CatmullRomCurve3(ribs.map(([z,,,y])=>new Vector3(z,y,0)))
  for(let i=0;i<=rings;i++) {
    const {x:z,y:w,z:h}=girth.getPoint(i/rings), {y}=spine.getPoint(i/rings)
    for(let j=0;j<sides;j++) {
      const a=j*TAU/sides
      // The first texture coordinate separates painted skin from the fins.
      g.point(w*Math.cos(a),y+h*Math.sin(a),z,0xffffff,1,a)
    }
    if(i)g.bridge((i-1)*sides,i*sides,sides)
  }
  for(const s of [-1,1]) {
    foil(g,flipper,.2,0x2b3d4c,(span,rise)=>[s*(.2+span*.84),-.18-span*.45+rise])
    foil(g,fluke,.17,0x2b3d4c,(span,rise)=>[s*span,.044+rise])
    g.ellipsoid(s*.214,-.026,-1.035,.026,.031,.04,0x05080b,7,10)
    g.ellipsoid(s*.234,-.013,-1.049,.008,.009,.011,0xdff6ff,5,7)
  }
  foil(g,dorsal,.13,0x27394a,(span,rise)=>[rise,.3+span])
  return g.finish()
}

// The stroke travels from the shoulders to the flukes. Turns and leaps curve
// the whole spine, and every fin follows the body underneath it.
const motion=`
  float tail=smoothstep(-.62,1.72,p.z);
  float wave=pose.x-p.z*1.35;
  float drive=pose.y*.37*tail*tail;
  float slope=pose.y*(.28*tail*sin(wave)-.5*tail*tail*cos(wave))+.42*pose.w*p.z;
  p.y+=drive*sin(wave)+pose.y*.04*(1.-tail)*sin(wave+2.2)+.21*pose.w*p.z*p.z;
  p.x+=.23*pose.z*p.z*p.z;
  p.y+=.055*sin(time*1.9+pose.x*.5)*smoothstep(.34,.76,abs(position.x))*step(position.z,0.);
  n.z-=n.y*slope+n.x*.46*pose.z*p.z;
`

const hide=`
  vec3 q=localPos;
  if(vUv.x>.5) {
    vec3 cape=vec3(.075,.118,.165), flank=vec3(.33,.45,.53), pale=vec3(.92,.965,.95);
    // The dark cape dips below the dorsal fin and climbs toward the tail.
    float saddle=.135-.17*exp(-pow((q.z+.08)*1.5,2.))+.05*smoothstep(.5,1.2,q.z)+.014*sin(q.z*7.);
    float side=q.y+.02*noise(q.xz*1.7+base.r*3.);
    vec3 skin=mix(pale,flank,smoothstep(-.215,-.1,side+.12*smoothstep(-.8,-1.25,q.z)));
    skin=mix(skin,cape,smoothstep(saddle-.035,saddle+.035,side));
    // One pale ribbon runs from the eye to the tail.
    float ribbon=q.y+.012-.115*smoothstep(-.95,1.05,q.z);
    float width=.026+.03*smoothstep(.95,-.2,q.z)*smoothstep(-1.,-.5,q.z);
    float band=(1.-smoothstep(width*.5,width*1.35,abs(ribbon)))*smoothstep(-1.02,-.86,q.z)*(1.-smoothstep(.95,1.3,q.z));
    skin=mix(skin,vec3(.86,.97,1.),.88*band);
    // A dark patch around the eye, a line to the flipper and a smile.
    float eye=length((q.yz-vec2(-.024,-1.035))*vec2(1.15,.8));
    skin=mix(skin,cape,(1.-smoothstep(.036,.074,eye))*.9);
    float bridle=(1.-smoothstep(.008,.026,abs(q.y+.075+.2*(q.z+1.02))))*smoothstep(-1.0,-.96,q.z)*(1.-smoothstep(-.72,-.6,q.z));
    skin=mix(skin,flank*.72,bridle*.7);
    float smile=(1.-smoothstep(.004,.013,abs(q.y+.092-.058*smoothstep(-1.36,-1.05,q.z))))*(1.-smoothstep(-1.12,-1.07,q.z));
    skin*=1.-.82*smile;
    float blowhole=1.-smoothstep(.012,.03,length(vec2(q.x,(q.z+.84)*1.5)));
    skin*=1.-.7*blowhole*step(0.,q.y);
    paint=skin*(.93+.12*noise(q.zy*2.3+q.x));
  } else if(paint.r>.1&&paint.r<.5)paint*=.9+.25*noise(q.xz*3.);
  paint*=.92+.16*base.g;
  // Plankton spark along the edges of a body moving through dark water.
  float wake=night*step(p.y,0.)*(.3+.7*emission);
  paint=mix(paint,vec3(.08,.8,1.),wake*.5*fresnel);
  glow=.05+wake*(1.25*fresnel+.1);
`

type Drop={p:Vector3,v:Vector3,size:number}
const still=new Quaternion()
const matrix=new Matrix4(), scale=new Vector3(), point=new Vector3()
const TRAIL=13, SPRAY=360

/** Five dolphins with their splashes, bubbles and glowing wakes. */
export function buildPod(ocean:Ocean,pod:Pod,plankton:Plankton) {
  const body=dolphin(), rng=random(733)
  const animals=pod.members.map((d,i)=>{
    const skin=ocean.material('animal',{motion,pattern:hide,gloss:.42,double:true})
    skin.uniforms.base.value.setRGB(1-.05*i,1-.07*(i%3),1)
    const mesh=new Mesh(body,skin)
    mesh.scale.setScalar(d.size)
    mesh.frustumCulled=false
    ocean.dynamic.add(mesh)
    const trail=Array.from({length:TRAIL},(_,k)=>({p:new Vector3(0,-9999,0),size:(.62-.032*k)*d.size,tint:k%3?0x2ee6ff:0x7f9bff,light:0}))
    plankton.glows.push(...trail)
    return {d,mesh,skin,trail,release:0}
  })

  const pearl=new Sculpt()
  pearl.ellipsoid(0,0,0,1,1,1,0xeffcff,5,7)
  const spray=new InstancedMesh(pearl.finish(),ocean.material('animal',{gloss:.9,emission:.34}),SPRAY)
  spray.frustumCulled=false
  spray.count=0
  ocean.dynamic.add(spray)
  const drops:Drop[]=[]
  const rings=ocean.uniforms.splashes.value
  let ring=0, last=0, voice=0

  function splash(p:Vector3,force:number,out:boolean) {
    const foam:Vector4=rings[ring++%rings.length]
    foam.set(p.x,p.z,0,force)
    plankton.burst(p,Math.round(34*force),out?.5:.9,out?0:-2.6)
    for(let i=0;i<96*force&&drops.length<SPRAY;i++) {
      const a=rng()*TAU, spread=(.4+rng()*1.9)*(out?.7:1), rise=(1.4+rng()**2*4.6)*(.6+.4*force)
      drops.push({p:new Vector3(p.x+Math.sin(a)*.3,.02,p.z+Math.cos(a)*.3),
        v:new Vector3(Math.sin(a)*spread,rise,Math.cos(a)*spread),size:.017+rng()**3*.042})
    }
  }

  const nose=(d:Dolphin,reach:number)=>point.set(
    Math.sin(d.yaw)*Math.cos(d.pitch),Math.sin(d.pitch),-Math.cos(d.yaw)*Math.cos(d.pitch)).multiplyScalar(reach*d.size).add(d.position)

  return {
    /** A thread of bubbles from the blowhole goes with every whistle. */
    sing() { voice=.9 },
    update(time:number,dt:number) {
      const eye=ocean.camera.position, dark=ocean.uniforms.night.value
      for(const {position,force,out} of pod.splashes)
        if(position.distanceToSquared(eye)<90**2)splash(position,force,out)
      voice=Math.max(0,voice-dt)
      // Shift the trails at a fixed rate, so they keep their length at any speed.
      const shift=Math.floor(time*15)!==Math.floor(last*15)
      last=time
      for(const a of animals) {
        const {d,mesh,skin,trail}=a
        const range=d.position.distanceTo(eye)
        mesh.visible=range<100
        if(!mesh.visible) {
          for(const t of trail)t.light=0
          continue
        }
        mesh.position.copy(d.position)
        mesh.rotation.set(d.pitch,-d.yaw,d.roll,'YXZ')
        skin.uniforms.pose.value.set(d.stroke,d.effort,d.bend,d.arch)
        skin.uniforms.emission.value=d.effort
        if(shift) {
          const p=trail.pop()!
          p.p.copy(nose(d,-1.45))
          trail.unshift(p)
        }
        const speed=d.velocity.length()
        for(const [k,t] of trail.entries())
          t.light=dark*(t.p.y<-.1&&t.p.distanceToSquared(d.position)<40**2?1:0)*(1-k/TRAIL)*.5*smooth(1.5,7,speed)*smooth(2,7,range)
        const busy=d.act==='plunge'?64:voice&&d.act==='swim'?26:speed>13?9:0
        a.release+=dt*busy*Number(range<40)
        if(a.release>=1) {
          plankton.burst(nose(d,d.act==='plunge'?-.4:.95),Math.floor(a.release),.16*d.size,0)
          a.release%=1
        }
      }
      for(const r of rings)if(r.w&&(r.z+=dt)>4)r.w=0
      if(!drops.length&&!spray.count)return
      let n=0
      for(let i=drops.length-1;i>=0;i--) {
        const {p,v,size}=drops[i]
        v.y-=9.8*dt
        p.addScaledVector(v,dt)
        if(p.y<0) {drops.splice(i,1);continue}
        const stretch=clamp(v.length()*.16,1,1.7)
        spray.setMatrixAt(n++,matrix.compose(p,still,scale.set(size,size*stretch,size)))
      }
      spray.count=n
      // From underwater, the foam overhead tells the story.
      spray.visible=eye.y>0
      spray.instanceMatrix.needsUpdate=true
    }
  }
}
