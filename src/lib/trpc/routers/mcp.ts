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
  // Endpoint + the full tool surface this MCP exposes.
  info: adminProcedure.query(() => ({
    endpoint: endpointUrl(),
    toolCount: ACTIVE_TOOLS.length,
    tools: ACTIVE_TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      destructive: isWriteTool(t.name),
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
})
