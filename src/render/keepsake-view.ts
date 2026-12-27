import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, type Group, Points, Quaternion, ShaderMaterial, Vector3 } from 'three'
import { buildKeepsake, wetKit } from './keepsake-models.ts'
import type { Kestrel } from './kestrel.ts'
import type { Ocean } from './ocean.ts'
import type { Plankton } from './particles.ts'
import { clamp, ease, mix, smooth } from '../world/math.ts'
import { GLINT_TIME, keepsakes, type Keepsake, type KeepsakeId, type Keepsakes } from '../world/keepsakes.ts'

const HAUL=1.5
const up=new Vector3(0,1,0)

/** Four-pointed stars that carry farther through the water than the object itself. */
function sparkles(ocean:Ocean) {
  const count=keepsakes.length
  const position=new Float32BufferAttribute(new Float32Array(count*3),3)
  const light=new Float32BufferAttribute(new Float32Array(count),1)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',position)
  geometry.setAttribute('light',light)
  const height={value:1}
  const stars=new Points(geometry,new ShaderMaterial({
    name:'Glints',uniforms:{height},
    vertexShader:`
      attribute float light;
      uniform float height;
      varying float power;
      void main() {
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        float d=max(1.,-eye.z);
        power=light*smoothstep(1.2,4.,d);
        gl_PointSize=power>0.?clamp(height*(1.1+.05*d)*(.5+.5*power)/d,1.,260.):0.;
      }`,
    fragmentShader:`
      varying float power;
      void main() {
        vec2 p=abs(gl_PointCoord-.5)*2.;
        float rays=exp(-p.x*22.)*exp(-p.y*3.6)+exp(-p.y*22.)*exp(-p.x*3.6);
        float heart=exp(-dot(p,p)*34.)+.2*exp(-dot(p,p)*6.);
        float edge=1.-smoothstep(.7,1.,max(p.x,p.y));
        gl_FragColor=vec4(mix(vec3(1.,.72,.26),vec3(1.,.97,.86),heart),(rays+heart)*edge*power);
      }`,
    transparent:true,blending:AdditiveBlending,depthWrite:false
  }))
  stars.name='Glints'
  stars.frustumCulled=false
  stars.renderOrder=12
  ocean.dynamic.add(stars)
  return {
    set(i:number,{x,y,z}:Vector3,value:number) {
      position.setXYZ(i,x,y,z)
      light.setX(i,value)
    },
    flush() {
      height.value=ocean.renderer.domElement.height
      stars.visible=light.array.some(n=>n>.01)
      position.needsUpdate=light.needsUpdate=true
    }
  }
}

type Haul={root:Group,from:Vector3,age:number,aboard:()=>void}
const hatch=new Vector3(), spot=new Vector3(), yaw=new Quaternion()

/** The lost things themselves, and the trip up to the hatch. */
export class KeepsakeView {
  private ocean:Ocean
  private plankton:Plankton
  private kit?:ReturnType<typeof wetKit>
  private props=new Map<KeepsakeId,Group>()
  private stars:ReturnType<typeof sparkles>
  private hauls:Haul[]=[]
  private still=matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(ocean:Ocean,plankton:Plankton) {
    this.ocean=ocean
    this.plankton=plankton
    this.stars=sparkles(ocean)
  }

  private prop(id:KeepsakeId) {
    let root=this.props.get(id)
    if(!root) {
      this.kit??=wetKit(this.ocean)
      root=buildKeepsake(id,this.kit)
      this.ocean.dynamic.add(root)
      this.props.set(id,root)
    }
    return root
  }

  haul({id,position}:Keepsake,aboard:()=>void) {
    const root=this.prop(id)
    root.visible=true
    this.hauls.push({root,from:position.clone(),age:0,aboard})
    this.plankton.burst(spot.copy(position).setY(position.y+.3),26,.8)
  }

  clear() {
    for(const h of this.hauls)h.root.visible=false
    this.hauls.length=0
  }

  update(collection:Keepsakes,sub:Kestrel,dt:number,time:number) {
    const eye=this.ocean.camera.position, {forward,hull}=this.ocean.uniforms
    for(const [i,item] of keepsakes.entries()) {
      const {id,position,rest:[turn,east,south]}=item
      const range=position.distanceTo(eye)
      if(range>84||!collection.adrift.includes(item)) {
        const root=this.props.get(id)
        if(root&&!this.hauls.some(h=>h.root===root))root.visible=false
        this.stars.set(i,position,0)
        continue
      }
      const root=this.prop(id), afloat=id==='bottle'
      root.visible=range<62
      root.position.copy(position)
      root.scale.setScalar(1)
      if(afloat) {
        root.position.y-=.72-.07*Math.sin(time*1.3)
        root.rotation.set(.3+.1*Math.sin(time*1.1),turn+time*.07,.34+.12*Math.cos(time*.9),'YXZ')
      } else {
        // Settled into the ground it landed on, whichever way that slopes.
        root.position.y-=.03
        root.quaternion.setFromUnitVectors(up,spot.set(-east,1,-south).normalize()).multiply(yaw.setFromAxisAngle(up,turn))
      }
      // A wink now and then rewards a sharp eye. A ping makes it hard to miss.
      const echo=collection.echo(item)
      // The bottle has a whole surface to get lost in, so it keeps signaling.
      const wink=this.still?.35:afloat?.8+.2*Math.sin(time*2.6):Math.max(0,Math.sin(time*.9+i*2.1))**24
      const near=smooth(1.8,5,range)*(afloat?1-smooth(66,82,range):1-smooth(17,34,range))
      const answer=echo<0?0:(.42+.58*Math.exp(-(echo%1.5)*3.4))*(1-smooth(GLINT_TIME-1.6,GLINT_TIME,echo))
      const above=afloat?eye.y>0?1.25:.2:.75
      this.stars.set(i,spot.copy(root.position).setY(root.position.y+above),Math.max(wink*near*.8,answer*1.25))
    }
    this.stars.flush()
    for(let i=this.hauls.length-1;i>=0;i--) {
      const h=this.hauls[i]
      h.age+=dt
      const t=clamp(h.age/HAUL), pull=ease(clamp((t-.22)/.78))
      // From the pilot's seat it passes under the window instead of into the lens.
      hatch.copy(hull.value).addScaledVector(forward.value,sub.inCabin?1.5:.9)
      hatch.y-=sub.inCabin?1.1:.75
      h.root.position.lerpVectors(h.from,hatch,pull)
      h.root.position.y+=Math.sin(Math.PI*Math.min(1,t*1.25))*.85
      h.root.rotateY(dt*(2+7*t))
      h.root.scale.setScalar(mix(1,.2,pull))
      if(t<1)continue
      h.root.visible=false
      this.plankton.burst(hatch,18,.5)
      this.hauls.splice(i,1)
      h.aboard()
    }
  }
}
