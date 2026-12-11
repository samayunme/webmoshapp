"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import {
  PlugIcon,
  CopyIcon,
  CheckIcon,
  Loader2Icon,
  ChevronDownIcon,
  ShieldCheckIcon,
  ActivityIcon,
  RefreshCwIcon,
} from "lucide-react"

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        } catch {
          toast.error("Couldn't copy")
        }
      }}
    >
      {copied ? (
        <CheckIcon className="size-3.5" />
      ) : (
        <CopyIcon className="size-3.5" />
      )}
      {label ?? (copied ? "Copied" : "Copy")}
    </Button>
  )
}

export default function McpPage() {
  const utils = trpc.useUtils()
  const { data: info, isLoading: infoLoading } = trpc.mcp.info.useQuery(
    undefined,
    { refetchInterval: 30_000 },
  )
  const { data: activity, isFetching: activityLoading } =
    trpc.mcp.activity.useQuery(undefined, { refetchInterval: 30_000 })

  const [toolsOpen, setToolsOpen] = useState(false)
  const [openLog, setOpenLog] = useState<string | null>(null)

  const endpoint = info?.endpoint ?? ""
  const configSnippet = `{
  "mcpServers": {
    "webmosh": {
      "url": "${endpoint}"
    }
  }
}`

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <PlugIcon className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            AI MCP
          </h1>
          <p className="text-sm text-muted-foreground">
            Connect an AI client over MCP to control your app — services,
            orders, invoices, clients, finances and more.
          </p>
        </div>
      </div>

      {info?.connected ? (
        /* Connected — hide the connection instructions */
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
            <span className="absolute inline-flex size-3 animate-ping rounded-full bg-emerald-500/60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              MCP connected
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {info.clients.length
                ? `${info.clients.map((c) => c.name).join(", ")} `
                : "An AI client "}
              is connected to this app.
              {info.lastActiveAt
                ? ` Last activity ${new Date(info.lastActiveAt).toLocaleString()}.`
                : ""}{" "}
              To disconnect, remove the connector in your AI client or sign out.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Authorization */}
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
            <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Sign in to authorize — no API key
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                When you add the connector, it sends you here to sign in as
                admin and approve access (OAuth). No key to paste. Revoke
                anytime by removing the connector or signing out.
              </p>
            </div>
          </div>

          {/* Endpoint */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              MCP endpoint
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Add this URL to your AI client.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-sm text-foreground">
                {endpoint || "…"}
              </code>
              {endpoint && <CopyButton value={endpoint} />}
            </div>
          </div>

          {/* Connect instructions */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Connect your AI
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Point an MCP client (Claude Desktop, Cursor, etc.) at the
              endpoint. The client opens this site for you to sign in as admin
              and approve — then it's connected.
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
              <code>{configSnippet}</code>
            </pre>
          </div>
        </>
      )}

      {/* Activity log — what connected AIs have done */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <ActivityIcon className="size-4" />
            Activity log
          </h2>
          <button
            type="button"
            onClick={() => utils.mcp.activity.invalidate()}
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RefreshCwIcon
              className={`size-3.5 ${activityLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
        {!activity?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No AI activity yet. Actions taken over MCP will appear here.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {activity.map((e) => {
              const expanded = openLog === e.id
              return (
                <div key={e.id} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenLog(expanded ? null : e.id)}
                    className="flex w-full items-center gap-2 text-left"
                  >
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        e.ok ? "bg-emerald-500" : "bg-rose-500"
                      }`}
                    />
                    <code className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                      {e.tool}
                    </code>
                    {e.destructive && (
                      <span className="shrink-0 rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                        destructive
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {e.ok ? (e.actorEmail ?? "AI") : (e.error ?? "Failed")}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(e.createdAt).toLocaleString()}
                    </span>
                    <ChevronDownIcon
                      className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {expanded && (
                    <pre className="mt-2 overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
                      <code>
                        {JSON.stringify(
                          {
                            args: e.args,
                            ...(e.error ? { error: e.error } : {}),
                          },
                          null,
                          2,
                        )}
                      </code>
                    </pre>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Available tools */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <button
          type="button"
          onClick={() => setToolsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2"
        >
          <h2 className="text-sm font-semibold text-foreground">
            Available tools{" "}
            <span className="text-muted-foreground">
              {infoLoading ? "" : `(${info?.toolCount ?? 0})`}
            </span>
          </h2>
          {infoLoading ? (
            <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
          ) : (
            <ChevronDownIcon
              className={`size-4 text-muted-foreground transition-transform ${
                toolsOpen ? "rotate-180" : ""
              }`}
            />
          )}
        </button>
        {toolsOpen && (
          <div className="mt-3 space-y-1.5">
            {info?.tools.map((t) => (
              <div key={t.name} className="flex items-start gap-2 text-xs">
                <code className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                  {t.name}
                </code>
                {t.destructive && (
                  <span className="shrink-0 rounded bg-rose-500/10 px-1.5 py-0.5 font-medium text-rose-600 dark:text-rose-400">
                    destructive
                  </span>
                )}
                <span className="text-muted-foreground">{t.description}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
