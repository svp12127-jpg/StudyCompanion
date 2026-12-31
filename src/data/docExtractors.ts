import JSZip from 'jszip'
// The browser entry reads ArrayBuffer input (the Node entry expects a file path or Buffer).
import type { DocumentFormat, ExtractedUnit } from '../types'

export type DocumentExtractionResult = {
  format: DocumentFormat
  units: ExtractedUnit[]
  warnings: string[]
}

export async function extractDocx(file: File): Promise<DocumentExtractionResult> {
  const arrayBuffer = await file.arrayBuffer()
  const warnings: string[] = []

  const mammoth:typeof import('mammoth')=(await import('mammoth/mammoth.browser.js')).default
  const htmlResult = await mammoth.convertToHtml({ arrayBuffer })
  for (const msg of htmlResult.messages) {
    if (msg.type === 'warning') {
      warnings.push(msg.message)
    }
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(htmlResult.value, 'text/html')
  for (const node of Array.from(doc.querySelectorAll('sup, sub'))) { node.textContent = (node.tagName === 'SUP' ? '^{' : '_{') + (node.textContent ?? '') + '}' }
  const blocks = Array.from(doc.body.children)

  const units: ExtractedUnit[] = []
  let currentHeading = 'Document Overview'
  let buffer: string[] = []

  function flushUnit() {
    const text = buffer.join('\n\n').trim()
    if (!text) return
    units.push({
      index: units.length + 1,
      label: currentHeading,
      text,
      isEmptyOrScanned: false,
      ocrApplied: false,
    })
    buffer = []
  }

  for (const el of blocks) {
    const tag = el.tagName.toLowerCase()
    const text = (el.textContent ?? '').trim()
    if (!text) continue

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      flushUnit()
      currentHeading = text
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll('li'))
        .map((li) => `• ${(li.textContent ?? '').trim()}`)
        .filter((s) => s.length > 2)
      if (items.length > 0) buffer.push(items.join('\n'))
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td'))
          .map((cell) => (cell.textContent ?? '').trim())
          .join(' | '),
      )
      if (rows.length > 0) buffer.push(rows.join('\n'))
    } else {
      buffer.push(text)
    }
  }

  flushUnit()

  if (units.length === 0) {
    const raw = await mammoth.extractRawText({ arrayBuffer })
    const rawText = raw.value.trim()
    units.push({
      index: 1,
      label: 'Document',
      text: rawText,
      isEmptyOrScanned: rawText.length < 15,
      ocrApplied: false,
      notes:
        rawText.length < 15
          ? 'No readable text found in this DOCX file.'
          : undefined,
    })
  }

  return { format: 'docx', units, warnings }
}

function extractXmlParagraphs(xmlString: string): {
  text: string
  hasDiagrams: boolean
  hasMath: boolean
} {
  const parser = new DOMParser()
  const xml = parser.parseFromString(xmlString, 'application/xml')

  const paragraphs: string[] = []
  const pNodes = Array.from(xml.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main','p'))

  for (const p of pNodes) {
    const runs = Array.from(p.getElementsByTagName('*')).filter(t=>t.localName==='t' && (t.namespaceURI==='http://schemas.openxmlformats.org/drawingml/2006/main'||t.namespaceURI==='http://schemas.openxmlformats.org/officeDocument/2006/math'))
      .map((t) => t.textContent ?? '')
      .join('')
      .trim()
    if (runs) paragraphs.push(runs)
  }

  const hasPictures =
    xml.getElementsByTagName('p:pic').length > 0 ||
    xml.getElementsByTagName('a:blip').length > 0 || xml.getElementsByTagName('p:graphicFrame').length > 0

  return {
    text: paragraphs.join('\n'),
    hasDiagrams: hasPictures,
    hasMath: xml.getElementsByTagNameNS('http://schemas.openxmlformats.org/officeDocument/2006/math','oMath').length>0,
  }
}

function extractSlideNumber(path: string): number {
  const match = path.match(/slide(\d+)\.xml$/i)
  return match ? Number(match[1]) : 0
}

export async function extractPptx(file: File): Promise<DocumentExtractionResult> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const warnings: string[] = []

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => extractSlideNumber(a) - extractSlideNumber(b))

  if (slidePaths.length === 0) {
    warnings.push('No slides found inside this PPTX archive.')
  }

  const units: ExtractedUnit[] = []

  for (const slidePath of slidePaths) {
    const slideNum = extractSlideNumber(slidePath)
    const slideXml = await zip.files[slidePath].async('string')
    const { text, hasDiagrams, hasMath } = extractXmlParagraphs(slideXml)

    let notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`
    const relPath = slidePath.replace('slides/','slides/_rels/')+'.rels'
    if (zip.files[relPath]) {
      const rels = new DOMParser().parseFromString(await zip.files[relPath].async('string'),'application/xml')
      const rel=Array.from(rels.getElementsByTagNameNS('*','Relationship')).find(r=>r.getAttribute('Type')?.endsWith('/notesSlide') && r.getAttribute('TargetMode')!=='External')
      const target=rel?.getAttribute('Target')
      if(target) notesPath=new URL(target,'https://local.invalid/'+slidePath).pathname.slice(1)
    }
    let notesText = ''
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async('string')
      notesText = extractXmlParagraphs(notesXml).text
    }

    const combined = [text, notesText ? `\n[Speaker Notes]\n${notesText}` : '']
      .filter(Boolean)
      .join('\n')
      .trim()

    units.push({
      index: slideNum,
      label: `Slide ${slideNum}`,
      text: combined,
      isEmptyOrScanned: combined.length < 15,
      ocrApplied: false,
      hasDiagrams,
      notes: hasMath || hasDiagrams
        ? [hasDiagrams?'May contain embedded images, charts or diagrams that require original slide inspection.':'',hasMath?'Mathematical text is flattened; verify equation structure in the original slide.':''].filter(Boolean).join(' ')
        : combined.length < 15
          ? 'Slide has very little selectable text.'
          : undefined,
    })
  }

  return { format: 'pptx', units, warnings }
}

export async function extractTextOrMarkdown(
  file: File,
  format: 'txt' | 'md',
): Promise<DocumentExtractionResult> {
  const raw = (await file.text()).replace(/\r\n/g, '\n').trim()
  const warnings: string[] = []

  if (!raw) {
    warnings.push('File is empty.')
    return {
      format,
      warnings,
      units: [
        {
          index: 1,
          label: 'Empty file',
          text: '',
          isEmptyOrScanned: true,
          ocrApplied: false,
        },
      ],
    }
  }

  if (format === 'md') {
    const lines = raw.split('\n')
    const units: ExtractedUnit[] = []
    let heading = file.name.replace(/\.md$/i, '')
    let buf: string[] = []

    const flush = () => {
      const text = buf.join('\n').trim()
      if (!text) return
      units.push({
        index: units.length + 1,
        label: heading,
        text,
        isEmptyOrScanned: false,
        ocrApplied: false,
      })
      buf = []
    }

    for (const line of lines) {
      const m = line.match(/^#{1,3}\s+(.+)$/)
      if (m) {
        flush()
        heading = m[1].trim()
      } else {
        buf.push(line)
      }
    }
    flush()

    if (units.length > 0) {
      return { format, units, warnings }
    }
  }

  return {
    format,
    warnings,
    units: [
      {
        index: 1,
        label: file.name,
        text: raw,
        isEmptyOrScanned: false,
        ocrApplied: false,
      },
    ],
  }
}
