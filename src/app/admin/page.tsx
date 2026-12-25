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
import { OrdersBarChart } from "@/components/dashboard-charts"
import { authClient } from "@/lib/auth-client"
import {
  InitialsAvatar,
  KpiCard,
  RoundedBars,
  Segmented,
  StatStrip,
  StatusChip,
  percentChange,
  relativeDay,
  DeltaPill,
} from "@/components/board/board-ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
  PlusIcon,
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
  d30: "30 days",
  d60: "60 days",
  d90: "90 days",
}

type Tone = "violet" | "sky" | "amber" | "emerald" | "rose" | "red" | "muted"

/** Quiet section header: muted icon + title. */
function SectionTitle({
  icon: Icon,
  children,
}: {
  icon: typeof Building2Icon
  tone?: Tone
  children: React.ReactNode
}) {
  return (
    <span className="flex items-center gap-2">
      <Icon className="size-4 text-muted-foreground" />
      {children}
    </span>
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
  const { data: kpis } = trpc.admin.homeKpis.useQuery()
  const { data: session } = authClient.useSession()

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
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            Welcome back, {session?.user?.name?.split(" ")[0] || "Admin"}
          </h1>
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
              <PlusIcon className="size-4" />
              New invoice
            </Link>
          </Button>
        </div>
      </div>

      {/* KPIs: this month vs last month */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Revenue this month"
          icon={DollarSignIcon}
          value={`$${(kpis?.revenue.now ?? 0).toLocaleString()}`}
          delta={
            kpis
              ? percentChange(kpis.revenue.now, kpis.revenue.prev)
              : undefined
          }
          hint={`vs $${(kpis?.revenue.prev ?? 0).toLocaleString()} last month`}
          href="/admin/invoices"
        />
        <KpiCard
          label="New formations"
          icon={Building2Icon}
          value={kpis?.formations.now ?? 0}
          delta={
            kpis
              ? percentChange(kpis.formations.now, kpis.formations.prev)
              : undefined
          }
          hint={`${stats.pendingFormations} pending · ${stats.totalFormations} total`}
          href="/admin/formations"
        />
        <KpiCard
          label="New clients"
          icon={UsersIcon}
          value={kpis?.clients.now ?? 0}
          delta={
            kpis
              ? percentChange(kpis.clients.now, kpis.clients.prev)
              : undefined
          }
          hint={`${stats.totalUsers} registered`}
          href="/admin/users"
        />
        <KpiCard
          label="New orders"
          icon={ShoppingCartIcon}
          value={kpis?.orders.now ?? 0}
          delta={
            kpis ? percentChange(kpis.orders.now, kpis.orders.prev) : undefined
          }
          hint="This month"
          href="/admin/orders"
        />
      </div>

      {/* Earnings + recent clients */}
      <div className="grid items-stretch gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-sm font-medium text-muted-foreground">
                  Earned so far
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">
                    ${stats.revenue.toLocaleString()}
                  </span>
                  {kpis && (
                    <DeltaPill
                      value={percentChange(kpis.revenue.now, kpis.revenue.prev)}
                    />
                  )}
                </div>
              </div>
              <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                Last 6 months
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RoundedBars
              data={chartData?.revenueTrend ?? []}
              xKey="month"
              yKey="revenue"
              label="Revenue"
              money
              height={220}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>
                Recent clients
                <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                  {stats.totalUsers}
                </span>
              </span>
              <Link
                href="/admin/users"
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                View all
                <ArrowRightIcon className="size-3" />
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!kpis?.recentClients.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No clients yet.
              </p>
            ) : (
              <ul className="space-y-1">
                {kpis.recentClients.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/admin/users/${c.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/60"
                    >
                      <InitialsAvatar
                        name={c.name || c.email}
                        image={c.image}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {c.name || c.email}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {relativeDay(c.createdAt)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                        {c.companies}{" "}
                        {c.companies === 1 ? "company" : "companies"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operations at a glance */}
      <StatStrip
        items={[
          {
            label: "Pending formations",
            value: stats.pendingFormations,
            href: "/admin/formations?status=pending",
          },
          {
            label: "Completed formations",
            value: stats.completedFormations,
            href: "/admin/formations?status=completed",
          },
          {
            label: "Need your review",
            value: attentionCount,
            href: "/admin/invoices",
          },
          {
            label: "Stuck orders",
            value: counts?.stuck ?? 0,
            href: "/admin/orders?stuck=1",
            tone: "danger",
          },
        ]}
      />

      {/* Two-column layout: day-to-day work on the left, status at a glance on the right */}
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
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
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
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
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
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
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <SectionTitle icon={ShoppingCartIcon}>
                    Recent orders
                  </SectionTitle>
                  <Link
                    href="/admin/orders"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-0">
                {!recentOrders?.length ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No orders yet.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-6">Company</TableHead>
                        <TableHead>Service</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="hidden sm:table-cell">
                          Date
                        </TableHead>
                        <TableHead className="pr-6 text-right">
                          Amount
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentOrders.map((o) => (
                        <TableRow key={o.id}>
                          <TableCell className="pl-6">
                            <Link
                              href={
                                o.organization
                                  ? `/admin/formations/${o.organization.id}`
                                  : "/admin/orders"
                              }
                              className="flex items-center gap-2.5"
                            >
                              <InitialsAvatar
                                name={o.organization?.name ?? "?"}
                                className="size-7 text-[10px]"
                              />
                              <span className="max-w-[180px] truncate font-medium uppercase">
                                {o.organization?.name ?? "—"}
                              </span>
                            </Link>
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate text-muted-foreground">
                            {o.service?.title ?? "Service"}
                          </TableCell>
                          <TableCell>
                            <StatusChip status={o.status} />
                          </TableCell>
                          <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                            {new Date(o.createdAt).toLocaleDateString(
                              undefined,
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </TableCell>
                          <TableCell className="pr-6 text-right font-medium tabular-nums">
                            {o.amount != null
                              ? `$${o.amount.toLocaleString()}`
                              : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Recent tickets */}
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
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
          <Card>
            <CardHeader>
              <CardTitle>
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
          <Card>
            <CardHeader>
              <CardTitle>
                <SectionTitle icon={AlertTriangleIcon} tone="red">
                  Compliance deadlines
                </SectionTitle>
              </CardTitle>
              <Segmented
                value={bucket}
                onChange={setBucket}
                className="mt-1 w-full justify-between [&>button]:flex-1 [&>button]:min-w-0 [&>button]:justify-center [&>button]:px-1.5"
                options={(["overdue", "d30", "d60", "d90"] as const).map(
                  (b) => ({
                    value: b,
                    label: bucketLabels[b],
                    count: compliance?.counts[b] ?? 0,
                  }),
                )}
              />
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
          <Card>
            <CardHeader>
              <CardTitle>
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
