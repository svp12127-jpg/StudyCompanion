export type PdfTextItem = { str: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean }

/** PDF text runs are positional, not semantic math. Keep adjacent glyphs together,
 * retain line boundaries and mark likely scripts instead of flattening them. */
export function reconstructPageLines(items: unknown[]): string {
  const lines: string[] = []
  let line = '', baseline: number | undefined, prevEnd: number | undefined, baseHeight = 0
  const flush = () => {
    if (line.trim()) lines.push(line.trimEnd())
    line = ''; baseline = undefined; prevEnd = undefined; baseHeight = 0
  }
  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || !('str' in raw) || typeof raw.str !== 'string') continue
    const item = raw as PdfTextItem
    const t = item.transform
    const x = t?.[4], y = t?.[5]
    const h = Math.abs(item.height || t?.[3] || 10)
    const delta = baseline !== undefined && y !== undefined ? y - baseline : 0
    const script = Boolean(line.trim()) && h < baseHeight * .82 && Math.abs(delta) > baseHeight * .17 &&
      Math.abs(delta) < baseHeight * .8 && x !== undefined && prevEnd !== undefined && Math.abs(x - prevEnd) < baseHeight
    if (!script && baseline !== undefined && Math.abs(delta) > Math.max(2, baseHeight * .34)) flush()
    if (baseline === undefined) { baseline = y; baseHeight = h }
    if (script && item.str.trim()) line += `${delta > 0 ? '^' : '_'}{${item.str.trim()}}`
    else {
      const gap = x !== undefined && prevEnd !== undefined ? x - prevEnd : undefined
      if (line && item.str && !/\s$/.test(line) && !/^\s/.test(item.str) &&
          (gap === undefined || gap > Math.max(1, baseHeight * .18))) line += ' '
      line += item.str
    }
    if (x !== undefined && typeof item.width === 'number') prevEnd = x + item.width
    else prevEnd = undefined
    if (item.hasEOL) flush()
  }
  flush()
  return lines.join('\n').trim()
}
