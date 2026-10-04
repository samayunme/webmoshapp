"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { RevenueAreaChart, OrdersBarChart } from "@/components/dashboard-charts"
import {
  UserIcon,
  CalendarIcon,
  Building2Icon,
  ReceiptIcon,
  MailIcon,
  ShoppingCartIcon,
  ConciergeBellIcon,
  LifeBuoyIcon,
  ArrowRightIcon,
  CheckIcon,
  PlusIcon,
  FileTextIcon,
  StarIcon,
  DollarSignIcon,
  WalletIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react"

const STATUS_STYLES: Record<string, string> = {
  paid: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  unpaid:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  processing: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  rejected: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
}

function StatusPill({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? STATUS_STYLES.unpaid
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${cls}`}
    >
      {status}
    </span>
  )
}

const COMPANY_COLORS = [
  { bg: "bg-rose-500/15", text: "text-rose-500" },
  { bg: "bg-orange-500/15", text: "text-orange-500" },
  { bg: "bg-amber-500/15", text: "text-amber-500" },
  { bg: "bg-emerald-500/15", text: "text-emerald-500" },
  { bg: "bg-teal-500/15", text: "text-teal-500" },
  { bg: "bg-cyan-500/15", text: "text-cyan-500" },
  { bg: "bg-blue-500/15", text: "text-blue-500" },
  { bg: "bg-indigo-500/15", text: "text-indigo-500" },
  { bg: "bg-violet-500/15", text: "text-violet-500" },
  { bg: "bg-purple-500/15", text: "text-purple-500" },
  { bg: "bg-pink-500/15", text: "text-pink-500" },
  { bg: "bg-sky-500/15", text: "text-sky-500" },
]

function companyColor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash + name.charCodeAt(i)) & 0xffff
  }
  return COMPANY_COLORS[hash % COMPANY_COLORS.length]
}

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2)
  const letters = parts.map((w) => w[0]?.toUpperCase() ?? "").join("")
  return letters || "?"
}

type Tone = "violet" | "sky" | "amber" | "emerald" | "rose" | "muted"

const sectionChip: Record<Tone, string> = {
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  muted: "border border-border bg-muted/40 text-muted-foreground",
}

function SectionTitle({
  icon: Icon,
  tone = "muted",
  children,
}: {
  icon: LucideIcon
  tone?: Tone
  children: React.ReactNode
}) {
  return (
    <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
      <div
        className={`flex size-8 items-center justify-center rounded-lg ${sectionChip[tone]}`}
      >
        <Icon className="size-4" />
      </div>
      {children}
    </CardTitle>
  )
}

const tileTones: Record<
  "violet" | "sky" | "amber" | "emerald",
  { bg: string; chip: string }
> = {
  violet: { bg: "bg-violet-50 dark:bg-violet-500/10", chip: "bg-violet-500" },
  sky: { bg: "bg-sky-50 dark:bg-sky-500/10", chip: "bg-sky-500" },
  amber: { bg: "bg-amber-50 dark:bg-amber-500/10", chip: "bg-amber-500" },
  emerald: {
    bg: "bg-emerald-50 dark:bg-emerald-500/10",
    chip: "bg-emerald-500",
  },
}

/** Colourful pastel stat tile with a solid icon chip. */
function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: number | string
  hint: string
  href: string
  tone: keyof typeof tileTones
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
      <p className="mt-0.5 text-xs text-muted-foreground transition-colors group-hover:text-foreground/60">
        {hint}
      </p>
    </Link>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const { data: allCompanies } = trpc.companies.myCompanies.useQuery()
  // "Companies" section shows real companies only — personal accounts are
  // represented by the Account overview card.
  const companies = allCompanies?.filter((c) => c.type !== "personal")
  const { data: invoices } = trpc.invoices.listForUser.useQuery()
  const { data: orders } = trpc.serviceOrders.listForUser.useQuery()
  const { data: mails } = trpc.mails.listForUser.useQuery()
  const { data: services } = trpc.services.list.useQuery()
  const { data: openTicketsCount } = trpc.tickets.openCount.useQuery()
  const { data: walletBalance } = trpc.wallet.myBalance.useQuery()

  const user = session?.user
  const firstName = user?.name?.split(" ")[0] ?? "there"
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })

  const openOrders = (orders ?? []).filter((o) => o.status !== "completed")

  // Chart data, computed client-side from the already-fetched invoices + orders.
  const now = new Date()
  const spendTrend = Array.from({ length: 6 }, (_, idx) => {
    const i = 5 - idx
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
    const revenue = (invoices ?? [])
      .filter((inv) => {
        if (inv.status !== "paid") return false
        const d = new Date(inv.createdAt)
        return d >= start && d < end
      })
      .reduce((sum, inv) => sum + (inv.amount ?? 0), 0)
    return {
      month: start.toLocaleDateString("en-US", { month: "short" }),
      revenue,
    }
  })
  const ordersByStatus = Object.entries(
    (orders ?? []).reduce<Record<string, number>>((acc, o) => {
      acc[o.status] = (acc[o.status] ?? 0) + 1
      return acc
    }, {}),
  ).map(([status, count]) => ({ status, count }))

  const recentOrders = (orders ?? []).slice(0, 4)
  const recentInvoices = (invoices ?? []).slice(0, 4)
  const recentMails = (mails ?? []).slice(0, 4)

  // Recent-activity widgets (orders, invoices, mail) share one responsive grid
  // so present ones pack side by side; a lonely/odd-out card spans full width.
  const hasOrders = recentOrders.length > 0
  const hasInvoices = recentInvoices.length > 0
  const hasMails = recentMails.length > 0
  const recentCount = [hasOrders, hasInvoices, hasMails].filter(Boolean).length
  const oddFull = recentCount % 2 === 1
  // Order in the grid: orders → mail → invoices. The last present card spans
  // full width when the count is odd so nothing sits alone at half width.
  const ordersSpan =
    hasOrders && !hasMails && !hasInvoices && oddFull ? "lg:col-span-2" : ""
  const mailSpan = hasMails && !hasInvoices && oddFull ? "lg:col-span-2" : ""
  const invoicesSpan = hasInvoices && oddFull ? "lg:col-span-2" : ""

  const userCountries = new Set(
    (companies ?? [])
      .filter((c) => c.type !== "personal" && c.country)
      .map((c) => c.country as string),
  )
  const recommended = (services ?? [])
    .filter(
      (s) =>
        s.type === "wordpress" ||
        (userCountries.size > 0
          ? s.country && userCountries.has(s.country)
          : true),
    )
    .slice(0, 3)

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-violet-600 dark:text-violet-400">
            {today}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground">
            Welcome back, {firstName} <span className="ml-1">👋</span>
          </h1>
          <p className="mt-1.5 text-muted-foreground">
            Here&apos;s what&apos;s happening with your business today.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/account/wallet">
              <WalletIcon className="size-4" />
              Add money
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/account/services">
              <ConciergeBellIcon className="size-4" />
              Browse services
            </Link>
          </Button>
          <Button asChild>
            <Link href="/onboard">
              <PlusIcon className="size-4" />
              New company
            </Link>
          </Button>
        </div>
      </div>

      {/* Colourful stat tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={WalletIcon}
          tone="violet"
          label="Wallet balance"
          value={`$${(walletBalance?.available ?? 0).toFixed(2)}`}
          hint={
            (walletBalance?.pendingTopup ?? 0) > 0
              ? `$${(walletBalance?.pendingTopup ?? 0).toFixed(2)} awaiting verification`
              : (walletBalance?.spent ?? 0) > 0
                ? `$${(walletBalance?.spent ?? 0).toFixed(2)} spent on invoices`
                : "Top up to pay instantly"
          }
          href="/account/wallet"
        />
        <StatTile
          icon={Building2Icon}
          tone="sky"
          label="Companies"
          value={companies?.length ?? 0}
          hint="View all companies"
          href="/companies"
        />
        <StatTile
          icon={ShoppingCartIcon}
          tone="amber"
          label="Open orders"
          value={openOrders.length}
          hint="In progress"
          href="/account/orders"
        />
        <StatTile
          icon={LifeBuoyIcon}
          tone="emerald"
          label="Open tickets"
          value={openTicketsCount ?? 0}
          hint="Go to support"
          href="/account/tickets"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="rounded-2xl shadow-sm lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base font-semibold">
              <SectionTitle icon={TrendingUpIcon} tone="violet">
                Spending
              </SectionTitle>
              <span className="text-xs font-medium text-muted-foreground">
                Last 6 months
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RevenueAreaChart data={spendTrend} label="Spent" color="#8b5cf6" />
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <SectionTitle icon={ShoppingCartIcon} tone="sky">
              Orders by status
            </SectionTitle>
          </CardHeader>
          <CardContent>
            {ordersByStatus.length ? (
              <OrdersBarChart data={ordersByStatus} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">
                No orders yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Account + companies */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <SectionTitle icon={UserIcon} tone="violet">
              Account overview
            </SectionTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="flex size-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-sky-500 text-lg font-semibold text-white ring-2 ring-sky-500/20 ring-offset-2 ring-offset-background">
                {initials(user?.name ?? "?")}
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">
                  {user?.name ?? "—"}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {user?.email}
                </p>
              </div>
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              {user?.createdAt && (
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <CalendarIcon className="size-3.5" />
                    Member since
                  </span>
                  <span className="font-medium">
                    {new Date(user.createdAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <WalletIcon className="size-3.5" />
                  Wallet
                </span>
                <Link
                  href="/account/wallet"
                  className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  ${(walletBalance?.available ?? 0).toFixed(2)}
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <SectionTitle icon={Building2Icon} tone="sky">
              Your companies
            </SectionTitle>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/onboard">
                  <PlusIcon className="size-3" />
                  Add company
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/companies">
                  View all
                  <ArrowRightIcon className="size-3" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {!companies?.length ? (
              <EmptyRow
                icon={Building2Icon}
                message="No companies yet."
                actionLabel="Create Company"
                actionHref="/onboard"
              />
            ) : (
              companies.slice(0, 4).map((c) => {
                const csDate = c.confirmationStatementDue
                  ? new Date(c.confirmationStatementDue)
                  : null
                const accDate = c.accountsFilingDue
                  ? new Date(c.accountsFilingDue)
                  : null
                const csDue = csDate
                  ? csDate.toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : null
                const accDue = accDate
                  ? accDate.toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : null
                const csUrgency = getDueUrgency(csDate)
                const accUrgency = getDueUrgency(accDate)
                const needsAction =
                  csUrgency === "urgent" || accUrgency === "urgent"
                const color = companyColor(c.name)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => router.push(`/companies/${c.id}/overview`)}
                    className={`group flex w-full items-center gap-4 rounded-xl border p-3.5 text-left transition-all hover:border-sky-500/40 hover:bg-muted/30 ${
                      needsAction
                        ? "border-red-500/40 bg-red-500/5"
                        : "border-border"
                    }`}
                  >
                    <div
                      className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${color.bg}`}
                    >
                      <span className={`text-sm font-bold ${color.text}`}>
                        {initials(c.name)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold uppercase tracking-wide">
                          {c.name}
                        </p>
                        {needsAction && (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-500 ring-1 ring-inset ring-red-500/20">
                            Take action
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted-foreground">
                        {c.type === "personal"
                          ? "Personal Account"
                          : c.country === "uk"
                            ? "United Kingdom"
                            : "United States"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-5">
                      {csDue && (
                        <DateColumn
                          label="Confirmation"
                          value={csDue}
                          icon={CalendarIcon}
                          urgency={csUrgency}
                        />
                      )}
                      {accDue && (
                        <DateColumn
                          label="Accounts"
                          value={accDue}
                          icon={FileTextIcon}
                          urgency={accUrgency}
                        />
                      )}
                      <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-sky-500" />
                    </div>
                  </button>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent activity — each widget shows only when it has something, and
          present ones pack side by side. */}
      {recentCount > 0 && (
        <div
          className={`grid gap-5 ${recentCount >= 2 ? "lg:grid-cols-2" : ""}`}
        >
          {hasOrders && (
            <Card className={`rounded-2xl shadow-sm ${ordersSpan}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <SectionTitle icon={ShoppingCartIcon} tone="amber">
                  Recent orders
                </SectionTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/account/orders">
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {!recentOrders.length ? (
                  <EmptyRow
                    icon={ShoppingCartIcon}
                    message="No orders yet."
                    actionLabel="Browse Services"
                    actionHref="/account/services"
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {recentOrders.map((o) => {
                      const inv = o.invoice
                      return (
                        <Link
                          key={o.id}
                          href={`/account/orders/${o.id}`}
                          className="group flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400">
                              {o.service?.title ?? "Service"}
                            </p>
                            <p className="mt-0.5 text-xs uppercase tracking-wide text-muted-foreground">
                              {o.organization?.name ?? "—"}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            {inv && <StatusPill status={inv.status} />}
                            <span className="w-14 text-right text-sm font-bold tabular-nums">
                              ${inv?.amount ?? "—"}
                            </span>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {hasMails && (
            <Card className={`rounded-2xl shadow-sm ${mailSpan}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <SectionTitle icon={MailIcon} tone="sky">
                  Recent mail
                </SectionTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/account/mail">
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {!recentMails.length ? (
                  <EmptyRow
                    icon={MailIcon}
                    message="No mail yet."
                    description="We'll notify you when you receive new messages."
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {recentMails.map((m) => (
                      <Link
                        key={m.id}
                        href="/account/mail"
                        className="group flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {!m.read && (
                              <span className="size-2 shrink-0 rounded-full bg-sky-500" />
                            )}
                            <p
                              className={`truncate text-sm transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400 ${
                                m.read ? "" : "font-semibold"
                              }`}
                            >
                              {m.subject}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            <span className="uppercase tracking-wide">
                              {m.organization?.name ?? "—"}
                            </span>{" "}
                            · {m.from}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {new Date(m.createdAt).toLocaleDateString()}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {hasInvoices && (
            <Card className={`rounded-2xl shadow-sm ${invoicesSpan}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <SectionTitle icon={DollarSignIcon} tone="emerald">
                  Recent invoices
                </SectionTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/account/invoices">
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-border">
                  {recentInvoices.map((inv) => (
                    <Link
                      key={inv.id}
                      href={`/account/invoices/${inv.id}`}
                      className="group flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                          <ReceiptIcon className="size-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold tabular-nums transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400">
                            ${inv.amount}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            <span className="uppercase tracking-wide">
                              {inv.organization?.name ?? "—"}
                            </span>{" "}
                            · {new Date(inv.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <StatusPill status={inv.status} />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Recommended */}
      {recommended.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10">
                <StarIcon className="size-4 fill-amber-500 text-amber-500" />
              </div>
              <h2 className="text-base font-semibold">Recommended for you</h2>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/account/services">
                Browse all
                <ArrowRightIcon className="size-3" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommended.map((svc) => (
              <Link
                key={svc.id}
                href="/account/services"
                className="group flex flex-col rounded-2xl border border-border bg-card p-5 transition-all hover:border-sky-500/40 hover:shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-sky-500/10">
                    <ConciergeBellIcon className="size-5 text-sky-500" />
                  </div>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {svc.country ?? "Global"}
                  </span>
                </div>
                <p className="mt-3.5 text-sm font-semibold transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400">
                  {svc.title}
                </p>
                {svc.description && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {svc.description}
                  </p>
                )}
                {svc.features?.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {svc.features.slice(0, 2).map((f, i) => (
                      <li
                        key={i}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground"
                      >
                        <CheckIcon className="size-3 shrink-0 text-emerald-500" />
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5">
                  <span className="text-base font-bold">${svc.price}</span>
                  <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-sky-500">
                    Order now
                    <ArrowRightIcon className="size-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

type DueUrgency = "urgent" | "soon" | "normal"

function getDueUrgency(date: Date | null): DueUrgency {
  if (!date) return "normal"
  const days = Math.floor((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  if (days <= 30) return "urgent"
  if (days <= 60) return "soon"
  return "normal"
}

function DateColumn({
  label,
  value,
  icon: Icon,
  urgency,
}: {
  label: string
  value: string
  icon: LucideIcon
  urgency: DueUrgency
}) {
  const isUrgent = urgency === "urgent"
  return (
    <div className="hidden items-center gap-2 sm:flex">
      <Icon
        className={`size-4 shrink-0 ${
          isUrgent ? "text-red-500" : "text-muted-foreground"
        }`}
      />
      <div className="text-left leading-tight">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p
          className={`text-xs font-semibold ${
            isUrgent ? "text-red-500" : "text-foreground"
          }`}
        >
          {value}
        </p>
      </div>
    </div>
  )
}

function EmptyRow({
  icon: Icon,
  message,
  description,
  actionLabel,
  actionHref,
}: {
  icon: React.ComponentType<{ className?: string }>
  message: string
  description?: string
  actionLabel?: string
  actionHref?: string
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <div className="mb-1 flex size-12 items-center justify-center rounded-2xl border border-border bg-muted/40">
        <Icon className="size-6 text-muted-foreground/60" />
      </div>
      <p className="text-sm font-medium text-foreground">{message}</p>
      {description && (
        <p className="max-w-xs text-xs text-muted-foreground">{description}</p>
      )}
      {actionLabel && actionHref && (
        <Button size="sm" variant="outline" asChild className="mt-2">
          <Link href={actionHref}>{actionLabel}</Link>
        </Button>
      )}
    </div>
  )
}
