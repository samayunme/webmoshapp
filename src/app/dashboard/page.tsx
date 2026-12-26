"use client"

import Link from "next/link"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Inner, KpiTile, Panel, SolidChip } from "@/components/board/widgets"
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarClockIcon,
  ConciergeBellIcon,
  CreditCardIcon,
  FileTextIcon,
  LifeBuoyIcon,
  MailIcon,
  PlusIcon,
  ReceiptIcon,
  ShoppingCartIcon,
  WalletIcon,
} from "lucide-react"

const DAY = 86_400_000

function money(n: number) {
  return `$${n.toLocaleString(undefined, {
    minimumFractionDigits: n % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("")
}

function daysUntil(d: Date) {
  return Math.ceil((d.getTime() - Date.now()) / DAY)
}

function timeAgo(d: Date) {
  const mins = Math.round((Date.now() - d.getTime()) / 60_000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 30) return `${days}d ago`
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

const ORDER_SEGMENTS = [
  { key: "completed", label: "Completed", bar: "bg-lime-500" },
  { key: "processing", label: "Processing", bar: "bg-sky-500" },
  { key: "pending", label: "Pending", bar: "bg-yellow-400" },
  { key: "awaiting_quote", label: "Awaiting quote", bar: "bg-violet-500" },
  { key: "action_needed", label: "Action needed", bar: "bg-red-500" },
] as const

function ViewAll({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1 text-sm font-medium text-foreground hover:underline"
    >
      View all
      <ArrowRightIcon className="size-3.5" />
    </Link>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <Inner className="py-8 text-center text-sm text-muted-foreground">
      {children}
    </Inner>
  )
}

export default function DashboardPage() {
  const { data: session } = authClient.useSession()
  const { data: allCompanies } = trpc.companies.myCompanies.useQuery()
  const companies = allCompanies?.filter((c) => c.type !== "personal")
  const { data: invoices } = trpc.invoices.listForUser.useQuery()
  const { data: orders } = trpc.serviceOrders.listForUser.useQuery()
  const { data: mails } = trpc.mails.listForUser.useQuery()
  const { data: walletBalance } = trpc.wallet.myBalance.useQuery()

  const firstName = session?.user?.name?.split(" ")[0] ?? "there"
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  })

  // ---- invoices / spending ----
  const inv = invoices ?? []
  const paidOf = (i: (typeof inv)[number]) =>
    i.status === "paid" ? (i.amount ?? 0) : (i.amountPaid ?? 0)
  const totalSpent = inv.reduce((s, i) => s + paidOf(i), 0)
  const unpaid = inv.filter(
    (i) => i.status === "unpaid" || i.status === "partially_paid",
  )
  const amountDue = unpaid.reduce(
    (s, i) => s + Math.max(0, (i.amount ?? 0) - (i.amountPaid ?? 0)),
    0,
  )

  // ---- orders ----
  const ord = orders ?? []
  const activeOrders = ord.filter((o) => o.status !== "completed")
  const completedOrders = ord.length - activeOrders.length
  const statusCount = (k: string) => ord.filter((o) => o.status === k).length

  // ---- deadlines (next filings across all companies) ----
  const deadlines = (companies ?? [])
    .flatMap((c) => [
      c.confirmationStatementDue && {
        id: `${c.id}-cs`,
        companyId: c.id,
        company: c.name,
        kind: "Confirmation statement",
        date: new Date(c.confirmationStatementDue),
      },
      c.accountsFilingDue && {
        id: `${c.id}-acc`,
        companyId: c.id,
        company: c.name,
        kind: "Annual accounts",
        date: new Date(c.accountsFilingDue),
      },
    ])
    .filter((d): d is Exclude<typeof d, false | null | undefined> => !!d)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
  const dueSoon = new Set(
    deadlines.filter((d) => daysUntil(d.date) <= 30).map((d) => d.companyId),
  ).size

  // ---- recent activity (orders, invoices, mail merged by date) ----
  const activity = [
    ...ord.map((o) => ({
      id: `o-${o.id}`,
      icon: ShoppingCartIcon,
      tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
      title: `Order placed: ${o.service?.title ?? "Service"}`,
      sub: o.organization?.name ?? "",
      date: new Date(o.createdAt),
      href: `/account/orders/${o.id}`,
      status: o.status as string,
    })),
    ...inv.map((i) => ({
      id: `i-${i.id}`,
      icon: ReceiptIcon,
      tint: "bg-lime-500/10 text-lime-700 dark:text-lime-400",
      title: `Invoice ${money(i.amount ?? 0)}`,
      sub: i.organization?.name ?? "",
      date: new Date(i.createdAt),
      href: `/account/invoices/${i.id}`,
      status: i.status as string,
    })),
    ...(mails ?? []).map((m) => ({
      id: `m-${m.id}`,
      icon: MailIcon,
      tint: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
      title: `Mail received: ${m.subject}`,
      sub: m.organization?.name ?? "",
      date: new Date(m.createdAt),
      href: "/account/mail",
      status: m.read ? null : "new",
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 5)
  const loaded =
    invoices !== undefined && orders !== undefined && mails !== undefined

  const recentMails = (mails ?? []).slice(0, 4)
  const unreadMail = (mails ?? []).filter((m) => !m.read).length

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            Welcome back, {firstName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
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

      {/* Action needed — only when there is something to do */}
      {(unpaid.length > 0 || dueSoon > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
          <AlertTriangleIcon className="size-5 shrink-0 text-amber-500" />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">Action needed: </span>
            {[
              unpaid.length > 0 &&
                `${unpaid.length} unpaid invoice${unpaid.length === 1 ? "" : "s"} (${money(amountDue)} due)`,
              dueSoon > 0 &&
                `${dueSoon} compan${dueSoon === 1 ? "y has a filing" : "ies have filings"} due within 30 days`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex w-full gap-2 pl-8 sm:w-auto sm:pl-0">
            {unpaid.length > 0 && (
              <Button size="sm" asChild>
                <Link href="/account/invoices">Pay invoices</Link>
              </Button>
            )}
            {dueSoon > 0 && (
              <Button size="sm" variant="outline" asChild>
                <Link href="/companies">View companies</Link>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Link href="/account/wallet" className="block">
          <KpiTile
            icon={WalletIcon}
            label="Wallet balance"
            value={money(walletBalance?.available ?? 0)}
          />
        </Link>
        <Link href="/account/invoices" className="block">
          <KpiTile
            icon={CreditCardIcon}
            label="Total spent"
            value={money(totalSpent)}
          />
        </Link>
        <Link href="/account/invoices" className="block">
          <KpiTile
            icon={ReceiptIcon}
            label="Amount due"
            value={money(amountDue)}
            change={
              unpaid.length > 0 ? (
                <span className="rounded-md bg-yellow-200 px-1.5 py-0.5 text-xs font-medium text-yellow-900 dark:bg-yellow-400/20 dark:text-yellow-200">
                  {unpaid.length} unpaid
                </span>
              ) : undefined
            }
          />
        </Link>
        <Link href="/account/orders" className="block">
          <KpiTile
            icon={ShoppingCartIcon}
            label="Active orders"
            value={activeOrders.length}
            change={
              ord.length > 0 ? (
                <span className="rounded-md bg-lime-200 px-1.5 py-0.5 text-xs font-medium text-lime-900 dark:bg-lime-400/20 dark:text-lime-300">
                  {completedOrders} done
                </span>
              ) : undefined
            }
          />
        </Link>
      </div>

      {/* Recent activity + deadlines */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel className="flex flex-col lg:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Recent activity</p>
            <ViewAll href="/account/orders" />
          </div>
          <div className="mt-3 overflow-hidden rounded-xl bg-[var(--board-inner)] shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
            {!loaded ? null : activity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nothing yet. Your orders, invoices and mail will show up here.
              </p>
            ) : (
              activity.map((a) => (
                <Link
                  key={a.id}
                  href={a.href}
                  className="flex items-center gap-3 border-b border-[var(--board-line)] px-3 py-3 last:border-0 hover:bg-[var(--board-panel)]/60"
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${a.tint}`}
                  >
                    <a.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{a.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.sub ? `${a.sub} · ` : ""}
                      {timeAgo(a.date)}
                    </p>
                  </div>
                  {a.status === "new" ? (
                    <span className="rounded-md bg-sky-200 px-1.5 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-400/20 dark:text-sky-300">
                      New
                    </span>
                  ) : a.status ? (
                    <SolidChip status={a.status} />
                  ) : null}
                </Link>
              ))
            )}
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2 pt-4 sm:grid-cols-4">
            {[
              { href: "/account/wallet", icon: WalletIcon, label: "Add money" },
              {
                href: "/account/services",
                icon: ConciergeBellIcon,
                label: "Order a service",
              },
              {
                href: "/account/documents",
                icon: FileTextIcon,
                label: "Documents",
              },
              {
                href: "/account/tickets",
                icon: LifeBuoyIcon,
                label: "Get support",
              },
            ].map((q) => (
              <Link key={q.href} href={q.href} className="block">
                <Inner className="flex items-center gap-2.5 transition-shadow hover:shadow-md">
                  <q.icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate text-sm font-medium">
                    {q.label}
                  </span>
                </Inner>
              </Link>
            ))}
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Upcoming deadlines</p>
            <ViewAll href="/companies" />
          </div>
          <div className="mt-3 space-y-2">
            {companies === undefined ? null : deadlines.length === 0 ? (
              <Empty>No filings scheduled.</Empty>
            ) : (
              deadlines.slice(0, 4).map((d) => {
                const days = daysUntil(d.date)
                const tone =
                  days <= 30
                    ? "bg-red-200 text-red-900 dark:bg-red-400/20 dark:text-red-300"
                    : days <= 60
                      ? "bg-yellow-200 text-yellow-900 dark:bg-yellow-400/20 dark:text-yellow-200"
                      : "bg-[var(--board-track)] text-muted-foreground"
                return (
                  <Link
                    key={d.id}
                    href={`/companies/${d.companyId}/overview`}
                    className="block"
                  >
                    <Inner className="flex items-center gap-3 transition-shadow hover:shadow-md">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--board-panel)]">
                        <CalendarClockIcon className="size-4 text-muted-foreground" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {d.company}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {d.kind} ·{" "}
                          {d.date.toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${tone}`}
                      >
                        {days < 0 ? "Overdue" : `${days}d`}
                      </span>
                    </Inner>
                  </Link>
                )
              })
            )}
          </div>
        </Panel>
      </div>

      {/* Companies + orders */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Your companies</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {companies?.length ?? 0}
              </p>
            </div>
            <ViewAll href="/companies" />
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(companies ?? []).slice(0, 5).map((c) => {
              const next = deadlines.find((d) => d.companyId === c.id)
              return (
                <Link
                  key={c.id}
                  href={`/companies/${c.id}/overview`}
                  className="block min-w-0"
                >
                  <Inner className="flex h-full items-center gap-3 transition-shadow hover:shadow-md">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--board-panel)] text-xs font-semibold">
                      {initials(c.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.country === "uk"
                          ? "United Kingdom"
                          : "United States"}
                        {next &&
                          ` · next filing ${next.date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
                      </p>
                    </div>
                    <SolidChip status={c.status} />
                  </Inner>
                </Link>
              )
            })}
            <Link href="/onboard" className="block">
              <div className="flex h-full min-h-16 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--board-line)] text-sm text-muted-foreground transition-colors hover:bg-[var(--board-inner)] hover:text-foreground">
                <PlusIcon className="size-4" />
                Add company
              </div>
            </Link>
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Orders</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {ord.length}
              </p>
            </div>
            <ViewAll href="/account/orders" />
          </div>
          {ord.length > 0 && (
            <>
              <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[var(--board-track)]">
                {ORDER_SEGMENTS.map((s) => {
                  const n = statusCount(s.key)
                  return n ? (
                    <div
                      key={s.key}
                      className={s.bar}
                      style={{ width: `${(n / ord.length) * 100}%` }}
                    />
                  ) : null
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
                {ORDER_SEGMENTS.filter((s) => statusCount(s.key) > 0).map(
                  (s) => (
                    <span
                      key={s.key}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground"
                    >
                      <span className={`size-2 rounded-full ${s.bar}`} />
                      {s.label} {statusCount(s.key)}
                    </span>
                  ),
                )}
              </div>
            </>
          )}
          <div className="mt-3 space-y-2">
            {orders === undefined ? null : ord.length === 0 ? (
              <Empty>
                No orders yet.{" "}
                <Link href="/account/services" className="underline">
                  Browse services
                </Link>
              </Empty>
            ) : (
              ord.slice(0, 3).map((o) => (
                <Link
                  key={o.id}
                  href={`/account/orders/${o.id}`}
                  className="block"
                >
                  <Inner className="flex items-center justify-between gap-3 transition-shadow hover:shadow-md">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {o.service?.title ?? "Service"}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {o.organization?.name ?? "—"}
                      </p>
                    </div>
                    <SolidChip status={o.status} />
                  </Inner>
                </Link>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Invoices + mail */}
      <div
        className={`grid gap-5 ${recentMails.length ? "lg:grid-cols-3" : ""}`}
      >
        <Panel className={recentMails.length ? "lg:col-span-2" : ""}>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Invoices</p>
            <ViewAll href="/account/invoices" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { label: "Paid", value: money(totalSpent) },
              { label: "Due", value: money(amountDue) },
              { label: "Invoices", value: inv.length },
            ].map((s) => (
              <Inner key={s.label}>
                <p className="text-lg font-semibold tabular-nums">{s.value}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </Inner>
            ))}
          </div>
          <div className="mt-2 overflow-hidden rounded-xl bg-[var(--board-inner)] shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
            {invoices === undefined ? null : inv.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No invoices yet.
              </p>
            ) : (
              inv.slice(0, 4).map((i) => (
                <Link
                  key={i.id}
                  href={`/account/invoices/${i.id}`}
                  className="flex items-center gap-3 border-b border-[var(--board-line)] px-3 py-2.5 last:border-0 hover:bg-[var(--board-panel)]/60"
                >
                  <ReceiptIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {i.organization?.name ?? "—"}
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:block">
                    {new Date(i.createdAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                  <span className="w-16 text-right text-sm font-semibold tabular-nums">
                    {money(i.amount ?? 0)}
                  </span>
                  <SolidChip status={i.status} />
                </Link>
              ))
            )}
          </div>
        </Panel>

        {recentMails.length > 0 && (
          <Panel>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mail
                {unreadMail > 0 && (
                  <span className="ml-2 rounded-md bg-sky-200 px-1.5 py-0.5 text-xs font-medium text-sky-900 dark:bg-sky-400/20 dark:text-sky-300">
                    {unreadMail} new
                  </span>
                )}
              </p>
              <ViewAll href="/account/mail" />
            </div>
            <div className="mt-3 space-y-2">
              {recentMails.map((m) => (
                <Link key={m.id} href="/account/mail" className="block">
                  <Inner className="flex items-start gap-3 transition-shadow hover:shadow-md">
                    <MailIcon
                      className={`mt-0.5 size-4 shrink-0 ${m.read ? "text-muted-foreground" : "text-sky-500"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm ${m.read ? "" : "font-semibold"}`}
                      >
                        {m.subject}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {m.organization?.name ?? "—"} ·{" "}
                        {new Date(m.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </Inner>
                </Link>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </div>
  )
}
