"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  PlugIcon,
  PlusIcon,
  CopyIcon,
  CheckIcon,
  Trash2Icon,
  KeyRoundIcon,
  Loader2Icon,
  ChevronDownIcon,
  TriangleAlertIcon,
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
  const { data: info } = trpc.mcp.info.useQuery()
  const { data: tokens, isLoading } = trpc.mcp.listTokens.useQuery()
  const { data: activity, isFetching: activityLoading } =
    trpc.mcp.activity.useQuery(undefined, { refetchInterval: 30_000 })

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [newToken, setNewToken] = useState<string | null>(null)
  const [revokeId, setRevokeId] = useState<string | null>(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [openLog, setOpenLog] = useState<string | null>(null)

  const create = trpc.mcp.createToken.useMutation({
    onSuccess: (res) => {
      setNewToken(res.token)
      setName("")
      utils.mcp.listTokens.invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
  const revoke = trpc.mcp.revokeToken.useMutation({
    onSuccess: () => {
      utils.mcp.listTokens.invalidate()
      setRevokeId(null)
      toast.success("Token revoked")
    },
    onError: (e) => toast.error(e.message),
  })

  const endpoint = info?.endpoint ?? ""
  const configSnippet = `{
  "mcpServers": {
    "webmosh": {
      "url": "${endpoint}",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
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
            Connect any AI client over MCP to control your app — services,
            orders, invoices, clients, finances and more.
          </p>
        </div>
      </div>

      {/* Endpoint */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">MCP endpoint</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Add this URL to your AI client and authenticate with a token below.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-sm text-foreground">
            {endpoint || "…"}
          </code>
          {endpoint && <CopyButton value={endpoint} />}
        </div>
      </div>

      {/* Tokens */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <KeyRoundIcon className="size-4" />
              Access token
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Only one AI can connect at a time — revoke the current token to
              connect a different AI.
            </p>
          </div>
          <Button
            size="sm"
            disabled={(tokens?.length ?? 0) > 0}
            onClick={() => {
              setNewToken(null)
              setName("")
              setCreateOpen(true)
            }}
          >
            <PlusIcon className="size-4" />
            Generate token
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : !tokens?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No tokens yet. Generate one to connect an AI client.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {tokens.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {t.name}
                  </p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {t.prefix}••••••••••••••••••••••••••••••••••••
                  </p>
                </div>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  {t.lastUsedAt
                    ? `Used ${new Date(t.lastUsedAt).toLocaleDateString()}`
                    : "Never used"}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() => setRevokeId(t.id)}
                >
                  <Trash2Icon className="size-3.5" />
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connect instructions */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">
          Connect your AI
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Most MCP clients (Claude Desktop, Cursor, etc.) accept a Streamable
          HTTP server. Point them at the endpoint and send your token as a
          Bearer header. Replace <code className="font-mono">YOUR_TOKEN</code>{" "}
          with a generated token.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
          <code>{configSnippet}</code>
        </pre>
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            A token grants full admin control, including deletions. Keep it
            secret and revoke any token you no longer use.
          </span>
        </div>
      </div>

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
              ({info?.toolCount ?? 0})
            </span>
          </h2>
          <ChevronDownIcon
            className={`size-4 text-muted-foreground transition-transform ${
              toolsOpen ? "rotate-180" : ""
            }`}
          />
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

      {/* Generate token dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(o) => {
          if (!o) {
            setCreateOpen(false)
            setNewToken(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {newToken ? "Token created" : "Generate MCP token"}
            </DialogTitle>
            <DialogDescription>
              {newToken
                ? "Copy it now — you won't be able to see it again."
                : "Name this token so you can recognize it later."}
            </DialogDescription>
          </DialogHeader>

          {newToken ? (
            <div className="space-y-3">
              <code className="block w-full break-all rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-sm text-foreground">
                {newToken}
              </code>
              <CopyButton value={newToken} label="Copy token" />
            </div>
          ) : (
            <div className="space-y-2">
              <Label className="text-xs">Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Claude Desktop"
                autoFocus
              />
            </div>
          )}

          <DialogFooter>
            {newToken ? (
              <Button
                onClick={() => {
                  setCreateOpen(false)
                  setNewToken(null)
                }}
              >
                Done
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => name.trim() && create.mutate({ name })}
                  disabled={!name.trim() || create.isPending}
                >
                  {create.isPending && (
                    <Loader2Icon className="size-4 animate-spin" />
                  )}
                  Generate
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke confirm */}
      <Dialog open={!!revokeId} onOpenChange={(o) => !o && setRevokeId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Revoke token?</DialogTitle>
            <DialogDescription>
              Any AI client using this token will immediately lose access. This
              can't be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => revokeId && revoke.mutate({ id: revokeId })}
              disabled={revoke.isPending}
            >
              {revoke.isPending && (
                <Loader2Icon className="size-4 animate-spin" />
              )}
              Revoke
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
