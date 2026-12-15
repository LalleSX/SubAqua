import { Euler, Group, Mesh, Points, BufferGeometry, Float32BufferAttribute, ShaderMaterial, AdditiveBlending, SphereGeometry, Vector3 } from 'three'
import { Model, type Finish } from '../../render/model.ts'
import { TAU } from '../math.ts'
import { polar, type SiteModel } from './site.ts'

export function orrery(m:SiteModel) {
  const patina=m.ocean.material('ruin',{gloss:.56,emission:.24,pattern:`
    float oxidation=noise(localPos.xz*.19 + localPos.y*.32);
    paint=mix(paint,vec3(.18,.68,.65),.37*smoothstep(.55,.78,oxidation));
    glow+=.17+.37*fresnel+.24*exposure+.13*sin(localPos.y*3.+time);
  `})
  const brass:Finish=[patina,0xffb750], basalt:Finish=[patina,0x263e59], copper:Finish=[patina,0xc6733d]
  const cyan=m.pulse(0x35ffee), blue=m.light(0x34a6ff), white=m.light(0xafffff)
  const center=11
  // Foundation, causeways and the outer bearings.
  m.cyl([0,-1.7,0],14,5.6,basalt,'y',64,13.2)
  m.cyl([0,1.161,0],11.23,.32,copper,'y',64)
  m.cyl([0,1.38,0],10.86,.19,basalt,'y',64)
  for(const r of [2.41,4.63,6.64,9.42,10.73,12.76]){
    const y=r>11?1.12:1.479
    m.ring([0,y,0],r,.096,brass,'y',96)
    m.ring([0,y+.016,0],r-.21,.032,cyan,'y',96)
  }
  m.box([0,-1.5,0],[16,5.95,16])
  for(let i=0;i<32;i++){
    const a=TAU*i/32
    m.box(polar(a,10.29,-1.65),[2.54,5.54,5.78],[0,a,0])
    m.block(polar(a,8.05,1.49),[.209,.09,2.1],i%4?brass:cyan,0,[0,a,0])
    if(i%4!==0) continue
    const [x,,z]=polar(a,16,0), y=m.bed(x,z), h=4.2+5.9*Math.sin(a)**2
    m.cyl([x,y+h*.5,z],1.61,h,basalt,'y',6,.79)
    m.cyl([x,y+h,z],.966,.52,brass,'y',6,.83)
    m.orb([x,y+h+.45,z],[.62,.92,.62],cyan)
    m.flare([x,y+h+1.01,z],6.1,0x12d4ff,.94)
    m.box([x,y+h*.5,z],[2.12,h+1.32,2.12],[0,a,0])
    m.bar([x*.929,y+1,z*.929],[x*.951,y+h,z*.951],.054,blue)
  }
  for(const s of [-1,1]){
    const x=11.47*s
    m.block([x,6.26,0],[1.68,10.34,2.18],basalt,.25)
    m.box([x,6.26,0],[1.68,10.34,2.18])
    for(const z of [-1,1]) {
      m.bar([x,1.41,z*4],[x,10.82,z*.84],.54,copper,6,.22)
      m.bar([x,2,z*4],[x,11.31,z*.84],.123,blue,6)
    }
    m.cyl([s*10.763,center,0],1.51,3.8,brass,'x',36)
    m.cyl([s*12.61,center,0],1.16,.33,basalt,'x',36)
    m.ring([s*12.81,center,0],.78,.082,cyan,'x')
  }

  // Each plane stays in place. Only the engraved race rotates in its plane,
  // so its fixed collision ring also works while the instrument is waking up.
  for(const [i,[radius,tilt,yaw,roll]] of [[9.52,0,0,0],[7.56,.86,-.61,.14],[6.06,-.55,.47,.11]].entries()){
    const spin=new Model()
    const thickness=.45-i*.07
    const ink=i===0?cyan:i===1?blue:white
    spin.ring([0,0,0],radius,thickness,brass,'z',112)
    spin.ring([0,0,0],radius+.33,thickness*.45,basalt,'z',112)
    spin.ring([0,0,0],radius-.42,.08,ink,'z',112)
    for(const side of [-1,1]) {
      spin.ring([0,0,side*thickness],radius,.067,ink,'z',112)
      spin.ring([0,0,side*thickness*.86],radius+.273,.076,copper,'z',112)
    }
    const mount=new Group()
    mount.position.y=center
    mount.rotation.copy(new Euler(tilt,yaw,roll,'YXZ'))
    m.animated.add(mount)
    for(let k=0;k<88;k++){
      const a=k*TAU/88, x=radius*Math.cos(a), y=radius*Math.sin(a)
      const long=k%11===0
      spin.block([x,y,0],[long?1.16:.51,long?.52:.113,thickness*2.15],long?basalt:copper,0,[0,0,a])
      if(long){
        spin.orb([x,y,0],[.47,.47,.53],ink,14)
        spin.ring([x,y,thickness],.37,.092,brass,'z',22)
      }
      const p=new Vector3(x,y,0).applyQuaternion(mount.quaternion)
      m.solid([p.x,p.y+center,p.z],thickness+.16)
    }
    const wheel=spin.finish()
    mount.add(wheel)
    m.motion((t,active,complete)=>{
      wheel.rotation.z=(i===1?-1:1)*((i+1)*.067*t+.13*Math.sin(.63*t)+(active?.45:0)+(complete?.83:0))
    })
  }
  // An optical image suspended in the middle of the instrument. The boat
  // can cross it, unlike the physical bronze bearings.
  const coreMat=m.ocean.material('emitter',{transparent:true,double:true,pattern:`
    vec3 nrm=normalize(localPos);
    float field=noise(nrm.xy*.41+nrm.z*.15+vec2(time*.03,-time*.012));
    float arc=sin(nrm.y*19.+field*18.+time*1.72);
    paint=mix(vec3(.026,.27,.87),vec3(.35,1.,.92),field+.23*arc);
    paint=mix(paint,vec3(1.,.84,.39),chorus*pow(field,.88));
    glow=1.36+1.41*fresnel+1.01*pow(abs(arc),8.);
    alpha=(.31+.46*fresnel+.23*arc)*smoothstep(1.48,4.12,d);
  `})
  const core=new Mesh(new SphereGeometry(2.16,56,31),coreMat)
  core.position.y=center
  core.renderOrder=2
  m.animated.add(core)
  m.flare([0,center,0],14,0x2cd6ff,.82)

  const stars=new BufferGeometry(), coords=[]
  for(let i=0;i<640;i++) {
    const a=m.rng()*TAU,r=2.46+m.rng()**2*3.4
    coords.push(a,r,(m.rng()-.5)*3.9)
  }
  stars.setAttribute('position',new Float32BufferAttribute(coords,3))
  const orbits=new Points(stars,new ShaderMaterial({
    uniforms:m.ocean.uniforms, blending:AdditiveBlending, transparent:true, depthWrite:false,
    vertexShader:`
    uniform float time;
    uniform float chorus;
    varying float power;
    void main() {
      float r=position.y;
      float angle=position.x+time*(.21+1.69/r);
      vec3 p=vec3(sin(angle)*r,position.z+1.7*cos(angle),cos(angle)*r);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(72./max(1.,-view.z),1.,12.);
      power=(.64+.31*sin(angle*9.3+time))*(1.+chorus)*smoothstep(1.,5.,-view.z);
    }`,
    fragmentShader:`
    varying float power;
    void main(){
      gl_FragColor=vec4(.37,.95,1.,power*(1.-smoothstep(.0,.47,length(gl_PointCoord-.5))));
    }`
  }))
  orbits.position.y=center
  orbits.frustumCulled=false
  orbits.renderOrder=3
  m.animated.add(orbits)
  m.motion((t,active,complete)=>{
    core.scale.setScalar((complete?1.4:active?1.13:.92)+.061*Math.sin(t*2))
    orbits.rotation.z=.49*Math.sin(.28*t)
  })
}
