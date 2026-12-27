import { Mesh, Vector3 } from 'three'
import { Model } from '../render/model.ts'
import type { Ocean } from '../render/ocean.ts'
import { turtle, turtleMotion, turtlePattern } from './animals.ts'
import { migration, type Research } from './research.ts'
import { buildSilverWheel } from './silver-wheel.ts'
import { buildVeilRay } from './veil-ray.ts'
import { damp, wrapAngle } from './math.ts'

function taggedTurtle(ocean:Ocean) {
  const root=new Mesh(turtle(),ocean.material('animal',{motion:turtleMotion+`
    float graze=smoothstep(.22,.96,emission);
    p.y-=graze*smoothstep(.95,1.49,-p.z)*(.1+.09*sin(time*6.));
    p.z+=span*graze*.38;
  `,pattern:turtlePattern+'\n glow=.08;',gloss:.29,double:true}))
  const tag=new Model()
  const brass=ocean.material('machine',{gloss:.5})
  const beacon=ocean.material('emitter',{emission:2})
  tag.block([0,.48,.06],[.42,.14,.53],[brass,0x183242],.05)
  tag.block([0,.56,.06],[.37,.095,.47],[brass,0xffac20],.035)
  tag.bar([0,.59,.22],[0,.85,.39],.022,[brass,0xffc441])
  tag.orb([0,.86,.39],[.085,.085,.085],[beacon,0xffb120])
  for(const s of [-1,1])tag.block([s*.208,.512,.04],[.026,.041,.32],[beacon,0xff9313])
  root.add(tag.finish())
  root.scale.setScalar(1.13)
  root.rotation.order='YXZ'
  root.rotation.y=-1.85
  const forward=new Vector3()
  function update(time:number,dt:number,r:Research) {
    migration.getTangentAt(r.travel,forward)
    const course=-Math.atan2(forward.x,-forward.z)
    const yaw=course+r.circling*wrapAngle(r.bearing-Math.PI/2-course)
    const nextYaw=r.travel===1?-3.58+.18*Math.cos(time*.7):r.travel===0?-1.33:yaw
    const turn=wrapAngle(nextYaw-root.rotation.y)
    root.rotation.y+=damp(0,turn,3,dt)
    root.rotation.x=damp(root.rotation.x,(r.travel===0?.05:Math.asin(forward.y))+.07*Math.sin(time*1.6)-.53*r.flash,4,dt)
    root.rotation.z=.12*Math.sin(time*1.4)-.27*Math.sin(turn)+(r.travel===0?.38:0)
    root.material.uniforms.emission.value=r.flash
    root.position.y+=.13*Math.sin(time*1.23)
    beacon.uniforms.emission.value=1.6+4*Math.max(0,Math.sin(time*4))**8
  }
  return {root,update}
}

// Only the selected study needs to animate. Reuse its mesh on a return visit.
export function fieldwork(ocean:Ocean,r:Research) {
  let wheel:ReturnType<typeof buildSilverWheel>|undefined
  let turtle:ReturnType<typeof taggedTurtle>|undefined
  let ray:ReturnType<typeof buildVeilRay>|undefined
  return (time:number,dt:number)=>{
    const id=r.encounter
    const visible=id && r.origin.distanceToSquared(ocean.camera.position)<100**2
    if(wheel)wheel.root.visible=false
    if(turtle)turtle.root.visible=false
    if(ray)ray.root.visible=false
    if(!visible)return
    if(id==='wheel') {
      if(!wheel) {wheel=buildSilverWheel(ocean);ocean.dynamic.add(wheel.root)}
      wheel.root.visible=true
      wheel.root.position.copy(r.origin)
      wheel.update(time,r.formation,r.flash)
    } else if(id==='passage') {
      if(!turtle) {turtle=taggedTurtle(ocean);ocean.dynamic.add(turtle.root)}
      turtle.root.visible=true
      turtle.root.position.copy(r.origin)
      turtle.update(time,dt,r)
    } else if(r.visible) {
      if(!ray) {ray=buildVeilRay(ocean);ocean.dynamic.add(ray.root)}
      ray.root.visible=true
      ray.root.position.copy(r.origin)
      ray.update(time,r.reveal,r.flash)
    }
  }
}
