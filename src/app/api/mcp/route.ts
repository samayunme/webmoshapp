import type { NextRequest } from "next/server"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { logAudit } from "@/lib/audit"
import { hashToken } from "@/lib/trpc/routers/mcp"
import {
  TOOLS,
  CONFIRM_TOOLS,
  validateArgs,
  execTool,
  type AgentUser,
} from "@/lib/mcp-tools"

// MCP speaks JSON-RPC 2.0; prisma needs the Node runtime.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const PROTOCOL_VERSION = "2025-06-18"
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
}

// Per-token, per-instance rate limiter.
const hits = new Map<string, number[]>()
function rateLimited(tokenId: string, max = 120, windowMs = 60_000): boolean {
  const now = Date.now()
  const recent = (hits.get(tokenId) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= max) return true
  recent.push(now)
  hits.set(tokenId, recent)
  return false
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  })
}

function rpcError(id: unknown, code: number, message: string) {
  return { jsonrpc: "2.0" as const, id: id ?? null, error: { code, message } }
}

// Resolve the Bearer token to the owning admin, or null.
async function authUser(
  req: NextRequest,
): Promise<{ user: AgentUser; tokenId: string } | null> {
  const header = req.headers.get("authorization") ?? ""
  const match = header.match(/^Bearer\s+(.+)$/i)
  if (!match) return null
  const row = await prisma.mcpToken.findUnique({
    where: { tokenHash: hashToken(match[1].trim()) },
  })
  if (!row) return null
  const user = await prisma.user.findUnique({ where: { id: row.ownerId } })
  if (!user || user.role !== "admin") return null
  prisma.mcpToken
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {})
  return { user: user as unknown as AgentUser, tokenId: row.id }
}

async function handleRpc(
  msg: { id?: unknown; method?: string; params?: Record<string, unknown> },
  user: AgentUser,
): Promise<object | null> {
  const { id, method, params } = msg

  // Notifications (no id) never get a response.
  if (id === undefined || id === null) return null

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion:
            (params?.protocolVersion as string) ?? PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "Webmosh", version: "1.0.0" },
        },
      }

    case "ping":
      return { jsonrpc: "2.0", id, result: {} }

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.input_schema,
            annotations: CONFIRM_TOOLS.has(t.name)
              ? { destructiveHint: true }
              : undefined,
          })),
        },
      }

    case "tools/call": {
      const name = String(params?.name ?? "")
      const rawArgs = (params?.arguments ?? {}) as unknown
      const destructive = CONFIRM_TOOLS.has(name)
      try {
        const args = validateArgs(name, rawArgs)
        const result = await execTool(name, args, user)
        // Record every tool call so the admin can see what the AI did.
        await logAudit({
          actorId: user.id,
          actorEmail: user.email,
          action: `mcp:${name}`,
          targetType: "mcp_tool",
          meta: {
            args,
            destructive,
            ok: true,
          } as unknown as Prisma.InputJsonValue,
        })
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          },
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Tool failed"
        await logAudit({
          actorId: user.id,
          actorEmail: user.email,
          action: `mcp:${name}`,
          targetType: "mcp_tool",
          meta: {
            args: rawArgs,
            destructive,
            ok: false,
            error: message,
          } as unknown as Prisma.InputJsonValue,
        })
        return {
          jsonrpc: "2.0",
          id,
          result: { isError: true, content: [{ type: "text", text: message }] },
        }
      }
    }

    default:
      return rpcError(id, -32601, `Method not found: ${method}`)
  }
}

export async function POST(req: NextRequest) {
  const auth = await authUser(req)
  if (!auth)
    return json(
      rpcError(null, -32001, "Unauthorized: a valid MCP token is required."),
      401,
    )
  if (rateLimited(auth.tokenId))
    return json(rpcError(null, -32002, "Rate limit exceeded."), 429)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json(rpcError(null, -32700, "Parse error"), 400)
  }

  const batch = Array.isArray(body)
  const messages = (batch ? body : [body]) as {
    id?: unknown
    method?: string
    params?: Record<string, unknown>
  }[]

  const responses = (
    await Promise.all(messages.map((m) => handleRpc(m, auth.user)))
  ).filter((r): r is object => r !== null)

  // All-notifications → 202 with no body, per the spec.
  if (responses.length === 0)
    return new Response(null, { status: 202, headers: CORS })
  return json(batch ? responses : responses[0])
}

// MCP clients may probe GET for a server-initiated SSE stream; we're stateless.
export function GET() {
  return json(rpcError(null, -32000, "This MCP endpoint is POST-only."), 405)
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}
