import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// PDF.js looks up fonts and CMaps by their original filenames.
// Serve only these package assets in development and copy them at build time.
function pdfAssets(): Plugin {
  const root = fileURLToPath(new URL('./node_modules/pdfjs-dist/', import.meta.url))
  const dirs = ['standard_fonts', 'cmaps', 'wasm', 'iccs']
  const assets = new Map<string, string>()
  for (const dir of dirs) {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.isFile()) assets.set(`pdf-assets/${dir}/${entry.name}`, path.join(root,dir,entry.name))
    }
  }
  return {
    name: 'studycompanion-pdf-assets',
    configureServer(server) {
      server.middlewares.use((req,res,next)=>{
        const requestPath=req.url?.split('?')[0]?.replace(/^\//,'')??''
        const file=assets.get(requestPath)
        if (!file) return next()
        res.setHeader('Content-Type',file.endsWith('.wasm')?'application/wasm':'application/octet-stream')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [fileName,source] of assets) this.emitFile({type:'asset',fileName,source:readFileSync(source)})
    },
  }
}
export default defineConfig({plugins:[react(),pdfAssets()]})
