import type { ExtractedUnit } from '../types'

// Reject uncertain OCR without throwing away the original page or a manual edit.
export function unreliable(text:string, confidence?:number) {
  if (!text.trim() || (confidence !== undefined && confidence < 65)) return true
  const words:string[]=text.match(/[a-z]+/gi)??[]
  if(words.length<20) return false
  const fragments=words.filter(w=>w.length<=2).length/words.length
  const noise=words.filter(w=>/([a-z])\1\1/i.test(w)||/[a-z][A-Z][a-z]/.test(w)).length/words.length
  return (fragments>.34 && noise>.045) || noise>.25 || (text.match(/�/g)??[]).length>3
}
export function cleanText(u:ExtractedUnit){
  return u.extractionMethod==='manual'||!unreliable(u.text,u.ocrConfidence)?u.text:''
}
