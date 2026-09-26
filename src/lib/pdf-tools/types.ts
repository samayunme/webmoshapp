import type { ZodType } from "zod"
import type { PdfStorage } from "@/lib/pdf-tools/storage"

export type PdfToolId =
  | "merge"
  | "split"
  | "delete-pages"
  | "rotate"
  | "organize"
  | "compress"
  | "pdf-to-image"
  | "image-to-pdf"
  | "protect"
  | "unlock"

export interface ToolInputFile {
  key: string
  name: string
  contentType: string
}

export interface ToolContext {
  jobId: string
  inputs: ToolInputFile[]
  options: unknown
  /** Per-job scratch directory (already created, auto-removed after the run). */
  workDir: string
  /** Aborts when the per-job timeout fires. */
  signal: AbortSignal
  storage: PdfStorage
}

export interface ToolOutput {
  outputKey: string
  fileName: string
  contentType: string
  pageCount?: number
}

/**
 * A single PDF tool. Adding a tool = create one file that exports a PdfTool and
 * register it in `tools/index.ts` — no other wiring needed.
 */
export interface PdfTool {
  id: PdfToolId
  label: string
  /** Options validation; the parsed value is passed to `run` via ctx.options. */
  optionsSchema: ZodType
  minInputs: number
  maxInputs: number
  run(ctx: ToolContext): Promise<ToolOutput>
}
