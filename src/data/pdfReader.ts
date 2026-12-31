import { unreliable } from './reading'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import type { ExtractedUnit } from '../types'
import { reconstructPageLines } from './pdfLayout'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker
export type PdfPage = ExtractedUnit

function assetOptions(base = import.meta.env.BASE_URL + 'pdf-assets/') {
  return {standardFontDataUrl:base+'standard_fonts/',cMapUrl:base+'cmaps/',cMapPacked:true,wasmUrl:base+'wasm/',iccUrl:base+'iccs/'}
}
export async function readPdf(file: File, assetBase?: string): Promise<PdfPage[]> {
  const task=pdfjsLib.getDocument({data:await file.arrayBuffer(),...assetOptions(assetBase)})
  const pages: PdfPage[]=[]
  try {
    const pdf=await task.promise
    for(let index=1;index<=pdf.numPages;index++) {
      try {
        const page=await pdf.getPage(index)
        const content=await page.getTextContent()
        const text=reconstructPageLines(content.items)
        // Raster images are detectable; not all vector diagrams can be identified.
        let hasDiagrams=false
        try {hasDiagrams=(await page.getOperatorList()).fnArray.some(op=>op===pdfjsLib.OPS.paintImageXObject||op===pdfjsLib.OPS.paintInlineImageXObject)} catch { /* text remains usable */ }
        const isEmptyOrScanned=text.replace(/\s+/g,'').length<25 || unreliable(text)
        pages.push({index,label:`Page ${index}`,text,isEmptyOrScanned,ocrApplied:false,extractionMethod:'text',hasDiagrams,
          notes:isEmptyOrScanned?'Little selectable text; review the original or try OCR. Short formulas may be valid.':'Text layout reconstructed heuristically; verify equations, columns, and graphics against the original.'})
        page.cleanup()
      } catch(err) {
        pages.push({index,label:`Page ${index}`,text:'',isEmptyOrScanned:true,ocrApplied:false,notes:`Page extraction failed: ${err instanceof Error?err.message:'unknown error'}`})
      }
    }
    return pages
  } finally {await task.destroy()}
}

export async function ocrPdfPages(file: File,pageNumbers:number[],onProgress?:(done:number,total:number,pageNumber:number)=>void):Promise<Map<number,{text:string;confidence:number}>> {
  const results=new Map<number,{text:string;confidence:number}>()
  if(!pageNumbers.length) return results
  const {createWorker}=await import('tesseract.js')
  const worker=await createWorker('eng')
  const task=pdfjsLib.getDocument({data:await file.arrayBuffer(),...assetOptions()})
  try {
    const pdf=await task.promise
    for(let i=0;i<pageNumbers.length;i++){
      const index=pageNumbers[i]
      onProgress?.(i,pageNumbers.length,index)
      const page=await pdf.getPage(index)
      const viewport=page.getViewport({scale:2})
      const canvas=document.createElement('canvas')
      canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height)
      const ctx=canvas.getContext('2d')
      if(!ctx) continue
      await page.render({canvasContext:ctx,viewport,canvas}).promise
      const {data:{text,confidence}}=await worker.recognize(canvas)
      const quality=Math.round(confidence)
      results.set(index,{text:unreliable(text,quality)?'':text.trim(),confidence:quality})
      page.cleanup();canvas.width=0;canvas.height=0
    }
    onProgress?.(pageNumbers.length,pageNumbers.length,pageNumbers.at(-1)!)
    return results
  } finally {await Promise.allSettled([task.destroy(),worker.terminate()])}
}

export const getDocument=pdfjsLib.getDocument
