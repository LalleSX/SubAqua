import { Euler, Matrix4, Quaternion, Ray, Triangle, Vector3, type BufferGeometry } from 'three'
import { type Patches, Sculpt } from '../render/geometry.ts'
import { type Ocean, rgb } from '../render/ocean.ts'
import { random, TAU } from './math.ts'

/** Five ridged arms, rings of tiny ossicles and a dimpled central disc. */
function seaStar() {
  const shape=new Sculpt()
  const rng=random(657)
  const red=rgb(0xb2261c), orange=rgb(0xff5d19), gold=rgb(0xffb94a)
  for(let i=0;i<5;i++){
    const a=TAU*i/5
    let prev=0
    for(let k=0;k<=11;k++){
      const t=k/11
      const angle=a+.107*t*t*Math.sin(i*7)
      const length=(.04+.95*t)*(1+.11*Math.cos(i*3))
      const x=Math.sin(angle)*length, z=Math.cos(angle)*length
      const width=.237*Math.pow(1-t,.69)+.019
      const y=.069-.17*t*t
      const base=shape.vertices.length/3
      for(let j=0;j<12;j++){
        const b=TAU*j/12, offset=width*Math.cos(b)
        const height=Math.sin(b)*width*.61
        const hue=red.clone().lerp(orange,.38+.55*Math.sin(b)).lerp(gold,.17*rng())
        shape.point(x+offset*Math.cos(angle),y+height,z-offset*Math.sin(angle),hue,.49)
      }
      if(k) shape.bridge(prev,base,12)
      prev=base
      if(k<2||k===11) continue
      for(const row of [-1,0,1]) {
        const d=row*width*.63
        const r=(.034-.021*t)*(row===0?1.09:.67)
        shape.ellipsoid(x+d*Math.cos(angle),y+width*(row?.455:.58),z-d*Math.sin(angle),r,r,r,0xffd995,3,5,.9)
      }
    }
  }
  shape.ellipsoid(0,.064,0,.26,.164,.26,orange,7,17)
  for(let i=0;i<14;i++){
    const a=TAU*i/14
    shape.ellipsoid(.152*Math.cos(a),.188,.152*Math.sin(a),.027,.023,.027,0xffdf8f,3,5,.85)
  }
  return shape.finish()
}

/** Clutches of blue spiny urchins. The tips pick up the moving caustic light. */
function urchin(){
  const g=new Sculpt()
  const rng=random(497)
  g.ellipsoid(0,.086,0,.29,.21,.29,0x231139,6,12)
  for(let i=0;i<112;i++) {
    const y=i/112, a=i*2.399963, r=Math.sqrt(1-y*y)
    const v=new Vector3(r*Math.cos(a),y,r*Math.sin(a))
    const end=v.clone().multiplyScalar(.42+.24*rng())
    g.tube([v.multiplyScalar(.16),end],[.036,.003],[0x231837,i%7?0x7358c2:0xbdb6ea],3,0,.53)
  }
  return g.finish()
}

function barnacles() {
  const g=new Sculpt(), rng=random(5688)
  for(let i=0;i<31;i++) {
    const a=i*2.4, r=Math.sqrt(i/31)*.8
    const x=r*Math.cos(a), z=r*Math.sin(a), size=.074+rng()*.103
    const profiles=[[1,-.9,0x582e45],[.93,.29,0x996c70],[.77,.87,0xffce96],[.58,1,0xffe6c6],[.26,.47,0x241e28]]
    let prev=0
    for(const [w,h,tint] of profiles) {
      const start=g.vertices.length/3
      for(let k=0;k<8;k++){
        const b=k*TAU/8
        g.point(x+Math.sin(b)*w*size,h*size-r*r*.22+.024*Math.cos(b*3),z+Math.cos(b)*w*size,tint,h*.27)
      }
      if(h>0) g.bridge(prev,start,8)
      prev=start
    }
  }
  return g.finish()
}

/** Intersect the actual deformed surface from inside the rock. A tangent
 * frame keeps the animals in contact on steep and slanted faces as well. */
export function tidePools(ocean:Ocean,batch:Patches) {
  const star=seaStar(), spines=urchin(), shells=barnacles()
  const tissue=ocean.material('reef',{double:true,emission:.11})
  const rng=random(27418)
  const up=new Vector3(0,1,0), point=new Vector3(), normal=new Vector3()
  const triangle=new Triangle(), ray=new Ray()
  const euler=new Euler(0,0,0,'YXZ'), rot=new Quaternion()
  const matrix=new Matrix4()
  return (geo:BufferGeometry,x:number,y:number,z:number,w:number,h:number,b:number,yaw:number,tilt:number,roll:number)=>{
    const hero=x===-8.7 && z===1.3
    if(!hero && (y< -58 || w<1.53 || h<1.46 || rng()>.47)) return
    const pos=geo.attributes.position, indices=geo.getIndex()!.array
    matrix.makeRotationFromEuler(euler.set(tilt,yaw,roll,'YXZ')).scale(point.set(w,h,b))
    function attach(type:BufferGeometry,dx:number,dy:number,dz:number,size:number,tint:number) {
      ray.direction.set(dx,dy,dz).normalize()
      for(let i=0;i<indices.length;i+=3) {
        triangle.a.fromBufferAttribute(pos,indices[i]).applyMatrix4(matrix)
        triangle.b.fromBufferAttribute(pos,indices[i+1]).applyMatrix4(matrix)
        triangle.c.fromBufferAttribute(pos,indices[i+2]).applyMatrix4(matrix)
        if(!ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,point)) continue
        triangle.getNormal(normal)
        if(normal.dot(ray.direction)<0)normal.negate()
        rot.setFromUnitVectors(up,normal)
        rot.multiply(new Quaternion().setFromAxisAngle(up,rng()*TAU))
        euler.setFromQuaternion(rot,'YXZ')
        batch.put(type,tissue,tint,23,x+point.x,y+point.y,z+point.z,size,size,size,euler.y,euler.x,euler.z)
        return
      }
    }
    if(hero) {
      attach(star,1,.325,.66,.626,0xffffff)
      attach(shells,1,.161,.428,.32,0xffac93)
      attach(spines,1,.55,.42,.71,0xffe3ed)
      attach(spines,.95,.58,.67,.5,0xcac8ff)
      attach(shells,.62,.34,.77,.36,0xe68c76)
      return
    }
    const a=rng()*TAU, u=Math.sin(a), v=Math.cos(a), height=.23+rng()*.63
    const size=.41+rng()*.43
    attach(rng()>.58?star:spines,u,height,v,size,rng()>.7?0xffa87d:0xffffff)
    attach(shells,u-.17*v,height+.11,v+.17*u,size*.69,0xffdeb9)
  }
}
