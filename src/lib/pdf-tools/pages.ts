/**
 * Parse a 1-based page-range string like "1-3, 5, 8-10" into a sorted, unique
 * array of page numbers. Throws on invalid input or out-of-range pages.
 */
export function parsePageRanges(spec: string, total: number): number[] {
  const out = new Set<number>()
  const parts = spec
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length === 0) throw new Error("No pages specified.")

  for (const part of parts) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/)
    const single = part.match(/^(\d+)$/)
    if (range) {
      const a = Number(range[1])
      const b = Number(range[2])
      if (a < 1 || b < 1 || a > b) throw new Error(`Invalid range "${part}".`)
      for (let i = a; i <= b; i++) out.add(i)
    } else if (single) {
      out.add(Number(single[1]))
    } else {
      throw new Error(`Invalid page "${part}".`)
    }
  }

  const pages = [...out].sort((a, b) => a - b)
  const max = pages[pages.length - 1]
  if (max > total)
    throw new Error(`Page ${max} is out of range (${total} pages).`)
  return pages
}
