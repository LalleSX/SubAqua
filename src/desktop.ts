// Present when the game runs in the Electron app (see electron/preload.cjs).
export type Desktop = {
  photos:string
  fullscreen:()=>boolean
  setFullscreen:(on:boolean)=>void
  onFullscreen:(listener:(on:boolean)=>void)=>void
  onSaved:(listener:(path:string|null)=>void)=>void
  quit:()=>void
}

export const desktop=(window as Window&{subaqua?:Desktop}).subaqua
