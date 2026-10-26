"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import type { inferRouterOutputs } from "@trpc/server"
import type { AppRouter } from "@/lib/trpc/routers"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  SearchIcon,
  ChevronsUpDownIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  PlusIcon,
  Loader2Icon,
} from "lucide-react"

export type CompanyRow =
  inferRouterOutputs<AppRouter>["companies"]["myCompanies"][number]

export type AccountStatusValue =
  | "not_started"
  | "pending"
  | "active"
  | "rejected"
  | "closed"

/** A status the admin can set; "auto" clears a Website override. */
export type SetStatusValue = AccountStatusValue | "auto"

type SortKey =
  | "name"
  | "number"
  | "incorporation"
  | "status"
  | "accountsDue"
  | "statementDue"
  | "website"
  | "stripe"
  | "paypal"
  | "wise"

// Infinite scroll: how many rows to show first, and how many to add each time
// the bottom sentinel scrolls into view.
const BATCH_SIZE = 15

const ACCOUNT_OPTIONS: { value: AccountStatusValue; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "rejected", label: "Rejected" },
  { value: "closed", label: "Closed" },
]

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—"
  const dt = new Date(d)
  return isNaN(dt.getTime()) ? "—" : dt.toLocaleDateString("en-GB")
}

function statusLabel(c: CompanyRow) {
  if (c.chStatus) {
    return c.chStatus
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")
  }
  return c.status.charAt(0).toUpperCase() + c.status.slice(1)
}

function isActive(c: CompanyRow) {
  if (c.chStatus) return c.chStatus === "active"
  return c.status === "completed"
}

const PILL_STYLES: Record<string, string> = {
  emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  sky: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  red: "bg-red-500/15 text-red-600 dark:text-red-400",
  slate: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  muted: "bg-muted text-muted-foreground",
}

function Pill({
  tone,
  label,
}: {
  tone: keyof typeof PILL_STYLES
  label: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${PILL_STYLES[tone]}`}
    >
      {label}
    </span>
  )
}

function websiteMeta(s: string | null): {
  tone: keyof typeof PILL_STYLES
  label: string
} {
  switch (s) {
    case "completed":
      return { tone: "emerald", label: "Live" }
    case "processing":
      return { tone: "sky", label: "In progress" }
    case "pending":
      return { tone: "amber", label: "Pending" }
    case "awaiting_quote":
      return { tone: "amber", label: "Awaiting quote" }
    default:
      return { tone: "muted", label: "Not ordered" }
  }
}

/** Service-order status → pill, for the Stripe / PayPal / Wise category columns. */
function orderStatusMeta(s: string | null): {
  tone: keyof typeof PILL_STYLES
  label: string
} {
  switch (s) {
    case "completed":
      return { tone: "emerald", label: "Completed" }
    case "processing":
      return { tone: "sky", label: "In progress" }
    case "pending":
      return { tone: "amber", label: "Pending" }
    case "awaiting_quote":
      return { tone: "amber", label: "Awaiting quote" }
    default:
      return { tone: "muted", label: "Not ordered" }
  }
}

function accountMeta(s: string): {
  tone: keyof typeof PILL_STYLES
  label: string
} {
  switch (s) {
    case "active":
      return { tone: "emerald", label: "Active" }
    case "pending":
      return { tone: "amber", label: "Pending" }
    case "rejected":
      return { tone: "red", label: "Rejected" }
    case "closed":
      return { tone: "slate", label: "Closed" }
    default:
      return { tone: "muted", label: "Not started" }
  }
}

/** Effective website status pill: an admin override wins over the order-derived status. */
function websiteEffectiveMeta(c: CompanyRow): {
  tone: keyof typeof PILL_STYLES
  label: string
} {
  if (c.websiteStatusOverride) return accountMeta(c.websiteStatusOverride)
  return websiteMeta(c.websiteStatus)
}

/**
 * Effective Stripe/PayPal/Wise pill: a manual admin override wins over the
 * live order status. NULL override → follow the order ("Auto").
 */
function categoryEffectiveMeta(
  override: string | null,
  orderStatus: string | null,
): { tone: keyof typeof PILL_STYLES; label: string } {
  if (override) return accountMeta(override)
  return orderStatusMeta(orderStatus)
}

const CATEGORY_FIELDS = {
  stripe: (c: CompanyRow) => ({
    override: c.stripeStatusOverride,
    order: c.stripeOrderStatus,
  }),
  paypal: (c: CompanyRow) => ({
    override: c.paypalStatusOverride,
    order: c.paypalOrderStatus,
  }),
  wise: (c: CompanyRow) => ({
    override: c.wiseStatusOverride,
    order: c.wiseOrderStatus,
  }),
} as const

const rank = {
  active: 4,
  completed: 4,
  processing: 3,
  pending: 2,
  awaiting_quote: 2,
  rejected: 1,
  closed: 0,
} as Record<string, number>

export function CompaniesTable({
  companies,
  mode = "user",
  onSetStatus,
  pendingKey,
}: {
  companies: CompanyRow[]
  mode?: "user" | "admin"
  /** Admin only: change a company's Website/Stripe/PayPal/Wise status. */
  onSetStatus?: (
    organizationId: string,
    field: "stripe" | "paypal" | "wise" | "website",
    status: SetStatusValue,
  ) => void
  /** Admin only: `${orgId}:${field}` currently saving. */
  pendingKey?: string | null
}) {
  const [search, setSearch] = useState("")
  // Default: sort by incorporation date (oldest first; undated/pending rows last).
  const [sortKey, setSortKey] = useState<SortKey>("incorporation")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc")
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.companyId ?? "").toLowerCase().includes(q),
    )
  }, [companies, search])

  // Strict active/closed totals: only explicitly Active or Closed items count.
  // A completed website order counts as Active unless the admin overrode it.
  const summary = useMemo(() => {
    const mk = () => ({ active: 0, closed: 0 })
    const website = mk()
    const stripe = mk()
    const paypal = mk()
    const wise = mk()
    const tallyWeb = (
      bucket: { active: number; closed: number },
      s: string,
    ) => {
      if (s === "active") bucket.active++
      else if (s === "closed") bucket.closed++
    }
    // Category columns: a manual override wins over the live order status.
    // active = completed/active, "closed" slot = in progress / pending.
    const tallyCat = (
      bucket: { active: number; closed: number },
      override: string | null,
      order: string | null,
    ) => {
      if (override) {
        if (override === "active") bucket.active++
        else if (override === "pending") bucket.closed++
        return
      }
      if (order === "completed") bucket.active++
      else if (
        order === "pending" ||
        order === "processing" ||
        order === "awaiting_quote"
      )
        bucket.closed++
    }
    for (const c of companies) {
      const web = c.websiteStatusOverride
        ? c.websiteStatusOverride
        : c.websiteStatus === "completed"
          ? "active"
          : ""
      tallyWeb(website, web)
      tallyCat(stripe, c.stripeStatusOverride, c.stripeOrderStatus)
      tallyCat(paypal, c.paypalStatusOverride, c.paypalOrderStatus)
      tallyCat(wise, c.wiseStatusOverride, c.wiseOrderStatus)
    }
    return { website, stripe, paypal, wise }
  }, [companies])

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1
    const time = (d: Date | null | undefined) =>
      d ? new Date(d).getTime() : sortDir === "asc" ? Infinity : -Infinity
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "name":
          return a.name.localeCompare(b.name) * dir
        case "number":
          return (a.companyId ?? "").localeCompare(b.companyId ?? "") * dir
        case "incorporation":
          return (time(a.incorporationDate) - time(b.incorporationDate)) * dir
        case "status":
          return statusLabel(a).localeCompare(statusLabel(b)) * dir
        case "accountsDue":
          return (time(a.accountsFilingDue) - time(b.accountsFilingDue)) * dir
        case "statementDue":
          return (
            (time(a.confirmationStatementDue) -
              time(b.confirmationStatementDue)) *
            dir
          )
        case "website":
          return (
            ((rank[a.websiteStatusOverride ?? a.websiteStatus ?? ""] ?? -1) -
              (rank[b.websiteStatusOverride ?? b.websiteStatus ?? ""] ?? -1)) *
            dir
          )
        case "stripe":
          return (
            ((rank[a.stripeStatusOverride ?? a.stripeOrderStatus ?? ""] ?? -1) -
              (rank[b.stripeStatusOverride ?? b.stripeOrderStatus ?? ""] ??
                -1)) *
            dir
          )
        case "paypal":
          return (
            ((rank[a.paypalStatusOverride ?? a.paypalOrderStatus ?? ""] ?? -1) -
              (rank[b.paypalStatusOverride ?? b.paypalOrderStatus ?? ""] ??
                -1)) *
            dir
          )
        case "wise":
          return (
            ((rank[a.wiseStatusOverride ?? a.wiseOrderStatus ?? ""] ?? -1) -
              (rank[b.wiseStatusOverride ?? b.wiseOrderStatus ?? ""] ?? -1)) *
            dir
          )
        default:
          return 0
      }
    })
  }, [filtered, sortKey, sortDir])

  const total = sorted.length
  const visibleItems = sorted.slice(0, visibleCount)
  const hasMore = visibleCount < total

  // Reset back to the first batch whenever the list changes under us.
  useEffect(() => {
    setVisibleCount(BATCH_SIZE)
  }, [search, sortKey, sortDir, companies])

  // Load the next batch when the sentinel scrolls into view. Re-run after each
  // load so a tall viewport keeps filling until everything is shown.
  useEffect(() => {
    if (!hasMore) return
    const el = sentinelRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((n) => n + BATCH_SIZE)
        }
      },
      // The list scrolls inside its own panel, so observe within it.
      { root: scrollRef.current, rootMargin: "300px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, visibleCount])

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("asc")
    }
  }

  // Only surface the RDP IP column when at least one company actually has one.
  const showRdp = companies.some((c) => !!c.rdpHost)

  const hrefFor = (c: CompanyRow) =>
    mode === "admin"
      ? `/admin/formations/${c.id}`
      : `/companies/${c.id}/overview`

  return (
    <div className="space-y-4">
      {/* Summary counters */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Website" counts={summary.website} />
        <SummaryCard
          label="Stripe"
          counts={summary.stripe}
          primaryLabel="Completed"
          secondaryLabel="In progress"
        />
        <SummaryCard
          label="PayPal"
          counts={summary.paypal}
          primaryLabel="Completed"
          secondaryLabel="In progress"
        />
        <SummaryCard
          label="Wise"
          counts={summary.wise}
          primaryLabel="Completed"
          secondaryLabel="In progress"
        />
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or company number…"
          className="pl-9"
        />
      </div>

      {/* Table */}
      <div
        ref={scrollRef}
        className="max-h-[70vh] overflow-auto rounded-2xl border border-border"
      >
        <table className="w-full min-w-[1300px] text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-border bg-muted text-left shadow-sm">
              <SortHeader
                label="Company Name"
                active={sortKey === "name"}
                dir={sortDir}
                onClick={() => toggleSort("name")}
              />
              <SortHeader
                label="Company Number"
                active={sortKey === "number"}
                dir={sortDir}
                onClick={() => toggleSort("number")}
              />
              <SortHeader
                label="Incorporation Date"
                active={sortKey === "incorporation"}
                dir={sortDir}
                onClick={() => toggleSort("incorporation")}
              />
              <SortHeader
                label="Status"
                active={sortKey === "status"}
                dir={sortDir}
                onClick={() => toggleSort("status")}
              />
              <SortHeader
                label="Accounts Due"
                active={sortKey === "accountsDue"}
                dir={sortDir}
                onClick={() => toggleSort("accountsDue")}
              />
              <SortHeader
                label="Statement Due"
                active={sortKey === "statementDue"}
                dir={sortDir}
                onClick={() => toggleSort("statementDue")}
              />
              <SortHeader
                label="Website"
                active={sortKey === "website"}
                dir={sortDir}
                onClick={() => toggleSort("website")}
              />
              <SortHeader
                label="Stripe"
                active={sortKey === "stripe"}
                dir={sortDir}
                onClick={() => toggleSort("stripe")}
              />
              <SortHeader
                label="PayPal"
                active={sortKey === "paypal"}
                dir={sortDir}
                onClick={() => toggleSort("paypal")}
              />
              <SortHeader
                label="Wise"
                active={sortKey === "wise"}
                dir={sortDir}
                onClick={() => toggleSort("wise")}
              />
              {showRdp && (
                <th className="bg-muted px-4 py-3 font-semibold text-muted-foreground">
                  <span className="whitespace-nowrap">RDP IP</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((c) => {
              return (
                <tr
                  key={c.id}
                  className="border-b border-border last:border-0 transition-colors hover:bg-muted/30"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={hrefFor(c)}
                      className="font-semibold uppercase tracking-wide text-foreground hover:text-sky-600 dark:hover:text-sky-400"
                    >
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-muted-foreground">
                    {c.companyId ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(c.incorporationDate)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        isActive(c)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          isActive(c)
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/50"
                        }`}
                      />
                      {statusLabel(c)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(c.accountsFilingDue)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {fmtDate(c.confirmationStatementDue)}
                  </td>
                  <td className="px-4 py-3">
                    <WebsiteCell
                      c={c}
                      mode={mode}
                      onSetStatus={onSetStatus}
                      pendingKey={pendingKey}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <CategoryCell
                      c={c}
                      field="stripe"
                      mode={mode}
                      onSetStatus={onSetStatus}
                      pendingKey={pendingKey}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <CategoryCell
                      c={c}
                      field="paypal"
                      mode={mode}
                      onSetStatus={onSetStatus}
                      pendingKey={pendingKey}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <CategoryCell
                      c={c}
                      field="wise"
                      mode={mode}
                      onSetStatus={onSetStatus}
                      pendingKey={pendingKey}
                    />
                  </td>
                  {showRdp && (
                    <td className="px-4 py-3 font-mono text-xs">
                      {c.rdpHost ?? "—"}
                    </td>
                  )}
                </tr>
              )
            })}
            {visibleItems.length === 0 && (
              <tr>
                <td
                  colSpan={showRdp ? 11 : 10}
                  className="px-4 py-10 text-center text-sm text-muted-foreground"
                >
                  No companies match &ldquo;{search}&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Infinite scroll: a sentinel inside the scroll panel loads more */}
        {hasMore && (
          <div
            ref={sentinelRef}
            className="flex items-center justify-center py-4 text-xs text-muted-foreground"
          >
            <Loader2Icon className="mr-2 size-4 animate-spin" />
            Loading more…
          </div>
        )}
      </div>

      <p className="text-center text-xs text-muted-foreground">
        Showing {Math.min(visibleCount, total)} of {total}{" "}
        {total === 1 ? "entry" : "entries"}
      </p>
    </div>
  )
}

function SummaryCard({
  label,
  counts,
  primaryLabel = "Active",
  secondaryLabel = "Closed",
}: {
  label: string
  counts: { active: number; closed: number }
  primaryLabel?: string
  secondaryLabel?: string
}) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="mt-2 flex items-center gap-5">
        <div>
          <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {counts.active}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {primaryLabel}
          </p>
        </div>
        <div className="h-9 w-px bg-border" />
        <div>
          <p className="text-2xl font-bold tabular-nums text-muted-foreground">
            {counts.closed}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-muted-foreground/40" />
            {secondaryLabel}
          </p>
        </div>
      </div>
    </div>
  )
}

type SetStatusFn = (
  organizationId: string,
  field: "stripe" | "paypal" | "wise" | "website",
  status: SetStatusValue,
) => void

const STATUS_SELECT_CLS =
  "rounded-md border border-border bg-background px-2 py-1 text-xs font-medium outline-none focus:ring-2 focus:ring-sky-500/40 disabled:opacity-50"

/** Client-side "Order" call-to-action shown when a service isn't ordered yet. */
function OrderButton({
  orgId,
  category,
}: {
  orgId: string
  category: "website" | "stripe" | "paypal" | "wise"
}) {
  return (
    <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2.5">
      <Link href={`/companies/${orgId}/services?category=${category}`}>
        <PlusIcon className="size-3" />
        Order
      </Link>
    </Button>
  )
}

function WebsiteCell({
  c,
  mode,
  onSetStatus,
  pendingKey,
}: {
  c: CompanyRow
  mode: "user" | "admin"
  onSetStatus?: SetStatusFn
  pendingKey?: string | null
}) {
  const meta = websiteEffectiveMeta(c)
  if (mode !== "admin" || !onSetStatus) {
    if (!c.websiteStatusOverride && !c.websiteStatus) {
      return <OrderButton orgId={c.id} category="website" />
    }
    return <Pill tone={meta.tone} label={meta.label} />
  }
  const saving = pendingKey === `${c.id}:website`
  // Selected value is the override, or "auto" when following the order.
  const value = c.websiteStatusOverride ?? "auto"
  const autoLabel = `Auto — ${websiteMeta(c.websiteStatus).label}`
  return (
    <select
      value={value}
      disabled={saving}
      onChange={(e) =>
        onSetStatus(c.id, "website", e.target.value as SetStatusValue)
      }
      className={`${STATUS_SELECT_CLS} ${PILL_STYLES[meta.tone]}`}
    >
      <option value="auto" className="bg-background text-foreground">
        {autoLabel}
      </option>
      {ACCOUNT_OPTIONS.map((o) => (
        <option
          key={o.value}
          value={o.value}
          className="bg-background text-foreground"
        >
          {o.label}
        </option>
      ))}
    </select>
  )
}

function CategoryCell({
  c,
  field,
  mode,
  onSetStatus,
  pendingKey,
}: {
  c: CompanyRow
  field: "stripe" | "paypal" | "wise"
  mode: "user" | "admin"
  onSetStatus?: SetStatusFn
  pendingKey?: string | null
}) {
  const { override, order } = CATEGORY_FIELDS[field](c)
  const meta = categoryEffectiveMeta(override, order)
  if (mode !== "admin" || !onSetStatus) {
    if (!override && !order) {
      return <OrderButton orgId={c.id} category={field} />
    }
    return <Pill tone={meta.tone} label={meta.label} />
  }
  const saving = pendingKey === `${c.id}:${field}`
  // Selected value is the override, or "auto" when following the live order.
  const value = override ?? "auto"
  const autoLabel = `Auto — ${orderStatusMeta(order).label}`
  return (
    <select
      value={value}
      disabled={saving}
      onChange={(e) =>
        onSetStatus(c.id, field, e.target.value as SetStatusValue)
      }
      className={`${STATUS_SELECT_CLS} ${PILL_STYLES[meta.tone]}`}
    >
      <option value="auto" className="bg-background text-foreground">
        {autoLabel}
      </option>
      {ACCOUNT_OPTIONS.map((o) => (
        <option
          key={o.value}
          value={o.value}
          className="bg-background text-foreground"
        >
          {o.label}
        </option>
      ))}
    </select>
  )
}

function SortHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string
  active: boolean
  dir: "asc" | "desc"
  onClick: () => void
}) {
  return (
    <th className="bg-muted px-4 py-3 font-semibold text-muted-foreground">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-foreground"
      >
        {label}
        {active ? (
          dir === "asc" ? (
            <ChevronUpIcon className="size-3.5" />
          ) : (
            <ChevronDownIcon className="size-3.5" />
          )
        ) : (
          <ChevronsUpDownIcon className="size-3.5 opacity-40" />
        )}
      </button>
    </th>
  )
}
