"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Loader2Icon, PlusIcon, ExternalLinkIcon, MailIcon } from "lucide-react"

type Country = "all" | "uk" | "us"
type Status = "all" | "overdue" | "soon" | "upcoming"

function dueTone(days: number) {
  if (days < 0) return "text-rose-600 dark:text-rose-400"
  if (days <= 14) return "text-amber-600 dark:text-amber-400"
  return "text-muted-foreground"
}

export default function DeadlinesPage() {
  const utils = trpc.useUtils()
  const [country, setCountry] = useState<Country>("all")
  const [status, setStatus] = useState<Status>("all")

  const { data, isLoading } = trpc.admin.deadlines.useQuery({
    country: country === "all" ? undefined : country,
    status: status === "all" ? undefined : status,
  })

  const createOrder = trpc.admin.createDeadlineOrder.useMutation({
    onSuccess: () => {
      toast.success("Filing order created — issue a quote to bill it")
      utils.admin.actionCounts.invalidate()
    },
    onError: (e) => toast.error(e.message),
  })

  const sendReminder = trpc.admin.sendDeadlineReminder.useMutation({
    onSuccess: (r) => toast.success(`Reminder sent to ${r.sentTo}`),
    onError: (e) => toast.error(e.message),
  })

  const Chip = ({
    active,
    onClick,
    children,
  }: {
    active: boolean
    onClick: () => void
    children: React.ReactNode
  }) => (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        active
          ? "bg-foreground text-background"
          : "border border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  )

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Deadlines
          </h1>
          <p className="text-sm text-muted-foreground">
            Compliance filings across every company, soonest first.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Country:</span>
        {(["all", "uk", "us"] as Country[]).map((c) => (
          <Chip key={c} active={country === c} onClick={() => setCountry(c)}>
            {c === "all" ? "All" : c.toUpperCase()}
          </Chip>
        ))}
        <span className="ml-3 text-xs text-muted-foreground">Status:</span>
        {(["all", "overdue", "soon", "upcoming"] as Status[]).map((s) => (
          <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
            {s === "all"
              ? "All"
              : s === "soon"
                ? "Due ≤30d"
                : s[0].toUpperCase() + s.slice(1)}
          </Chip>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-sm">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : !data?.length ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            No deadlines match these filters.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {data.map((d) => (
              <div
                key={`${d.orgId}-${d.kind}-${d.due}`}
                className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/admin/formations/${d.orgId}`}
                    className="flex items-center gap-1 truncate text-sm font-medium text-foreground hover:underline"
                  >
                    <span className="uppercase">{d.orgName}</span>
                    <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.label}
                    {d.country ? ` · ${d.country.toUpperCase()}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm tabular-nums text-foreground">
                    {new Date(d.due).toLocaleDateString()}
                  </p>
                  <p className={`text-xs tabular-nums ${dueTone(d.days)}`}>
                    {d.days < 0
                      ? `${Math.abs(d.days)}d overdue`
                      : `in ${d.days}d`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  title="Email this deadline to the company owner now"
                  disabled={sendReminder.isPending}
                  onClick={() =>
                    sendReminder.mutate({
                      organizationId: d.orgId,
                      kind: d.kind,
                    })
                  }
                >
                  {sendReminder.isPending &&
                  sendReminder.variables?.organizationId === d.orgId &&
                  sendReminder.variables?.kind === d.kind ? (
                    <Loader2Icon className="size-3.5 animate-spin" />
                  ) : (
                    <MailIcon className="size-3.5" />
                  )}
                  Send reminder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={createOrder.isPending}
                  onClick={() =>
                    createOrder.mutate({
                      organizationId: d.orgId,
                      label: `${d.label} (${new Date(d.due).toLocaleDateString()})`,
                    })
                  }
                >
                  <PlusIcon className="size-3.5" />
                  Create order
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
