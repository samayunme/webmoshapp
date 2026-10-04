import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"
import { parsePageRanges } from "../pages"

export const deletePagesTool: PdfTool = {
  id: "delete-pages",
  label: "Delete pages",
  minInputs: 1,
  maxInputs: 1,
  optionsSchema: z.object({ pages: z.string().min(1) }),
  async run({ inputs, options }) {
    const { pages } = options as { pages: string }
    const pdf = await PDFDocument.load(inputs[0].bytes)
    const total = pdf.getPageCount()
    const remove = new Set(parsePageRanges(pages, total))
    if (remove.size >= total) throw new Error("Cannot delete every page.")
    // Remove from the end so indices stay valid.
    for (let i = total; i >= 1; i--) {
      if (remove.has(i)) pdf.removePage(i - 1)
    }
    const out = await pdf.save()
    return {
      bytes: Buffer.from(out),
      fileName: "edited.pdf",
      contentType: "application/pdf",
      pageCount: pdf.getPageCount(),
    }
  },
}
