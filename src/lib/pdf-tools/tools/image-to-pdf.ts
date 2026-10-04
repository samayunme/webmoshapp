import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import type { PdfTool } from "../types"

export const imageToPdfTool: PdfTool = {
  id: "image-to-pdf",
  label: "JPG to PDF",
  minInputs: 1,
  maxInputs: 50,
  optionsSchema: z.object({}),
  async run({ inputs }) {
    const pdf = await PDFDocument.create()
    for (const input of inputs) {
      const img =
        input.contentType === "image/png"
          ? await pdf.embedPng(input.bytes)
          : await pdf.embedJpg(input.bytes)
      const page = pdf.addPage([img.width, img.height])
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
    }
    const out = await pdf.save()
    return {
      bytes: Buffer.from(out),
      fileName: "images.pdf",
      contentType: "application/pdf",
      pageCount: pdf.getPageCount(),
    }
  },
}
