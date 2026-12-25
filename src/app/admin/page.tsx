"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { formatInvoiceNumber } from "@/lib/invoice-number"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AdminTaskManager } from "@/components/admin-task-manager"
import { authClient } from "@/lib/auth-client"
import {
  InitialsAvatar,
  KpiCard,
  RoundedBars,
  Segmented,
  StatusChip,
  percentChange,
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
  DollarSignIcon,
  FileTextIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  XIcon,
  ExternalLinkIcon,
  ShoppingCartIcon,
  PlusIcon,
} from "lucide-react"
import { BrandLoader } from "@/components/brand-loader"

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
  const { data: docsToReview, refetch: refetchDocs } =
    trpc.admin.docsToReview.useQuery()
  const { data: invoicesToReview, refetch: refetchInvoices } =
    trpc.admin.invoicesToReview.useQuery()
  const { data: recentOrders } = trpc.admin.recentOrders.useQuery()
  const { data: kpis } = trpc.admin.homeKpis.useQuery()
  const { data: session } = authClient.useSession()

  const [bucket, setBucket] = useState<"overdue" | "d30" | "d60" | "d90">(
    "overdue",
  )

  const [reviewTab, setReviewTab] = useState<"docs" | "payments">("docs")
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
  const paymentsToReview =
    invoicesToReview?.filter((i) => i.status === "processing") ?? []
  const reviewCount = (docsToReview?.length ?? 0) + paymentsToReview.length

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })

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

      {/* Four numbers that matter */}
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
          hint={`$${stats.revenue.toLocaleString()} all time`}
          href="/admin/invoices"
        />
        <KpiCard
          label="New orders"
          icon={ShoppingCartIcon}
          value={kpis?.orders.now ?? 0}
          delta={
            kpis ? percentChange(kpis.orders.now, kpis.orders.prev) : undefined
          }
          hint={
            counts?.stuck
              ? `${counts.stuck} stuck — needs a push`
              : `${stats.pendingFormations} formations pending`
          }
          href={counts?.stuck ? "/admin/orders?stuck=1" : "/admin/orders"}
        />
        <KpiCard
          label="Needs your review"
          icon={FileTextIcon}
          value={reviewCount}
          hint={
            reviewCount
              ? `${docsToReview?.length ?? 0} documents · ${paymentsToReview.length} payments`
              : "All caught up"
          }
        />
        <KpiCard
          label="Deadlines ≤ 30 days"
          icon={CalendarIcon}
          value={
            (compliance?.counts.overdue ?? 0) + (compliance?.counts.d30 ?? 0)
          }
          hint={
            compliance?.counts.overdue
              ? `${compliance.counts.overdue} overdue`
              : "None overdue"
          }
          href="/admin/deadlines"
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        {/* Left: money + orders */}
        <div className="min-w-0 space-y-5 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <SectionTitle icon={DollarSignIcon}>Revenue</SectionTitle>
                <span className="text-xs font-normal text-muted-foreground">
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
                height={200}
              />
            </CardContent>
          </Card>

          <Card>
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
                      <TableHead className="pr-6 text-right">Amount</TableHead>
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
                          {new Date(o.createdAt).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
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
        </div>

        {/* Right: things to act on */}
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>
                <SectionTitle icon={AlertTriangleIcon}>To review</SectionTitle>
              </CardTitle>
              <Segmented
                value={reviewTab}
                onChange={setReviewTab}
                className="mt-1 w-full [&>button]:flex-1 [&>button]:justify-center"
                options={[
                  {
                    value: "docs",
                    label: "Documents",
                    count: docsToReview?.length ?? 0,
                  },
                  {
                    value: "payments",
                    label: "Payments",
                    count: paymentsToReview.length,
                  },
                ]}
              />
            </CardHeader>
            <CardContent>
              {reviewTab === "docs" ? (
                !docsToReview?.length ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No documents waiting.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {docsToReview.map((d) => (
                      <div key={d.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {d.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground uppercase">
                              {d.organization?.name ?? "—"}
                            </p>
                          </div>
                          {d.value && (
                            <a
                              href={d.value}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                              <ExternalLinkIcon className="size-3.5" />
                              View
                            </a>
                          )}
                        </div>
                        <div className="mt-2 flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 flex-1 gap-1 text-emerald-600"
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
                            className="h-7 flex-1 gap-1 text-rose-600"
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
                )
              ) : !paymentsToReview.length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No payments waiting.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {paymentsToReview.map((inv) => (
                    <div key={inv.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold tabular-nums">
                            ${inv.amount}{" "}
                            <span className="font-mono text-xs font-normal text-muted-foreground">
                              {formatInvoiceNumber(inv.number)}
                            </span>
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            <span className="uppercase">
                              {inv.organization?.name ?? "—"}
                            </span>
                            {inv.transactionId && (
                              <>
                                {" · "}
                                <span className="font-mono">
                                  {inv.transactionId}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                        <Link
                          href="/admin/invoices"
                          className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLinkIcon className="size-3.5" />
                          View
                        </Link>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 flex-1 gap-1 text-emerald-600"
                          disabled={approveInvoice.isPending}
                          onClick={() => approveInvoice.mutate({ id: inv.id })}
                        >
                          <CheckIcon className="size-3.5" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 flex-1 gap-1 text-rose-600"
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
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <SectionTitle icon={CalendarIcon}>Deadlines</SectionTitle>
                <Link
                  href="/admin/deadlines"
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  View all
                  <ArrowRightIcon className="size-3" />
                </Link>
              </CardTitle>
              <Segmented
                value={bucket}
                onChange={setBucket}
                className="mt-1 w-full [&>button]:min-w-0 [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1.5"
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
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nothing here.
                </p>
              ) : (
                <div className="max-h-72 divide-y divide-border overflow-y-auto">
                  {bucketItems.map((item, i) => (
                    <Link
                      key={`${item.orgId}-${item.kind}-${i}`}
                      href={`/admin/formations/${item.orgId}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:opacity-80"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {item.orgName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.kind === "confirmation"
                            ? "Confirmation statement"
                            : "Annual accounts"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-medium tabular-nums ${
                            item.days <= 30
                              ? "text-rose-600 dark:text-rose-400"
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
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <AdminTaskManager />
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
