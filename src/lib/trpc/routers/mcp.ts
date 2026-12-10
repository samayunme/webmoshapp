import { createHash, randomBytes } from "node:crypto"
import { z } from "zod"
import { TRPCError } from "@trpc/server"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"
import { TOOLS, CONFIRM_TOOLS } from "@/lib/mcp-tools"

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

function endpointUrl(): string {
  const base = (process.env.BETTER_AUTH_URL ?? "https://webmosh.com").replace(
    /\/$/,
    "",
  )
  return `${base}/api/mcp`
}

export const mcpRouter = router({
  // Endpoint + the full tool surface this MCP exposes.
  info: adminProcedure.query(() => ({
    endpoint: endpointUrl(),
    toolCount: TOOLS.length,
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      destructive: CONFIRM_TOOLS.has(t.name),
    })),
  })),

  // What connected AIs have done — every MCP tool call, newest first.
  activity: adminProcedure
    .input(
      z.object({ limit: z.number().min(1).max(200).optional() }).optional(),
    )
    .query(async ({ input }) => {
      const rows = await prisma.auditLog.findMany({
        where: { action: { startsWith: "mcp:" } },
        orderBy: { createdAt: "desc" },
        take: input?.limit ?? 100,
      })
      return rows.map((r) => {
        const meta = (r.meta ?? {}) as {
          args?: unknown
          destructive?: boolean
          ok?: boolean
          error?: string
        }
        return {
          id: r.id,
          tool: r.action.replace(/^mcp:/, ""),
          actorEmail: r.actorEmail,
          destructive: meta.destructive ?? false,
          ok: meta.ok ?? true,
          error: meta.error ?? null,
          args: meta.args ?? null,
          createdAt: r.createdAt,
        }
      })
    }),

  listTokens: adminProcedure.query(async () => {
    const rows = await prisma.mcpToken.findMany({
      orderBy: { createdAt: "desc" },
    })
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      prefix: r.prefix,
      lastUsedAt: r.lastUsedAt,
      createdAt: r.createdAt,
    }))
  }),

  // Generates a token, stores only its hash, and returns the plaintext ONCE.
  createToken: adminProcedure
    .input(z.object({ name: z.string().min(1).max(60) }))
    .mutation(async ({ ctx, input }) => {
      // Only one AI may connect at a time — a single token is allowed.
      const existing = await prisma.mcpToken.count()
      if (existing > 0)
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Only one AI connection is allowed. Revoke the current token to connect a different AI.",
        })
      const token = `mcp_${randomBytes(24).toString("hex")}`
      const prefix = token.slice(0, 12)
      await prisma.mcpToken.create({
        data: {
          name: input.name.trim(),
          tokenHash: hashToken(token),
          prefix,
          ownerId: ctx.user.id,
        },
      })
      return { token }
    }),

  revokeToken: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      const row = await prisma.mcpToken.findUnique({ where: { id: input.id } })
      if (!row) throw new TRPCError({ code: "NOT_FOUND" })
      await prisma.mcpToken.delete({ where: { id: input.id } })
      return { ok: true }
    }),
})
