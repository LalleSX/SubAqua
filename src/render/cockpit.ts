import { CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { type Finish, Model, type XYZ } from './model.ts'
import type { Ocean } from './ocean.ts'
import { seabed } from '../world/chart.ts'
import { clamp, damp, DEG, TAU } from '../world/math.ts'
import type { Pilot } from '../world/navigation.ts'
import type { KeepsakeId } from '../world/keepsakes.ts'
import { buildKeepsake, dryKit } from './keepsake-models.ts'

const ring=(t:number,r:number,z:number):XYZ=>{
  const curve=(x:number)=>Math.sign(x)*Math.abs(x)**.72
  return [curve(Math.cos(t))*r,curve(Math.sin(t))*r+.032,z]
}

// Size, then a turn toward the seat. Wide things sit smaller, tall things lower the view least.
const poses:Partial<Record<KeepsakeId,[scale:number,turn:number]>>={
  teapot:[.15,-.5],spyglass:[.14,.45],mug:[.2,.5],compass:[.14,.1],collar:[.17,.3],whale:[.14,-2.5],
  music:[.14,.4],helmet:[.13,.35],gramophone:[.125,.5],bell:[.145,.3],camera:[.15,.4],bottle:[.15,.3]
}

/**
 * The pressure frame and instrument binnacle live in camera space. The
 * window follows the display aspect, while the console keeps its proportions.
 */
export class Cockpit {
  root=new Group()
  private console=new Group()
  private panel=document.createElement('canvas')
  private screen:CanvasTexture
  private last=-1
  private shelf=new Group()
  private charm?:Group
  private riding:KeepsakeId|null=null
  private kit?:ReturnType<typeof dryKit>
  private sway=0
  private nod=0
  private speed=0
  constructor(ocean:Ocean){
    const frame=new Model(), dash=new Model()
    const paint=ocean.material('machine',{gloss:.29})
    const alloy=ocean.material('machine',{gloss:.62})
    const led=ocean.material('emitter',{emission:1.45})
    const rubber:Finish=[paint,0x040c17], rim:Finish=[paint,0x344656], graphite:Finish=[paint,0x162638]
    const chrome:Finish=[alloy,0x68828d], brass:Finish=[paint,0xffaa24]
    const aqua:Finish=[led,0x55ffe5], amber:Finish=[led,0xff9926]
    for(const [r,z,w,finish] of [
      [1.209,-1,.215,rubber],[1.139,-.985,.126,graphite],
      [1.073,-1.009,.083,rim],[1.042,-1.021,.053,rubber],
      [1.023,-1.02,.024,chrome],[1.005,-1.023,.014,brass],
      [1.012,-1.043,.013,rubber]
    ] as [number,number,number,Finish][]) {
      const curve=Array.from({length:80},(_,i)=>ring(TAU*i/80,r,z))
      frame.hose(curve,w,finish,true,168,10)
    }
    for(let i=0;i<48;i++){
      const a=TAU*(i+.5)/48
      const center=ring(a,1.046,-.934)
      frame.cyl(center,.021,.022,rubber,'z',12)
      frame.cyl([center[0],center[1],-.916],.0145,.019,chrome,'z',6)
      frame.cyl([center[0],center[1],-.906],.006,.003,rubber,'z',6)
    }
    for(const side of [-1,1]) {
      const rib:XYZ[]=[[.66*side,-.96,-.95],[.81*side,-.71,-.954],[.941*side,-.39,-.967],[1.03*side,.02,-.984]]
      frame.hose(rib,.064,graphite)
      frame.hose(rib.map(([x,y,z])=>[x-.044*side,y,z+.03]),.009,chrome)
      frame.hose(rib.map(([x,y,z])=>[x-.033*side,y,z+.058]),.006,brass)
      for(let j=0;j<3;j++){
        frame.block([side*(.838+j*.014),-.614+j*.034,-.882],[.031,.012,.02],j===2?amber:aqua,.005,[0,0,-.39*side])
      }
      // The switch banks flank a forward-looking bottom profile.
      dash.block([side*.448,-.856,-.91],[.24,.19,.155],rubber,.038,[0,-side*.21,side*.039])
      dash.block([side*.448,-.843,-.876],[.218,.17,.118],rim,.025,[0,-side*.21,side*.039])
      for(let j=0;j<4;j++) {
        const x=side*(.375+.044*j)
        dash.block([x,-.807,-.81+.009*j],[.035,.068,.025],rubber,.006,[0,-side*.21,0])
        dash.block([x,-.795,-.791+.009*j],[.026,.018,.02],j===0?amber:chrome,.004)
      }
    }
    frame.finish(this.root)
    dash.block([0,-.851,-.89],[.782,.26,.192],rubber,.055)
    dash.block([0,-.838,-.881],[.752,.224,.183],rim,.046)
    dash.block([0,-.838,-.859],[.73,.218,.173],graphite,.034)
    dash.block([0,-.809,-.821],[.639,.143,.111],rubber,.017)
    for(const sign of [-1,1]){
      dash.cyl([sign*.337,-.774,-.766],.012,.025,chrome,'z',6)
      dash.cyl([sign*.337,-.774,-.752],.005,.004,graphite,'z',6)
      dash.block([sign*.337,-.823,-.76],[.013,.051,.01],brass,.004)
    }
    dash.finish(this.console)
    this.panel.width=1056
    this.panel.height=216
    this.screen=new CanvasTexture(this.panel)
    this.screen.magFilter=LinearFilter
    const display=new Mesh(new PlaneGeometry(.61,.125),new MeshBasicMaterial({map:this.screen}))
    display.position.set(0,-.808,-.762)
    this.shelf.position.set(-.262,-.722,-.885)
    this.console.add(display,this.shelf)
    this.root.add(this.console)
    this.root.name='Kestrel · pilot station'
    ocean.dynamic.add(this.root)
  }
  private seat(ocean:Ocean,id:KeepsakeId|null) {
    if(id===this.riding)return
    this.riding=id
    this.shelf.clear()
    this.charm=undefined
    if(!id)return
    this.kit??=dryKit(ocean)
    this.charm=buildKeepsake(id,this.kit)
    this.charm.scale.setScalar(poses[id]![0])
    this.shelf.add(this.charm)
  }
  update(ocean:Ocean,pilot:Pilot,lamps:boolean,dt:number,time:number,charm:KeepsakeId|null) {
    const camera=ocean.camera
    const span=Math.tan(camera.fov*DEG*.5)
    this.root.position.copy(camera.position)
    this.root.quaternion.copy(camera.quaternion)
    this.root.rotateZ(pilot.bank*.119)
    this.root.scale.set(span*camera.aspect,span,1).multiplyScalar(.48)
    const ratio=clamp(camera.aspect,.67,2.38)
    const size=Math.min(1.17,ratio/1.18)
    this.console.scale.set(size/ratio,size,1)
    this.console.position.y= -.761+size*.875
    this.seat(ocean,charm)
    // The console is stretched to fit the window. Undo that before turning the charm.
    this.shelf.scale.z=span*size
    if(this.charm) {
      const surge=dt?(pilot.speed-this.speed)/dt:0
      this.speed=pilot.speed
      this.sway=damp(this.sway,clamp(pilot.turn*.16,-.2,.2)+.012*Math.sin(time*1.7),5,dt)
      this.nod=damp(this.nod,clamp(surge*.016,-.16,.16),6,dt)
      this.charm.rotation.set(this.nod,poses[this.riding!]![1],this.sway,'ZXY')
    }
    if(!dt||time-this.last>.075) {
      this.last=time
      this.drawPanel(pilot,lamps,time)
    }
  }

  private drawPanel(pilot:Pilot,lamps:boolean,time:number){
    const g=this.panel.getContext('2d')!
    const {x,y,z}=pilot.position, {heading,pitch}=pilot
    const floor=y-seabed(x,z)
    const aqua='#6ffff0', amber='#ffbb47', dim='#56798d'
    const ink=floor<3?amber:aqua
    g.fillStyle='#061a24'
    g.fillRect(0,0,1056,216)
    g.textBaseline='middle'
    g.fillStyle='#8cbed0'
    g.font='500 28px "Plex Mono",monospace'
    g.fillText('SEABED',28,40)
    g.fillText('PITCH',850,40)
    g.font='600 55px "Space Grotesk",sans-serif'
    g.fillStyle=ink
    g.fillText(floor.toFixed(floor>=1000?0:1)+' m',28,100,202)
    g.fillStyle=aqua
    const angle=Math.round(pitch/DEG)
    g.fillText((angle>0?'+':'')+angle+'°',850,100)
    g.font='500 24px "Plex Mono",monospace'
    g.fillStyle=lamps?amber:dim
    g.fillText(lamps?'LAMP ON':'LAMP OFF',850,166)
    for(let i=0;i<12;i++){
      g.fillStyle=i/12<Math.abs(pilot.drive)*.5?i>8?amber:aqua:'#244554'
      g.fillRect(30+i*15.3,154,10.5,26)
    }
    g.save()
    g.beginPath();g.rect(244,16,560,184);g.clip()
    g.fillStyle='#163541'
    for(let i=0;i<11;i++) g.fillRect(248+i*55,0,2,216)
    for(let i=0;i<6;i++) g.fillRect(244,20+i*35,560,2)
    const slope=4.2
    g.beginPath()
    for(let i=0;i<=70;i++) {
      const distance=(i-10)*.75
      const bed=seabed(x+Math.sin(heading)*distance,z-Math.cos(heading)*distance)
      g.lineTo(244+i*8,82+(y-bed)*slope)
    }
    g.lineWidth=4
    g.strokeStyle=ink
    g.stroke()
    g.lineTo(805,244);g.lineTo(244,244);g.closePath()
    g.fillStyle='#0f595f'
    g.fill()
    g.lineWidth=2;g.strokeStyle='#ffcb70';g.setLineDash([12,10])
    g.beginPath();g.moveTo(324,82);g.lineTo(804,82-45*Math.tan(pitch)*slope);g.stroke()
    g.fillStyle=amber
    g.beginPath();g.moveTo(308,73);g.lineTo(342,82);g.lineTo(308,91);g.closePath();g.fill()
    const scan=244+560*(time*.39%1)
    const sweep=g.createLinearGradient(scan-92,0,scan,0)
    sweep.addColorStop(0,'#31ffed00');sweep.addColorStop(1,'#31ffed42')
    g.fillStyle=sweep;g.fillRect(scan-92,0,92,216)
    g.restore()
    this.screen.needsUpdate=true
  }
}
