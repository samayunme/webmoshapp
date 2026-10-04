import { z } from "zod"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"

const jobSelect = {
  id: true,
  tool: true,
  status: true,
  error: true,
  pageCount: true,
  outputKey: true,
  queuedAt: true,
  startedAt: true,
  finishedAt: true,
  expiresAt: true,
} as const

export const pdfToolsRouter = router({
  /** Status of a single job (for polling after create). */
  get: adminProcedure.input(z.object({ id: z.string() })).query(({ input }) =>
    prisma.pdfJob.findUnique({
      where: { id: input.id },
      select: jobSelect,
    }),
  ),

  /** Recent jobs for the landing page. */
  listRecent: adminProcedure.query(() =>
    prisma.pdfJob.findMany({
      orderBy: { queuedAt: "desc" },
      take: 20,
      select: jobSelect,
    }),
  ),
})
