import JSZip from 'jszip'
import type { DocumentFormat, ExtractedUnit } from '../types'
import { extractDocx, extractPptx, extractTextOrMarkdown } from './docExtractors'

export type ZipFileInfo = {
  name: string
  path: string
  size: number
  extension: string
  supported: boolean
}

export type ZipExtractedDocument = {
  path: string
  title: string
  format: DocumentFormat
  units: ExtractedUnit[]
  warnings: string[]
}

export type ZipExtractionSummary = {
  inspectedFiles: ZipFileInfo[]
  extractedDocs: ZipExtractedDocument[]
  unsupportedFiles: string[]
  ignoredSystemFiles: number
  errors: { path: string; error: string }[]
}

const SUPPORTED_EXTENSIONS = new Set(['pdf', 'docx', 'pptx', 'txt', 'md'])

function isSystemJunk(path: string): boolean {
  const lower = path.toLowerCase()
  const baseName = path.split('/').pop() ?? path
  return (
    lower.includes('__macosx/') ||
    baseName === '.ds_store' ||
    baseName === 'thumbs.db' ||
    baseName === 'desktop.ini' ||
    baseName.startsWith('._')
  )
}

export async function inspectZip(file: File): Promise<ZipFileInfo[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const files: ZipFileInfo[] = []

  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || isSystemJunk(path)) continue

    const extension = path.split('.').pop()?.toLowerCase() ?? ''
    const content = await entry.async('uint8array')

    files.push({
      name: path.split('/').pop() ?? path,
      path,
      size: content.byteLength,
      extension,
      supported: SUPPORTED_EXTENSIONS.has(extension),
    })
  }

  return files.sort((a, b) => a.path.localeCompare(b.path))
}

export async function extractSupportedFilesFromZip(
  file: File,
): Promise<ZipExtractionSummary> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const inspectedFiles: ZipFileInfo[] = []
  const extractedDocs: ZipExtractedDocument[] = []
  const unsupportedFiles: string[] = []
  const errors: { path: string; error: string }[] = []
  let ignoredSystemFiles = 0

  const entries = Object.entries(zip.files).sort(([a], [b]) => a.localeCompare(b))

  for (const [path, entry] of entries) {
    if (entry.dir) continue

    if (isSystemJunk(path)) {
      ignoredSystemFiles++
      continue
    }

    const name = path.split('/').pop() ?? path
    const extension = name.split('.').pop()?.toLowerCase() ?? ''
    const content = await entry.async('uint8array')
    const safeBytes = new Uint8Array(content)
    const supported = SUPPORTED_EXTENSIONS.has(extension)

    inspectedFiles.push({
      name,
      path,
      size: safeBytes.byteLength,
      extension,
      supported,
    })

    if (!supported) {
      unsupportedFiles.push(path)
      continue
    }

    try {
      const virtualFile = new File([safeBytes], name)

      if (extension === 'pdf') {
        const units = await (await import('./pdfReader')).readPdf(virtualFile)
        const emptyPages = units.filter((u) => u.isEmptyOrScanned).length
        const warnings =
          emptyPages > 0
            ? [`${emptyPages} page(s) have little or no selectable text (may need OCR).`]
            : []
        extractedDocs.push({
          path,
          title: name.replace(/\.pdf$/i, ''),
          format: 'pdf',
          units,
          warnings,
        })
      } else if (extension === 'docx') {
        const res = await extractDocx(virtualFile)
        extractedDocs.push({
          path,
          title: name.replace(/\.docx$/i, ''),
          format: 'docx',
          units: res.units,
          warnings: res.warnings,
        })
      } else if (extension === 'pptx') {
        const res = await extractPptx(virtualFile)
        extractedDocs.push({
          path,
          title: name.replace(/\.pptx$/i, ''),
          format: 'pptx',
          units: res.units,
          warnings: res.warnings,
        })
      } else if (extension === 'txt' || extension === 'md') {
        const res = await extractTextOrMarkdown(virtualFile, extension)
        extractedDocs.push({
          path,
          title: name.replace(/\.(txt|md)$/i, ''),
          format: extension,
          units: res.units,
          warnings: res.warnings,
        })
      }
    } catch (err) {
      errors.push({
        path,
        error: err instanceof Error ? err.message : 'Extraction failed',
      })
    }
  }

  return {
    inspectedFiles,
    extractedDocs,
    unsupportedFiles,
    ignoredSystemFiles,
    errors,
  }
}

/** Recover an individual original ZIP entry for OCR. */
export async function readZipEntry(file: File, sourcePath: string): Promise<File> {
  const archive = await JSZip.loadAsync(await file.arrayBuffer())
  const entry = archive.file(sourcePath)
  if (!entry) throw new Error('Original archive entry not found.')
  return new File([new Uint8Array(await entry.async('uint8array'))],sourcePath.split('/').at(-1) ?? sourcePath,{type:sourcePath.toLowerCase().endsWith('.pdf')?'application/pdf':'application/octet-stream'})
}
