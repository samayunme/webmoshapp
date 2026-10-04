import type { ZodType } from "zod"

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

/** An input file, already fetched from storage and re-validated by magic bytes. */
export interface ToolInputFile {
  name: string
  contentType: string
  bytes: Buffer
}

export interface ToolContext {
  jobId: string
  inputs: ToolInputFile[]
  options: unknown
  /** Per-job scratch directory (created + auto-removed by the runner). */
  workDir: string
  /** Aborts when the per-job timeout fires. */
  signal: AbortSignal
}

export interface ToolOutput {
  bytes: Buffer
  fileName: string
  contentType: string
  pageCount?: number
}

/**
 * A single PDF tool: pure bytes-in → bytes-out. The runner handles storage,
 * timeouts and status. Adding a tool = create one file that exports a PdfTool
 * and register it in `tools/index.ts`.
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
