/** Detect file type by magic bytes (never trust the extension). */
export type SniffedType = "pdf" | "png" | "jpg"

export function sniffType(buf: Buffer): SniffedType | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") {
    return "pdf"
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png"
  }
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return "jpg"
  }
  return null
}

export function contentTypeFor(t: SniffedType): string {
  return t === "pdf"
    ? "application/pdf"
    : t === "png"
      ? "image/png"
      : "image/jpeg"
}
