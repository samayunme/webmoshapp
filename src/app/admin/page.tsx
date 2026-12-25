"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BuildingIcon,
  CheckIcon,
  ClipboardCheckIcon,
  DollarSignIcon,
  ExternalLinkIcon,
  LifeBuoyIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { formatInvoiceNumber } from "@/lib/invoice-number"
import { trpc } from "@/lib/trpc/client"
import { BrandLoader } from "@/components/brand-loader"
import { InitialsAvatar, relativeDay } from "@/components/board/board-ui"
import {
  Change,
  Heatmap,
  Inner,
  KpiTile,
  LimeArea,
  Panel,
  type Period,
  PeriodToggle,
  SolidChip,
  TrackBars,
  WidgetHead,
} from "@/components/board/widgets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type OrderStatus =
  | "pending"
  | "processing"
  | "completed"
  | "awaiting_quote"
  | "action_needed"

const usd = (n: number) =>
  `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`

export default function AdminDashboardPage() {
  const { data: session } = authClient.useSession()
  const { data: dash, isLoading } = trpc.admin.dashboard.useQuery()
  const { data: compliance } = trpc.admin.complianceDeadlines.useQuery()
  const { data: docsToReview, refetch: refetchDocs } =
    trpc.admin.docsToReview.useQuery()
  const { data: invoicesToReview, refetch: refetchInvoices } =
    trpc.admin.invoicesToReview.useQuery()

  const [earnPeriod, setEarnPeriod] = useState<Period>("monthly")
  const [orderPeriod, setOrderPeriod] = useState<Period>("monthly")
  const [clientPage, setClientPage] = useState(0)

  // Orders table
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<"all" | OrderStatus>("all")
  const [country, setCountry] = useState<"all" | "uk" | "us">("all")
  const [search, setSearch] = useState("")
  const { data: orders, isFetching: ordersLoading } =
    trpc.admin.dashboardOrders.useQuery(
      {
        page,
        status: status === "all" ? undefined : status,
        country: country === "all" ? undefined : country,
        search: search.trim() || undefined,
      },
      { placeholderData: (prev) => prev },
    )

  // Review drawer
  const [reviewOpen, setReviewOpen] = useState(false)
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

  if (isLoading || !dash) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  const payments =
    invoicesToReview?.filter((i) => i.status === "processing") ?? []
  const reviewCount = (docsToReview?.length ?? 0) + payments.length
  const earn = dash.series[earnPeriod]
  const ord = dash.series[orderPeriod]
  const month = dash.series.monthly.points
  const revNow = month[month.length - 1]?.revenue ?? 0
  const revPrev = month[month.length - 2]?.revenue ?? 0
  const clients = dash.recentClients.slice(clientPage * 4, clientPage * 4 + 4)
  const clientPages = Math.max(1, Math.ceil(dash.recentClients.length / 4))
  const dueSoon =
    (compliance?.counts.overdue ?? 0) + (compliance?.counts.d30 ?? 0)
  const totalPages = orders
    ? Math.max(1, Math.ceil(orders.total / orders.pageSize))
    : 1

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Welcome {session?.user?.name?.split(" ")[0] || "back"}
        </h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setReviewOpen(true)}
            className="relative"
          >
            <ClipboardCheckIcon className="size-4" />
            To review
            {reviewCount > 0 && (
              <span className="ml-0.5 rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {reviewCount}
              </span>
            )}
          </Button>
          <Button asChild>
            <Link href="/admin/invoices">
              <PlusIcon className="size-4" />
              New invoice
            </Link>
          </Button>
        </div>
      </div>

      {/* Row 1: recent clients + earned so far */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Panel className="flex flex-col">
          <WidgetHead
            label="Recent clients"
            value={dash.kpis.clients.total.toLocaleString()}
            right={
              <Link
                href="/admin/users"
                className="flex items-center gap-1 text-sm font-medium text-foreground hover:opacity-70"
              >
                View all
                <ArrowRightIcon className="size-3.5" />
              </Link>
            }
          />
          <div className="mt-3 grid flex-1 grid-cols-2 gap-2">
            {clients.map((c) => (
              <Link key={c.id} href={`/admin/users/${c.id}`} className="block">
                <Inner className="h-full transition-shadow hover:shadow-md">
                  <div className="flex items-center gap-2.5">
                    <InitialsAvatar
                      name={c.name || c.email}
                      image={c.image}
                      className="size-9"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {c.name || c.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Joined {relativeDay(c.createdAt).toLowerCase()}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 rounded-md bg-[var(--board-panel)] py-1 text-center text-xs text-muted-foreground">
                    {c.companies} {c.companies === 1 ? "company" : "companies"}
                  </p>
                </Inner>
              </Link>
            ))}
            {clients.length === 0 && (
              <p className="col-span-2 py-8 text-center text-sm text-muted-foreground">
                No clients yet.
              </p>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              disabled={clientPage === 0}
              onClick={() => setClientPage((p) => p - 1)}
            >
              <ArrowLeftIcon className="size-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={clientPage >= clientPages - 1}
              onClick={() => setClientPage((p) => p + 1)}
            >
              Next
              <ArrowRightIcon className="size-4" />
            </Button>
          </div>
        </Panel>

        <Panel>
          <WidgetHead
            label="Earned so far"
            value={usd(earn.revenue.now)}
            change={<Change now={earn.revenue.now} prev={earn.revenue.prev} />}
            right={<PeriodToggle value={earnPeriod} onChange={setEarnPeriod} />}
          />
          <div className="mt-4">
            <TrackBars
              data={earn.points}
              dataKey="revenue"
              isMoney
              height={210}
            />
          </div>
        </Panel>
      </div>

      {/* Row 2: orders trend + formations/activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <WidgetHead
            label="New orders"
            value={ord.orders.now.toLocaleString()}
            change={<Change now={ord.orders.now} prev={ord.orders.prev} />}
            right={
              <PeriodToggle value={orderPeriod} onChange={setOrderPeriod} />
            }
          />
          <div className="mt-4">
            <LimeArea
              data={ord.points}
              dataKey="orders"
              name="Orders"
              height={200}
            />
          </div>
        </Panel>

        <Panel>
          <WidgetHead
            label="Company formations"
            value={dash.kpis.formations.total.toLocaleString()}
            change={
              <Change
                now={dash.kpis.formations.now}
                prev={dash.kpis.formations.prev}
              />
            }
          />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                v: dash.formations.completed,
                l: "Completed",
                href: "/admin/formations?status=completed",
              },
              {
                v: dash.formations.processing,
                l: "In progress",
                href: "/admin/formations?status=processing",
              },
              {
                v: dash.formations.pending,
                l: "Pending",
                href: "/admin/formations?status=pending",
              },
              { v: dueSoon, l: "Deadlines ≤ 30d", href: "/admin/deadlines" },
            ].map((s) => (
              <Link key={s.l} href={s.href}>
                <Inner className="transition-shadow hover:shadow-md">
                  <p className="text-base font-semibold tabular-nums text-foreground">
                    {s.v}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {s.l}
                  </p>
                </Inner>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Activity</p>
            <span className="text-xs text-muted-foreground">
              Orders, companies & tickets · 6 months
            </span>
          </div>
          <div className="mt-2">
            <Heatmap days={dash.activity} />
          </div>
        </Panel>
      </div>

      {/* Row 3: KPI tiles */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiTile
          icon={UsersIcon}
          label="Clients"
          value={dash.kpis.clients.total.toLocaleString()}
          change={
            <Change now={dash.kpis.clients.now} prev={dash.kpis.clients.prev} />
          }
        />
        <KpiTile
          icon={DollarSignIcon}
          label="Revenue this month"
          value={usd(revNow)}
          change={<Change now={revNow} prev={revPrev} />}
        />
        <KpiTile
          icon={ShoppingBagIcon}
          label="Orders"
          value={dash.kpis.orders.total.toLocaleString()}
          change={
            <Change now={dash.kpis.orders.now} prev={dash.kpis.orders.prev} />
          }
        />
        <KpiTile
          icon={LifeBuoyIcon}
          label="Open tickets"
          value={dash.kpis.tickets.total.toLocaleString()}
          change={
            <Change now={dash.kpis.tickets.now} prev={dash.kpis.tickets.prev} />
          }
        />
      </div>

      {/* Orders table */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-xs text-muted-foreground">Total results</p>
            <p className="text-sm font-semibold text-foreground">
              {(orders?.total ?? 0).toLocaleString()} orders
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v as typeof status)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-9 w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="processing">Processing</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="awaiting_quote">Awaiting quote</SelectItem>
                <SelectItem value="action_needed">Action needed</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={country}
              onValueChange={(v) => {
                setCountry(v as typeof country)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-9 w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All countries</SelectItem>
                <SelectItem value="uk">United Kingdom</SelectItem>
                <SelectItem value="us">United States</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search company"
                className="h-9 w-[180px] pl-8"
                aria-label="Search orders by company"
              />
            </div>
          </div>
        </div>
        <div className={ordersLoading ? "opacity-60 transition-opacity" : ""}>
          <Table>
            <TableHeader>
              <TableRow className="bg-[var(--board-panel)]">
                <TableHead className="pl-4">Company</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead className="pr-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders?.rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2.5">
                      <InitialsAvatar
                        name={o.organization?.name ?? "?"}
                        className="size-7 text-[10px]"
                      />
                      <span className="max-w-[200px] truncate font-medium uppercase">
                        {o.organization?.name ?? "—"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate text-muted-foreground">
                    {o.service?.title ?? "Service"}
                  </TableCell>
                  <TableCell>
                    <SolidChip status={o.status} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {new Date(o.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "2-digit",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    {o.amount != null ? (
                      <span className="rounded-md bg-[var(--board-panel)] px-2 py-1 text-xs font-medium tabular-nums">
                        {usd(o.amount)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex justify-end gap-1.5">
                      {o.organization && (
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-8"
                          asChild
                        >
                          <Link
                            href={`/admin/formations/${o.organization.id}`}
                            title="Open company"
                          >
                            <BuildingIcon className="size-4" />
                          </Link>
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-8"
                        asChild
                      >
                        <Link href={`/admin/orders/${o.id}`} title="Open order">
                          <ExternalLinkIcon className="size-4" />
                        </Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {orders && orders.rows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No orders match these filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border p-3 text-sm">
          <span className="text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ArrowLeftIcon className="size-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ArrowRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* Review drawer: documents + payments waiting for the admin */}
      <Sheet open={reviewOpen} onOpenChange={setReviewOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>To review</SheetTitle>
            <SheetDescription>
              Documents and payments waiting for your decision.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4 pb-6">
            <div>
              <p className="mb-2 text-sm font-medium">
                Documents{" "}
                <span className="text-muted-foreground">
                  {docsToReview?.length ?? 0}
                </span>
              </p>
              {!docsToReview?.length ? (
                <p className="rounded-xl bg-[var(--board-panel)] py-6 text-center text-sm text-muted-foreground">
                  No documents waiting.
                </p>
              ) : (
                <div className="space-y-2">
                  {docsToReview.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-border p-3"
                    >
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
                          className="h-7 flex-1 gap-1 text-lime-700 dark:text-lime-400"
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
                          className="h-7 flex-1 gap-1 text-red-600"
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
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">
                Payments{" "}
                <span className="text-muted-foreground">{payments.length}</span>
              </p>
              {!payments.length ? (
                <p className="rounded-xl bg-[var(--board-panel)] py-6 text-center text-sm text-muted-foreground">
                  No payments waiting.
                </p>
              ) : (
                <div className="space-y-2">
                  {payments.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-border p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold tabular-nums">
                            {usd(inv.amount)}{" "}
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
                          href={`/admin/invoices/${inv.id}`}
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
                          className="h-7 flex-1 gap-1 text-lime-700 dark:text-lime-400"
                          disabled={approveInvoice.isPending}
                          onClick={() => approveInvoice.mutate({ id: inv.id })}
                        >
                          <CheckIcon className="size-3.5" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 flex-1 gap-1 text-red-600"
                          onClick={() =>
                            setRejectInvoice({ id: inv.id, amount: inv.amount })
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
            </div>
          </div>
        </SheetContent>
      </Sheet>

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
