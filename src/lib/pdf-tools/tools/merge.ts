import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"

export const mergeTool: PdfTool = {
  id: "merge",
  label: "Merge",
  minInputs: 2,
  maxInputs: 30,
  optionsSchema: z.object({}),
  async run({ inputs }) {
    const merged = await PDFDocument.create()
    for (const input of inputs) {
      const src = await PDFDocument.load(input.bytes)
      const pages = await merged.copyPages(src, src.getPageIndices())
      for (const p of pages) merged.addPage(p)
    }
    const out = await merged.save()
    return {
      bytes: Buffer.from(out),
      fileName: "merged.pdf",
      contentType: "application/pdf",
      pageCount: merged.getPageCount(),
    }
  },
}
