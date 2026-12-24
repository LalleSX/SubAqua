import { spawn } from 'node:child_process'
import electron from 'electron'
import { createServer } from 'vite'

// Runs the app against the Vite development server, with hot reloading and
// the ?inspect hooks. Ctrl+Shift+I opens the developer tools.
const server=await createServer({server:{host:'127.0.0.1',port:0}})
await server.listen()
const app=spawn(electron,['.'],{
  stdio:'inherit',
  env:{...process.env,SUBAQUA_DEV_URL:server.resolvedUrls.local[0],ELECTRON_DISABLE_SECURITY_WARNINGS:'1'}
})
app.on('exit',async code=>{
  await server.close()
  process.exit(code??0)
})
