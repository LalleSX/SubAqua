import { AdditiveBlending, Group, Mesh, ShaderMaterial, Vector3 } from 'three'
import type { Ocean } from './ocean.ts'
import type { Kestrel } from './kestrel.ts'
import { bubbleRings } from './bubble-rings.ts'
import { streamFlow, wakeRibbons } from './stream-flow.ts'
import { streamIds, streams, type Ring, type Slipstreams, type StreamId } from '../world/slipstreams.ts'
import type { Pilot } from '../world/navigation.ts'
import { clamp, damp, smooth, wrapAngle } from '../world/math.ts'

const gold=[1.35,.86,.2], aqua=[.34,1.12,1.02], white=[1.1,1.3,1.25], dusk=[.34,.4,.78]

/** The best run returns as a pale outline of Kestrel. It borrows the hull's own geometry. */
function echo(ocean:Ocean,sub:Kestrel) {
  const strength={value:0}
  const material=new ShaderMaterial({
    name:'Echo',uniforms:{time:ocean.uniforms.time,strength},
    vertexShader:`
      varying vec3 world;
      varying vec3 facing;
      void main() {
        vec4 w=modelMatrix*vec4(position,1.);
        world=w.xyz;
        facing=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform float time;
      uniform float strength;
      varying vec3 world;
      varying vec3 facing;
      void main() {
        vec3 ray=cameraPosition-world;
        float rim=1.-abs(dot(normalize(facing),normalize(ray)));
        float scan=.74+.26*sin(world.y*21.-time*5.);
        vec3 light=mix(vec3(.1,.5,1.),vec3(.66,1.1,1.2),rim)*(.035+.62*rim*rim);
        gl_FragColor=vec4(light*scan*strength*exp(-max(0.,length(ray)-12.)*.021),1.);
      }`,
    transparent:true,blending:AdditiveBlending,depthWrite:false
  })
  const root=new Group()
  root.name='Echo of the best run'
  for(const part of sub.sub.root.children) {
    if(part instanceof Mesh&&part.geometry.type!=='PlaneGeometry')root.add(new Mesh(part.geometry,material))
  }
  root.visible=false
  for(const part of root.children)part.renderOrder=7
  ocean.dynamic.add(root)
  return {root,strength}
}

type Burst={ring:Ring,good:boolean,scale:number,age:number}
export class SlipstreamView {
  private rings:ReturnType<typeof bubbleRings>
  private flow:ReturnType<typeof streamFlow>
  private wake:ReturnType<typeof wakeRibbons>
  private echo:ReturnType<typeof echo>
  private bursts:Burst[]=[]
  private shown?:StreamId
  private glow=0
  private heading=0
  private still=matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(ocean:Ocean,sub:Kestrel) {
    this.rings=bubbleRings(ocean)
    this.flow=streamFlow(ocean)
    this.wake=wakeRibbons(ocean)
    this.echo=echo(ocean,sub)
  }

  pass(ring:Ring,good:boolean,ends=false) {
    this.bursts.push({ring,good,scale:1,age:0})
    if(ends)this.bursts.push({ring,good,scale:1.3,age:0})
  }

  update(slip:Slipstreams,pilot:Pilot,sub:Kestrel,eye:Vector3,dt:number,time:number) {
    const {rings,bursts}=this, {active}=slip
    const beat=.86+.14*Math.sin(time*5.2)
    rings.clear()
    let nearest:StreamId|undefined, range=96
    if(active) {
      const list=streams[active].rings
      for(let i=slip.index;i<Math.min(list.length,slip.index+7);i++) {
        const ahead=i-slip.index
        const ink=ahead?aqua:gold, strength=ahead?.86-.09*ahead:1.12*beat
        rings.put(list[i],ink,strength)
        if(i===list.length-1)rings.put(list[i],white,strength*.8,1.3)
      }
    } else for(const id of streamIds) {
      const [gate]=streams[id].rings
      const d=eye.distanceTo(gate.position)
      if(d>110)continue
      const chosen=slip.course===id
      const strength=(chosen?1.1*beat:.78)*(1-smooth(70,110,d))
      rings.put(gate,chosen?gold:aqua,strength)
      rings.put(gate,white,strength*.62,1.3)
      if(d<range) {nearest=id;range=d}
    }
    for(const b of bursts) {
      b.age+=dt
      rings.put(b.ring,b.good?white:dusk,b.good?.95:.5,b.scale,b.age)
    }
    if(bursts.length&&bursts[0].age>1.3)bursts.shift()

    const id=active??nearest
    this.glow=damp(this.glow,active?1:(id===slip.course?.62:.3)*(1-smooth(30,88,range)),3.4,dt)
    if(id)this.shown=id
    this.flow(this.shown,active?slip.metre-14:0,active?slip.metre+84:40,this.still||!id&&this.glow<.02?0:this.glow)
    this.wake(sub,this.still?0:pilot.rush,dt)

    const {root,strength}=this.echo
    const pose=slip.ghost(root.position)
    root.visible=!!pose
    if(!pose)return
    // Lean into turns like the real boat, and step aside when the two overlap.
    const turn=dt?wrapAngle(pose.heading-this.heading)/dt:0
    this.heading=pose.heading
    root.rotation.set(pose.pitch,-pose.heading,damp(root.rotation.z,clamp(-turn*.17,-.3,.3),4,dt),'YXZ')
    const gap=root.position.distanceTo(sub.sub.root.visible?pilot.position:eye)
    strength.value=smooth(2.2,6.5,gap)*smooth(1.5,5,root.position.distanceTo(eye))*smooth(.1,.8,slip.time)
  }
}
