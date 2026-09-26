import { degrees, PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"

export const rotateTool: PdfTool = {
  id: "rotate",
  label: "Rotate",
  minInputs: 1,
  maxInputs: 1,
  optionsSchema: z.object({
    angle: z.union([z.literal(90), z.literal(180), z.literal(270)]).default(90),
    // 1-based page numbers; empty/omitted = all pages.
    pages: z.array(z.number().int().positive()).optional(),
  }),
  async run({ inputs, options }) {
    const { angle, pages } = options as {
      angle: 90 | 180 | 270
      pages?: number[]
    }
    const pdf = await PDFDocument.load(inputs[0].bytes)
    const only = pages && pages.length ? new Set(pages) : null
    pdf.getPages().forEach((page, i) => {
      if (only && !only.has(i + 1)) return
      const current = page.getRotation().angle
      page.setRotation(degrees((current + angle) % 360))
    })
    const out = await pdf.save()
    return {
      bytes: Buffer.from(out),
      fileName: "rotated.pdf",
      contentType: "application/pdf",
      pageCount: pdf.getPageCount(),
    }
  },
}
