import { blackwater, portraitKey, stars } from '../world/portraits.ts'
import { evidenceKey, studies, studyIds } from '../world/research.ts'
import { emblem } from './research-emblems.ts'
import type { Survey } from '../survey.ts'
import type { Photographs } from '../photos.ts'

export const specimens=Object.keys(blackwater) as (keyof typeof blackwater)[]

async function decode(src:string) {
  const image=new Image()
  image.src=src
  await image.decode()
  return image
}

// Keep portrait and wide captures intact, even in a mixed set.
function place(ctx:CanvasRenderingContext2D,image:HTMLImageElement,x:number,y:number) {
  ctx.fillRect(x,y,568,370)
  const scale=Math.min(568/image.width,370/image.height)
  const width=image.width*scale,height=image.height*scale
  ctx.drawImage(image,x+(568-width)*.5,y+(370-height)*.5,width,height)
  ctx.strokeRect(x,y,568,370)
}

// Draw once at print resolution. The album preview and download use the same canvas.
export async function divePrint(canvas:HTMLCanvasElement,survey:Survey,photos:Photographs) {
  const images=await Promise.all(specimens.map(id=>decode(photos.get(portraitKey(id))!)))
  const ctx=canvas.getContext('2d')!
  const w=canvas.width=1920,h=canvas.height=1000
  const ink='#eef9ff', aqua='#69f2db', muted='#92b7cc'
  const text=(copy:string,x:number,y:number,font:string,color=ink)=>{
    ctx.font=font
    ctx.fillStyle=color
    ctx.fillText(copy,x,y)
  }
  const mono='500 23px "Plex Mono",monospace'
  const sky=ctx.createLinearGradient(0,0,w,h)
  sky.addColorStop(0,'#0b3847')
  sky.addColorStop(.42,'#06212f')
  sky.addColorStop(1,'#050e20')
  ctx.fillStyle=sky
  ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#508b9c50'
  ctx.lineWidth=2
  for(let i=0;i<16;i++) {
    ctx.beginPath()
    ctx.moveTo(820+i*18,-10)
    ctx.bezierCurveTo(1200,410-i*17,1510,-150+i*12,w,202-i*21)
    ctx.stroke()
  }
  text('SUBAQUA',76,89,'800 32px Orbitron',aqua)
  text('Blackwater survey',72,200,'600 92px "Space Grotesk"')
  text('KESTREL 07   /   WILDLIFE LOG',1452,87,mono,ink)
  for(const [i,image] of images.entries()) {
    const id=specimens[i], shot=survey.portraits.get(id)!
    const x=76+i*600
    ctx.fillStyle='#030d19'
    place(ctx,image,x,262)
    text('0'+(i+1)+'   /   '+shot.depth+' M',x,700,mono,aqua)
    text(stars(shot.stars),x+468,700,'30px sans-serif','#ffd269')
    text(blackwater[id].name,x,769,'600 47px "Space Grotesk"')
  }
  ctx.fillStyle='#5891a6'
  ctx.fillRect(76,853,1768,2)
  for(let i=0;i<=38;i++)ctx.fillRect(76+i*1768/38,853,2,i%5===0?24:11)
  for(const id of specimens) {
    ctx.beginPath()
    ctx.arc(76+survey.portraits.get(id)!.depth*1768/3800,854,9,0,Math.PI*2)
    ctx.fillStyle=aqua
    ctx.fill()
  }
  text('SURFACE',76,928,mono,muted)
  text('TITANIC DESCENT   /   3,800 M',1438,928,mono,muted)
}

export async function fieldPrint(canvas:HTMLCanvasElement,survey:Survey,photos:Photographs) {
  const entries=await Promise.all(studyIds.map(async id=>{
    const svg=emblem(id,true).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" ')
    const patch=await decode('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg))
    const image=await decode(photos.get(evidenceKey(id))!)
    return {image,patch,shot:survey.research.evidence[id]!,data:studies[id]}
  }))
  const ctx=canvas.getContext('2d')!
  const w=canvas.width=1920,h=canvas.height=1000
  const ink='#073b43', sea='#146b6a', brass='#ac6622', stock='#f9f4e3'
  const mono='500 23px "Plex Mono",monospace'
  const text=(copy:string,x:number,y:number,font=mono,color=ink)=>{
    ctx.fillStyle=color
    ctx.font=font
    ctx.fillText(copy,x,y)
  }
  ctx.fillStyle=stock
  ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#11666626'
  ctx.lineWidth=2
  for(let i=0;i<19;i++) {
    ctx.beginPath()
    ctx.moveTo(820+19*i,-2)
    ctx.bezierCurveTo(1130+12*i,354-i*8,1370+i*10,-80+i*11,w,219+i*14)
    ctx.stroke()
  }
  ctx.strokeStyle=sea
  ctx.strokeRect(30,30,w-60,h-60)
  text('SUBAQUA',76,106,'800 32px Orbitron',sea)
  text('REEF RESEARCH    /    KESTREL 07',1342,104)
  text(survey.research.rank,72,211,'600 94px "Space Grotesk"')
  for(const [i,{image,patch,shot,data}] of entries.entries()) {
    const x=76+i*600
    ctx.fillStyle=ink
    place(ctx,image,x,260)
    ctx.drawImage(patch,x+410,650,152,152)
    text('0'+(i+1)+'   /   '+shot.depth+' M',x,691,mono,sea)
    text(stars(shot.stars),x+206,691,'31px sans-serif',brass)
    text(data.name,x,746,'600 42px "Space Grotesk"')
    text(data.animal,x,789,'500 28px "Space Grotesk"',sea)
  }
  ctx.fillStyle=sea
  ctx.fillRect(76,842,1768,2)
  for(let i=0;i<=60;i++)ctx.fillRect(76+i*1768/60,842,2,i%5===0?22:10)
  text('SUNLIT REEF',76,921)
  text('LANTERN GROVE',676,921)
  text('MOONBELL DRIFT',1276,921)
}
