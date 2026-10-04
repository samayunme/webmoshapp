"use client"

import { useCallback, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { applyEdits } from "@/lib/pdf-tools/editor-apply"
import type { EditFont, EditOp } from "@/lib/pdf-tools/editor-types"
import {
  ArrowLeftIcon,
  TypeIcon,
  ImageIcon,
  EraserIcon,
  SquareIcon,
  HighlighterIcon,
  MousePointer2Icon,
  Undo2Icon,
  Redo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
  Trash2Icon,
  UploadCloudIcon,
  DownloadIcon,
  Loader2Icon,
} from "lucide-react"

type Tool = "select" | "text" | "whiteout" | "rect" | "highlight"

interface TextItem {
  x: number
  y: number
  w: number
  h: number
  fontSize: number
  str: string
  font: EditFont
  bold: boolean
  italic: boolean
  color: string
}
interface RenderedPage {
  w: number
  h: number
  img: string
  texts: TextItem[]
}

// Rasterize the page well above its on-screen size so it stays crisp: account
// for the display's device-pixel ratio (Retina = 2) and headroom for zooming in.
// Display is CSS-scaled by `zoom`; this is the physical-pixel oversampling.
const RENDER_SCALE = Math.min(
  4,
  2 * (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1),
)
const uid = () => Math.random().toString(36).slice(2, 10)

// Map a PDF font's PostScript/base name to one of our three standard families.
function classifyFont(name: string): EditFont {
  const n = name.toLowerCase()
  if (/mono|courier|consol|typewriter/.test(n)) return "mono"
  if (
    /times|georgia|serif|roman|garamond|minion|book\s?antiqua|cambria|palatino/.test(
      n,
    )
  )
    return "serif"
  return "sans"
}
const isBoldName = (n: string) => /bold|black|heavy|semibold|demi/i.test(n)
const isItalicName = (n: string) => /italic|oblique/i.test(n)

const toHex = (v: number) => v.toString(16).padStart(2, "0")

// Estimate a text run's ink colour by averaging the darkest pixels inside its
// box on the rendered page (glyph strokes are the darkest pixels over the light
// background). Returns a hex string, or a near-black fallback.
function sampleInkColor(
  data: Uint8ClampedArray,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
): string {
  const x0 = Math.max(0, Math.floor(x * RENDER_SCALE))
  const y0 = Math.max(0, Math.floor(y * RENDER_SCALE))
  const x1 = Math.min(canvasW, Math.ceil((x + w) * RENDER_SCALE))
  const y1 = Math.min(canvasH, Math.ceil((y + h) * RENDER_SCALE))
  const px: { r: number; g: number; b: number; lum: number }[] = []
  for (let py = y0; py < y1; py++) {
    for (let pxi = x0; pxi < x1; pxi++) {
      const i = (py * canvasW + pxi) * 4
      const a = data[i + 3]
      if (a < 16) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      px.push({ r, g, b, lum: 0.299 * r + 0.587 * g + 0.114 * b })
    }
  }
  if (px.length === 0) return "#111827"
  px.sort((a, b) => a.lum - b.lum)
  // Average the darkest ~18% — the glyph ink, ignoring the lighter background.
  const take = Math.max(1, Math.floor(px.length * 0.18))
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < take; i++) {
    r += px[i].r
    g += px[i].g
    b += px[i].b
  }
  r = Math.round(r / take)
  g = Math.round(g / take)
  b = Math.round(b / take)
  // Guard against sampling a blank area (near-white) — fall back to dark ink.
  if (0.299 * r + 0.587 * g + 0.114 * b > 210) return "#111827"
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export default function PdfEditorPage() {
  const [pages, setPages] = useState<RenderedPage[]>([])
  const [originalBytes, setOriginalBytes] = useState<ArrayBuffer | null>(null)
  const [fileName, setFileName] = useState("document.pdf")
  const [zoom, setZoom] = useState(1.2)
  const [tool, setTool] = useState<Tool>("select")
  const [ops, setOps] = useState<EditOp[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)

  const undoStack = useRef<EditOp[][]>([])
  const redoStack = useRef<EditOp[][]>([])
  const imageInputRef = useRef<HTMLInputElement>(null)

  const selected = ops.find((o) => o.id === selectedId) ?? null

  const commit = useCallback(
    (next: EditOp[]) => {
      undoStack.current.push(ops)
      redoStack.current = []
      setOps(next)
    },
    [ops],
  )
  const undo = () => {
    const prev = undoStack.current.pop()
    if (!prev) return
    redoStack.current.push(ops)
    setOps(prev)
    setSelectedId(null)
  }
  const redo = () => {
    const next = redoStack.current.pop()
    if (!next) return
    undoStack.current.push(ops)
    setOps(next)
  }

  const updateOp = (id: string, patch: Partial<EditOp>) => {
    setOps((cur) =>
      cur.map((o) => (o.id === id ? ({ ...o, ...patch } as EditOp) : o)),
    )
  }

  const loadPdf = async (file: File) => {
    setLoading(true)
    try {
      const buf = await file.arrayBuffer()
      setOriginalBytes(buf)
      setFileName(file.name)
      const pdfjs = await import("pdfjs-dist")
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
      // Copy the buffer for pdf.js (it may detach the one it's given).
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(buf.slice(0)),
      }).promise

      const out: RenderedPage[] = []
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n)
        const base = page.getViewport({ scale: 1 })
        const vp = page.getViewport({ scale: RENDER_SCALE })
        const canvas = document.createElement("canvas")
        canvas.width = Math.ceil(vp.width)
        canvas.height = Math.ceil(vp.height)
        const ctx = canvas.getContext("2d")
        if (!ctx) throw new Error("Canvas unavailable")
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise

        // Pixel data of the rendered page, used to sample each run's ink colour.
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data

        const content = await page.getTextContent()
        const texts: TextItem[] = []
        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue
          const tx = pdfjs.Util.transform(base.transform, item.transform)
          const fontSize = Math.hypot(tx[2], tx[3])
          const x = tx[4]
          const y = tx[5] - fontSize
          const w = item.width

          // Read the real font (family + weight + slant) from pdf.js.
          let fontName = ""
          let bold = false
          let italic = false
          try {
            const key = (item as { fontName?: string }).fontName
            if (key && page.commonObjs.has(key)) {
              const f = page.commonObjs.get(key) as {
                name?: string
                bold?: boolean
                italic?: boolean
                black?: boolean
              }
              fontName = f?.name ?? ""
              bold = Boolean(f?.bold || f?.black) || isBoldName(fontName)
              italic = Boolean(f?.italic) || isItalicName(fontName)
            }
          } catch {
            // commonObjs not ready for this run — fall back to the style family.
          }
          if (!fontName) {
            const style = (
              content.styles as Record<string, { fontFamily?: string }>
            )?.[(item as { fontName?: string }).fontName ?? ""]
            fontName = style?.fontFamily ?? ""
          }

          texts.push({
            x,
            y,
            w,
            h: fontSize,
            fontSize,
            str: item.str,
            font: classifyFont(fontName),
            bold,
            italic,
            color: sampleInkColor(
              imgData,
              canvas.width,
              canvas.height,
              x,
              y,
              w,
              fontSize,
            ),
          })
        }
        out.push({
          w: base.width,
          h: base.height,
          img: canvas.toDataURL(),
          texts,
        })
      }
      setPages(out)
      setOps([])
      undoStack.current = []
      redoStack.current = []
    } catch (e) {
      console.error(e)
      toast.error("Could not open this PDF.")
    } finally {
      setLoading(false)
    }
  }

  // Convert a pointer event on a page overlay to PDF points.
  const toPoints = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom }
  }

  const onPagePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    pageIndex: number,
  ) => {
    if (e.target !== e.currentTarget) return // clicked an op, not the page
    const p = toPoints(e, e.currentTarget)

    if (tool === "text") {
      const id = uid()
      commit([
        ...ops,
        {
          id,
          page: pageIndex + 1,
          type: "text",
          x: p.x,
          y: p.y,
          fontSize: 14,
          color: "#111827",
          font: "sans",
          text: "New text",
        },
      ])
      setSelectedId(id)
      setTool("select")
      return
    }

    if (tool === "whiteout" || tool === "rect" || tool === "highlight") {
      const start = p
      const el = e.currentTarget
      const draft = { x: start.x, y: start.y, w: 0, h: 0 }
      const onMove = (ev: PointerEvent) => {
        const r = el.getBoundingClientRect()
        const cx = (ev.clientX - r.left) / zoom
        const cy = (ev.clientY - r.top) / zoom
        draft.x = Math.min(start.x, cx)
        draft.y = Math.min(start.y, cy)
        draft.w = Math.abs(cx - start.x)
        draft.h = Math.abs(cy - start.y)
        setDragBox({ page: pageIndex, ...draft })
      }
      const onUp = () => {
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        setDragBox(null)
        if (draft.w > 4 && draft.h > 4) {
          const id = uid()
          commit([
            ...ops,
            {
              id,
              page: pageIndex + 1,
              type: tool,
              x: draft.x,
              y: draft.y,
              w: draft.w,
              h: draft.h,
              color: tool === "highlight" ? "#fff176" : "#111827",
            },
          ])
          setSelectedId(id)
        }
        setTool("select")
      }
      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      return
    }

    setSelectedId(null)
  }

  const [dragBox, setDragBox] = useState<
    ({ page: number } & { x: number; y: number; w: number; h: number }) | null
  >(null)

  // Drag / resize an existing op.
  const startOpDrag = (
    e: React.PointerEvent,
    op: EditOp,
    mode: "move" | "resize",
  ) => {
    e.stopPropagation()
    e.preventDefault()
    setSelectedId(op.id)
    undoStack.current.push(ops)
    redoStack.current = []
    const startX = e.clientX
    const startY = e.clientY
    const o0 = { ...op } as EditOp & { w?: number; h?: number }
    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom
      const dy = (ev.clientY - startY) / zoom
      if (mode === "move") {
        updateOp(op.id, { x: o0.x + dx, y: o0.y + dy } as Partial<EditOp>)
      } else if ("w" in o0 && o0.w != null && o0.h != null) {
        updateOp(op.id, {
          w: Math.max(8, o0.w + dx),
          h: Math.max(8, o0.h + dy),
        } as Partial<EditOp>)
      }
    }
    const onUp = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }

  // Click an existing text run → white it out and drop an editable copy on top.
  const editExistingText = (pageIndex: number, t: TextItem) => {
    const woId = uid()
    const txId = uid()
    commit([
      ...ops,
      {
        id: woId,
        page: pageIndex + 1,
        type: "whiteout",
        x: t.x - 1,
        y: t.y - 1,
        w: t.w + 2,
        h: t.h + 3,
      },
      {
        id: txId,
        page: pageIndex + 1,
        type: "text",
        x: t.x,
        y: t.y,
        fontSize: Math.round(t.fontSize),
        color: t.color,
        font: t.font,
        bold: t.bold,
        italic: t.italic,
        text: t.str,
      },
    ])
    setSelectedId(txId)
    setTool("select")
  }

  const addImage = async (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result)
      const img = new window.Image()
      img.onload = () => {
        const page = pages[0]
        if (!page) return
        const w = Math.min(page.w * 0.4, img.width)
        const h = (img.height / img.width) * w
        commit([
          ...ops,
          {
            id: uid(),
            page: 1,
            type: "image",
            x: page.w / 2 - w / 2,
            y: page.h / 3,
            w,
            h,
            dataUrl,
          },
        ])
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }

  const download = async () => {
    if (!originalBytes) return
    setApplying(true)
    try {
      const bytes = await applyEdits(originalBytes.slice(0), ops)
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName.replace(/\.pdf$/i, "") + "-edited.pdf"
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Downloaded edited PDF")
    } catch (e) {
      console.error(e)
      toast.error("Failed to apply changes")
    } finally {
      setApplying(false)
    }
  }

  const fontLabel: Record<EditFont, string> = {
    sans: "Sans",
    serif: "Serif",
    mono: "Mono",
  }
  const cssFont: Record<EditFont, string> = {
    sans: "Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    mono: "ui-monospace, monospace",
  }

  // ---------- Upload screen ----------
  if (pages.length === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild className="size-9">
            <Link href="/admin/pdf-tools">
              <ArrowLeftIcon className="size-4" />
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">PDF Editor</h1>
        </div>
        <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card p-16 text-center hover:bg-muted/40">
          {loading ? (
            <Loader2Icon className="size-8 animate-spin text-sky-500" />
          ) : (
            <UploadCloudIcon className="size-8 text-muted-foreground" />
          )}
          <span className="text-sm font-medium">
            {loading ? "Opening…" : "Choose a PDF to edit"}
          </span>
          <span className="text-xs text-muted-foreground">
            Edit text, add text &amp; images, whiteout, highlight — then
            download.
          </span>
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && loadPdf(e.target.files[0])}
          />
        </label>
      </div>
    )
  }

  // ---------- Editor ----------
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
        <Button variant="outline" size="icon" asChild className="size-8">
          <Link href="/admin/pdf-tools">
            <ArrowLeftIcon className="size-4" />
          </Link>
        </Button>
        <ToolButton
          active={tool === "select"}
          onClick={() => setTool("select")}
          icon={MousePointer2Icon}
          label="Select"
        />
        <ToolButton
          active={tool === "text"}
          onClick={() => setTool("text")}
          icon={TypeIcon}
          label="Text"
        />
        <ToolButton
          active={false}
          onClick={() => imageInputRef.current?.click()}
          icon={ImageIcon}
          label="Image"
        />
        <ToolButton
          active={tool === "whiteout"}
          onClick={() => setTool("whiteout")}
          icon={EraserIcon}
          label="Whiteout"
        />
        <ToolButton
          active={tool === "highlight"}
          onClick={() => setTool("highlight")}
          icon={HighlighterIcon}
          label="Highlight"
        />
        <ToolButton
          active={tool === "rect"}
          onClick={() => setTool("rect")}
          icon={SquareIcon}
          label="Box"
        />
        <div className="mx-1 h-6 w-px bg-border" />
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={undo}
          title="Undo"
        >
          <Undo2Icon className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={redo}
          title="Redo"
        >
          <Redo2Icon className="size-4" />
        </Button>
        <div className="mx-1 h-6 w-px bg-border" />
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
        >
          <ZoomOutIcon className="size-4" />
        </Button>
        <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => setZoom((z) => Math.min(3, z + 0.15))}
        >
          <ZoomInIcon className="size-4" />
        </Button>
        <div className="ml-auto">
          <Button size="sm" onClick={download} disabled={applying}>
            {applying ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon className="size-4" />
            )}
            Apply changes
          </Button>
        </div>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && addImage(e.target.files[0])}
        />
      </div>

      {/* Selected text properties */}
      {selected?.type === "text" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border py-2 text-sm">
          <select
            value={selected.font}
            onChange={(e) =>
              updateOp(selected.id, { font: e.target.value as EditFont })
            }
            className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          >
            {(["sans", "serif", "mono"] as EditFont[]).map((f) => (
              <option key={f} value={f}>
                {fontLabel[f]}
              </option>
            ))}
          </select>
          <Input
            type="number"
            min={6}
            value={selected.fontSize}
            onChange={(e) =>
              updateOp(selected.id, { fontSize: Number(e.target.value) || 12 })
            }
            className="h-8 w-20"
          />
          <button
            type="button"
            title="Bold"
            onClick={() => updateOp(selected.id, { bold: !selected.bold })}
            className={`flex size-8 items-center justify-center rounded-md border text-sm font-bold ${
              selected.bold
                ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            B
          </button>
          <button
            type="button"
            title="Italic"
            onClick={() => updateOp(selected.id, { italic: !selected.italic })}
            className={`flex size-8 items-center justify-center rounded-md border text-sm italic ${
              selected.italic
                ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            I
          </button>
          <input
            type="color"
            value={selected.color}
            onChange={(e) => updateOp(selected.id, { color: e.target.value })}
            className="h-8 w-10 rounded-md border border-border bg-background"
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-red-500"
            onClick={() => {
              commit(ops.filter((o) => o.id !== selected.id))
              setSelectedId(null)
            }}
          >
            <Trash2Icon className="size-4" />
          </Button>
        </div>
      )}

      {/* Pages */}
      <div className="flex-1 overflow-auto bg-muted/30 py-6">
        <div className="mx-auto flex w-fit flex-col items-center gap-6">
          {pages.map((page, pageIndex) => (
            <div
              key={pageIndex}
              className="relative bg-white shadow-md ring-1 ring-black/10"
              style={{ width: page.w * zoom, height: page.h * zoom }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.img}
                alt={`Page ${pageIndex + 1}`}
                className="pointer-events-none absolute inset-0 h-full w-full select-none"
                draggable={false}
              />

              {/* Interaction layer */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: canvas-style editor surface */}
              <div
                className="absolute inset-0"
                style={{ cursor: tool === "select" ? "default" : "crosshair" }}
                onPointerDown={(e) => onPagePointerDown(e, pageIndex)}
              >
                {/* Existing-text hit targets (select mode only) */}
                {tool === "select" &&
                  page.texts.map((t, i) => (
                    <button
                      key={i}
                      type="button"
                      title="Click to edit this text"
                      onClick={() => editExistingText(pageIndex, t)}
                      className="absolute rounded-[2px] hover:bg-sky-400/20"
                      style={{
                        left: t.x * zoom,
                        top: t.y * zoom,
                        width: t.w * zoom,
                        height: t.h * zoom,
                      }}
                    />
                  ))}

                {/* Draft box while drawing */}
                {dragBox && dragBox.page === pageIndex && (
                  <div
                    className="absolute border border-sky-500 bg-sky-500/10"
                    style={{
                      left: dragBox.x * zoom,
                      top: dragBox.y * zoom,
                      width: dragBox.w * zoom,
                      height: dragBox.h * zoom,
                    }}
                  />
                )}

                {/* Ops on this page */}
                {ops
                  .filter((o) => o.page === pageIndex + 1)
                  .map((op) => {
                    const isSel = op.id === selectedId
                    if (op.type === "text") {
                      return (
                        <div
                          key={op.id}
                          onPointerDown={(e) => e.stopPropagation()}
                          className={`group absolute ${isSel ? "ring-1 ring-sky-500" : ""}`}
                          style={{ left: op.x * zoom, top: op.y * zoom }}
                        >
                          <span
                            role="button"
                            tabIndex={-1}
                            aria-label="Move text"
                            onPointerDown={(e) => startOpDrag(e, op, "move")}
                            className="absolute -left-4 top-0 hidden size-3 cursor-move rounded-full bg-sky-500 group-hover:block"
                          />
                          {/* biome-ignore lint/a11y/useFocusableInteractive: contenteditable text box */}
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onFocus={() => setSelectedId(op.id)}
                            onBlur={(e) =>
                              updateOp(op.id, {
                                text: e.currentTarget.innerText,
                              })
                            }
                            className="whitespace-pre outline-none"
                            style={{
                              fontSize: op.fontSize * zoom,
                              color: op.color,
                              fontFamily: cssFont[op.font],
                              fontWeight: op.bold ? 700 : 400,
                              fontStyle: op.italic ? "italic" : "normal",
                              lineHeight: 1.2,
                            }}
                          >
                            {op.text}
                          </div>
                        </div>
                      )
                    }
                    // box / image ops
                    const box = op as Extract<EditOp, { w: number; h: number }>
                    return (
                      <div
                        key={op.id}
                        onPointerDown={(e) => startOpDrag(e, op, "move")}
                        className={`absolute cursor-move ${isSel ? "ring-1 ring-sky-500" : ""}`}
                        style={{
                          left: box.x * zoom,
                          top: box.y * zoom,
                          width: box.w * zoom,
                          height: box.h * zoom,
                        }}
                      >
                        {op.type === "image" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={op.dataUrl}
                            alt=""
                            className="pointer-events-none h-full w-full"
                            draggable={false}
                          />
                        ) : (
                          <div
                            className="h-full w-full"
                            style={
                              op.type === "whiteout"
                                ? { background: "#fff" }
                                : op.type === "highlight"
                                  ? { background: "#fff176", opacity: 0.4 }
                                  : {
                                      border: `1px solid ${op.color ?? "#111827"}`,
                                    }
                            }
                          />
                        )}
                        {isSel && (
                          <>
                            <span
                              role="button"
                              tabIndex={-1}
                              aria-label="Resize"
                              onPointerDown={(e) =>
                                startOpDrag(e, op, "resize")
                              }
                              className="absolute -bottom-1.5 -right-1.5 size-3 cursor-se-resize rounded-full bg-sky-500"
                            />
                            <button
                              type="button"
                              aria-label="Delete"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() => {
                                commit(ops.filter((o) => o.id !== op.id))
                                setSelectedId(null)
                              }}
                              className="absolute -right-2 -top-2 flex size-4 items-center justify-center rounded-full bg-red-500 text-white"
                            >
                              <Trash2Icon className="size-2.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ToolButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: typeof TypeIcon
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
        active
          ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
          : "text-muted-foreground hover:bg-muted"
      }`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  )
}
