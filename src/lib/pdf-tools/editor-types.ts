// Editor operations. All geometry is in PDF points with a TOP-LEFT origin
// (y grows downward) to match the on-screen overlay; the apply step converts to
// pdf-lib's bottom-left origin. `page` is 1-based.

export type EditFont = "sans" | "serif" | "mono"

export interface TextOp {
  id: string
  page: number
  type: "text"
  x: number
  y: number
  fontSize: number
  color: string
  font: EditFont
  bold?: boolean
  italic?: boolean
  text: string
}

export interface BoxOp {
  id: string
  page: number
  type: "whiteout" | "rect" | "highlight"
  x: number
  y: number
  w: number
  h: number
  color?: string
}

export interface ImageOp {
  id: string
  page: number
  type: "image"
  x: number
  y: number
  w: number
  h: number
  dataUrl: string
}

export type EditOp = TextOp | BoxOp | ImageOp
