import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import type { EditFont, EditOp } from "./editor-types"

function hexToRgb(hex: string) {
  const m = hex.replace("#", "")
  const n =
    m.length === 3
      ? m
          .split("")
          .map((c) => c + c)
          .join("")
      : m
  const r = Number.parseInt(n.slice(0, 2), 16) / 255
  const g = Number.parseInt(n.slice(2, 4), 16) / 255
  const b = Number.parseInt(n.slice(4, 6), 16) / 255
  return rgb(
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  )
}

/**
 * Apply the editor's op-list onto the original PDF (client-side) and return the
 * new PDF bytes. Coordinates are converted from the overlay's top-left origin to
 * pdf-lib's bottom-left origin, per page (handles mixed page sizes).
 */
export async function applyEdits(
  original: ArrayBuffer | Uint8Array,
  ops: EditOp[],
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original)
  const pages = doc.getPages()

  const fontCache: Partial<
    Record<EditFont, Awaited<ReturnType<typeof doc.embedFont>>>
  > = {}
  const fontFor = async (f: EditFont) => {
    if (!fontCache[f]) {
      const std =
        f === "serif"
          ? StandardFonts.TimesRoman
          : f === "mono"
            ? StandardFonts.Courier
            : StandardFonts.Helvetica
      fontCache[f] = await doc.embedFont(std)
    }
    return fontCache[f]
  }

  for (const op of ops) {
    const page = pages[op.page - 1]
    if (!page) continue
    const ph = page.getSize().height

    if (
      op.type === "whiteout" ||
      op.type === "rect" ||
      op.type === "highlight"
    ) {
      const yBottom = ph - op.y - op.h
      if (op.type === "whiteout") {
        page.drawRectangle({
          x: op.x,
          y: yBottom,
          width: op.w,
          height: op.h,
          color: rgb(1, 1, 1),
        })
      } else if (op.type === "highlight") {
        page.drawRectangle({
          x: op.x,
          y: yBottom,
          width: op.w,
          height: op.h,
          color: hexToRgb(op.color ?? "#fff176"),
          opacity: 0.4,
        })
      } else {
        page.drawRectangle({
          x: op.x,
          y: yBottom,
          width: op.w,
          height: op.h,
          borderColor: hexToRgb(op.color ?? "#111827"),
          borderWidth: 1,
        })
      }
    } else if (op.type === "image") {
      const img = op.dataUrl.startsWith("data:image/png")
        ? await doc.embedPng(op.dataUrl)
        : await doc.embedJpg(op.dataUrl)
      page.drawImage(img, {
        x: op.x,
        y: ph - op.y - op.h,
        width: op.w,
        height: op.h,
      })
    } else if (op.type === "text") {
      const font = await fontFor(op.font)
      const lineHeight = op.fontSize * 1.2
      op.text.split("\n").forEach((line, i) => {
        page.drawText(line, {
          x: op.x,
          y: ph - op.y - op.fontSize - i * lineHeight,
          size: op.fontSize,
          font,
          color: hexToRgb(op.color),
        })
      })
    }
  }

  return doc.save()
}
