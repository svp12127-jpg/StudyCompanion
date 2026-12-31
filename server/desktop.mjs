import {preview} from 'vite'
import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
const web=await preview({preview:{host:'localhost',port:5173,strictPort:true}})
const proxy=spawn(process.execPath,['--env-file-if-exists=server/.env','server/ai-proxy.mjs'],{stdio:'inherit'})
process.once('exit',()=>proxy.kill())
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{proxy.kill();web.httpServer.close();process.exit(0)})
const roots=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)
const browser=['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].flatMap(path=>roots.map(root=>join(root,path))).find(path=>existsSync(path))
web.printUrls()
if(browser)spawn(browser,['--app=http://localhost:5173/'],{stdio:'ignore'}).on('error',()=>console.log('Open http://localhost:5173/ in the browser you normally use.'))
