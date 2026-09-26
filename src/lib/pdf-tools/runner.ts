import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { env } from "@/lib/env"
import { prisma } from "@/lib/prisma"
import { runTool } from "./registry"
import { getStorage, storageKey } from "./storage"
import { ensureToolsRegistered } from "./tools"
import { contentTypeFor, sniffType } from "./validate"

const TTL_MS = env.PDF_TOOLS_TTL_MINUTES * 60_000
const TIMEOUT_MS = env.PDF_TOOLS_JOB_TIMEOUT * 1000
const CONCURRENCY = env.PDF_TOOLS_CONCURRENCY

let started = false
let active = 0

/** Start the runner (tool registry + periodic cleanup). Idempotent. */
export function ensureRunner(): void {
  ensureToolsRegistered()
  if (started) return
  started = true
  const timer = setInterval(() => {
    cleanupExpired().catch(() => {})
  }, 10 * 60_000)
  timer.unref?.()
  cleanupExpired().catch(() => {})
}

/** Nudge the runner to drain the queue. Safe to call after creating a job. */
export function poke(): void {
  ensureRunner()
  void pump()
}

async function pump(): Promise<void> {
  if (active >= CONCURRENCY) return
  active++
  try {
    for (;;) {
      const job = await claimNext()
      if (!job) break
      await processJob(job)
    }
  } finally {
    active--
  }
}

async function claimNext() {
  const next = await prisma.pdfJob.findFirst({
    where: { status: "queued" },
    orderBy: { queuedAt: "asc" },
  })
  if (!next) return null
  const claimed = await prisma.pdfJob.updateMany({
    where: { id: next.id, status: "queued" },
    data: { status: "running", startedAt: new Date() },
  })
  if (claimed.count === 0) return claimNext()
  return prisma.pdfJob.findUnique({ where: { id: next.id } })
}

type Job = NonNullable<Awaited<ReturnType<typeof claimNext>>>

async function processJob(job: Job): Promise<void> {
  const storage = getStorage()
  let workDir = ""
  try {
    const inputs = await Promise.all(
      job.inputKeys.map(async (key) => {
        const bytes = await storage.get(key)
        const t = sniffType(bytes)
        if (!t) throw new Error("Unsupported or corrupted input file.")
        return {
          name: path.basename(key),
          contentType: contentTypeFor(t),
          bytes,
        }
      }),
    )

    workDir = await mkdtemp(path.join(tmpdir(), `pdfjob-${job.id}-`))
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      const out = await runTool(job.tool, {
        jobId: job.id,
        inputs,
        workDir,
        signal: controller.signal,
        options: job.options,
      })
      const outputKey = storageKey(job.id, out.fileName)
      await storage.put(outputKey, out.bytes, out.contentType)
      await prisma.pdfJob.update({
        where: { id: job.id },
        data: {
          status: "done",
          outputKey,
          pageCount: out.pageCount ?? job.pageCount ?? null,
          finishedAt: new Date(),
          expiresAt: new Date(Date.now() + TTL_MS),
        },
      })
    } finally {
      clearTimeout(timer)
    }
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Job timed out."
        : err instanceof Error
          ? err.message
          : "Processing failed."
    await prisma.pdfJob
      .update({
        where: { id: job.id },
        data: {
          status: "error",
          error: message.slice(0, 500),
          finishedAt: new Date(),
          expiresAt: new Date(Date.now() + TTL_MS),
        },
      })
      .catch(() => {})
  } finally {
    // Inputs aren't needed once the job has run.
    await Promise.all(
      job.inputKeys.map((k) => storage.delete(k).catch(() => {})),
    )
    if (workDir)
      await rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

/** Delete files for expired jobs and mark them expired. */
async function cleanupExpired(): Promise<void> {
  const expired = await prisma.pdfJob.findMany({
    where: { expiresAt: { lt: new Date() }, status: { not: "expired" } },
    take: 100,
  })
  const storage = getStorage()
  for (const job of expired) {
    if (job.outputKey) await storage.delete(job.outputKey).catch(() => {})
    await Promise.all(
      job.inputKeys.map((k) => storage.delete(k).catch(() => {})),
    )
    await prisma.pdfJob
      .update({
        where: { id: job.id },
        data: { status: "expired", outputKey: null },
      })
      .catch(() => {})
  }
}
