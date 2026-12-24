import { app, BrowserWindow, ipcMain, Menu, net, protocol, session, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root=dirname(dirname(fileURLToPath(import.meta.url)))
const game=join(root,'build')
// The Vite development server, when running `npm run desktop`.
const dev=process.env.SUBAQUA_DEV_URL
const icon=join(root,'electron','resources','icon.png')

app.setName('SubAqua')
// Not a browser: no background tab throttling, sound without a click first.
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')

if(!app.requestSingleInstanceLock()) app.quit()

// Serving the game from a fixed origin keeps saves in one place, wherever
// the app is installed.
protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:"

const settingsFile=()=>join(app.getPath('userData'),'window.json')
function readSettings() {
  try { return JSON.parse(readFileSync(settingsFile(),'utf8')) } catch { return {} }
}
function writeSettings(win) {
  if(win.isDestroyed()) return
  const settings={fullscreen:win.isFullScreen(),maximized:win.isMaximized(),bounds:win.isNormal()?win.getBounds():readSettings().bounds}
  try { writeFileSync(settingsFile(),JSON.stringify(settings)) } catch { /* Window placement is a convenience. */ }
}

function open() {
  const saved=readSettings()
  const win=new BrowserWindow({
    title:'SubAqua',
    icon:existsSync(icon)?icon:undefined,
    width:saved.bounds?.width??1600,
    height:saved.bounds?.height??900,
    x:saved.bounds?.x, y:saved.bounds?.y,
    minWidth:960, minHeight:600,
    backgroundColor:'#041c2b',
    // Games start in fullscreen. F11 or Alt+Enter switch to a window.
    fullscreen:saved.fullscreen??true,
    show:false,
    autoHideMenuBar:true,
    webPreferences:{
      preload:join(root,'electron','preload.cjs'),
      contextIsolation:true,
      sandbox:true,
      nodeIntegration:false,
      spellcheck:false,
      backgroundThrottling:false
    }
  })
  if(saved.maximized) win.maximize()
  win.once('ready-to-show',()=>{win.show();win.focus()})

  const fullscreen=on=>{
    win.setFullScreen(on)
    writeSettings(win)
  }
  const report=()=>{
    if(!win.isDestroyed()) win.webContents.send('subaqua:fullscreen',win.isFullScreen())
  }
  win.on('enter-full-screen',report)
  win.on('leave-full-screen',report)
  win.on('close',()=>writeSettings(win))

  const contents=win.webContents
  contents.setVisualZoomLevelLimits(1,1)
  contents.on('before-input-event',(event,input)=>{
    if(input.type!=='keyDown') return
    const key=input.key.toLowerCase()
    if(input.key==='F11' || input.alt&&key==='enter') {
      event.preventDefault()
      if(!input.isAutoRepeat) fullscreen(!win.isFullScreen())
    } else if(input.control&&key==='q') {
      event.preventDefault()
      win.close()
    } else if(dev&&input.control&&input.shift&&key==='i') {
      contents.toggleDevTools()
    } else if(input.control&&['=','+','-','0','r'].includes(key)) {
      // No browser zoom or reload in the middle of a dive.
      event.preventDefault()
    }
  })
  // The game is the only page this window shows.
  contents.on('will-navigate',event=>event.preventDefault())
  contents.setWindowOpenHandler(({url})=>{
    if(url.startsWith('https:')) void shell.openExternal(url)
    return {action:'deny'}
  })
  contents.on('render-process-gone',(_,details)=>{
    if(details.reason!=='clean-exit') contents.reload()
  })

  win.loadURL(dev?dev+'?inspect':'app://subaqua/index.html').catch(error=>{
    if(!win.isDestroyed()) console.error('Could not load SubAqua:',error.message)
  })
  return win
}

app.on('second-instance',()=>{
  const [win]=BrowserWindow.getAllWindows()
  if(!win) return
  if(win.isMinimized()) win.restore()
  win.focus()
})
app.on('window-all-closed',()=>app.quit())

app.whenReady().then(()=>{
  Menu.setApplicationMenu(null)
  if(!dev && !existsSync(join(game,'index.html'))) {
    console.error('SubAqua is not built yet. Run `npm run build` first.')
    app.exit(1)
    return
  }

  protocol.handle('app',async request=>{
    const path=normalize(join(game,decodeURIComponent(new URL(request.url).pathname)))
    if(relative(game,path).startsWith('..'+sep)) return new Response('Not found',{status:404})
    const response=await net.fetch(pathToFileURL(path).href)
    const headers=new Headers(response.headers)
    if(path.endsWith('.html')) headers.set('Content-Security-Policy',policy)
    return new Response(response.body,{status:response.status,headers})
  })

  // Photos go straight to the pictures folder instead of a save dialog.
  const photos=join(app.getPath('pictures'),'SubAqua')
  session.defaultSession.on('will-download',(_,item,contents)=>{
    try { mkdirSync(photos,{recursive:true}) } catch { /* The save fails below and is reported. */ }
    item.setSavePath(join(photos,item.getFilename()))
    item.once('done',(_,state)=>{
      if(!contents.isDestroyed()) contents.send('subaqua:saved',state==='completed'?item.getSavePath():null)
    })
  })

  ipcMain.on('subaqua:state',event=>{
    const win=BrowserWindow.fromWebContents(event.sender)
    event.returnValue={fullscreen:!!win?.isFullScreen(),photos}
  })
  ipcMain.on('subaqua:fullscreen',(event,on)=>{
    const win=BrowserWindow.fromWebContents(event.sender)
    if(win) { win.setFullScreen(!!on); writeSettings(win) }
  })
  ipcMain.on('subaqua:quit',()=>app.quit())

  open()
})
