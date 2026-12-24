import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { uploadToR2 } from "@/lib/r2"
import { fileKeyFromUrl, servedFileUrl } from "@/lib/file-url"

const MAX_FILE_BYTES = 20 * 1024 * 1024 // 20 MB per file
const MAX_FILES = 10

// Extension → the content type we store it with. Anything not listed (HTML,
// SVG, scripts, executables) is refused: those could run code when opened
// in the browser.
const ALLOWED: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  zip: "application/zip",
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: await headers(),
  })

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const formData = await request.formData()
    const entries = [...formData.entries()].filter(
      (e): e is [string, File] => e[1] instanceof File && e[1].size > 0,
    )

    if (entries.length === 0) {
      return NextResponse.json({ error: "No files uploaded" }, { status: 400 })
    }
    if (entries.length > MAX_FILES) {
      return NextResponse.json(
        { error: `Upload at most ${MAX_FILES} files at a time.` },
        { status: 400 },
      )
    }

    for (const [, file] of entries) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
      if (!ALLOWED[ext]) {
        return NextResponse.json(
          { error: `"${file.name}" is not an allowed file type.` },
          { status: 400 },
        )
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" is larger than 20 MB.` },
          { status: 400 },
        )
      }
    }

    const files: { name: string; url: string }[] = []
    for (const [key, file] of entries) {
      // The field name becomes part of the storage path: keep it to safe
      // characters so it can't point somewhere else in the bucket.
      const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "file"
      const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
      const stored = await uploadToR2(file, {
        folder: `companies/${safeKey}`,
        ext,
        contentType: ALLOWED[ext],
        ownerId: session.user.id,
      })
      const objectKey = stored ? fileKeyFromUrl(stored) : null
      // The browser gets the access-checked link, never the bucket address.
      if (objectKey) files.push({ name: key, url: servedFileUrl(objectKey) })
    }

    if (files.length === 0) {
      return NextResponse.json({ error: "Upload failed" }, { status: 500 })
    }

    return NextResponse.json({ files })
  } catch (error) {
    console.error("Upload failed:", error)
    return NextResponse.json({ error: "Upload failed" }, { status: 500 })
  }
}
