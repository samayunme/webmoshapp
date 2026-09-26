import { zipSync } from "fflate"
import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"

/** Parse one range group ("1-3" or "5") into 0-based indices, validated. */
function groupIndices(part: string, total: number): number[] {
  const range = part.trim().match(/^(\d+)\s*-\s*(\d+)$/)
  const single = part.trim().match(/^(\d+)$/)
  const out: number[] = []
  if (range) {
    const a = Number(range[1])
    const b = Number(range[2])
    if (a < 1 || b < 1 || a > b || b > total) {
      throw new Error(`Invalid range "${part}".`)
    }
    for (let i = a; i <= b; i++) out.push(i - 1)
  } else if (single) {
    const n = Number(single[1])
    if (n < 1 || n > total) throw new Error(`Page ${n} is out of range.`)
    out.push(n - 1)
  } else {
    throw new Error(`Invalid range "${part}".`)
  }
  return out
}

export const splitTool: PdfTool = {
  id: "split",
  label: "Split",
  minInputs: 1,
  maxInputs: 1,
  optionsSchema: z.object({
    mode: z.enum(["ranges", "every"]).default("every"),
    // For mode "ranges": comma-separated groups, each → one output file.
    ranges: z.string().optional(),
    // For mode "every": pages per output file.
    every: z.number().int().positive().default(1),
  }),
  async run({ inputs, options }) {
    const { mode, ranges, every } = options as {
      mode: "ranges" | "every"
      ranges?: string
      every: number
    }
    const src = await PDFDocument.load(inputs[0].bytes)
    const total = src.getPageCount()

    const groups: number[][] = []
    if (mode === "ranges") {
      const parts = (ranges ?? "")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
      if (!parts.length) throw new Error("Enter at least one range.")
      for (const part of parts) groups.push(groupIndices(part, total))
    } else {
      for (let i = 0; i < total; i += every) {
        groups.push(
          Array.from({ length: Math.min(every, total - i) }, (_, k) => i + k),
        )
      }
    }

    const files: Record<string, Uint8Array> = {}
    let n = 1
    for (const indices of groups) {
      const doc = await PDFDocument.create()
      const pages = await doc.copyPages(src, indices)
      for (const p of pages) doc.addPage(p)
      files[`part-${n}.pdf`] = await doc.save()
      n++
    }

    const zipped = zipSync(files)
    return {
      bytes: Buffer.from(zipped),
      fileName: "split.zip",
      contentType: "application/zip",
      pageCount: total,
    }
  },
}
