import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getStorage } from "@/lib/pdf-tools/storage"

export const runtime = "nodejs"

function contentTypeForKey(key: string): string {
  if (key.endsWith(".pdf")) return "application/pdf"
  if (key.endsWith(".png")) return "image/png"
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg"
  if (key.endsWith(".zip")) return "application/zip"
  return "application/octet-stream"
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const job = await prisma.pdfJob.findUnique({ where: { id: jobId } })
  if (!job || job.status !== "done" || !job.outputKey) {
    return NextResponse.json({ error: "Not available" }, { status: 404 })
  }

  const storage = getStorage()

  // R2: hand back a short-lived presigned URL. Local: stream through this gate.
  const signed = await storage.signedUrl(job.outputKey, 300)
  if (signed) return NextResponse.redirect(signed)

  const bytes = await storage.get(job.outputKey)
  const fileName = job.outputKey.split("/").pop() ?? "result"
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": contentTypeForKey(job.outputKey),
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  })
}
