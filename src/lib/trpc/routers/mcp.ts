import { z } from "zod"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"
import { ACTIVE_TOOLS, isWriteTool } from "@/lib/mcp-tools"

function endpointUrl(): string {
  const base = (process.env.BETTER_AUTH_URL ?? "https://webmosh.com").replace(
    /\/$/,
    "",
  )
  return `${base}/api/mcp`
}

export const mcpRouter = router({
  // Endpoint + the full tool surface this MCP exposes, plus whether an AI client
  // is currently connected (a non-expired OAuth access token exists).
  info: adminProcedure.query(async () => {
    const tokens = await prisma.oauthAccessToken.findMany({
      where: { accessTokenExpiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    })
    const appIds = [...new Set(tokens.map((t) => t.clientId))]
    const apps = appIds.length
      ? await prisma.oauthApplication.findMany({
          where: { clientId: { in: appIds } },
          select: { clientId: true, name: true },
        })
      : []
    const nameById = new Map(apps.map((a) => [a.clientId, a.name]))
    const lastActivity = await prisma.auditLog.findFirst({
      where: { action: { startsWith: "mcp:" } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    })
    return {
      endpoint: endpointUrl(),
      toolCount: ACTIVE_TOOLS.length,
      connected: tokens.length > 0,
      clients: [...nameById.values()].map((name) => ({ name })),
      lastActiveAt: lastActivity?.createdAt ?? null,
      tools: ACTIVE_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        destructive: isWriteTool(t.name),
      })),
    }
  }),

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
})
