import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"

export const organizeTool: PdfTool = {
  id: "organize",
  label: "Organize",
  minInputs: 1,
  maxInputs: 1,
  // New page order, 1-based (e.g. [3,1,2]). Every page must appear once.
  optionsSchema: z.object({
    order: z.array(z.number().int().positive()).min(1),
  }),
  async run({ inputs, options }) {
    const { order } = options as { order: number[] }
    const src = await PDFDocument.load(inputs[0].bytes)
    const total = src.getPageCount()
    const unique = new Set(order)
    if (order.length !== total || unique.size !== total) {
      throw new Error("Order must list every page exactly once.")
    }
    const out = await PDFDocument.create()
    const copied = await out.copyPages(
      src,
      order.map((n) => n - 1),
    )
    for (const p of copied) out.addPage(p)
    const bytes = await out.save()
    return {
      bytes: Buffer.from(bytes),
      fileName: "organized.pdf",
      contentType: "application/pdf",
      pageCount: out.getPageCount(),
    }
  },
}
