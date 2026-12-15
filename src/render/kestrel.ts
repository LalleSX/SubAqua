import { CanvasTexture, Group, Mesh, PlaneGeometry, Vector3 } from 'three'
import { type Finish, Model } from './model.ts'
import type { Ocean } from './ocean.ts'
import { TAU, clamp, damp, mix } from '../world/math.ts'
import type { Bathymetry, Pilot } from '../world/navigation.ts'

function stencil(ocean: Ocean, text: string) {
  const img = document.createElement('canvas')
  img.width=512
  img.height=192
  const ctx=img.getContext('2d')!
  ctx.fillStyle = '#172734'
  ctx.font = 'italic 900 166px sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(text,256,106,492)
  return ocean.material('label',{decal:new CanvasTexture(img),gloss:.12,double:true})
}

function buildSub(ocean: Ocean) {
  const model = new Model()
  const enamel=ocean.material('machine',{gloss:.39})
  const painted=ocean.material('machine',{gloss:.13})
  const metal=ocean.material('machine',{gloss:.6})
  const glass=ocean.material('glass',{gloss:.9})
  const led=ocean.material('emitter',{emission:2.08})
  const lamps=ocean.material('emitter',{emission:2.8})
  const cool=ocean.material('emitter',{emission:1.55})
  const gold: Finish=[enamel,0xffac07], lemon: Finish=[enamel,0xffc117], amber: Finish=[painted,0xe57902]
  const white: Finish=[enamel,0xfff0cc], steel: Finish=[metal,0x597789], silver: Finish=[metal,0xadc2c0]
  const black: Finish=[painted,0x0b1522], slate: Finish=[painted,0x1e3040], rubber: Finish=[painted,0x060e15]
  const glassBlue: Finish=[glass,0x0d3345], neon: Finish=[cool,0x39f6ff], signal: Finish=[led,0xff3020]
  const root = new Group()
  const fans: Group[] = []
  const number=stencil(ocean,'07')

  // Pressure capsule and the stepped fairing around its forward observation dome.
  model.shell([[-1.95,.01],[-1.84,.5],[-1.48,.85],[-1.05,1],[-.65,1.08],[.1,1.12],[.78,1.08],[1.26,.98],[1.61,.71],[1.76,.49],[1.78,.01]], [0,0,0],black,.86)
  model.orb([0,.076,-.93],[1.068,.92,1.27],glassBlue,56)
  model.shell([[-.85,1.061],[-.826,1.097],[-.77,1.115],[-.64,1.117],[-.62,1.09]],[0,.055,0],slate,.867)
  model.shell([[-.76,1.112],[-.74,1.135],[-.61,1.14],[-.57,1.116]],[0,.055,0],lemon,.867)
  model.shell([[-.625,1.088],[-.57,1.129],[-.38,1.145],[.18,1.151],[.61,1.13],[1.02,1.055],[1.28,.96],[1.46,.86],[1.62,.724],[1.72,.588],[1.73,.468]],[0,.032,0],gold,.878)
  model.shell([[-.48,1.139],[-.47,1.147],[-.32,1.156],[-.305,1.148]],[0,.032,0],white,.878)
  model.shell([[.8,1.09],[.83,1.101],[.86,1.088]],[0,.032,0],amber,.879)
  model.shell([[1.19,1.0],[1.21,1.01],[1.24,.993],[1.25,.98]],[0,.032,0],slate,.879)
  model.orb([0,-.55,-.13],[1.02,.52,1.75],slate,36)
  model.orb([0,-.57,-1.34],[.82,.234,.78],gold,34)
  model.hose([[-1.04,-.25,-.53],[-1.03,-.33,-1.14],[-.7,-.42,-1.85],[0,-.44,-2.085],[.7,-.42,-1.85],[1.03,-.33,-1.14],[1.04,-.25,-.53]],.047,rubber)
  model.hose([[0,.998,-.81],[0,.93,-1.4],[0,.69,-1.89],[0,.21,-2.196],[0,-.43,-2.06]],.028,slate)

  // Stern access hatch with a thick blue inspection port and a bolted flange.
  const portY=.045
  model.cyl([0,portY,1.705],.543,.135,black,'z',56)
  model.ring([0,portY,1.762],.502,.052,slate)
  model.cyl([0,portY,1.779],.47,.05,steel,'z',56)
  model.ring([0,portY,1.804],.39,.047,black)
  model.orb([0,portY,1.795],[.369,.369,.115],glassBlue,40)
  model.ring([0,portY,1.852],.344,.013,neon)
  for(let i=0;i<12;i++){
    const a=TAU*(i+.5)/12
    model.cyl([Math.sin(a)*.45,portY+Math.cos(a)*.45,1.812],.022,.03,silver,'z',6)
  }
  for(const s of [-1,1]){
    model.block([s*.546,portY,1.72],[.113,.28,.126],slate,.034)
    model.cyl([s*.554,portY,1.796],.027,.255,steel,'y',10)
    // Engine nacelles are separate from the hull, hung from dark cross beams.
    const x=s*1.325, y=-.148
    model.block([s*1.09,-.18,.34],[.6,.41,1.94],slate,.13)
    model.shell([[-1.08,.015],[-1.044,.18],[-.93,.285],[-.66,.35],[-.5,.373],[.85,.424],[1.25,.465],[1.41,.462],[1.55,.45],[1.58,.36]], [x,y,0],lemon)
    model.shell([[-.53,.378],[-.48,.39],[-.305,.394],[-.295,.383]],[x,y,0],black)
    model.shell([[.54,.425],[.55,.431],[.74,.441],[.76,.427]],[x,y,0],white)
    model.ring([x,y,.93],.433,.022,slate)
    model.ring([x,y,1.39],.458,.031,black)
    model.cyl([x,y,1.56],.465,.27,black,'z',48)
    model.ring([x,y,1.66],.453,.029,steel)
    model.ring([x,y,1.687],.403,.026,neon)
    model.ring([x,y,1.684],.357,.019,steel)
    model.cyl([x,y,1.698],.334,.012,rubber,'z',40)
    const fan = new Model()
    for(let i=0;i<8;i++){
      const a=i/8*TAU
      fan.block([Math.sin(a)*.195,Math.cos(a)*.195,0],[.083,.235,.044],steel,.019,[.27,0,-a+.26])
    }
    fan.cyl([0,0,.033],.132,.083,slate,'z',24,.11)
    fan.orb([0,0,.072],[.083,.083,.045],silver,16)
    const prop=fan.finish()
    prop.position.set(x,y,1.723)
    fans.push(prop)
    root.add(prop)
    // Stabilizers and navigation lamps on the outer edge.
    model.block([s*1.67,-.116,.61],[.51,.091,.93],gold,.04,[0,s*.18,0])
    model.block([s*1.89,-.115,.63],[.078,.115,.48],slate,.035)
    model.orb([s*1.893,-.106,.833],[.043,.044,.094],s<0?signal:[led,0x16ffaa],14)
    model.block([s*1.32,.236,.74],[.15,.095,.79],slate,.036)
    for (let k=0;k<4;k++) model.block([s*1.32,.288,.53+k*.125],[.129,.019,.052],steel,.008)
    model.cyl([s*1.327,y,-1.03],.179,.21,slate,'z')
    model.cyl([s*1.327,y,-1.139],.15,.033,[lamps,0xfffed8],'z')
    model.ring([s*1.327,y,-1.154],.16,.025,silver)
    model.hose([[s*1.08,.16,-.71],[s*1.32,.33,-.28],[s*1.34,.33,.13],[s*1.18,.19,.31]],.034,steel)
    // Shoulder window, serial stencil, engine cabling and the pressure rails.
    model.cyl([s*1.067,.31,-.057],.293,.106,black,'x',36)
    model.ring([s*1.115,.31,-.057],.258,.034,silver,'x')
    model.orb([s*1.119,.31,-.057],[.08,.235,.235],glassBlue,28)
    model.hose([[s*.82,.71,-.51],[s*.827,.795,-.46],[s*.83,.834,-.25],[s*.78,.811,.64],[s*.75,.721,.94],[s*.72,.602,1.005]],.028,slate)
    model.hose([[s*.76,-.28,1.4],[s*.885,-.46,1.67],[s*1.04,-.49,1.6],[s*1.1,-.38,1.32]],.036,black)
    model.hose([[s*.683,-.73,-1.19],[s*.72,-1.066,-1.38],[s*.74,-1.169,-.91],[s*.74,-1.169,.895],[s*.71,-1.1,1.13],[s*.69,-.61,1.28]],.068,steel)
    model.bar([s*.74,-1.179,-1.04],[s*.74,-1.179,1.01],.08,rubber,12)
    model.block([s*.693,-.89,.322],[.084,.517,.29],slate,.04,[.11,0,0])
    model.block([s*.739,.533,1.316],[.338,.193,.139],slate,.046,[-.51,s*.65,0])
    model.block([s*.791,.577,1.387],[.265,.088,.062],signal,.03,[-.51,s*.65,0])
    for(let j=0;j<4;j++) {
      const t = .454+j*.085
      model.block([s*1.14*Math.cos(t),.032+1.009*Math.sin(t),.48],[.073,.04,.32],black,.014,[.06,s*.074,s*t])
    }
  }
  // Instrument pod, recovery handles, acoustic aerials and collision beacon.
  model.block([0,.981,-.07],[1.03,.22,1.088],slate,.10)
  model.block([0,1.101,-.13],[.912,.235,.936],gold,.115)
  model.cyl([0,1.239,-.169],.369,.093,black)
  model.cyl([0,1.289,-.169],.31,.064,steel,'y',36)
  model.cyl([0,1.325,-.169],.272,.028,lemon,'y',36)
  model.hose([[-.155,1.343,-.188],[-.136,1.415,-.188],[.136,1.415,-.188],[.155,1.343,-.188]],.025,slate)
  model.block([0,1.102,.356],[.637,.137,.164],black,.043)
  model.block([0,1.107,.436],[.392,.043,.027],neon,.01)
  model.cyl([.414,1.228,.22],.077,.21,slate)
  model.cyl([.414,1.563,.22],.016,.677,black,'y',10,.011)
  model.orb([.414,1.909,.22],[.033,.043,.033],signal,12)
  model.cyl([-.408,1.254,.229],.113,.161,black)
  model.cyl([-.408,1.361,.229],.086,.072,signal)
  model.orb([-.408,1.398,.229],[.087,.058,.087],signal,14)
  model.cyl([-.408,1.444,.229],.056,.02,steel)
  model.block([0,.926,1.014],[.696,.134,.512],lemon,.049,[.309,0,0])
  const decal = new Mesh(new PlaneGeometry(.667,.41),number)
  decal.position.set(0,.996,1.038)
  decal.rotation.x=-Math.PI*.5+.309
  root.add(decal)
  model.finish(root)
  return {root, fans, lamps}
}

const desired = new Vector3(), backward = new Vector3(), offset = new Vector3()
export class Kestrel {
  sub: ReturnType<typeof buildSub>
  orbit = 0
  elevation = 0
  zoom = 1
  firstPerson = false
  lights = true
  reveal = 1
  private arm = 1
  private lastHeading = 0
  private bank = 0

  constructor(ocean: Ocean) {
    this.sub = buildSub(ocean)
    ocean.dynamic.add(this.sub.root)
  }

  update(ocean: Ocean, pilot: Pilot, bed: Bathymetry, dt: number, time: number, still: boolean) {
    const { camera, uniforms } = ocean
    const {root, fans, lamps} = this.sub
    if(!still) this.reveal = damp(this.reveal,0,3.8,dt)
    const bob = Math.sin(time*1.32)*.055
    const yaw = pilot.heading + this.reveal*.61
    const pitch = pilot.pitch + Math.sin(time*.78)*.012
    this.bank = damp(this.bank,pilot.bank,5,dt)
    root.position.copy(pilot.position)
    root.position.y += bob
    root.rotation.set(pitch,-yaw,this.bank+Math.sin(time*.94)*.014,'YXZ')
    uniforms.hull.value.copy(root.position)
    uniforms.forward.value.set(0,0,-1).applyQuaternion(root.quaternion)
    uniforms.rightWing.value.set(1,0,0).applyQuaternion(root.quaternion)
    uniforms.lamps.value = this.lights?1:0
    lamps.uniforms.emission.value = this.lights?2.8:.11
    fans[0].rotation.z += (1.1 + pilot.drive*18)*dt
    fans[1].rotation.z = -fans[0].rotation.z

    const angle = pilot.heading+this.orbit
    const camPitch = clamp(pilot.pitch + this.elevation,-1.38,1.38)
    const vertical = this.firstPerson ? camPitch : camPitch-.279
    backward.set(-Math.sin(angle)*Math.cos(vertical),-Math.sin(vertical),Math.cos(angle)*Math.cos(vertical))
    const aspect = camera.aspect
    const distance = this.zoom * 11.67 * (aspect<.85?mix(1.47,1,clamp((aspect-.4)/.45)):1)
    desired.copy(pilot.position).addScaledVector(backward,distance)
    const reach=bed.cameraReach(pilot.position,desired)
    this.arm=Math.min(reach, damp(this.arm,reach,5,dt))
    if (this.firstPerson) {
      camera.position.copy(root.position).addScaledVector(uniforms.forward.value,.56)
      camera.position.y+=.21
      root.visible=false
      camera.rotation.set(camPitch,-angle,this.bank*.42,'YXZ')
    } else {
      offset.copy(backward).multiplyScalar(distance*this.arm)
      camera.position.copy(pilot.position).add(offset)
      camera.position.y+=bob*.33
      root.visible = offset.length()>4.1
      camera.rotation.set(camPitch-.087,-angle,this.bank*.055,'YXZ')
    }
    this.lastHeading = angle
    camera.updateMatrixWorld()
  }
  get viewHeading() { return this.lastHeading }
}
