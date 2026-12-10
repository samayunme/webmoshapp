"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ListChecksIcon,
  Loader2Icon,
  TriangleAlertIcon,
  CheckIcon,
} from "lucide-react"

// Checklist for a service order or a company formation. Ticking steps drives the
// parent's status automatically (handled server-side). Shows who/when per step.
export function ChecklistPanel({
  kind,
  id,
  needsActionReason,
}: {
  kind: "order" | "formation"
  id: string
  needsActionReason?: string | null
}) {
  const utils = trpc.useUtils()
  const refresh = () => utils.invalidate()

  const orderQ = trpc.serviceOrders.checklist.useQuery(
    { orderId: id },
    { enabled: kind === "order" },
  )
  const formationQ = trpc.companies.checklist.useQuery(
    { organizationId: id },
    { enabled: kind === "formation" },
  )
  const items = (kind === "order" ? orderQ.data : formationQ.data) ?? []
  const loading = kind === "order" ? orderQ.isLoading : formationQ.isLoading

  const toggle = trpc.serviceOrders.toggleChecklistItem.useMutation({
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  })
  const setActionOrder = trpc.serviceOrders.setNeedsAction.useMutation({
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  })
  const setActionFormation = trpc.companies.setNeedsAction.useMutation({
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  })
  const setAction = (reason: string | null) =>
    kind === "order"
      ? setActionOrder.mutate({ orderId: id, reason })
      : setActionFormation.mutate({ organizationId: id, reason })

  const [showReason, setShowReason] = useState(false)
  const [reason, setReason] = useState("")
  const done = items.filter((i) => i.done).length

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <ListChecksIcon className="size-4" />
          Checklist
        </h3>
        {items.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {done}/{items.length} done
          </span>
        )}
      </div>

      {needsActionReason ? (
        <div className="mb-3 flex items-start gap-2 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Action needed</p>
            <p className="break-words">{needsActionReason}</p>
          </div>
          <button
            type="button"
            onClick={() => setAction(null)}
            className="shrink-0 font-medium underline-offset-2 hover:underline"
          >
            Clear
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          No checklist for this item.
        </p>
      ) : (
        <ul className="space-y-1">
          {items.map((it) => (
            <li key={it.id}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted/50">
                <input
                  type="checkbox"
                  checked={it.done}
                  disabled={toggle.isPending}
                  onChange={(e) =>
                    toggle.mutate({ itemId: it.id, done: e.target.checked })
                  }
                  className="mt-0.5 size-4 shrink-0 accent-sky-600"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`text-sm ${
                      it.done
                        ? "text-muted-foreground line-through"
                        : "text-foreground"
                    }`}
                  >
                    {it.label}
                  </span>
                  {it.done && it.doneByEmail && (
                    <span className="block text-[11px] text-muted-foreground">
                      {it.doneByEmail}
                      {it.doneAt
                        ? ` · ${new Date(it.doneAt).toLocaleDateString()}`
                        : ""}
                    </span>
                  )}
                </span>
                {it.done && (
                  <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                )}
              </label>
            </li>
          ))}
        </ul>
      )}

      {!needsActionReason && (
        <div className="mt-3 border-t border-border pt-3">
          {showReason ? (
            <div className="flex items-center gap-2">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="What's blocking / why rejected?"
                className="h-8"
                autoFocus
              />
              <Button
                size="sm"
                variant="destructive"
                disabled={!reason.trim()}
                onClick={() => {
                  setAction(reason.trim())
                  setReason("")
                  setShowReason(false)
                }}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowReason(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowReason(true)}
              className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
            >
              Mark action needed…
            </button>
          )}
        </div>
      )}
    </div>
  )
}
