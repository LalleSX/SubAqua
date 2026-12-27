import { CatmullRomCurve3, Frustum, InstancedMesh, Matrix4, Mesh, Object3D, Sphere, Vector3 } from 'three'
import { Ocean, rgb } from '../render/ocean.ts'
import type { XYZ } from '../render/model.ts'
import { type Species, type Sighting, sites, reefFloor, seabed, trench, OBSERVE_RANGE } from './chart.ts'
import { clamp, damp, mix, random, smooth, TAU } from './math.ts'
import type { Bathymetry } from './navigation.ts'
import type { Tide } from './tides.ts'
import * as body from './animals.ts'
import { aster } from './aster.ts'
import { blackwater, type Contact } from './portraits.ts'
import { buildBlackwater } from './blackwater.ts'

const rng=random(84734)
const proxy = new Object3D()
const toSub = new Vector3(), away = new Vector3()
const v = new Vector3(), tangent = new Vector3(), drift = new Vector3(), boat = new Vector3()
const position = (p: XYZ) => new Vector3(...p)

// Bake clearance into each swimming route. Test the body and both fin tips,
// then spread climbs over the approach instead of jumping up on contact.
function swimPath(path:XYZ[],floor:Bathymetry,id:Species,scale:number) {
  const guide=new CatmullRomCurve3(path.map(position),true)
  const n=Math.max(32,Math.ceil(guide.getLength()/1.32))
  const points=guide.getSpacedPoints(n).slice(0,n)
  const radius=(id==='whale'?1.91:id==='manta'?.97:.58)*scale
  const wing=(id==='whale'?4.12:id==='manta'?3.29:1.16)*scale
  const rise=points.map((p,i)=>{
    const dir=guide.getTangentAt(i/n)
    let top=p.y
    for(const side of [-wing,0,wing]) {
      v.set(p.x+side*dir.z,p.y,p.z-side*dir.x)
      while(v.y< -radius-.9 && floor.blocked(v,radius)) v.y+=.49
      top=Math.max(top,v.y)
    }
    return Math.min(-radius-.8,top)
  })
  const window=id==='whale'?15:6
  for(const [i,p] of points.entries()) {
    for(let j=-window;j<=window;j++){
      const alt=rise[(i+j+n)%n]
      p.y=Math.max(p.y,alt-Math.abs(j)*.41)
    }
  }
  for(let k=0;k<3;k++){
    const heights=points.map(p=>p.y)
    for(const [i,p] of points.entries()) {
      p.y=Math.max(rise[i],(heights[(i+n-1)%n]+2*p.y+heights[(i+1)%n])*.25)
    }
  }
  return new CatmullRomCurve3(points,true)
}

// A school's centre also drives sonar and camera focus. Sample the full
// tidal sweep of its orbit, spreading climbs over the approach to a rock.
function schoolClearance(anchor:Vector3,width:number,sweep:number,floor:Bathymetry) {
  const n=64, p=new Vector3()
  const heights=Array.from({length:n},(_,i)=>{
    const angle=i*TAU/n
    const z=anchor.z+width*.46*Math.cos(angle)
    let y=anchor.y-1.8
    for(let j=-8;j<=8;j++) {
      p.set(anchor.x+width*Math.sin(angle),y,z+sweep*j/8)
      while(p.y< -1.6&&floor.blocked(p,.85))p.y+=.4
      y=p.y
    }
    return y
  })
  const safe=heights.map((height,i)=>{
    for(let j=-n/2;j<=n/2;j++)height=Math.max(height,heights[(i+j+n)%n]-Math.abs(j)*.35)
    return height
  })
  return (angle:number)=>{
    const u=(angle/TAU%1+1)%1*n, i=Math.floor(u)
    return mix(safe[i],safe[(i+1)%n],u-i)
  }
}

export class Wildlife {
  private swimmers: ((t:number,tide:Tide)=>void)[]=[]
  sightings: Sighting[]=[]
  deep: Contact[]=[]
  get contacts() { return [...this.deep,...this.sightings] }

  private view = new Matrix4()
  private field = new Frustum()
  private camera

  nearby(id:Species,p:Vector3) {
    let subject:Sighting|undefined,best=OBSERVE_RANGE**2
    for (const animal of this.sightings) {
      if(animal.id!==id)continue
      const d=p.distanceToSquared(animal.position)
      if(d<best){best=d;subject=animal}
    }
    return subject
  }

  constructor(ocean: Ocean, floor: Bathymetry) {
    this.camera=ocean.camera
    for(const id of Object.keys(blackwater) as (keyof typeof blackwater)[]) {
      const {root,update}=buildBlackwater(ocean,id)
      const station=blackwater[id]
      const contact={id,position:root.position,display:0}
      this.deep.push(contact)
      ocean.dynamic.add(root)
      let pulseUntil=-Infinity,previous=0
      this.swimmers.push(time=>{
        const dt=time-previous
        previous=time
        const {pulse,radius,lamps}=ocean.uniforms
        if(id==='squid' && radius.value>0 && root.position.distanceTo(pulse.value)<radius.value)pulseUntil=time+9
        const active=id==='squid'?time<pulseUntil:id==='angler'?!lamps.value:!!lamps.value
        const response=contact.display=damp(contact.display,Number(active),id==='angler'?.85:3,dt)
        const phase=time*.28+station.depth
        const approach=id==='angler'?(response-1)*7:id==='squid'?2*(response-1):0
        root.position.set(trench.x+Math.sin(phase)*4.7, -station.depth+Math.sin(phase*1.7)*1.6,
          trench.z-14+Math.cos(phase*.72)*2.6+approach)
        root.visible=root.position.distanceToSquared(ocean.camera.position)<90**2
        if(root.visible)update(time,response)
      })
    }
    this.swimmers.push(aster(ocean,this.sightings))
    const ray = new Mesh(body.manta(),ocean.material('animal',{motion:body.mantaMotion,pattern:body.mantaPattern,gloss:.29,double:true}))
    const whale = new Mesh(body.whale(),ocean.material('animal',{motion:body.whaleMotion,pattern:body.whalePattern,gloss:.34,double:true}))
    const turtle = new Mesh(body.turtle(),ocean.material('animal',{motion:body.turtleMotion,pattern:body.turtlePattern,double:true}))
    const follow=(model:Mesh,id:Species,path:XYZ[],speed:number,size=1,phase=0,forage=false)=>{
      const mesh=model.clone()
      mesh.scale.setScalar(size)
      ocean.dynamic.add(mesh)
      const curve=forage?new CatmullRomCurve3(path.map(position),true):swimPath(path,floor,id,size)
      const rate=forage?1/28:speed/curve.getLength()
      this.sightings.push({id,position:mesh.position,feeding:forage})
      this.swimmers.push((time,tide)=>{
        // Keep the grazing turtles spaced apart as they circle at slightly different speeds.
        const offset=forage?.028*Math.sin(time*.4*speed+phase*TAU):0
        const u=(Math.max(0,time)*rate+phase+offset)%1
        curve.getPointAt(u,mesh.position)
        curve.getTangentAt(u,tangent)
        const graze=forage?smooth(.22,.96,Math.sin(time*.49+phase*TAU)):0
        if(forage) {
          mesh.position.add(tide.grounds.turtle)
          mesh.position.y-=graze*1.32
        }
        const span=(id==='whale'?7.6:id==='manta'?1.4:.9)*size
        boat.subVectors(mesh.position,ocean.uniforms.hull.value)
        boat.addScaledVector(tangent,-clamp(boat.dot(tangent),-span,span))
        const space=(id==='whale'?4.58:id==='manta'?3.86:2.55)*size
        const turn=1-smooth(space*.28,space*1.82,boat.length())
        if(turn>0) {
          boat.y+=.81
          mesh.position.addScaledVector(boat.normalize(),turn*space)
          mesh.position.y=Math.min(mesh.position.y,-1.3*size)
        }
        if(turn>0||forage)floor.slide(mesh.position,.91*size,.52*size)
        if(forage)mesh.position.y=Math.max(mesh.position.y,seabed(mesh.position.x,mesh.position.z)+1.4*size)
        const roll = id==='manta' ? -.36-.24*Math.cos(time*.46) : .126*Math.sin(time*.49 + phase*21)
        mesh.rotation.set(Math.asin(tangent.y)-.45*graze,-Math.atan2(tangent.x,-tangent.z),roll,'YXZ')
        mesh.visible=mesh.position.distanceToSquared(ocean.camera.position)<122**2
      })
    }
    const route: XYZ[] = [[8.2,-9.45,-8.2],[1,-10.1,-19],[-7,-9.1,-19],[-10,-7.2,-11],[-4,-7.6,-5],[6,-8.3,-4.5],[11,-8.8,-7.6]]
    follow(ray,'manta',route,1.21,1.04)
    follow(ray,'manta',[[-8,-5.8,-27],[1,-12,-22],[1.6,-14,-35],[5,-11,-56],[-16,-12,-56],[-22,-7,-37]],1.86,.75,.22)
    follow(ray,'manta',[[106,-23,-73],[74,-20,-50],[93,-9,-18],[127,-14,-21],[123,-19,-54]],2.37,1.32)
    follow(ray,'manta',[[-63,-32,-154],[23,-34,-151],[54,-38,-165],[-8,-46,-190]],3.06,1.54)
    const passage: XYZ[]=[[-112,-11,-90],[-63,-13,-110],[-49,-10,-149],[-89,-13,-165],[-136,-19,-148],[-151,-14,-101]]
    follow(whale,'whale',passage,3.01,1.38)
    follow(whale,'whale',passage.map(([x,y,z])=>[x-5,y-7,z-6]),2.97,.78,.073)
    follow(whale,'whale',[[22,-25,-103],[82,-31,-138],[30,-36,-174],[-18,-23,-116]],2.84,1.24)
    follow(turtle,'turtle',[[3,-13.7,-40],[-8,-12,-50],[-22,-8,-43],[-17,-10,-35],[-2,-14,-34]],.97,.89)
    follow(turtle,'turtle',[[-17,-10,11],[-9,-12,6],[1,-13,15],[-7,-12,22]],.79,.74)
    for(let i=0;i<8;i++){
      const forage=i<4
      const origin=forage?new Vector3():sites[i===4?1:2].position
      const a=forage?0:i*1.72,r=forage?2.8+rng()*2.6:7+rng()*14
      follow(turtle,'turtle',Array.from({length:7},(_,k)=>{
        const t=k*TAU/7+a
        return [origin.x+Math.sin(t)*r,forage?1.3-rng()*2.1:-7-rng()*6,origin.z+Math.cos(t)*r] as XYZ
      }),.65+rng()*.52,.67+rng()*.41,forage?i*.23:0,forage)
    }

    const spratRun=[0,-11,-53,210,.67]
    const schools = {
      tang: [[-5,-12.1,-3.3,11,.59],[6,-15,-15,21,.58],[2,-11,-27,34,.76],[-18,-11,19,14,.71],[61,-14,49,32,.75],[-109,-13,17,36,.78],[95,-23,-39,40,.77]],
      banner: [[3,-13,-10,7,.74],[-6,-14,-21,14,.83],[-1,-14,26,7,.72],[8,-13,-41,18,.89],[-89,-16,11,27,1],[72,-13,33,22,.95],[92,-20,-55,19,1]],
      shoal: [[-5,-7,-18,135,.62],spratRun,[-23,-7.6,-26,100,.72],[13,-6,-64,225,.85],[-95,-11,-95,215,.94],[68,-9,24,138,.6],[-59,-19,-69,216,.7],[-33,-18,9,83,.77],[88,-12,-62,126,.86]],
      lantern: [[-21,-40,-128,51,.93],[43,-68,-191,45,.84],[13,-100,-197,68,.93],[-7,-93,-210,96,.86],[88,-48,-144,68,.93],[-71,-42,-160,76,.94]]
    }
    for (let i=0;i<54;i++) {
      const x=(rng()-.5)*327,z=(rng()-.5)*296-67
      if(Math.hypot(x,z)<48) continue
      const y=reefFloor(x,z)*(.35+rng()*.41)
      const kind=y<-39?'lantern':i%4===0?'shoal':i%2===0?'tang':'banner'
      schools[kind].push([x,y,z,kind==='shoal'?86:12, .64+rng()*.35])
    }

    for(const [i,depth] of [155,335,490,690,850,1130,1560,2030,2680,3260].entries()) {
      schools.lantern.push([trench.x+(i%2?7:-6),-depth,trench.z-9,46-i*4,1.12])
    }

    for(const id of Object.keys(schools) as (keyof typeof schools)[]){
      const mat = ocean.material('animal',{motion:body.swim,pattern:body.markings[id],gloss:.35,double:true})
      const mesh = new InstancedMesh(body.fish(id),mat,schools[id].reduce((n,s)=>n+s[3],0))
      mesh.frustumCulled=false
      ocean.dynamic.add(mesh)
      const large = id==='shoal'
      const groups=schools[id].map((school,index)=>{
        const [x,y,z,n,s]=school
        const anchor=new Vector3(x,y,z)
        const center=anchor.clone()
        const feeding=school===spratRun
        const w=feeding?1.2:large?9.1:3.37
        const sweep=feeding?0:large?4.7:id==='tang'?2.9:0
        const clearance=sweep?schoolClearance(anchor,w,sweep,floor):undefined
        this.sightings.push({id,position:center,feeding})
        const spread = large?1.82:1
        const members=Array.from({length:n},()=>{
          const a=rng()*TAU,r=Math.sqrt(rng()),b=(rng()-.5)*2
          return {x:r*Math.sin(a)*3.1*spread,y:b*(1.22-r*.39)*spread,z:r*Math.cos(a)*1.95*spread,
            scale:(.65+.6*rng())*s, phase:rng()*TAU}
        })
        return { anchor,center,members,feeding,w,sweep,clearance,phase:index===0?0:rng()*TAU,direction:index%2===0?1:-1 }
      })
      const silver=rgb(0xd0ffff)
      const bounds=new Sphere()
      this.swimmers.push((time,tide)=>{
        let count=0
        const camera=ocean.camera.position
        const span=toSub.subVectors(ocean.uniforms.hull.value,camera).length()
        toSub.normalize()
        for(const {anchor,center,members,phase,direction,feeding,w,sweep,clearance} of groups) {
          const t=time*(large?.231:.343) * direction + phase
          center.copy(feeding?tide.grounds.shoal:anchor)
          center.x+=w*Math.sin(t)
          center.y+=(feeding?.38:1.01)*Math.sin(t*1.4)
          center.z+=w*.46*Math.cos(t)
          if(clearance) {
            center.z+=tide.height*sweep
            center.y=Math.max(clearance(t),center.y+tide.height*.78)
          }
          if(center.distanceToSquared(camera)>(large?58:62)**2) continue
          bounds.set(center,large?11:8)
          if(!this.field.intersectsSphere(bounds)) continue
          // Sprat bunch up and face into the stream on a running tide.
          const stream=feeding?Math.abs(tide.flow):0
          for(const f of members) {
            const wobble=time*1.56+f.phase
            const ox=f.x*(1-.55*stream)+.44*Math.cos(wobble*.64)
            const oy=f.y*(feeding?.55:1)+.29*Math.sin(wobble*.82)
            const oz=f.z*(1+.72*stream)+.33*Math.sin(wobble*.61)
            v.set(center.x+ox,center.y+oy+.17*ox*Math.sin(t+.041*ox),center.z+oz)
            drift.set(direction*Math.cos(t)+.165*Math.cos(wobble),.11*Math.cos(t*1.4)+.139*Math.sin(wobble),-.46*direction*Math.sin(t)+.146*Math.cos(wobble*.94))
            if(feeding) {
              drift.x*=1-.74*stream
              drift.z-=tide.flow
            }
            boat.subVectors(v,ocean.uniforms.hull.value)
            const evade = 1-smooth(1.7,5.1,boat.length())
            if(evade>0) {
              v.addScaledVector(boat.normalize(),evade*1.91)
              drift.addScaledVector(boat,evade*.81)
            }
            // Keep the chase view clear. Schools split around the sub's wake.
            const along = away.subVectors(v,camera).dot(toSub)
            const separation = away.addScaledVector(toSub,-Math.min(span,Math.max(0,along))).length()
            const avoid=(1-smooth(1.48,4.65,separation))*(1-smooth(span-1.6,span+1.6,along))
            if(avoid>0) {
              v.addScaledVector(away.normalize(),avoid*2.15)
              drift.addScaledVector(away,avoid*.6)
            }
            if (v.distanceToSquared(camera)<1.9**2) continue
            bounds.set(v,1.1*f.scale)
            if(!this.field.intersectsSphere(bounds)) continue
            floor.slide(v,.54*f.scale,.34*f.scale)
            v.y=clamp(v.y,seabed(v.x,v.z)+.49,-.71)
            drift.normalize()
            proxy.position.copy(v)
            proxy.rotation.set(Math.asin(drift.y),-Math.atan2(drift.x,-drift.z),.14*Math.sin(wobble),'YXZ')
            proxy.scale.setScalar(f.scale)
            proxy.updateMatrix()
            mesh.setMatrixAt(count,proxy.matrix)
            if(large) mesh.setColorAt(count,silver.setScalar(.68+.47*Math.sin(time*1.4+ox+f.phase*.24)**6))
            count++
          }
        }
        mesh.count=count
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      })
    }
    const bell=body.moonbell()
    const veil=ocean.material('animal',{motion:body.bellMotion,pattern:body.bellPattern,transparent:true,double:true})
    const bloom=ocean.material('animal',{motion:body.bellMotion,pattern:body.bellPattern+`
      float crest=pow(.5+.5*cos(time*2.15-p.z*.72+p.y*.4),5.);
      float echo=radius-length(p-pulse);
      float flash=smoothstep(-1.,1.,echo)*(1.-smoothstep(2.,21.,echo));
      paint*=vec3(.46,.93,.91);
      glow*=.58+(.41+.32*emission)*crest+flash*.72;
      alpha*=smoothstep(1.7,5.25,d);
    `,transparent:true,double:true})
    this.swimmers.push((_,tide)=>{bloom.uniforms.emission.value=Math.abs(tide.flow)})
    const drifts=[245,610,980,1370,1810,2330,2910,3550]
    for(let i=0;i<102+drifts.length*6;i++){
      const deep=i>=102
      const a=rng()*TAU, r=2+rng()**1.44*(deep?10:30)
      const mid=deep?{x:trench.x,y:-drifts[Math.floor((i-102)/6)],z:trench.z-8}:
        i<68 ? sites[5].position : i<88?sites[7].position:sites[4].position
      const x=mid.x+Math.sin(a)*r,z=mid.z+Math.cos(a)*r
      const drifting=i<28
      const size=.28+rng()**2*(drifting?1.1:1.54)
      const y=Math.max(seabed(x,z)+size*4.4,mid.y+(rng()-.43)*22)
      const mesh=new Mesh(bell,drifting?bloom:veil)
      mesh.scale.setScalar(size)
      this.sightings.push({id:'jelly',position:mesh.position,feeding:drifting})
      ocean.dynamic.add(mesh)
      this.swimmers.push((t,tide)=>{
        const p=mesh.position
        if(drifting) {
          const stream=Math.abs(tide.flow)
          p.copy(tide.grounds.jelly)
          p.x+=(x-mid.x)*(.34-.15*stream)
          p.z+=(z-mid.z)*(.34+.16*stream)
          p.y+=1.7+(y-mid.y)*.45
          mesh.rotation.x=-.29*tide.flow
        } else p.set(x,y,z)
        p.x+=Math.sin(t*.17+a)*1.56
        p.y+=Math.sin(t*.54+r)*.87
        p.z+=Math.cos(t*.25+a)
        if(drifting) {
          // The tentacles trail several bell lengths below the visible cap.
          p.y-=size*1.35
          floor.slide(p,size*1.6,size*2.55)
          p.y+=size*1.35
          p.y=Math.max(p.y,seabed(p.x,p.z)+size*4.4)
        }
        mesh.rotation.z=.21*Math.cos(t*.31+a)
        mesh.visible=mesh.position.distanceToSquared(ocean.camera.position)<67**2
      })
    }
  }

  update(time:number,tide:Tide) {
    this.field.setFromProjectionMatrix(this.view.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse))
    for (const swim of this.swimmers) swim(time,tide)
  }
}
