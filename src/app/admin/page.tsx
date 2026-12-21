"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { formatInvoiceNumber } from "@/lib/invoice-number"
import { trpc } from "@/lib/trpc/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AdminTaskManager } from "@/components/admin-task-manager"
import { RevenueAreaChart, OrdersBarChart } from "@/components/dashboard-charts"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Building2Icon,
  UsersIcon,
  DollarSignIcon,
  FileTextIcon,
  ReceiptIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  CalendarIcon,
  LifeBuoyIcon,
  CheckIcon,
  XIcon,
  ExternalLinkIcon,
  ShoppingCartIcon,
  TrendingUpIcon,
} from "lucide-react"
import { BrandLoader } from "@/components/brand-loader"

const filingStatusStyles: Record<string, string> = {
  requested:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  submitted: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  approved:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
  open: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  pending:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  processing: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  completed:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  closed: "bg-muted text-muted-foreground ring-border",
}

function FilingStatusPill({ status }: { status: string }) {
  const cls =
    filingStatusStyles[status] ?? "bg-muted text-muted-foreground ring-border"
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${cls}`}
    >
      {status}
    </span>
  )
}

const priorityStyles: Record<"high" | "medium" | "low", string> = {
  high: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
  medium:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  low: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
}

function PriorityPill({ priority }: { priority: "high" | "medium" | "low" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ring-inset ${priorityStyles[priority]}`}
    >
      {priority}
    </span>
  )
}

const bucketLabels: Record<"overdue" | "d30" | "d60" | "d90", string> = {
  overdue: "Overdue",
  d30: "Next 30 days",
  d60: "31–60 days",
  d90: "61–90 days",
}
const bucketStyles: Record<"overdue" | "d30" | "d60" | "d90", string> = {
  overdue: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
  d30: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  d60: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  d90: "bg-muted text-muted-foreground ring-border",
}

type Tone = "violet" | "sky" | "amber" | "emerald" | "rose" | "red" | "muted"

const sectionChip: Record<Tone, string> = {
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  red: "bg-red-500/10 text-red-600 dark:text-red-400",
  muted: "border border-border bg-muted/40 text-muted-foreground",
}

/** Colourful icon-chip section header. */
function SectionTitle({
  icon: Icon,
  tone = "muted",
  children,
}: {
  icon: typeof Building2Icon
  tone?: Tone
  children: React.ReactNode
}) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`flex size-8 items-center justify-center rounded-lg ${sectionChip[tone]}`}
      >
        <Icon className="size-4" />
      </span>
      {children}
    </span>
  )
}

// The tile surface is deliberately neutral (`bg-card`). A neumorphic shape is
// produced by a light/dark shadow pair over the shared page colour, so a
// tinted surface cannot read as raised — the tint cancels the illusion. The
// colour that carries the meaning lives on the solid icon chip instead, which
// keeps each tile identifiable at a glance. See src/app/neu-theme.css.
const tileTones: Record<
  "violet" | "sky" | "amber" | "emerald" | "rose",
  { bg: string; chip: string }
> = {
  violet: { bg: "bg-card", chip: "bg-violet-500" },
  sky: { bg: "bg-card", chip: "bg-sky-500" },
  amber: { bg: "bg-card", chip: "bg-amber-500" },
  emerald: { bg: "bg-card", chip: "bg-emerald-500" },
  rose: { bg: "bg-card", chip: "bg-rose-500" },
}

/** Stat tile: neutral soft surface with a solid colour-coded icon chip. */
function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
  tone,
  title,
}: {
  icon: typeof Building2Icon
  label: string
  value: number | string
  hint: string
  href: string
  tone: keyof typeof tileTones
  title?: string
}) {
  const t = tileTones[tone]
  return (
    <Link
      href={href}
      title={title}
      className={`group flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset ring-black/5 transition-all hover:-translate-y-0.5 hover:shadow-md dark:ring-white/5 ${t.bg}`}
    >
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${t.chip}`}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-muted-foreground">
          {label}
        </span>
        <span className="block text-2xl font-bold leading-tight tracking-tight tabular-nums text-foreground">
          {value}
        </span>
        <span className="block truncate text-xs text-muted-foreground transition-colors group-hover:text-foreground/60">
          {hint}
        </span>
      </span>
    </Link>
  )
}

export default function AdminDashboardPage() {
  const { data: stats, isLoading } = trpc.companies.getStats.useQuery()
  const { data: counts } = trpc.admin.actionCounts.useQuery()
  const { data: chartData } = trpc.companies.getChartData.useQuery()
  const { data: compliance } = trpc.admin.complianceDeadlines.useQuery()
  const { data: activity } = trpc.admin.recentActivity.useQuery()
  const { data: docsToReview, refetch: refetchDocs } =
    trpc.admin.docsToReview.useQuery()
  const { data: invoicesToReview, refetch: refetchInvoices } =
    trpc.admin.invoicesToReview.useQuery()
  const { data: recentOrders } = trpc.admin.recentOrders.useQuery()
  const { data: recentTickets } = trpc.admin.recentTickets.useQuery()

  const [bucket, setBucket] = useState<"overdue" | "d30" | "d60" | "d90">(
    "overdue",
  )

  const [rejectDoc, setRejectDoc] = useState<{
    id: string
    name: string
  } | null>(null)
  const [rejectInvoice, setRejectInvoice] = useState<{
    id: string
    amount: number
  } | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  const reviewDoc = trpc.companies.reviewDocument.useMutation({
    onSuccess: (_r, vars) => {
      refetchDocs()
      setRejectDoc(null)
      setRejectReason("")
      toast.success(
        vars.status === "approved" ? "Document approved" : "Document rejected",
      )
    },
    onError: (e) => toast.error(e.message),
  })

  const approveInvoice = trpc.invoices.approve.useMutation({
    onSuccess: () => {
      refetchInvoices()
      toast.success("Payment approved")
    },
    onError: (e) => toast.error(e.message),
  })
  const rejectInvoiceMut = trpc.invoices.reject.useMutation({
    onSuccess: () => {
      refetchInvoices()
      setRejectInvoice(null)
      setRejectReason("")
      toast.success("Payment rejected")
    },
    onError: (e) => toast.error(e.message),
  })

  if (isLoading || !stats) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  const bucketItems = compliance?.items.filter((i) => i.bucket === bucket) ?? []

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })

  const attentionCount =
    (docsToReview?.length ?? 0) +
    (invoicesToReview?.filter((i) => i.status === "processing").length ?? 0)

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-violet-600 dark:text-violet-400">
            {today}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground">
            Admin Dashboard
          </h1>
          <p className="mt-1.5 text-muted-foreground">
            Overview of formations, revenue, and items needing attention.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/formations">
              <Building2Icon className="size-4" />
              Formations
            </Link>
          </Button>
          <Button asChild>
            <Link href="/admin/invoices">
              <ReceiptIcon className="size-4" />
              Invoices
            </Link>
          </Button>
        </div>
      </div>

      {/* Colourful stat tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          icon={DollarSignIcon}
          tone="violet"
          label="Total revenue"
          value={`$${stats.revenue.toLocaleString()}`}
          hint={
            attentionCount > 0
              ? `${attentionCount} item${attentionCount === 1 ? "" : "s"} need attention`
              : "All caught up"
          }
          href="/admin/invoices"
        />
        <StatTile
          icon={Building2Icon}
          tone="sky"
          label="Formations"
          value={stats.totalFormations}
          hint={`${stats.pendingFormations} pending`}
          href="/admin/formations?status=pending"
          title="All company formations. 'pending' = awaiting setup."
        />
        <StatTile
          icon={UsersIcon}
          tone="amber"
          label="Clients"
          value={stats.totalUsers}
          hint="Registered"
          href="/admin/users"
          title="Total registered client accounts."
        />
        <StatTile
          icon={CheckIcon}
          tone="emerald"
          label="Completed"
          value={stats.completedFormations}
          hint="Finished formations"
          href="/admin/formations?status=completed"
          title="Formations marked completed."
        />
        <StatTile
          icon={AlertTriangleIcon}
          tone="rose"
          label="Stuck"
          value={counts?.stuck ?? 0}
          hint={counts?.stuck ? "Needs a push" : "Nothing stuck"}
          href="/admin/orders?stuck=1"
          title="Orders/formations with no change past their stuck threshold (default 5 days)."
        />
      </div>

      {/* Two-column layout: day-to-day work on the left, status at a glance on the right */}
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base font-semibold">
                <SectionTitle icon={TrendingUpIcon} tone="violet">
                  Revenue trend
                </SectionTitle>
                <span className="text-xs font-medium text-muted-foreground">
                  Last 6 months
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <RevenueAreaChart data={chartData?.revenueTrend ?? []} />
            </CardContent>
          </Card>

          {/* Needs attention: the two queues with actions */}
          <section aria-labelledby="attention-heading" className="space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4 text-amber-500" />
              <h2
                id="attention-heading"
                className="text-base font-semibold text-foreground"
              >
                Needs attention
              </h2>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              {/* Documents to review */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base font-semibold">
                    <SectionTitle icon={FileTextIcon} tone="violet">
                      Documents
                    </SectionTitle>
                    <Badge
                      variant={docsToReview?.length ? "default" : "outline"}
                    >
                      {docsToReview?.length ?? 0}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {!docsToReview?.length ? (
                    <p className="py-6 text-center text-base text-muted-foreground">
                      Nothing awaiting review.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {docsToReview.map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-base font-medium">
                                {d.name}
                              </p>
                              <p className="truncate text-sm text-muted-foreground">
                                <span className="uppercase">
                                  {d.organization?.name ?? "—"}
                                </span>
                                {d.directorNames &&
                                  d.directorNames.length > 0 && (
                                    <> · {d.directorNames.join(", ")}</>
                                  )}
                              </p>
                            </div>
                            {d.value && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 shrink-0 gap-1 px-2"
                                asChild
                              >
                                <a
                                  href={d.value}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <ExternalLinkIcon className="size-3.5" />
                                  View
                                </a>
                              </Button>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 flex-1 gap-1 px-2 text-emerald-500 hover:text-emerald-500"
                              disabled={reviewDoc.isPending}
                              onClick={() =>
                                reviewDoc.mutate({
                                  documentId: d.id,
                                  status: "approved",
                                })
                              }
                            >
                              <CheckIcon className="size-3.5" />
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 flex-1 gap-1 px-2 text-red-500 hover:text-red-500"
                              onClick={() =>
                                setRejectDoc({ id: d.id, name: d.name })
                              }
                            >
                              <XIcon className="size-3.5" />
                              Reject
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Invoices to review */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base font-semibold">
                    <SectionTitle icon={ReceiptIcon} tone="emerald">
                      Invoices
                    </SectionTitle>
                    <Link
                      href="/admin/invoices"
                      className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-sky-500"
                    >
                      View all
                      <ArrowRightIcon className="size-3" />
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {!invoicesToReview?.length ? (
                    <p className="py-6 text-center text-base text-muted-foreground">
                      No invoices yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {invoicesToReview.map((inv) => {
                        const actionable =
                          inv.status === "processing" ||
                          inv.status === "unpaid" ||
                          inv.status === "rejected"
                        return (
                          <div
                            key={inv.id}
                            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-2">
                                  <p className="truncate text-base font-semibold">
                                    ${inv.amount}
                                  </p>
                                  <span className="font-mono text-xs text-muted-foreground">
                                    {formatInvoiceNumber(inv.number)}
                                  </span>
                                </div>
                                <p className="truncate text-sm text-muted-foreground">
                                  <span className="uppercase">
                                    {inv.organization?.name ?? "—"}
                                  </span>
                                  {inv.owner && (
                                    <> · {inv.owner.name ?? inv.owner.email}</>
                                  )}
                                  {inv.transactionId && (
                                    <>
                                      {" "}
                                      ·{" "}
                                      <span className="font-mono">
                                        {inv.transactionId}
                                      </span>
                                    </>
                                  )}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <FilingStatusPill status={inv.status} />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 shrink-0 gap-1 px-2"
                                  asChild
                                >
                                  <Link href="/admin/invoices">
                                    <ExternalLinkIcon className="size-3.5" />
                                    View
                                  </Link>
                                </Button>
                              </div>
                            </div>
                            {actionable && inv.status === "processing" && (
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 flex-1 gap-1 px-2 text-emerald-500 hover:text-emerald-500"
                                  disabled={approveInvoice.isPending}
                                  onClick={() =>
                                    approveInvoice.mutate({ id: inv.id })
                                  }
                                >
                                  <CheckIcon className="size-3.5" />
                                  Accept
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 flex-1 gap-1 px-2 text-red-500 hover:text-red-500"
                                  onClick={() =>
                                    setRejectInvoice({
                                      id: inv.id,
                                      amount: inv.amount,
                                    })
                                  }
                                >
                                  <XIcon className="size-3.5" />
                                  Reject
                                </Button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            {/* Recent orders */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base font-semibold">
                  <SectionTitle icon={ShoppingCartIcon} tone="sky">
                    Orders
                  </SectionTitle>
                  <Link
                    href="/admin/orders"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-sky-500"
                  >
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!recentOrders?.length ? (
                  <p className="py-6 text-center text-base text-muted-foreground">
                    No orders yet.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {recentOrders.map((o) => (
                      <Link
                        key={o.id}
                        href="/admin/orders"
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 transition-colors hover:opacity-80"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-medium">
                            {o.service?.title ?? "Service"}
                          </p>
                          <p className="truncate text-sm text-muted-foreground">
                            <span className="uppercase">
                              {o.organization?.name ?? "—"}
                            </span>{" "}
                            · {new Date(o.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <FilingStatusPill status={o.status} />
                          <ArrowRightIcon className="size-4 text-muted-foreground" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent tickets */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base font-semibold">
                  <SectionTitle icon={LifeBuoyIcon} tone="amber">
                    Tickets
                  </SectionTitle>
                  <Link
                    href="/admin/tickets"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-sky-500"
                  >
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!recentTickets?.length ? (
                  <p className="py-6 text-center text-base text-muted-foreground">
                    No tickets yet.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {recentTickets.map((t) => (
                      <Link
                        key={t.id}
                        href={`/admin/tickets/${t.id}`}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 transition-colors hover:opacity-80"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-medium">
                            {t.subject}
                          </p>
                          <p className="truncate text-sm text-muted-foreground">
                            {t.user?.name ?? t.user?.email ?? "—"}
                            {t.organization && (
                              <>
                                {" "}
                                ·{" "}
                                <span className="uppercase">
                                  {t.organization.name}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <PriorityPill priority={t.priority} />
                          <ArrowRightIcon className="size-4 text-muted-foreground" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <AdminTaskManager />
        </div>

        <div className="space-y-5">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                <SectionTitle icon={ShoppingCartIcon} tone="sky">
                  Orders by status
                </SectionTitle>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {chartData?.ordersByStatus.length ? (
                <OrdersBarChart data={chartData.ordersByStatus} />
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  No orders yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Compliance deadline tracker */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                <SectionTitle icon={AlertTriangleIcon} tone="red">
                  Compliance deadlines
                </SectionTitle>
              </CardTitle>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
                {(["overdue", "d30", "d60", "d90"] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBucket(b)}
                    aria-pressed={bucket === b}
                    className={`flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-inset transition-colors ${
                      bucket === b
                        ? bucketStyles[b]
                        : "bg-transparent text-muted-foreground ring-border hover:bg-muted/40"
                    }`}
                  >
                    {bucketLabels[b]}
                    <span className="ml-1.5 text-xs opacity-70">
                      {compliance?.counts[b] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {bucketItems.length === 0 ? (
                <p className="py-6 text-center text-base text-muted-foreground">
                  Nothing in this bucket.
                </p>
              ) : (
                <div className="max-h-96 divide-y divide-border overflow-y-auto">
                  {bucketItems.map((item, i) => (
                    <Link
                      key={`${item.orgId}-${item.kind}-${i}`}
                      href={`/admin/formations/${item.orgId}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 transition-colors hover:opacity-80"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-medium">
                          {item.orgName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {item.kind === "confirmation"
                            ? "Confirmation statement"
                            : "Annual accounts"}
                          {item.country
                            ? ` · ${item.country.toUpperCase()}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <p
                            className={`text-base font-semibold ${
                              item.days < 0 || item.days <= 30
                                ? "text-red-500"
                                : ""
                            }`}
                          >
                            {new Date(item.due).toLocaleDateString(undefined, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.days < 0
                              ? `${Math.abs(item.days)}d overdue`
                              : `in ${item.days}d`}
                          </p>
                        </div>
                        <ArrowRightIcon className="size-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent activity */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                <SectionTitle icon={CalendarIcon} tone="violet">
                  Recent activity
                </SectionTitle>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!activity?.length ? (
                <p className="py-6 text-center text-base text-muted-foreground">
                  No recent activity.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {activity.slice(0, 5).map((a) => (
                    <Link
                      key={a.id}
                      href={a.href}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-medium">
                          {a.title}
                        </p>
                        <p className="truncate text-sm text-muted-foreground">
                          <span className="capitalize">{a.subtitle}</span>
                          {a.status ? ` · ${a.status}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {new Date(a.when).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "numeric",
                        })}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reject document dialog */}
      <Dialog
        open={!!rejectDoc}
        onOpenChange={(open) => {
          if (!open) {
            setRejectDoc(null)
            setRejectReason("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject document</DialogTitle>
            <DialogDescription>
              Tell the customer why &quot;{rejectDoc?.name}&quot; was rejected.
              They&apos;ll be asked to re-upload.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason for rejection"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRejectDoc(null)
                setRejectReason("")
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || reviewDoc.isPending}
              onClick={() => {
                if (!rejectDoc) return
                reviewDoc.mutate({
                  documentId: rejectDoc.id,
                  status: "rejected",
                  reason: rejectReason.trim(),
                })
              }}
            >
              Reject document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject invoice dialog */}
      <Dialog
        open={!!rejectInvoice}
        onOpenChange={(open) => {
          if (!open) {
            setRejectInvoice(null)
            setRejectReason("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject payment</DialogTitle>
            <DialogDescription>
              Tell the customer why their ${rejectInvoice?.amount} payment
              couldn&apos;t be verified. The invoice will move back to unpaid.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason for rejection"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRejectInvoice(null)
                setRejectReason("")
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || rejectInvoiceMut.isPending}
              onClick={() => {
                if (!rejectInvoice) return
                rejectInvoiceMut.mutate({
                  id: rejectInvoice.id,
                  reason: rejectReason.trim(),
                })
              }}
            >
              Reject payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
