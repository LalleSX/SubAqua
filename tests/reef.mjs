import { registerHooks } from 'node:module'
import { Color, Group, Material, Vector3 } from 'three'

// Build the same rocks, ruins and wrecks as the game without a browser. The
// renderer is a stand-in, but every collision shape comes from live code.
const asset=/\?(raw|no-inline)$|\.css$/
registerHooks({
  resolve:(id,context,next)=>asset.test(id)?{url:new URL(id,context.parentURL).href,shortCircuit:true}:next(id,context),
  load:(url,context,next)=>asset.test(url)?{format:'module',source:'export default ""',shortCircuit:true}:next(url,context)
})
const context=new Proxy({},{get:()=>()=>({addColorStop() {},data:[],width:0})})
globalThis.document??={createElement:()=>({width:0,height:0,getContext:()=>context})}

export const ocean={
  static:new Group(),dynamic:new Group(),detail:'high',cpuLow:false,software:false,
  camera:{position:new Vector3()},uniforms:{},
  material:name=>Object.assign(new Material(),{name,defines:{},
    uniforms:{emission:{value:0},gloss:{value:0},base:{value:new Color()},decal:{value:null}}})
}

export async function reef() {
  const [{Terrain},{buildLandmarks}]=await Promise.all([
    import('../src/world/terrain.ts'),import('../src/world/sites/index.ts')])
  const {floor}=new Terrain(ocean)
  buildLandmarks(ocean,floor,{glows:[],vents:[]})
  return floor
}
