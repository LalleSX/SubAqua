import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three'
import type { Ocean } from '../render/ocean.ts'
import { fish, swim } from './animals.ts'
import { mix, random, smooth, TAU } from './math.ts'

export function buildSilverWheel(ocean:Ocean) {
  const rng=random(80341), lanes=16, count=25
  const members=Array.from({length:lanes*count},(_,i)=>{
    const lane=Math.floor(i/count)
    return {
      angle:TAU*(i%count+.47*lane+.31*rng())/count,
      turn:lane*2.39996, speed:.54+.007*lane,
      span:Math.sqrt((lane+.5)/lanes), phase:rng()*TAU,
      radius:1+3.45*Math.sqrt(rng()), scale:.51+.24*rng()
    }
  })
  const material=ocean.material('animal',{double:true,gloss:.44,motion:swim,pattern:`
    float stripe = 1.-smoothstep(.007,.03,abs(localPos.y+.007));
    float back = smoothstep(.024,.082,localPos.y);
    float overhead = smoothstep(.03,.54,-eye.y)*(1.-night);
    paint *= mix(vec3(1.),vec3(.11,.22,.41),back);
    paint *= 1.-.81*overhead + stripe*.52;
    sheen *= 1.-.84*overhead;
    glow += .24*stripe;
    if(length(localPos.yz-vec2(.014,-.33))<.021) paint=vec3(.009,.025,.052);
  `})
  const root=new InstancedMesh(fish('shoal'),material,members.length)
  root.boundingSphere=new Sphere(new Vector3(),7)
  root.instanceMatrix.setUsage(DynamicDrawUsage)
  const side=new Vector3(), up=new Vector3(), back=new Vector3(), size=new Vector3()
  const pose=new Matrix4(), color=new Color()
  function update(time:number, formation:number, flash:number) {
    const wheel=smooth(0,1,formation)
    root.rotation.x=mix(-1.39,.21+.17*Math.sin(time*.49),wheel)
    root.rotation.y=.17*Math.sin(time*.35)
    material.uniforms.emission.value=.07+.14*flash
    // The shoal turns in a shallow oval. As it banks upright, each lane
    // winds around the tube so the fish keep trading places front to back.
    const oval=mix(.58,1,wheel)
    for(let i=0;i<members.length;i++) {
      const f=members[i]
      const a=f.angle+time*f.speed, x=Math.cos(a), y=Math.sin(a)
      const roll=f.turn+2*a-time*.56
      const bend=2*a+time*.41
      const lateral=f.span*Math.cos(roll), vertical=f.span*Math.sin(roll)
      const r=mix(f.radius,3.04+lateral+.16*Math.sin(bend),wheel)+.095*Math.sin(f.phase+time*1.7)
      const z=vertical*1.34+.42*Math.sin(bend)+.17*Math.sin(f.phase+time*2.1)
      // Face into the current along the tangent of the lane, with a
      // traveling bank that exposes successive rows of reflective flanks.
      const dr=wheel*(-vertical+.32*Math.cos(bend))
      back.set(r*y-dr*x,-oval*(r*x+dr*y),-1.34*lateral-.84*Math.cos(bend)).normalize()
      const wave=2*a-time*2.34+.38*vertical
      const bank=wheel*1.57+.32*Math.sin(wave)+.11*Math.sin(time*2.5+f.phase)
      up.set(Math.sin(bank)*x,Math.sin(bank)*y,Math.cos(bank))
      side.crossVectors(up,back).normalize()
      up.crossVectors(back,side)
      pose.makeBasis(side,up,back).scale(size.setScalar(f.scale)).setPosition(x*r,y*r*oval,z)
      root.setMatrixAt(i,pose)
      const glint=smooth(.52,1,Math.cos(wave+.24*Math.cos(f.phase+time*4)))
      const gold=flash*smooth(.67,.97,Math.cos(a-time*1.75+vertical*.45))
      color.setRGB(.38+.78*glint+gold*2.68,.67+.53*glint,(.82+.46*glint)*(1-.93*gold))
      root.setColorAt(i,color)
    }
    root.instanceMatrix.needsUpdate=true
    root.instanceColor!.needsUpdate=true
  }
  return {root,update}
}
