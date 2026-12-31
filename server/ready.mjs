import http from 'node:http'
import {createReadStream,readdirSync,statSync} from 'node:fs'
import {extname,join,sep} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.mp4':'video/mp4','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.wasm':'application/wasm','.json':'application/json'}
const files=new Map()
for(const path of readdirSync('dist',{recursive:true})){
 const local=join('dist',path)
 if(statSync(local).isFile())files.set('/'+path.split(sep).join('/'),local)
}
const web=http.createServer((req,res)=>{
 const fail=status=>{res.writeHead(status);res.end()}
 if(!['localhost:5173','127.0.0.1:5173','[::1]:5173'].includes(req.headers.host))return fail(403)
 if(!['GET','HEAD'].includes(req.method))return fail(405)
 let path
 try{path=decodeURIComponent(req.url.split('?')[0])}catch{return fail(400)}
 const file=files.get(path==='/'?'/index.html':path)
 if(!file)return fail(404)
 let size
 try{size=statSync(file).size}catch{return fail(404)}
 const headers={'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'}
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
 const start=range?Number(range[1]):0
 const end=range?.[2]?Math.min(Number(range[2]),size-1):size-1
 if(range){
  if(start>end){res.setHeader('Content-Range','bytes */'+size);return fail(416)}
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=end-start+1
 res.writeHead(range?206:200,headers)
 if(req.method==='HEAD'||!size)return res.end()
 const stream=createReadStream(file,{start,end})
 stream.on('error',()=>res.destroy())
 res.on('close',()=>stream.destroy())
 stream.pipe(res)
})
try{
 web.listen(5173,'localhost')
 await once(web,'listening')
}catch(e){
 console.error(e.code==='EADDRINUSE'?'Close the old StudyCompanion terminal and start again.':e.message)
 process.exit(1)
}
const proxy=spawn(process.execPath,['--env-file-if-exists=server/.env','server/ai-proxy.mjs'],{stdio:'inherit'})
process.once('exit',()=>proxy.kill())
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{proxy.kill();web.close();process.exit(0)})
console.log('StudyCompanion is ready at http://localhost:5173/  Keep this window open.')
if(process.platform==='win32')spawn('explorer.exe',['http://localhost:5173/']).on('error',()=>console.log('Open the address above in your usual browser.'))
