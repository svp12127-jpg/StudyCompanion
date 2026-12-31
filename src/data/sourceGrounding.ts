import { cleanText } from './reading'
import type { EvidenceCitation, ExtractedDocument, ExtractedUnit, Section, SourceBlock } from '../types'

export function makeSourceBlock(doc: ExtractedDocument, unit: ExtractedUnit): SourceBlock {
  return {
    id: `${doc.id}:${unit.index}`,
    documentId: doc.id,
    unitIndex: unit.index,
    label: `${doc.sourcePath} (${unit.label})`,
    text: cleanText(unit),
    warning: unit.notes,
  }
}

export function withSourceBlocks(blocks: SourceBlock[]) {
  return {
    sourceBlocks: blocks,
    sourceReferences: [...new Set(blocks.map(b => b.label))],
    content: blocks.map(b => `[${b.label}]\n${b.text || '[No readable text — inspect the original]'}`).join('\n\n'),
  }
}

/** Older sections remain usable, but do not pretend their combined text is tied to one page. */
export function sectionBlocks(section: Section): SourceBlock[] {
  if (section.sourceBlocks?.length) return section.sourceBlocks
  if (!section.content.trim() || section.content.startsWith('No selectable text was extracted') ||
      section.content === 'Add or paste lecture notes here.') return []
  return [{
    id: `legacy:${section.id}`, documentId: '', unitIndex: 0,
    label: section.sourceReferences.length
      ? `Combined notes: ${section.sourceReferences.join('; ')}`
      : section.title,
    text: section.content,
    warning: 'Imported section without exact page-level mapping.',
  }]
}

export function refreshSectionSources(section: Section, doc: ExtractedDocument): Section {
  if (!section.sourceBlocks?.some(b => b.documentId === doc.id)) return section
  const blocks = section.sourceBlocks.map(b => {
    if (b.documentId !== doc.id) return b
    const unit = doc.units.find(u => u.index === b.unitIndex)
    return unit ? makeSourceBlock(doc, unit) : b
  })
  if (blocks.every((b, i) => b.text === section.sourceBlocks![i].text &&
      b.warning === section.sourceBlocks![i].warning)) return section
  return { ...section, ...withSourceBlocks(blocks),
    materialsStale: Boolean(section.summary || section.questions.length || section.flashcards?.length),
    questions: section.questions.map(q=>({...q,needsReview:true})) }
}

export type SourceChunk = Pick<SourceBlock, 'id' | 'label' | 'text' | 'warning'>

/** Split without dropping text. Keep source IDs deterministic across calls. */
export function chunksForSection(section: Section): SourceChunk[] {
  return sectionBlocks(section).flatMap(block => {
    const chunks: SourceChunk[] = []
    let start = 0
    while (start < block.text.length) {
      let end = Math.min(start + 2400, block.text.length)
      if (end < block.text.length) {
        const boundary = block.text.lastIndexOf('\n', end)
        if (boundary > start + 1000) end = boundary + 1
      }
      const text = block.text.slice(start, end)
      if (text.trim()) chunks.push({ id: `${block.id}#${start}`, label: block.label, text, warning: block.warning })
      start = end
    }
    return chunks
  })
}

function tokens(s: string) {
  return new Set(s.toLowerCase().match(/[\p{L}\p{N}_]{2,}|[∑∫∂∀∃⇒→≤≥]/gu) ?? [])
}

export function selectContext(section: Section, query: string, related: Section[] = [], budget = 12000): SourceChunk[] {
  const words = tokens(query)
  const own = chunksForSection(section)
  const others = related.filter(s => s.id !== section.id && s.courseId === section.courseId).flatMap(chunksForSection)
  const target = query.match(/\b(page|slide)\s*#?\s*(\d+)\b/i)
  const score = (c: SourceChunk) => {
    const match = target && c.label.toLowerCase().endsWith('('+target[1].toLowerCase()+' '+target[2]+')')
    return (match ? 10000 : 0) + [...tokens(c.text)].filter(w => words.has(w)).length
  }
  const ranked = [...own, ...others]
    .map((c, i) => ({ c, score: score(c) * 3 + (i < own.length ? 1 : 0), i }))
    .filter(item=>item.score>0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
  const selected: SourceChunk[] = []
  let size = 0
  for (const {c} of ranked) {
    if (selected.length >= 24) break
    if (selected.some(x => x.id === c.id)) continue
    if (size + c.text.length > budget) continue
    selected.push(c)
    size += c.text.length
  }
  return selected
}

export function batchChunks(chunks: SourceChunk[], budget = 11000): SourceChunk[][] {
  const batches: SourceChunk[][] = []
  let batch: SourceChunk[] = [], size = 0
  for (const c of chunks) {
    if (batch.length && (size + c.text.length > budget || batch.length >= 24)) {
      batches.push(batch); batch = []; size = 0
    }
    batch.push(c); size += c.text.length
  }
  if (batch.length) batches.push(batch)
  return batches
}

export function formatContext(chunks: SourceChunk[]) {
  // JSON separates untrusted source content from instructions.
  return JSON.stringify(chunks.map(c => ({ sourceId: c.id, label: c.label, text: c.text, warning: c.warning })))
}

/** Require real source IDs and an exact excerpt (allow whitespace differences). */
export function validateEvidence(value: unknown, chunks: SourceChunk[]): EvidenceCitation[] {
  if (!Array.isArray(value) || !value.length) throw new Error('Missing source evidence.')
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim()
  return value.map(item => {
    if (!item || typeof item.sourceId !== 'string' || typeof item.excerpt !== 'string') throw new Error('Malformed evidence.')
    const c = chunks.find(x => x.id === item.sourceId)
    const excerpt = normalize(item.excerpt)
    if (!c || excerpt.length < 8 || !normalize(c.text).includes(excerpt)) throw new Error('Evidence does not match the supplied source.')
    return { sourceId: c.id, label: c.label, excerpt: item.excerpt.trim() }
  })
}

/** Upgrade only unambiguous old sections whose entire text matches their original units.
 * Edited or split legacy sections must not acquire misleading precise citations. */
export function upgradeLegacySectionSources(section: Section, docs: ExtractedDocument[]): Section {
  if (section.sourceBlocks?.length || !section.sourceReferences.length) return section
  const all = docs.filter(d=>d.courseId===section.courseId).flatMap(d=>d.units.map(u=>({block:makeSourceBlock(d,u),unitLabel:u.label})))
  const matched = section.sourceReferences.map(ref=>all.filter(x=>x.block.label===ref))
  if (matched.some(xs=>xs.length!==1)) return section
  const units = matched.map(xs=>xs[0])
  const content = section.content.trim()
  const oldWithLabels = units.map(x=>`[${x.unitLabel}]\n${x.block.text.trim()}`).join('\n\n').trim()
  const oldPlain = units.map(x=>x.block.text.trim()).join('\n\n').trim()
  if (content!==oldWithLabels && content!==oldPlain) return section
  return {...section,sourceBlocks:units.map(x=>x.block)}
}
