"use client"

import Link from "next/link"
import { trpc } from "@/lib/trpc/client"
import { formatInvoiceNumber } from "@/lib/invoice-number"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { RevenueAreaChart, OrdersBarChart } from "@/components/dashboard-charts"
import {
  DollarSignIcon,
  ReceiptIcon,
  WalletIcon,
  TicketPercentIcon,
  TrendingUpIcon,
  ArrowRightIcon,
  CreditCardIcon,
} from "lucide-react"

type Tone = "violet" | "sky" | "amber" | "emerald"

const sectionChip: Record<Tone, string> = {
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
}

const tileTones: Record<Tone, { bg: string; chip: string }> = {
  violet: { bg: "bg-violet-50 dark:bg-violet-500/10", chip: "bg-violet-500" },
  sky: { bg: "bg-sky-50 dark:bg-sky-500/10", chip: "bg-sky-500" },
  amber: { bg: "bg-amber-50 dark:bg-amber-500/10", chip: "bg-amber-500" },
  emerald: {
    bg: "bg-emerald-50 dark:bg-emerald-500/10",
    chip: "bg-emerald-500",
  },
}

const statusStyles: Record<string, string> = {
  paid: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  approved:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  unpaid:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  pending:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  processing: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  partially_paid:
    "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
}

function StatusPill({ status }: { status: string }) {
  const cls =
    statusStyles[status] ?? "bg-muted text-muted-foreground ring-border"
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${cls}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  )
}

function SectionTitle({
  icon: Icon,
  tone,
  children,
}: {
  icon: typeof DollarSignIcon
  tone: Tone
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

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
  tone,
}: {
  icon: typeof DollarSignIcon
  label: string
  value: number | string
  hint: string
  href: string
  tone: Tone
}) {
  const t = tileTones[tone]
  return (
    <Link
      href={href}
      className={`group relative overflow-hidden rounded-2xl p-5 ring-1 ring-inset ring-black/5 transition-all hover:-translate-y-0.5 hover:shadow-md dark:ring-white/5 ${t.bg}`}
    >
      <span
        className={`flex size-11 items-center justify-center rounded-xl text-white shadow-sm ${t.chip}`}
      >
        <Icon className="size-5" />
      </span>
      <p className="mt-4 text-3xl font-bold tracking-tight tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-1 text-sm font-medium text-foreground/80">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </Link>
  )
}

export default function AdminPaymentsPage() {
  const { data: stats } = trpc.companies.getStats.useQuery()
  const { data: chartData } = trpc.companies.getChartData.useQuery()
  const { data: counts } = trpc.admin.actionCounts.useQuery()
  const { data: invoices } = trpc.invoices.listAll.useQuery({})
  const { data: payouts } = trpc.payouts.listAll.useQuery(undefined)

  const recentInvoices = (invoices ?? []).slice(0, 6)
  const recentPayouts = (payouts ?? []).slice(0, 6)

  const invoicesByStatus = Object.entries(
    (invoices ?? []).reduce<Record<string, number>>((acc, inv) => {
      acc[inv.status] = (acc[inv.status] ?? 0) + 1
      return acc
    }, {}),
  ).map(([status, count]) => ({ status, count }))

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium text-violet-600 dark:text-violet-400">
            <CreditCardIcon className="size-4" />
            Payments
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Payments overview
          </h1>
          <p className="mt-1.5 text-muted-foreground">
            Revenue, invoices, payouts, wallet and coupons — all in one place.
          </p>
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={DollarSignIcon}
          tone="violet"
          label="Total revenue"
          value={`$${(stats?.revenue ?? 0).toLocaleString()}`}
          hint="From paid invoices"
          href="/admin/invoices"
        />
        <StatTile
          icon={ReceiptIcon}
          tone="sky"
          label="Invoices to review"
          value={stats?.processingInvoices ?? 0}
          hint="Payments processing"
          href="/admin/invoices"
        />
        <StatTile
          icon={WalletIcon}
          tone="amber"
          label="Pending payouts"
          value={counts?.payouts ?? 0}
          hint="Awaiting approval"
          href="/admin/payouts"
        />
        <StatTile
          icon={TicketPercentIcon}
          tone="emerald"
          label="Unpaid invoices"
          value={stats?.unpaidInvoices ?? 0}
          hint="Not yet paid"
          href="/admin/invoices"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="rounded-2xl shadow-sm lg:col-span-2">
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
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              <SectionTitle icon={ReceiptIcon} tone="sky">
                Invoices by status
              </SectionTitle>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {invoicesByStatus.length ? (
              <OrdersBarChart data={invoicesByStatus} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No invoices yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent invoices + payouts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base font-semibold">
              <SectionTitle icon={ReceiptIcon} tone="emerald">
                Recent invoices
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
            {!recentInvoices.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No invoices yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {recentInvoices.map((inv) => (
                  <Link
                    key={inv.id}
                    href={`/admin/invoices/${inv.id}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 transition-colors hover:opacity-80"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <p className="truncate text-sm font-semibold tabular-nums">
                          ${inv.amount}
                        </p>
                        <span className="font-mono text-xs text-muted-foreground">
                          {formatInvoiceNumber(inv.number)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        <span className="uppercase">
                          {inv.organization?.name ?? "—"}
                        </span>{" "}
                        · {new Date(inv.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusPill status={inv.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base font-semibold">
              <SectionTitle icon={WalletIcon} tone="amber">
                Recent payouts
              </SectionTitle>
              <Link
                href="/admin/payouts"
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-sky-500"
              >
                View all
                <ArrowRightIcon className="size-3" />
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!recentPayouts.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No payouts yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {recentPayouts.map((p) => (
                  <Link
                    key={p.id}
                    href="/admin/payouts"
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 transition-colors hover:opacity-80"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold tabular-nums">
                        ${p.amount.toFixed(2)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.freelancer?.name ?? p.freelancer?.email ?? "—"}
                        {p.method ? ` · ${p.method}` : ""} ·{" "}
                        {new Date(p.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusPill status={p.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
