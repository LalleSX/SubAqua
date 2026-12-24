import { Box3, BufferGeometry, Euler, IcosahedronGeometry, Mesh, PlaneGeometry, Sphere, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Ocean, rgb } from '../render/ocean.ts'
import { paint, Patches, Sculpt } from '../render/geometry.ts'
import { CENTER_Z, reefFloor, seabed, songSites, trench, trenchDistance } from './chart.ts'
import { Bathymetry } from './navigation.ts'
import { tidePools } from './benthos.ts'
import { noise, random, smooth, TAU } from './math.ts'

export type Ledge = { x: number, y: number, z: number, size: number }
const edge = 560
const divisions = 512
// Two more rows of 32-cell tiles cover the stern without resampling the reef.
const rows = divisions+64
const north = CENTER_Z+edge/2-rows*edge/divisions
const shades = [0x52636c,0x546365,0x47586b,0x425469,0x645d68,0x667376,0x3e495d]

function boulder(seed: number, segments: number) {
  const shape = new IcosahedronGeometry(1,segments)
  shape.deleteAttribute('normal')
  shape.deleteAttribute('uv')
  const solid = mergeVertices(shape)
  const power = .74 + Math.sin(seed)*.11
  const square = (n: number) => Math.pow(Math.abs(n),power)*Math.sign(n)
  paint(solid, p => {
    const {x,y,z} = p
    const a = noise(x*1.6+seed+z, y*2.7+z*.5)
    const b = noise(y*5+seed-x, z*3.2+x*2)
    const s = .81 + a*.25 + b*.12
    p.set(square(x)*s+.12*y,square(y)*s*.97+(.07*x-.07*z),square(z)*s+.11*x)
    return rgb(0xffffff).multiplyScalar(.69+a*.38+b*.19)
  })
  solid.computeVertexNormals()
  return solid
}

// Sample the rendered triangles rather than an ideal ellipse. The outer
// edges of a rotated rock can otherwise leave colonies hanging in the water.
const rotation = new Euler(0,0,0,'YXZ')
const direction = new Vector3()
function surface(geo: BufferGeometry, w:number, h:number, b:number, yaw:number, tilt:number, roll:number) {
  const pos=geo.getAttribute('position'), tri=geo.getIndex()!.array
  const mesh=new Float32Array(pos.count*3)
  rotation.set(tilt,yaw,roll,'YXZ')
  for(let i=0;i<pos.count;i++) {
    direction.set(pos.getX(i)*w,pos.getY(i)*h,pos.getZ(i)*b).applyEuler(rotation).toArray(mesh,i*3)
  }
  return (x:number,z:number) => {
    let y=-Infinity
    for(let i=0;i<tri.length;i+=3) {
      const a=tri[i]*3, b=tri[i+1]*3, c=tri[i+2]*3
      const x1=mesh[b]-mesh[a],z1=mesh[b+2]-mesh[a+2],x2=mesh[c]-mesh[a],z2=mesh[c+2]-mesh[a+2]
      const det=x1*z2-x2*z1
      if(det>=-1e-8) continue
      const ox=x-mesh[a], oz=z-mesh[a+2]
      const u=(ox*z2-oz*x2)/det, v=(oz*x1-ox*z1)/det
      if(u>=0 && v>=0 && u+v<=1) y=Math.max(y,(1-u-v)*mesh[a+1]+u*mesh[b+1]+v*mesh[c+1])
    }
    return y
  }
}

export class Terrain {
  patches = new Patches()
  floor = new Bathymetry()
  ledges: Ledge[] = []
  archLedges: {x:number,y:number,z:number,front:boolean,side:number}[] = []
  private bed = new PlaneGeometry(edge,rows*edge/divisions,divisions,rows).rotateX(-Math.PI/2).translate(0,0,north+rows*edge/divisions/2)
  private rng = random(1606)

  constructor(ocean: Ocean) {
    const rng = this.rng
    const rockMat = ocean.material('stone')
    const populate=tidePools(ocean,this.patches)
    const forms = [boulder(9,5),boulder(14,4),boulder(48,6),boulder(31,2),boulder(66,1)]
    for(const [i,seed] of [9,14,48].entries()) this.patches.simplify(forms[i],boulder(seed,3))
    paint(this.bed, p => {
      p.y = seabed(p.x,p.z)
      if(p.y<=-trench.lip) return p.y===-trench.depth?0x919aa1:0x344964
      const tint = smooth(6,23,Math.abs(p.x)) * (1-smooth(18,70,Math.abs(p.z)))
      return rgb(0xdbd6b8).lerp(rgb(0x739588),tint*.76)
    })
    this.bed.computeVertexNormals()
    ocean.static.add(this.patches)
    this.buildTiles(ocean)
    ocean.prepareTerrain=(camera,shadow)=>{
      const scale=ocean.cpuLow?.55:ocean.detail==='low'?.65:ocean.detail==='balanced'?.85:1
      this.patches.cull(camera,ocean.camera.position,scale,shadow)
      const reach=shadow?104:ocean.cpuLow?74:138
      for(const tile of this.tiles) {
        const {center,radius}=tile.geometry.boundingSphere!
        tile.visible=center.distanceToSquared(ocean.camera.position)<(reach+radius)**2
      }
    }

    const rock = (x: number,y: number,z: number, w: number,h: number,b: number, planted = true, solid = true) => {
      const bulky = w>1.3 || h>1.8
      const form = forms[bulky ? Math.floor(rng()*3) : w>.45 ? 3 : 4]
      const tint = shades[Math.floor(rng()*shades.length)]
      const yaw=(rng()-.5)*.51, tilt=(rng()-.5)*.24, roll=(rng()-.5)*.3
      // Keep rubble around the ruins while leaving decks and entrances open.
      // Skip the same random samples so the rest of the reef stays stable.
      const blocked=trenchDistance(x,z)<trench.bank ||
        songSites.some(({id,position:p})=>id!=='arch' && Math.hypot(x-p.x,z-p.z)<(id==='temple'?16:14)+w*.84)
      if(blocked) {
        if(planted && w>.34 && h<7) for(let j=0;j<1+Math.floor(w*b*.44);j++) { rng();rng() }
        return
      }
      if(bulky && planted) populate(form,x,y,z,w,h,b,yaw,tilt,roll)
      this.patches.put(form,rockMat,tint,bulky ? 106 : 55,x,y,z,w,h,b,yaw,tilt,roll)
      if (solid && (bulky || h>.75)) this.floor.add(x,y,z,w*1.064,h*1.025,b*1.064)
      if (w>.24) this.darken(x,z,w,b,.75)
      if (planted && w>.34 && h<7) {
        const topAt=surface(form,w,h,b,yaw,tilt,roll)
        const count = 1+Math.floor(w*b*.44)
        for(let i=0;i<count;i++) {
          const ang = rng()*TAU
          const d = rng()*.91
          const px=w*d*Math.cos(ang), pz=b*d*Math.sin(ang)
          const top = y + topAt(px,pz)
          if (top<-.7 && top>y-h*.23) this.ledges.push({x:x+px,y:top,z:z+pz,size:Math.min(1.7,w*.88)})
        }
      }
    }

    // The asymmetric buttresses keep a navigable, sandy lane through the arch.
    for(const [x,z,w,h,b] of [
      [-8.7,1.3,3.8,2.4,4],[-8.3,-4.6,3.1,2.2,2.7],[-13,-7,4.2,3.5,4.2],
      [-16.3,-12.5,5.1,6.1,4.7],[-20.8,-16,5.6,10.8,5.5],[-10,-14,3,1.9,3.5],
      [-13,-20,4.1,4.9,4.2],[-8.4,-23.1,3.7,2.4,2.5],[-7.2,-28,3.3,3.2,3.6],
      [9,1,3.7,2.7,3.4],[7.3,-4.3,2.5,1.6,2.1],[12.6,-7.3,4.7,3.6,4.3],
      [14.5,-11,3.8,4.7,3.4],[23.5,-20,4.8,5.7,4.9],[16.4,-24,5.8,3.1,4.3],
      [8.8,-12.8,3.1,1.8,3.4],[7.8,-19.2,2.8,1.7,2.3],[11.5,-26.4,3.5,2.8,3.8],
      [-28,-49,7,10,6],[24,-55,8,16,6],[29,-52,5,10,4],[-14,-63,6,14,7],
      [7,-72,4,11,5],[-7,-87,8,18,8],[42,-61,5,11,6]
    ]) rock(x,seabed(x,z)+.15,z,w,h,b)

    this.arch(ocean)
    // Slabs of broken basalt on top of the arch, with smaller shelf rocks at its feet.
    for (let side of [-1,1]) {
      for (let i=0;i<17;i++) {
        const x = 1+side*(8+rng()*5.1), z = -31.7+(rng()-.5)*8
        const w = 1.4+rng()*2.9
        const h = Math.min(7.5, 1.4+rng()*7.8)
        rock(x,seabed(x,z)+rng()*2,z,w,h,w*.93)
      }
    }
    for (let i=0; i<390; i++) {
      const x = rng()*444-222, z = rng()*444-222+CENTER_Z
      if (Math.abs(x)<26 && z<14 && z>-62 || songSites.some(s=>Math.hypot(s.position.x-x,s.position.z-z)<21)) continue
      const y = reefFloor(x,z)
      const w = 2.8+rng()*8.5, h=Math.min(-y-3, 3+rng()**2*(10-y*.29))
      rock(x,y-.8,z,w,h,w*(.58+rng()*.52),true)
      for (let k=0;k<8;k++) {
        const a = rng()*TAU
        const xx = x+Math.sin(a)*w*(.75+rng()), zz=z+Math.cos(a)*w*(.75+rng())
        const size = (.13+rng()*.38)*w
        const ground = reefFloor(xx,zz)
        rock(xx,ground,zz,size,Math.min(-ground-2,size*(.58+rng()*1.35)),size*.93)
      }
    }
    for(let i=0;i<2550;i++) {
      const near = i<280
      const x=(rng()-.5)*(near?52:390), z=(rng()-.5)*(near?70:390)+(near?-19:CENTER_Z)
      if (Math.abs(x)<4 && z>-45 && z<12) continue
      if (songSites.slice(1).some(s=>Math.hypot(x-s.position.x,z-s.position.z)<13)) continue
      const size = .19 + rng()**2 * (near?1.13:2.05)
      rock(x,seabed(x,z)-.07,z,size,size*(.27+rng()*.67),size*.87,true)
    }
    // Clumps of gravel and scree, with a much sparser scattering on the sand.
    for(let i=0;i<2650;i++) {
      const near=i<390, x=(rng()-.5)*(near?60:395), z=(rng()-.5)*(near?64:395)+(near?-16:CENTER_Z)
      const size = .04+.32*rng()**2
      for (let k=0;k<7;k++) {
        const xx=x+(rng()-.5)*3.3, zz=z+(rng()-.5)*3.3
        const s=(.23+rng())*size
        this.patches.put(forms[4],rockMat,rng()>.58 ? 0xb6b8a4 : 0x747c79,31,xx,seabed(xx,zz)-.015,zz,s,s*.58,s*.83,rng()*TAU)
      }
    }
  }

  private tiles: Mesh[]=[]
  private buildTiles(ocean: Ocean) {
    // All tiles share the original vertices. Adjacent edges have identical
    // positions, normals and baked ambient occlusion, even at grazing angles.
    const material=ocean.material('sand')
    const pos=this.bed.getAttribute('position')
    const indices=this.bed.getIndex()!.array
    const size=32, vertex=new Vector3()
    for(let i=0;i<rows;i+=size) for(let j=0;j<divisions;j+=size) {
      const geo=new BufferGeometry()
      for(const [name,attr] of Object.entries(this.bed.attributes)) geo.setAttribute(name,attr)
      const list:number[]=[]
      const bounds=new Box3()
      for(let y=i;y<i+size;y++) {
        const start=(y*divisions+j)*6
        list.push(...indices.subarray(start,start+size*6))
      }
      for(let y=i;y<=i+size;y++) for(let x=j;x<=j+size;x++) {
        bounds.expandByPoint(vertex.fromBufferAttribute(pos,y*(divisions+1)+x))
      }
      geo.setIndex(list)
      geo.boundingSphere=bounds.getBoundingSphere(new Sphere())
      const tile=new Mesh(geo,material)
      tile.matrixAutoUpdate=false
      this.tiles.push(tile)
      ocean.static.add(tile)
    }
  }

  private arch(ocean: Ocean) {
    const arch = new Sculpt()
    const sides=35, length=64
    for (let i=0;i<=length;i++) {
      const a = Math.PI * (i/length*1.22-.11)
      const x=1+Math.cos(a)*10.7, y=-17.5+Math.sin(a)*10.8, z=-32+Math.cos(2.4*a)*1.3
      const r=2.15+Math.cos(a)**2*2.12+.61*Math.cos(5*a)
      if(i%3===0) this.floor.add(x,y,z,r*.95,r*.95,r*1.12)
      for(let j=0;j<sides;j++) {
        const b=TAU*j/sides
        const grain=noise(Math.cos(b)*3+Math.sin(b),a*8)+.39*noise(i*.74,j*.63)
        const radial = r*(.73+.37*grain)
        const dx = Math.cos(b)*radial
        const ax=x+Math.cos(a)*dx, ay=y+Math.sin(a)*dx, az=z+Math.sin(b)*radial*1.24
        arch.point(ax,ay,az,rgb(0x525d66).multiplyScalar(.67+.47*grain))
        if(i%2===0 && (j===9||j===26) && ay< -6 && ay> -20) {
          this.archLedges.push({x:ax,y:ay,z:az,front:j===9,side:Math.cos(a)})
        }
        if (Math.cos(b)>.22 && this.rng()<.21) {
          this.ledges.push({x:ax,y:ay-.21,z:az,size:.62+this.rng()*.86})
        }
      }
      if(i) arch.bridge(i*sides,(i-1)*sides,sides)
    }
    const mesh = new Mesh(arch.finish(),ocean.material('stone',{double:true}))
    ocean.static.add(mesh)
  }

  private darken(x: number, z: number, rx: number, rz: number, amount: number) {
    const color = this.bed.getAttribute('color')
    const u=(x/edge+.5)*divisions, v=(z-north)/edge*divisions
    const a=(rx+.72)*1.44*divisions/edge, b=(rz+.72)*1.44*divisions/edge
    for(let i=Math.max(0,Math.floor(u-a));i<=Math.min(divisions,u+a);i++)
      for(let j=Math.max(0,Math.floor(v-b));j<=Math.min(rows,v+b);j++) {
        const k=i+j*(divisions+1)
        const gain=1-amount*(1-smooth(.4,1,Math.hypot((i-u)/a,(j-v)/b)))
        color.setXYZ(k,Math.max(.09,color.getX(k)*gain),Math.max(.15,color.getY(k)*gain),Math.max(.19,color.getZ(k)*gain))
      }
  }
}
