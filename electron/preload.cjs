const { contextBridge, ipcRenderer } = require('electron')

const state=ipcRenderer.sendSync('subaqua:state')
const listeners={fullscreen:new Set(),saved:new Set()}
ipcRenderer.on('subaqua:fullscreen',(_,on)=>{
  state.fullscreen=on
  for(const listener of listeners.fullscreen) listener(on)
})
ipcRenderer.on('subaqua:saved',(_,path)=>{
  for(const listener of listeners.saved) listener(path)
})

// The small surface the game needs from the desktop shell.
contextBridge.exposeInMainWorld('subaqua',{
  photos:state.photos,
  fullscreen:()=>state.fullscreen,
  setFullscreen:on=>ipcRenderer.send('subaqua:fullscreen',!!on),
  onFullscreen:listener=>{listeners.fullscreen.add(listener)},
  onSaved:listener=>{listeners.saved.add(listener)},
  quit:()=>ipcRenderer.send('subaqua:quit')
})
