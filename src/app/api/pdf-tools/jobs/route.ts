import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { PDFDocument } from "pdf-lib"
import { auth } from "@/lib/auth"
import { env } from "@/lib/env"
import { prisma } from "@/lib/prisma"
import { getTool } from "@/lib/pdf-tools/registry"
import { getStorage, storageKey } from "@/lib/pdf-tools/storage"
import { poke } from "@/lib/pdf-tools/runner"
import { contentTypeFor, sniffType } from "@/lib/pdf-tools/validate"

export const runtime = "nodejs"

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user?.role !== "admin") {
    return bad("Unauthorized", 401)
  }

  const form = await request.formData()
  const toolId = String(form.get("tool") ?? "")
  const tool = getTool(toolId)
  if (!tool) return bad("Unknown tool")

  let options: unknown = {}
  const optionsRaw = form.get("options")
  if (typeof optionsRaw === "string" && optionsRaw.trim()) {
    try {
      options = JSON.parse(optionsRaw)
    } catch {
      return bad("Invalid options JSON")
    }
  }
  const parsedOptions = tool.optionsSchema.safeParse(options)
  if (!parsedOptions.success) {
    return bad(parsedOptions.error.issues[0]?.message ?? "Invalid options")
  }

  const files = form.getAll("file").filter((f): f is File => f instanceof File)
  if (files.length < tool.minInputs) {
    return bad(`${tool.label} needs at least ${tool.minInputs} file(s).`)
  }
  if (files.length > tool.maxInputs) {
    return bad(`${tool.label} accepts at most ${tool.maxInputs} file(s).`)
  }

  const maxBytes = env.PDF_TOOLS_MAX_UPLOAD_MB * 1024 * 1024
  const jobId = randomUUID()
  const storage = getStorage()
  const inputKeys: string[] = []
  let firstPdfPages: number | null = null

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (file.size > maxBytes) {
        return bad(`"${file.name}" exceeds ${env.PDF_TOOLS_MAX_UPLOAD_MB} MB.`)
      }
      const bytes = Buffer.from(await file.arrayBuffer())
      const type = sniffType(bytes)
      if (!type) return bad(`"${file.name}" is not a PDF, PNG or JPG.`)

      if (type === "pdf") {
        let pages: number
        try {
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true })
          pages = doc.getPageCount()
        } catch {
          return bad(`"${file.name}" is not a readable PDF.`)
        }
        if (pages > env.PDF_TOOLS_MAX_PAGES) {
          return bad(
            `"${file.name}" has more than ${env.PDF_TOOLS_MAX_PAGES} pages.`,
          )
        }
        firstPdfPages ??= pages
      }

      const ext = type === "pdf" ? "pdf" : type
      const key = storageKey(jobId, `input-${i}.${ext}`)
      await storage.put(key, bytes, contentTypeFor(type))
      inputKeys.push(key)
    }

    await prisma.pdfJob.create({
      data: {
        id: jobId,
        tool: toolId,
        status: "queued",
        inputKeys,
        options: parsedOptions.data as object,
        pageCount: firstPdfPages,
        createdById: session.user.id,
      },
    })

    poke()
    return NextResponse.json({ jobId })
  } catch (err) {
    // Best-effort cleanup of anything already stored.
    await Promise.all(inputKeys.map((k) => storage.delete(k).catch(() => {})))
    console.error("PDF job create failed:", err)
    return bad("Failed to create job", 500)
  }
}
