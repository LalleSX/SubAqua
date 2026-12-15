import { CatmullRomCurve3, InstancedMesh, Mesh, Object3D, Vector3 } from 'three'
import { Ocean, rgb } from '../render/ocean.ts'
import type { XYZ } from '../render/model.ts'
import { type Species, type Sighting, sites, seabed } from './chart.ts'
import { random, smooth, TAU } from './math.ts'
import * as body from './animals.ts'

const rng=random(84734)
const proxy = new Object3D()
const toSub = new Vector3(), away = new Vector3()
const v = new Vector3(), tangent = new Vector3(), drift = new Vector3(), boat = new Vector3()
const position = (p: XYZ) => new Vector3(...p)

export class Wildlife {
  private swimmers: ((t:number)=>void)[]=[]
  sightings: Sighting[]=[]

  constructor(ocean: Ocean) {
    const ray = new Mesh(body.manta(),ocean.material('animal',{motion:body.mantaMotion,gloss:.29,double:true}))
    const whale = new Mesh(body.whale(),ocean.material('animal',{motion:body.whaleMotion,pattern:body.whalePattern,gloss:.34,double:true}))
    const turtle = new Mesh(body.turtle(),ocean.material('animal',{motion:body.turtleMotion,pattern:body.turtlePattern,double:true}))
    const follow=(model:Mesh,id:Species,path:XYZ[],speed:number,size=1,phase=0)=>{
      const mesh=model.clone()
      mesh.scale.setScalar(size)
      ocean.dynamic.add(mesh)
      const curve=new CatmullRomCurve3(path.map(position),true)
      const length=curve.getLength()
      this.sightings.push({id,position:mesh.position})
      this.swimmers.push(time=>{
        const u=(Math.max(0,time)*speed/length+phase)%1
        curve.getPointAt(u,mesh.position)
        curve.getTangentAt(u,tangent)
        const roll = id==='manta' ? -.36-.24*Math.cos(time*.46) : .126*Math.sin(time*.49 + phase*21)
        mesh.rotation.set(Math.asin(tangent.y),-Math.atan2(tangent.x,-tangent.z),roll,'YXZ')
        mesh.visible=mesh.position.distanceToSquared(ocean.camera.position)<122**2
      })
    }
    const route: XYZ[] = [[8.2,-9.45,-8.2],[1,-10.1,-19],[-7,-9.1,-19],[-10,-7.2,-11],[-4,-7.6,-5],[6,-8.3,-4.5],[11,-8.8,-7.6]]
    follow(ray,'manta',route,1.21,1.04)
    follow(ray,'manta',[[-8,-5.8,-27],[1,-10,-22],[5,-11.6,-35],[5,-11,-56],[-16,-12,-56],[-22,-7,-37]],1.86,.75,.22)
    follow(ray,'manta',[[106,-23,-73],[74,-20,-50],[93,-9,-18],[127,-14,-21],[123,-19,-54]],2.37,1.32)
    follow(ray,'manta',[[-63,-32,-154],[23,-34,-151],[54,-38,-165],[-8,-46,-190]],3.06,1.54)
    const passage: XYZ[]=[[-112,-11,-90],[-63,-13,-110],[-49,-10,-149],[-89,-13,-165],[-136,-19,-148],[-151,-14,-101]]
    follow(whale,'whale',passage,3.01,1.38)
    follow(whale,'whale',passage.map(([x,y,z])=>[x-5,y-7,z-6]),2.97,.78,.073)
    follow(whale,'whale',[[22,-25,-103],[82,-31,-138],[30,-36,-174],[-18,-23,-116]],2.84,1.24)
    follow(turtle,'turtle',[[3,-13.7,-40],[-8,-12,-50],[-22,-8,-43],[-17,-10,-35],[-2,-14,-34]],.97,.89)
    follow(turtle,'turtle',[[-17,-10,11],[-9,-12,6],[1,-13,15],[-7,-12,22]],.79,.74)
    for(let i=0;i<8;i++){
      const origin=sites[i<5?1:2].position
      const a=i*1.72,r=7+rng()*14
      follow(turtle,'turtle',Array.from({length:7},(_,k)=>{
        const t=k*TAU/7+a
        return [origin.x+Math.sin(t)*r,-7-rng()*6,origin.z+Math.cos(t)*r] as XYZ
      }),.65+rng()*.52,.67+rng()*.41)
    }

    const schools = {
      tang: [[-5,-12.1,-3.3,11,.59],[6,-15,-15,21,.58],[2,-11,-27,34,.76],[-18,-11,19,14,.71],[61,-14,49,32,.75],[-109,-13,17,36,.78],[95,-23,-39,40,.77]],
      banner: [[3,-13,-10,7,.74],[-6,-14,-21,14,.83],[-1,-14,26,7,.72],[8,-13,-41,18,.89],[-89,-16,11,27,1],[72,-13,33,22,.95],[92,-20,-55,19,1]],
      shoal: [[-5,-7,-18,135,.62],[1,-11,-48,210,.67],[-23,-7.6,-26,100,.72],[13,-6,-64,225,.85],[-95,-11,-95,215,.94],[68,-9,24,138,.6],[-59,-19,-69,216,.7],[-33,-18,9,83,.77],[88,-12,-62,126,.86]],
      lantern: [[-21,-40,-128,51,.93],[43,-68,-191,45,.84],[13,-100,-197,68,.93],[-7,-93,-210,96,.86],[88,-48,-144,68,.93],[-71,-42,-160,76,.94]]
    }
    for (let i=0;i<54;i++) {
      const x=(rng()-.5)*327,z=(rng()-.5)*296-67
      if(Math.hypot(x,z)<48) continue
      const y=seabed(x,z)*(.35+rng()*.41)
      const kind=y<-39?'lantern':i%4===0?'shoal':i%2===0?'tang':'banner'
      schools[kind].push([x,y,z,kind==='shoal'?86:12, .64+rng()*.35])
    }

    for(const id of Object.keys(schools) as (keyof typeof schools)[]){
      const mat = ocean.material('animal',{motion:body.swim,pattern:body.markings[id],gloss:.35,double:true})
      const mesh = new InstancedMesh(body.fish(id),mat,schools[id].reduce((n,s)=>n+s[3],0))
      mesh.frustumCulled=false
      ocean.dynamic.add(mesh)
      const large = id==='shoal'
      const groups=schools[id].map(([x,y,z,n,s],index)=>{
        const anchor=new Vector3(x,y,z)
        const center=anchor.clone()
        this.sightings.push({id,position:center})
        const spread = large?1.82:1
        const members=Array.from({length:n},()=>{
          const a=rng()*TAU,r=Math.sqrt(rng()),b=(rng()-.5)*2
          return {x:r*Math.sin(a)*3.1*spread,y:b*(1.22-r*.39)*spread,z:r*Math.cos(a)*1.95*spread,
            scale:(.65+.6*rng())*s, phase:rng()*TAU}
        })
        return { anchor,center,members, phase:index===0?0:rng()*TAU, direction:index%2===0?1:-1 }
      })
      const silver=rgb(0xd0ffff)
      this.swimmers.push(time=>{
        let count=0
        const camera=ocean.camera.position
        const span=toSub.subVectors(ocean.uniforms.hull.value,camera).length()
        toSub.normalize()
        for(const {anchor,center,members,phase,direction} of groups) {
          if(anchor.distanceToSquared(ocean.camera.position)>80**2) continue
          const t=time*(large?.231:.343) * direction + phase
          const w=large ? 9.1:3.37
          center.set(anchor.x+w*Math.sin(t),anchor.y+1.01*Math.sin(t*1.4),anchor.z+w*.46*Math.cos(t))
          for(const f of members) {
            const wobble=time*1.56+f.phase
            const ox=f.x+.44*Math.cos(wobble*.64), oy=f.y+.29*Math.sin(wobble*.82), oz=f.z+.33*Math.sin(wobble*.61)
            v.set(center.x+ox,center.y+oy+.17*ox*Math.sin(t+.041*ox),center.z+oz)
            drift.set(direction*Math.cos(t)+.165*Math.cos(wobble),.11*Math.cos(t*1.4)+.139*Math.sin(wobble),-.46*direction*Math.sin(t)+.146*Math.cos(wobble*.94))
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
    for(let i=0;i<102;i++){
      const a=rng()*TAU, r=2+rng()**1.44*30
      const mid=i<68 ? sites[5].position : i<88?sites[7].position:sites[4].position
      const x=mid.x+Math.sin(a)*r,z=mid.z+Math.cos(a)*r
      const size=.28+rng()**2*1.54
      const y=Math.max(seabed(x,z)+size*4.4,mid.y+(rng()-.43)*22)
      const mesh=new Mesh(bell,veil)
      mesh.scale.setScalar(size)
      this.sightings.push({id:'jelly',position:mesh.position})
      ocean.dynamic.add(mesh)
      this.swimmers.push(t=>{
        mesh.position.set(x+Math.sin(t*.17+a)*1.56,y+Math.sin(t*.54+r)*.87,z+Math.cos(t*.25+a))
        mesh.rotation.z=.21*Math.cos(t*.31+a)
        mesh.visible=mesh.position.distanceToSquared(ocean.camera.position)<67**2
      })
    }
  }

  update(time:number) { for (const swim of this.swimmers) swim(time) }
}
