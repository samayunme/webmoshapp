// Client-side catalog describing how each tool is presented and what options it
// collects. Kept separate from the server registry (which runs the actual work).

export type OptionField =
  | {
      key: string
      type: "select"
      label: string
      options: { value: string; label: string }[]
      default: string
    }
  | {
      key: string
      type: "number"
      label: string
      default: number
      min?: number
    }
  | { key: string; type: "text"; label: string; placeholder?: string }

export interface ClientTool {
  id: string
  label: string
  description: string
  accept: string
  multiple: boolean
  minFiles: number
  maxFiles: number
  fields: OptionField[]
  /** Turn raw form values into the options object the server tool expects. */
  buildOptions: (raw: Record<string, string>) => Record<string, unknown>
}

const PDF = "application/pdf"

export const CLIENT_TOOLS: ClientTool[] = [
  {
    id: "merge",
    label: "Merge",
    description: "Combine several PDFs into one, in upload order.",
    accept: PDF,
    multiple: true,
    minFiles: 2,
    maxFiles: 30,
    fields: [],
    buildOptions: () => ({}),
  },
  {
    id: "split",
    label: "Split",
    description: "Split a PDF into multiple files (a ZIP).",
    accept: PDF,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    fields: [
      {
        key: "mode",
        type: "select",
        label: "Mode",
        default: "every",
        options: [
          { value: "every", label: "Every N pages" },
          { value: "ranges", label: "By ranges" },
        ],
      },
      {
        key: "every",
        type: "number",
        label: "Pages per file",
        default: 1,
        min: 1,
      },
      {
        key: "ranges",
        type: "text",
        label: "Ranges (e.g. 1-3, 5)",
        placeholder: "1-3, 5",
      },
    ],
    buildOptions: (r) => ({
      mode: r.mode ?? "every",
      every: Number(r.every ?? 1),
      ranges: r.ranges ?? "",
    }),
  },
  {
    id: "delete-pages",
    label: "Delete pages",
    description: "Remove pages by number or range.",
    accept: PDF,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    fields: [
      {
        key: "pages",
        type: "text",
        label: "Pages to delete",
        placeholder: "2, 4-6",
      },
    ],
    buildOptions: (r) => ({ pages: r.pages ?? "" }),
  },
  {
    id: "rotate",
    label: "Rotate",
    description: "Rotate all pages by 90°, 180° or 270°.",
    accept: PDF,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    fields: [
      {
        key: "angle",
        type: "select",
        label: "Angle",
        default: "90",
        options: [
          { value: "90", label: "90° clockwise" },
          { value: "180", label: "180°" },
          { value: "270", label: "270°" },
        ],
      },
    ],
    buildOptions: (r) => ({ angle: Number(r.angle ?? 90) }),
  },
  {
    id: "organize",
    label: "Organize",
    description: "Reorder pages (new order, e.g. 3, 1, 2).",
    accept: PDF,
    multiple: false,
    minFiles: 1,
    maxFiles: 1,
    fields: [
      {
        key: "order",
        type: "text",
        label: "New order",
        placeholder: "3, 1, 2",
      },
    ],
    buildOptions: (r) => ({
      order: (r.order ?? "")
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    }),
  },
  {
    id: "image-to-pdf",
    label: "JPG to PDF",
    description: "Turn images (JPG/PNG) into a PDF, one per page.",
    accept: "image/png,image/jpeg",
    multiple: true,
    minFiles: 1,
    maxFiles: 50,
    fields: [],
    buildOptions: () => ({}),
  },
]
