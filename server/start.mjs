import {spawn} from 'node:child_process'
import {createServer} from 'vite'
const web=await createServer({server:{host:'localhost',port:5173,strictPort:true}})
await web.listen()
web.printUrls()
const child=spawn(process.execPath,['--env-file-if-exists=server/.env','server/ai-proxy.mjs'],{stdio:'inherit'})
process.once('exit',()=>child.kill())
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{child.kill();await web.close();process.exit(0)})
