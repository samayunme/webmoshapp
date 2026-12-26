"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertTriangleIcon,
  CalendarIcon,
  Building2Icon,
  ReceiptIcon,
  MailIcon,
  ShoppingCartIcon,
  ConciergeBellIcon,
  LifeBuoyIcon,
  ArrowRightIcon,
  PlusIcon,
  FileTextIcon,
  WalletIcon,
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
      {status.replace(/_/g, " ")}
    </span>
  )
}

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2)
  const letters = parts.map((w) => w[0]?.toUpperCase() ?? "").join("")
  return letters || "?"
}

type Tone = "violet" | "sky" | "amber" | "emerald" | "rose" | "muted"

function SectionTitle({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  tone?: Tone
  children: React.ReactNode
}) {
  return (
    <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
      <Icon className="size-4 text-muted-foreground" />
      {children}
    </CardTitle>
  )
}

/** Colourful pastel stat tile with a solid icon chip. */
function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: LucideIcon
  label: string
  value: number | string
  hint: string
  href: string
  tone: "violet" | "sky" | "amber" | "emerald"
}) {
  return (
    <Link
      href={href}
      className="group block rounded-2xl bg-[var(--board-panel)] p-4 transition-colors hover:bg-[var(--board-track)]"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--board-inner)] shadow-[0_1px_2px_rgb(0_0_0/0.06)]">
        <Icon className="size-[18px] text-foreground" />
      </span>
      <p className="mt-3 text-sm text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>
    </Link>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const { data: allCompanies } = trpc.companies.myCompanies.useQuery()
  // Real companies only — a personal account isn't a company.
  const companies = allCompanies?.filter((c) => c.type !== "personal")
  const { data: invoices } = trpc.invoices.listForUser.useQuery()
  const { data: orders } = trpc.serviceOrders.listForUser.useQuery()
  const { data: mails } = trpc.mails.listForUser.useQuery()
  const { data: openTicketsCount } = trpc.tickets.openCount.useQuery()
  const { data: walletBalance } = trpc.wallet.myBalance.useQuery()

  const firstName = session?.user?.name?.split(" ")[0] ?? "there"
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  })

  const openOrders = (orders ?? []).filter((o) => o.status !== "completed")
  const unpaid = (invoices ?? []).filter(
    (i) => i.status === "unpaid" || i.status === "partially_paid",
  )
  const amountDue = unpaid.reduce(
    (sum, i) => sum + Math.max(0, (i.amount ?? 0) - (i.amountPaid ?? 0)),
    0,
  )
  const dueSoon = (companies ?? []).filter(
    (c) =>
      getDueUrgency(
        c.confirmationStatementDue
          ? new Date(c.confirmationStatementDue)
          : null,
      ) === "urgent" ||
      getDueUrgency(
        c.accountsFilingDue ? new Date(c.accountsFilingDue) : null,
      ) === "urgent",
  ).length

  const recentOrders = (orders ?? []).slice(0, 4)
  const recentInvoices = (invoices ?? []).slice(0, 5)
  const recentMails = (mails ?? []).slice(0, 4)
  const bottomCount = [recentOrders.length > 0, recentMails.length > 0].filter(
    Boolean,
  ).length

  const fmtDate = (d: Date) =>
    d.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    })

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
                `${unpaid.length} unpaid invoice${unpaid.length === 1 ? "" : "s"} ($${amountDue.toFixed(2)} due)`,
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
        <StatTile
          icon={WalletIcon}
          tone="violet"
          label="Wallet balance"
          value={`$${(walletBalance?.available ?? 0).toFixed(2)}`}
          hint={
            (walletBalance?.pendingTopup ?? 0) > 0
              ? `$${(walletBalance?.pendingTopup ?? 0).toFixed(2)} awaiting verification`
              : "Add money"
          }
          href="/account/wallet"
        />
        <StatTile
          icon={Building2Icon}
          tone="sky"
          label="Companies"
          value={companies?.length ?? 0}
          hint="View all"
          href="/companies"
        />
        <StatTile
          icon={ShoppingCartIcon}
          tone="amber"
          label="Open orders"
          value={openOrders.length}
          hint="Track progress"
          href="/account/orders"
        />
        <StatTile
          icon={LifeBuoyIcon}
          tone="emerald"
          label="Open tickets"
          value={openTicketsCount ?? 0}
          hint="Get support"
          href="/account/tickets"
        />
      </div>

      {/* Companies + invoices */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <SectionTitle icon={Building2Icon}>Your companies</SectionTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/companies">
                View all
                <ArrowRightIcon className="size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {companies === undefined ? null : !companies.length ? (
              <EmptyRow
                icon={Building2Icon}
                message="No companies yet."
                actionLabel="Create company"
                actionHref="/onboard"
              />
            ) : (
              <div className="divide-y divide-border">
                {companies.slice(0, 5).map((c) => {
                  const csDate = c.confirmationStatementDue
                    ? new Date(c.confirmationStatementDue)
                    : null
                  const accDate = c.accountsFilingDue
                    ? new Date(c.accountsFilingDue)
                    : null
                  const csUrgency = getDueUrgency(csDate)
                  const accUrgency = getDueUrgency(accDate)
                  const needsAction =
                    csUrgency === "urgent" || accUrgency === "urgent"
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => router.push(`/companies/${c.id}/overview`)}
                      className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-xl px-2 py-3 text-left transition-colors hover:bg-[var(--board-panel)]"
                    >
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--board-panel)] text-xs font-semibold text-foreground group-hover:bg-[var(--board-inner)]">
                        {initials(c.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">
                            {c.name}
                          </p>
                          {needsAction && (
                            <span className="shrink-0 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                              Due soon
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {c.country === "uk"
                            ? "United Kingdom"
                            : "United States"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-5">
                        {csDate && (
                          <DateColumn
                            label="Confirmation"
                            value={fmtDate(csDate)}
                            icon={CalendarIcon}
                            urgency={csUrgency}
                          />
                        )}
                        {accDate && (
                          <DateColumn
                            label="Accounts"
                            value={fmtDate(accDate)}
                            icon={FileTextIcon}
                            urgency={accUrgency}
                          />
                        )}
                        <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <SectionTitle icon={ReceiptIcon}>Invoices</SectionTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/account/invoices">
                View all
                <ArrowRightIcon className="size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {invoices === undefined ? null : !recentInvoices.length ? (
              <EmptyRow icon={ReceiptIcon} message="No invoices yet." />
            ) : (
              <div className="divide-y divide-border">
                {recentInvoices.map((inv) => (
                  <Link
                    key={inv.id}
                    href={`/account/invoices/${inv.id}`}
                    className="group flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold tabular-nums">
                        ${inv.amount}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {inv.organization?.name ?? "—"} ·{" "}
                        {new Date(inv.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusPill status={inv.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Orders + mail — each only when there is something to show */}
      {bottomCount > 0 && (
        <div
          className={`grid gap-5 ${bottomCount === 2 ? "lg:grid-cols-2" : ""}`}
        >
          {recentOrders.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <SectionTitle icon={ShoppingCartIcon}>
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
                <div className="divide-y divide-border">
                  {recentOrders.map((o) => (
                    <Link
                      key={o.id}
                      href={`/account/orders/${o.id}`}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {o.service?.title ?? "Service"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {o.organization?.name ?? "—"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[var(--board-panel)] px-2.5 py-0.5 text-xs font-medium capitalize text-muted-foreground">
                        {o.status.replace(/_/g, " ")}
                      </span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {recentMails.length > 0 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <SectionTitle icon={MailIcon}>Recent mail</SectionTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/account/mail">
                    View all
                    <ArrowRightIcon className="size-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-border">
                  {recentMails.map((m) => (
                    <Link
                      key={m.id}
                      href="/account/mail"
                      className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!m.read && (
                            <span className="size-2 shrink-0 rounded-full bg-sky-500" />
                          )}
                          <p
                            className={`truncate text-sm ${m.read ? "" : "font-semibold"}`}
                          >
                            {m.subject}
                          </p>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {m.organization?.name ?? "—"} · {m.from}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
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
