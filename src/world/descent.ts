import { CanvasTexture } from 'three'
import { Model, type Finish } from '../render/model.ts'
import type { Ocean } from '../render/ocean.ts'
import { seabed, type Site } from './chart.ts'

// Each triangular sleeve reads the same row of the atlas on all three faces.
function depthPlates(ocean:Ocean,count:number) {
  const atlas=document.createElement('canvas')
  atlas.width=160
  atlas.height=count*52
  const ctx=atlas.getContext('2d')!
  ctx.fillStyle='#061728'
  ctx.fillRect(0,0,atlas.width,atlas.height)
  ctx.font='bold 45px sans-serif'
  ctx.textAlign='center'
  for(let i=0;i<count;i++) {
    ctx.fillStyle=i%5===4?'#ffbf3e':'#55e6e3'
    ctx.fillRect(0,i*52,160,3)
    ctx.fillRect(0,i*52+49,160,3)
    ctx.fillStyle='#e6feff'
    ctx.fillText((i+1)*100+' m',80,i*52+42,145)
  }
  return ocean.material('emitter',{decal:new CanvasTexture(atlas),emission:1.55,kelp:true,pattern:`
    float row=floor(-localPos.y*.01+.5);
    vec2 uv=vec2(fract(vUv.x*3.),1.-(row-vUv.y)/${count}.);
    paint=abs(n.y)>.5 ? vec3(.06,.12,.17) : texture(decal,uv).rgb;
  `})
}

export function buildDescent(ocean:Ocean,site:Site) {
  const x=site.position.x+5,z=site.position.z-5
  const bed=seabed(x,z), top=-7
  const line=new Model()
  const labels=depthPlates(ocean,Math.floor(-bed/100))
  const steel=ocean.material('ruin',{emission:.2,kelp:true,pattern:`
    if(length(localPos.xz)<.08 && abs(mod(p.y+2.5,5.)-2.5)<.2) {
      paint=vec3(1.,.64,.13);
      glow=1.6;
    }
  `})
  const beacon=ocean.material('emitter',{emission:2.6,kelp:true})
  const iron:Finish=[steel,0x354752], amber:Finish=[steel,0xff920d]
  line.cyl([0,(top+bed)/2,0],.065,top-bed,[steel,0xc0d4cd],'y',8)
  line.cyl([0,bed+.28,0],1.22,.96,iron,'y',8,.72)
  line.cyl([0,bed+.8,0],.46,.22,amber)
  line.orb([0,top,0],[.85,1.12,.85],amber)
  line.cyl([0,top,0],.89,.38,iron)
  line.cyl([0,top,0],.91,.17,[beacon,0x40faff])
  line.cyl([0,top+1.12,0],.17,.54,iron)
  line.orb([0,top+1.4,0],[.18,.21,.18],[beacon,0xff6a20],10)
  for(let depth=50;depth<=-bed;depth+=50) {
    const marked=depth%100===0
    const y=-depth+(marked?.68:0)
    line.cyl([0,y,0],.16,.52,iron,'y',8)
    line.cyl([0,y,0],.19,.25,[beacon,marked?0xffab29:0x28f4ff],'y',8)
    if(marked) line.cyl([0,-depth,0],1.25,.78,[labels,0xffffff],'y',3)
  }
  const group=line.finish()
  group.position.set(x,0,z)
  group.rotation.y=-Math.PI/3-.36
  ocean.static.add(group)
}
