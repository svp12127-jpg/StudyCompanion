import type {ExtractedDocument,UploadedFileRecord} from '../types'
export function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export async function extractSingleFile(
    file: File,
    targetCourseId: string,
  ): Promise<{ record: UploadedFileRecord; docs: ExtractedDocument[] }> {
    const fileId = makeId('file')
    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    const now = Date.now()

    if (ext === 'zip') {
      try {
      const zipRes = await (await import('./zipReader')).extractSupportedFilesFromZip(file)
      const docs: ExtractedDocument[] = zipRes.extractedDocs.map((d) => ({
        id: makeId('doc'),
        courseId: targetCourseId,
        fileId,
        sourcePath: d.path,
        title: d.title,
        format: d.format,
        units: d.units,
        warnings: d.warnings,
        extractedAt: now,
      }))

      const warnings: string[] = []
      if (zipRes.ignoredSystemFiles > 0) {
        warnings.push(`Ignored ${zipRes.ignoredSystemFiles} system file(s).`)
      }
      if (zipRes.unsupportedFiles.length > 0) {
        warnings.push(
          `${zipRes.unsupportedFiles.length} unsupported file(s): ${zipRes.unsupportedFiles
            .slice(0, 5)
            .join(', ')}${zipRes.unsupportedFiles.length > 5 ? '...' : ''}`,
        )
      }
      for (const e of zipRes.errors) {
        warnings.push(`Error in ${e.path}: ${e.error}`)
      }

      const status =
        docs.length === 0
          ? 'error'
          : zipRes.errors.length > 0 || zipRes.unsupportedFiles.length > 0
            ? 'partial'
            : 'ready'

      return {
        record: {
          id: fileId,
          courseId: targetCourseId,
          name: file.name,
          size: file.size,
          mimeType: file.type,
          lastModified: file.lastModified,
          uploadedAt: now,
          isZip: true,
          status,
          error:
            docs.length === 0
              ? 'No supported documents (.pdf, .docx, .pptx, .txt, .md) found in ZIP.'
              : undefined,
          warnings,
          unsupportedEntries: zipRes.unsupportedFiles,
          extractedDocIds: docs.map((d) => d.id),
        },
        docs,
      }
      } catch (err) {
        return {record:{id:fileId,courseId:targetCourseId,name:file.name,size:file.size,mimeType:file.type,lastModified:file.lastModified,uploadedAt:now,isZip:true,status:'error',error:err instanceof Error?err.message:'Could not open archive',warnings:[],extractedDocIds:[]},docs:[]}
      }
    }

    if (ext === 'doc' || ext === 'ppt') {
      return {
        record: {
          id: fileId,
          courseId: targetCourseId,
          name: file.name,
          size: file.size,
          mimeType: file.type,
          lastModified: file.lastModified,
          uploadedAt: now,
          isZip: false,
          status: 'error',
          error: `Legacy binary .${ext} format cannot be parsed directly in browser. Please save/export as .${ext}x or .pdf.`,
          warnings: [],
          extractedDocIds: [],
        },
        docs: [],
      }
    }

    try {
      let doc: ExtractedDocument | null = null
      const warnings: string[] = []

      if (ext === 'pdf') {
        const units = await (await import('./pdfReader')).readPdf(file)
        const emptyCount = units.filter((u) => u.isEmptyOrScanned).length
        if (emptyCount > 0) {
          warnings.push(
            `${emptyCount} page(s) have little/no selectable text. You can run OCR below.`,
          )
        }
        doc = {
          id: makeId('doc'),
          courseId: targetCourseId,
          fileId,
          sourcePath: file.name,
          title: file.name.replace(/\.pdf$/i, ''),
          format: 'pdf',
          units,
          warnings,
          extractedAt: now,
        }
      } else if (ext === 'docx') {
        const res = await (await import('./docExtractors')).extractDocx(file)
        warnings.push(...res.warnings)
        doc = {
          id: makeId('doc'),
          courseId: targetCourseId,
          fileId,
          sourcePath: file.name,
          title: file.name.replace(/\.docx$/i, ''),
          format: 'docx',
          units: res.units,
          warnings,
          extractedAt: now,
        }
      } else if (ext === 'pptx') {
        const res = await (await import('./docExtractors')).extractPptx(file)
        warnings.push(...res.warnings)
        doc = {
          id: makeId('doc'),
          courseId: targetCourseId,
          fileId,
          sourcePath: file.name,
          title: file.name.replace(/\.pptx$/i, ''),
          format: 'pptx',
          units: res.units,
          warnings,
          extractedAt: now,
        }
      } else if (ext === 'txt' || ext === 'md') {
        const res = await (await import('./docExtractors')).extractTextOrMarkdown(file, ext)
        warnings.push(...res.warnings)
        doc = {
          id: makeId('doc'),
          courseId: targetCourseId,
          fileId,
          sourcePath: file.name,
          title: file.name.replace(/\.(txt|md)$/i, ''),
          format: ext,
          units: res.units,
          warnings,
          extractedAt: now,
        }
      } else {
        return {
          record: {
            id: fileId,
            courseId: targetCourseId,
            name: file.name,
            size: file.size,
            mimeType: file.type,
            lastModified: file.lastModified,
            uploadedAt: now,
            isZip: false,
            status: 'error',
            error: `Unsupported file format (.${ext || 'unknown'}).`,
            warnings: [],
            extractedDocIds: [],
          },
          docs: [],
        }
      }

      return {
        record: {
          id: fileId,
          courseId: targetCourseId,
          name: file.name,
          size: file.size,
          mimeType: file.type,
          lastModified: file.lastModified,
          uploadedAt: now,
          isZip: false,
          status: warnings.length > 0 ? 'partial' : 'ready',
          warnings,
          extractedDocIds: doc ? [doc.id] : [],
        },
        docs: doc ? [doc] : [],
      }
    } catch (err) {
      return {
        record: {
          id: fileId,
          courseId: targetCourseId,
          name: file.name,
          size: file.size,
          mimeType: file.type,
          lastModified: file.lastModified,
          uploadedAt: now,
          isZip: false,
          status: 'error',
          error: err instanceof Error ? err.message : 'Extraction failed.',
          warnings: [],
          extractedDocIds: [],
        },
        docs: [],
      }
    }
  }
