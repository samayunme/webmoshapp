"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import type { inferRouterOutputs } from "@trpc/server"
import type { AppRouter } from "@/lib/trpc/routers"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  CartesianGrid,
} from "recharts"
import {
  PlusIcon,
  WalletIcon,
  PiggyBankIcon,
  ArrowRightLeftIcon,
  Trash2Icon,
  PencilIcon,
  EllipsisVerticalIcon,
  DownloadIcon,
  Loader2Icon,
  LandmarkIcon,
  SmartphoneIcon,
  BanknoteIcon,
  CreditCardIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  HandCoinsIcon,
} from "lucide-react"

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`

// Success toast that carries an Undo action.
const undoToast = (msg: string, undo: () => void) =>
  toast.success(msg, {
    duration: 6000,
    action: { label: "Undo", onClick: undo },
  })

const nowYm = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}
const ACCOUNT_ICON = {
  bank: LandmarkIcon,
  mfs: SmartphoneIcon,
  cash: BanknoteIcon,
  card: CreditCardIcon,
  other: WalletIcon,
} as const

const CATEGORY_SUGGESTIONS = [
  "Salary",
  "Client payment",
  "Rent",
  "Utilities",
  "Software",
  "Marketing",
  "Office",
  "Travel",
  "Food",
  "Taxes",
  "Fees",
  "Equipment",
  "Withdrawal",
]

type Overview = inferRouterOutputs<AppRouter>["finance"]["overview"]
type TxnRow = Overview["transactions"][number]

export default function FinancePage() {
  const [txnOpen, setTxnOpen] = useState(false)
  const [editTxn, setEditTxn] = useState<TxnRow | null>(null)
  const [preset, setPreset] = useState<{
    kind: TxnKind
    counterparty?: string
  } | null>(null)
  const [acctOpen, setAcctOpen] = useState(false)
  const [editAcct, setEditAcct] = useState<Overview["accounts"][number] | null>(
    null,
  )
  const [jarOpen, setJarOpen] = useState(false)
  const [bizOpen, setBizOpen] = useState(false)
  // null = Net worth / everything; otherwise a business id (incl. Personal).
  const [selected, setSelected] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameVal, setRenameVal] = useState("")
  const [trendMode, setTrendMode] = useState<"daily" | "weekly" | "monthly">(
    "monthly",
  )
  const [txnMonth, setTxnMonth] = useState("all")
  // In-dashboard confirmation (replaces the browser's confirm() popup).
  const [confirmState, setConfirmState] = useState<{
    title: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
  } | null>(null)
  const askConfirm = (opts: {
    title: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
  }) => setConfirmState(opts)

  const utils = trpc.useUtils()
  const { data, isLoading } = trpc.finance.overview.useQuery({ trendMode })
  const detailQ = trpc.finance.businessDetail.useQuery(
    { businessId: selected ?? "" },
    { enabled: !!selected },
  )
  const detail = selected ? detailQ.data : null

  const invalidate = () => {
    utils.finance.overview.invalidate()
    if (selected)
      utils.finance.businessDetail.invalidate({ businessId: selected })
  }
  const select = (id: string | null) => {
    setSelected(id)
    setRenaming(false)
    setTxnMonth("all")
  }

  // Silent restores used by the Undo buttons (no toast → no recursion).
  const restoreTxn = trpc.finance.restoreTransaction.useMutation({
    onSuccess: invalidate,
  })
  const restoreAccount = trpc.finance.restoreAccount.useMutation({
    onSuccess: invalidate,
  })
  const restoreJar = trpc.finance.restoreJar.useMutation({
    onSuccess: invalidate,
  })
  const restoreBusiness = trpc.finance.restoreBusiness.useMutation({
    onSuccess: invalidate,
  })
  const renameBizSilent = trpc.finance.updateBusiness.useMutation({
    onSuccess: invalidate,
  })
  const renamePrevRef = useRef("")

  const delTxn = trpc.finance.deleteTransaction.useMutation({
    onSuccess: (data) => {
      invalidate()
      undoToast("Transaction deleted", () => restoreTxn.mutate(data))
    },
    onError: (e) => toast.error(e.message),
  })
  const delAccount = trpc.finance.deleteAccount.useMutation({
    onSuccess: (data) => {
      invalidate()
      undoToast("Account deleted", () => restoreAccount.mutate(data))
    },
    onError: (e) => toast.error(e.message),
  })
  const delJar = trpc.finance.deleteJar.useMutation({
    onSuccess: (data) => {
      invalidate()
      undoToast("Jar deleted", () => restoreJar.mutate(data))
    },
    onError: (e) => toast.error(e.message),
  })
  const renameBiz = trpc.finance.updateBusiness.useMutation({
    onSuccess: () => {
      invalidate()
      setRenaming(false)
      const id = selected
      const prev = renamePrevRef.current
      undoToast("Renamed", () => {
        if (id) renameBizSilent.mutate({ id, name: prev })
      })
    },
    onError: (e) => toast.error(e.message),
  })
  const deleteBiz = trpc.finance.deleteBusiness.useMutation({
    onSuccess: (data) => {
      invalidate()
      select(null)
      undoToast("Business deleted", () => restoreBusiness.mutate(data))
    },
    onError: (e) => toast.error(e.message),
  })

  const exportCsv = () => {
    if (!data) return
    const rows = [
      [
        "Date",
        "Type",
        "Amount",
        "Account",
        "To",
        "Jar",
        "Business",
        "Category",
        "Note",
      ],
      ...data.transactions.map((t) => [
        new Date(t.date).toISOString().slice(0, 10),
        t.type,
        String(t.amount),
        t.accountName ?? "",
        t.toAccountName ?? "",
        t.jarName ?? "",
        t.businessName ?? "",
        t.category ?? "",
        (t.note ?? "").replace(/\n/g, " "),
      ]),
    ]
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n")
    const blob = new Blob([csv], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `finance-${nowYm()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (isLoading || !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const accounts = data.accounts.filter((a) => !a.archived)
  // Jars and receivables are shown per-profile when one is selected (the money
  // belongs to that business/Personal); in Net worth view they're the totals.
  const jars = selected
    ? (detail?.jars ?? [])
    : data.jars.filter((j) => !j.archived)
  const lends = selected ? (detail?.lends ?? []) : data.lends
  const lentTotal = selected ? (detail?.lentOut ?? 0) : data.totals.lentOut
  const curMon = MONTH_NAMES[new Date().getMonth()].slice(0, 3)

  // What the main area shows: the selected business, or everything.
  const txns: TxnRow[] = selected
    ? (detail?.transactions ?? []).map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        date: t.date,
        note: t.note,
        category: t.category,
        accountId: t.accountId,
        toAccountId: t.toAccountId,
        jarId: t.jarId,
        businessId: t.businessId,
        toBusinessId: t.toBusinessId,
        counterparty: null,
        accountName: t.accountName,
        toAccountName: null,
        jarName: null,
        businessName: t.businessName,
        toBusinessName: t.toBusinessName,
      }))
    : data.transactions
  const cats = selected ? (detail?.byCategory ?? []) : data.byCategory
  const catTotal = selected ? (detail?.expense ?? 0) : data.month.expense

  // Transactions panel month filter.
  const ymOf = (d: Date | string) => {
    const dd = new Date(d)
    return `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}`
  }
  const fmtYm = (ym: string) => {
    const [y, m] = ym.split("-")
    return `${MONTH_NAMES[Number(m) - 1]} ${y}`
  }
  const txnMonths = [...new Set(txns.map((t) => ymOf(t.date)))].sort().reverse()
  const shownTxns =
    txnMonth === "all" ? txns : txns.filter((t) => ymOf(t.date) === txnMonth)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <WalletIcon className="size-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Finance
            </h1>
            <p className="text-sm text-muted-foreground">
              Track balances, income, expenses and savings jars.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <DownloadIcon className="size-4" />
          Export
        </Button>
      </div>

      {/* Segment balances — click a business to see its full statistics */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        <BalanceCard
          label="Net worth"
          value={taka(data.totals.netWorth)}
          tone="emerald"
          selected={selected === null}
          onClick={() => select(null)}
        />
        {data.businessBalances.map((b) => (
          <BalanceCard
            key={b.id}
            label={b.name}
            value={taka(b.balance)}
            tone={b.isPersonal ? "violet" : "sky"}
            color={b.color}
            selected={selected === b.id}
            onClick={() => select(b.id)}
          />
        ))}
        <button
          type="button"
          onClick={() => setBizOpen(true)}
          className="flex min-w-[120px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
        >
          <PlusIcon className="size-4" />
          Add business
        </button>
      </div>

      {/* Add income / expense — scoped to the selected profile */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 sm:flex-none dark:text-emerald-400"
          onClick={() => {
            setEditTxn(null)
            setPreset({ kind: "income" })
            setTxnOpen(true)
          }}
        >
          <TrendingUpIcon className="size-4" />
          Income
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="flex-1 border-rose-500/40 text-rose-700 hover:bg-rose-500/10 sm:flex-none dark:text-rose-400"
          onClick={() => {
            setEditTxn(null)
            setPreset({ kind: "expense" })
            setTxnOpen(true)
          }}
        >
          <TrendingDownIcon className="size-4" />
          Expense
        </Button>
        {selected && (
          <span className="w-full text-xs text-muted-foreground sm:w-auto">
            Tagged to {detail?.business.name ?? "this profile"}
          </span>
        )}
      </div>

      {/* Profile header when a business/Personal is selected */}
      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {renaming ? (
            <div className="flex items-center gap-2">
              <Input
                value={renameVal}
                onChange={(e) => setRenameVal(e.target.value)}
                className="h-8 w-48"
              />
              <Button
                size="sm"
                onClick={() => {
                  if (!renameVal.trim()) return
                  renamePrevRef.current = detail?.business.name ?? ""
                  renameBiz.mutate({ id: selected, name: renameVal.trim() })
                }}
                disabled={!renameVal.trim() || renameBiz.isPending}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setRenaming(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">
                {detail?.business.name ?? "…"}
              </h2>
              {detail?.business.isPersonal && (
                <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                  Personal
                </span>
              )}
            </div>
          )}
          {detail && !renaming && (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRenameVal(detail.business.name)
                  setRenaming(true)
                }}
              >
                Rename
              </Button>
              {!detail.business.isPersonal && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-rose-500 hover:text-rose-600"
                  onClick={() =>
                    askConfirm({
                      title: "Delete business?",
                      message:
                        "Its transactions stay but become untagged. This can't be undone.",
                      onConfirm: () => deleteBiz.mutate({ id: selected }),
                    })
                  }
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Stat cards */}
      {selected ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Balance"
            value={taka(detail?.balance ?? 0)}
            hint="Net position"
            tone="emerald"
            icon={WalletIcon}
          />
          <StatCard
            label="Income"
            value={taka(detail?.income ?? 0)}
            hint="All time"
            tone="emerald"
            icon={TrendingUpIcon}
          />
          <StatCard
            label="Expense"
            value={taka(detail?.expense ?? 0)}
            hint="All time"
            tone="rose"
            icon={TrendingDownIcon}
          />
          <StatCard
            label={detail?.business.isPersonal ? "Salary in" : "Salary drawn"}
            value={taka(detail?.salary ?? 0)}
            hint="Owner draw"
            tone="sky"
            icon={BanknoteIcon}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label="Available"
            value={taka(data.totals.available)}
            hint="Across all accounts"
            tone="sky"
            icon={LandmarkIcon}
          />
          <StatCard
            label="In jars"
            value={taka(data.totals.inJars)}
            hint="Set aside in jars"
            tone="emerald"
            icon={PiggyBankIcon}
          />
          <StatCard
            label="Lent out"
            value={taka(data.totals.lentOut)}
            hint="Owed to you (in net worth)"
            tone="rose"
            icon={HandCoinsIcon}
          />
          <StatCard
            label={`Income · ${curMon}`}
            value={taka(data.month.income)}
            hint="This month"
            tone="emerald"
            icon={TrendingUpIcon}
          />
          <StatCard
            label={`Expense · ${curMon}`}
            value={taka(data.month.expense)}
            hint={`Net ${taka(data.month.net)}`}
            tone="rose"
            icon={TrendingDownIcon}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: charts + transactions */}
        <div className="space-y-6 lg:col-span-2">
          {/* Transactions (first) */}
          <div className="rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
              <h2 className="text-sm font-semibold text-foreground">
                Transactions
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {shownTxns.length} shown
                </span>
                <select
                  value={txnMonth}
                  onChange={(e) => setTxnMonth(e.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring/30"
                >
                  <option value="all">All months</option>
                  {txnMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {fmtYm(ym)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {shownTxns.length === 0 ? (
              <p className="px-4 py-12 text-center sm:px-5 text-sm text-muted-foreground">
                {txns.length === 0
                  ? "No transactions yet. Add your first income or expense."
                  : "No transactions in this month."}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {shownTxns.map((t) => (
                  <TransactionRow
                    key={t.id}
                    t={t}
                    onEdit={() => {
                      setEditTxn(t)
                      setTxnOpen(true)
                    }}
                    onDelete={() => delTxn.mutate({ id: t.id })}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Trend (under transactions) */}
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Income vs expense
              </h2>
              <div className="flex items-center gap-0.5 rounded-lg border border-border p-0.5">
                {(["daily", "weekly", "monthly"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTrendMode(m)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      trendMode === m
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.trend}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  className="stroke-border"
                />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  className="text-xs"
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  formatter={(value) => taka(Number(value))}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--card)",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: accounts + jars + categories */}
        <div className="space-y-6">
          {/* Accounts */}
          <Section
            title="Accounts"
            onAdd={() => {
              setEditAcct(null)
              setAcctOpen(true)
            }}
            addLabel="Account"
          >
            {accounts.length === 0 ? (
              <EmptyHint text="Add your bank, bKash/Nagad (MFS) and cash." />
            ) : (
              <div className="space-y-2">
                {accounts.map((a) => {
                  const Icon = ACCOUNT_ICON[a.type]
                  return (
                    <div
                      key={a.id}
                      className="group flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"
                    >
                      <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {a.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {a.provider || a.type.toUpperCase()}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                        {taka(a.balance)}
                      </span>
                      <RowActions
                        onEdit={() => {
                          setEditAcct(a)
                          setAcctOpen(true)
                        }}
                        onDelete={() =>
                          askConfirm({
                            title: `Delete "${a.name}"?`,
                            message:
                              "Its transactions will be removed too. This can't be undone.",
                            onConfirm: () => delAccount.mutate({ id: a.id }),
                          })
                        }
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {/* Jars */}
          <Section title="Jars" onAdd={() => setJarOpen(true)} addLabel="Jar">
            {jars.length === 0 ? (
              <EmptyHint
                text={
                  selected
                    ? "No jars funded from this profile yet. Use “To jar” on Add."
                    : "Create savings jars with targets (e.g. Taxes, Emergency)."
                }
              />
            ) : (
              <div className="space-y-3">
                {jars.map((j) => {
                  const pct =
                    j.target > 0
                      ? Math.min(100, (j.balance / j.target) * 100)
                      : 0
                  return (
                    <div
                      key={j.id}
                      className="group rounded-xl border border-border px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                          <PiggyBankIcon className="size-3.5 shrink-0 text-violet-500" />
                          <span className="truncate">{j.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums text-foreground">
                            {taka(j.balance)}
                          </span>
                          <button
                            type="button"
                            aria-label="Delete jar"
                            title="Delete jar"
                            onClick={() =>
                              askConfirm({
                                title: `Delete jar "${j.name}"?`,
                                message:
                                  "Its jar moves will be removed and the money returns to your accounts. This can't be undone.",
                                onConfirm: () => delJar.mutate({ id: j.id }),
                              })
                            }
                            className="rounded-md p-1 text-muted-foreground/50 transition hover:bg-muted hover:text-rose-500 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Trash2Icon className="size-3.5" />
                          </button>
                        </span>
                      </div>
                      {j.target > 0 && (
                        <>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-violet-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {Math.round(pct)}% of {taka(j.target)}
                          </p>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {/* Lent out */}
          {lends.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <HandCoinsIcon className="size-4 text-rose-500" />
                  Lent out
                </h2>
                <span className="text-xs text-muted-foreground">
                  {taka(lentTotal)} total
                </span>
              </div>
              <div className="space-y-2">
                {lends.map((l) => (
                  <div
                    key={l.person}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {l.person}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {l.outstanding >= 0 ? "owes you" : "you owe"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                      {taka(Math.abs(l.outstanding))}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditTxn(null)
                        setPreset({
                          kind: "lend_repay",
                          counterparty: l.person,
                        })
                        setTxnOpen(true)
                      }}
                      className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium text-emerald-600 hover:bg-muted dark:text-emerald-400"
                    >
                      Collect
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Spending by category */}
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Spending by category
            </h2>
            {cats.length === 0 ? (
              <EmptyHint text="No expenses yet." />
            ) : (
              <div className="space-y-2.5">
                {cats.slice(0, 7).map((c) => {
                  const pct = catTotal > 0 ? (c.amount / catTotal) * 100 : 0
                  return (
                    <div key={c.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-foreground">{c.category}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {taka(c.amount)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <TransactionDialog
        open={txnOpen}
        edit={editTxn}
        preset={preset}
        scopeBusinessId={selected}
        onClose={() => {
          setTxnOpen(false)
          setEditTxn(null)
          setPreset(null)
        }}
        accounts={data.accounts}
        jars={data.jars}
        businesses={data.businesses}
        businessBalances={data.businessBalances}
        unassigned={data.totals.unassigned}
        onSaved={invalidate}
      />
      <AccountDialog
        open={acctOpen}
        edit={editAcct}
        onClose={() => {
          setAcctOpen(false)
          setEditAcct(null)
        }}
        onSaved={invalidate}
      />
      <JarDialog
        open={jarOpen}
        onClose={() => setJarOpen(false)}
        onSaved={invalidate}
      />
      <BusinessDialog
        open={bizOpen}
        onClose={() => setBizOpen(false)}
        onSaved={invalidate}
      />
      <ConfirmDialog
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </div>
  )
}

function ConfirmDialog({
  state,
  onClose,
}: {
  state: {
    title: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
  } | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{state?.title}</DialogTitle>
          <DialogDescription>{state?.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              state?.onConfirm()
              onClose()
            }}
          >
            {state?.confirmLabel ?? "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function BalanceCard({
  label,
  value,
  tone,
  color,
  selected,
  onClick,
}: {
  label: string
  value: string
  tone: "emerald" | "sky" | "violet"
  color?: string | null
  selected?: boolean
  onClick?: () => void
}) {
  const dot = {
    emerald: "bg-emerald-500",
    sky: "bg-sky-500",
    violet: "bg-violet-500",
  }[tone]
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`min-w-[150px] flex-1 rounded-2xl border bg-card p-3 text-left shadow-sm transition-all sm:p-4 ${
        selected
          ? "border-sky-500 ring-2 ring-sky-500/30"
          : "border-border hover:border-sky-400/50 hover:bg-muted/40"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="size-2 shrink-0 rounded-full"
          style={color ? { backgroundColor: color } : undefined}
        >
          {!color && <span className={`block size-2 rounded-full ${dot}`} />}
        </span>
        <span className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      <p className="mt-2 truncate text-lg font-bold tabular-nums text-foreground sm:text-xl">
        {value}
      </p>
    </Tag>
  )
}

function StatCard({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string
  value: string
  hint: string
  tone: "emerald" | "sky" | "rose"
  icon: typeof WalletIcon
}) {
  const toneCls = {
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  }[tone]
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
      <div className="flex items-center justify-between gap-1">
        <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <span
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${toneCls}`}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 truncate text-lg font-bold tabular-nums text-foreground sm:text-xl">
        {value}
      </p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

function Section({
  title,
  onAdd,
  addLabel,
  children,
}: {
  title: string
  onAdd: () => void
  addLabel: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          <PlusIcon className="size-3.5" />
          {addLabel}
        </button>
      </div>
      {children}
    </div>
  )
}

// Edit/delete: hover icons on desktop, a 3-dot menu on mobile.
function RowActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <>
      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        <button
          type="button"
          onClick={onEdit}
          title="Edit"
          className="text-muted-foreground/40 opacity-0 transition hover:text-sky-500 group-hover:opacity-100"
        >
          <PencilIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete"
          className="text-muted-foreground/40 opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
        >
          <Trash2Icon className="size-4" />
        </button>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Actions"
            className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted sm:hidden"
          >
            <EllipsisVerticalIcon className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>
            <PencilIcon className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={onDelete}
            className="text-rose-600 focus:text-rose-600"
          >
            <Trash2Icon className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

function EmptyHint({ text }: { text: string }) {
  return (
    <p className="py-4 text-center text-xs text-muted-foreground">{text}</p>
  )
}

const TXN_META: Record<
  TxnRow["type"],
  { label: string; sign: string; cls: string; icon: typeof TrendingUpIcon }
> = {
  income: {
    label: "Income",
    sign: "+",
    cls: "text-emerald-600 dark:text-emerald-400",
    icon: ArrowDownLeftIcon,
  },
  expense: {
    label: "Expense",
    sign: "-",
    cls: "text-rose-600 dark:text-rose-400",
    icon: ArrowUpRightIcon,
  },
  transfer: {
    label: "Transfer",
    sign: "",
    cls: "text-sky-600 dark:text-sky-400",
    icon: ArrowRightLeftIcon,
  },
  jar_in: {
    label: "To jar",
    sign: "",
    cls: "text-violet-600 dark:text-violet-400",
    icon: PiggyBankIcon,
  },
  jar_out: {
    label: "From jar",
    sign: "",
    cls: "text-violet-600 dark:text-violet-400",
    icon: PiggyBankIcon,
  },
  salary: {
    label: "Salary",
    sign: "",
    cls: "text-amber-600 dark:text-amber-400",
    icon: BanknoteIcon,
  },
  assign: {
    label: "Assign",
    sign: "",
    cls: "text-indigo-600 dark:text-indigo-400",
    icon: ArrowRightLeftIcon,
  },
  lend: {
    label: "Lend",
    sign: "-",
    cls: "text-rose-600 dark:text-rose-400",
    icon: HandCoinsIcon,
  },
  lend_repay: {
    label: "Repayment",
    sign: "+",
    cls: "text-emerald-600 dark:text-emerald-400",
    icon: ArrowDownLeftIcon,
  },
}

function TransactionRow({
  t,
  onEdit,
  onDelete,
}: {
  t: TxnRow
  onEdit: () => void
  onDelete: () => void
}) {
  const meta = TXN_META[t.type]
  const Icon = meta.icon
  const detail =
    t.type === "transfer"
      ? `${t.accountName ?? "?"} → ${t.toAccountName ?? "?"}`
      : t.type === "jar_in"
        ? `${t.accountName ?? "—"} → ${t.jarName ?? "jar"}`
        : t.type === "jar_out"
          ? `${t.jarName ?? "jar"} → ${t.accountName ?? "—"}`
          : t.type === "salary"
            ? `${t.businessName ?? "Business"} → Personal`
            : t.type === "assign"
              ? `${t.businessName ?? "Pool"} → ${t.toBusinessName ?? "?"}`
              : t.type === "lend"
                ? `Lent to ${t.counterparty ?? "someone"}`
                : t.type === "lend_repay"
                  ? `Repaid by ${t.counterparty ?? "someone"}`
                  : (t.accountName ?? "—")
  return (
    <div className="group flex items-center gap-3 px-4 py-3 sm:px-5">
      <span
        className={`flex size-8 items-center justify-center rounded-lg bg-muted ${meta.cls}`}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {t.category || t.note || meta.label}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {new Date(t.date).toLocaleDateString()} · {detail}
          {t.businessName ? ` · ${t.businessName}` : ""}
        </p>
      </div>
      <span
        className={`shrink-0 text-sm font-semibold tabular-nums ${meta.cls}`}
      >
        {meta.sign}
        {taka(t.amount)}
      </span>
      <RowActions onEdit={onEdit} onDelete={onDelete} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}

const selectCls =
  "h-9 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring/30"

type TxnKind =
  | "income"
  | "expense"
  | "transfer"
  | "jar_in"
  | "jar_out"
  | "salary"
  | "assign"
  | "lend"
  | "lend_repay"
// Rebuild an updateTransaction payload from a stored row (for Undo).
const txnToUpdateInput = (t: TxnRow) => ({
  id: t.id,
  type: t.type,
  amount: t.amount,
  date: new Date(t.date).toISOString().slice(0, 10),
  note: t.note ?? undefined,
  category: t.category ?? undefined,
  accountId: t.accountId ?? undefined,
  toAccountId: t.toAccountId ?? undefined,
  businessId: t.businessId ?? undefined,
  toBusinessId: t.toBusinessId ?? undefined,
  jarId: t.jarId ?? undefined,
  counterparty: t.counterparty ?? undefined,
})

const KINDS: { id: TxnKind; label: string }[] = [
  { id: "income", label: "Income" },
  { id: "expense", label: "Expense" },
  { id: "transfer", label: "Transfer" },
  { id: "salary", label: "Salary" },
  { id: "assign", label: "Assign" },
  { id: "lend", label: "Lend" },
  { id: "lend_repay", label: "Repayment" },
  { id: "jar_in", label: "To jar" },
  { id: "jar_out", label: "From jar" },
]

function TransactionDialog({
  open,
  edit,
  preset,
  scopeBusinessId,
  onClose,
  accounts,
  jars,
  businesses,
  businessBalances,
  unassigned,
  onSaved,
}: {
  open: boolean
  edit: TxnRow | null
  preset: { kind: TxnKind; counterparty?: string } | null
  scopeBusinessId: string | null
  onClose: () => void
  accounts: Overview["accounts"]
  jars: Overview["jars"]
  businesses: Overview["businesses"]
  businessBalances: Overview["businessBalances"]
  unassigned: number
  onSaved: () => void
}) {
  // When adding to a selected profile, allow everything except Assign; the
  // transaction is tagged to that profile. A preset (Income/Expense button,
  // or Collect) still counts as scoped so it tags to the open profile.
  const scoped = !edit && !!scopeBusinessId
  // Income groups the money-in moves (Income, From jar, Repayment); Expense
  // groups the money-out moves (Expense, To jar, Lend). Opening via one hides
  // the other group.
  const hide: TxnKind[] =
    preset?.kind === "income"
      ? ["expense", "jar_in", "lend"]
      : preset?.kind === "expense"
        ? ["income", "jar_out", "lend_repay"]
        : []
  const kinds = KINDS.filter(
    (k) => (!scoped || k.id !== "assign") && !hide.includes(k.id),
  )
  const [kind, setKind] = useState<TxnKind>("expense")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [accountId, setAccountId] = useState("")
  const [toAccountId, setToAccountId] = useState("")
  const [jarId, setJarId] = useState("")
  const [businessId, setBusinessId] = useState("")
  const [toBusinessId, setToBusinessId] = useState("")
  const [counterparty, setCounterparty] = useState("")
  const [category, setCategory] = useState("")
  const [note, setNote] = useState("")

  // Prefill when editing, reset when adding.
  useEffect(() => {
    if (!open) return
    setKind((edit?.type as TxnKind) ?? preset?.kind ?? "expense")
    setAmount(edit ? String(edit.amount) : "")
    setDate(
      edit
        ? new Date(edit.date).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    )
    setAccountId(edit?.accountId ?? "")
    setToAccountId(edit?.toAccountId ?? "")
    setJarId(edit?.jarId ?? "")
    // New rows (a scoped add, or a "Collect" preset while a profile is open)
    // are tagged to the selected profile so jars/lends stay with it.
    setBusinessId(edit ? (edit.businessId ?? "") : (scopeBusinessId ?? ""))
    setToBusinessId(edit?.toBusinessId ?? "")
    setCounterparty(edit?.counterparty ?? preset?.counterparty ?? "")
    setCategory(edit?.category ?? "")
    setNote(edit?.note ?? "")
  }, [open, edit, preset, scoped, scopeBusinessId])

  // Undo helpers: delete the created row, or re-apply the pre-edit snapshot.
  const undoDelete = trpc.finance.deleteTransaction.useMutation({
    onSuccess: onSaved,
  })
  const undoUpdate = trpc.finance.updateTransaction.useMutation({
    onSuccess: onSaved,
  })
  const prevRef = useRef<TxnRow | null>(null)

  const create = trpc.finance.createTransaction.useMutation({
    onSuccess: (data) => {
      onSaved()
      undoToast("Transaction added", () => undoDelete.mutate({ id: data.id }))
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const update = trpc.finance.updateTransaction.useMutation({
    onSuccess: () => {
      onSaved()
      const p = prevRef.current
      if (p)
        undoToast("Transaction updated", () =>
          undoUpdate.mutate(txnToUpdateInput(p)),
        )
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const pending = create.isPending || update.isPending

  const submit = () => {
    const amt = Number(amount)
    if (!amt || amt <= 0) return toast.error("Enter an amount")
    if (kind !== "salary" && kind !== "assign" && !accountId)
      return toast.error("Pick an account")
    if ((kind === "jar_in" || kind === "jar_out") && !jarId)
      return toast.error("Pick a jar")
    if (kind === "transfer" && !toAccountId)
      return toast.error("Pick a destination account")
    if (kind === "salary" && !businessId)
      return toast.error("Pick a business to draw salary from")
    if (kind === "assign" && !toBusinessId)
      return toast.error("Pick a destination segment")
    if (kind === "assign" && businessId && businessId === toBusinessId)
      return toast.error("From and To must differ")
    if (kind === "assign") {
      const src = businessId
        ? businessBalances.find((b) => b.id === businessId)
        : null
      let fromBal = businessId ? (src?.balance ?? 0) : unassigned
      // Editing an existing assign from the same source: its own amount is
      // already deducted, so add it back before comparing.
      if (
        edit?.type === "assign" &&
        (edit.businessId ?? null) === (businessId || null)
      )
        fromBal += edit.amount
      if (amt > fromBal + 0.009)
        return toast.error(
          businessId
            ? "Not enough funds in that source to assign"
            : fromBal > 0.009
              ? `Only ${taka(fromBal)} left in the unassigned pool`
              : "No unassigned funds left to assign",
        )
    }
    if ((kind === "lend" || kind === "lend_repay") && !counterparty.trim())
      return toast.error("Enter who the money is with")
    const payload = {
      type: kind,
      amount: amt,
      date,
      note: note || undefined,
      category: category || undefined,
      accountId:
        kind === "salary" || kind === "assign"
          ? undefined
          : accountId || undefined,
      toAccountId: kind === "transfer" ? toAccountId || undefined : undefined,
      toBusinessId: kind === "assign" ? toBusinessId || undefined : undefined,
      counterparty:
        kind === "lend" || kind === "lend_repay"
          ? counterparty || undefined
          : undefined,
      jarId:
        kind === "jar_in" || kind === "jar_out"
          ? jarId || undefined
          : undefined,
      businessId: businessId || undefined,
    }
    if (edit) {
      prevRef.current = edit
      update.mutate({ id: edit.id, ...payload })
    } else create.mutate(payload)
  }

  const acctLabel =
    kind === "income" || kind === "jar_out" || kind === "lend_repay"
      ? "To account"
      : "From account"

  // For Assign: how much the chosen source still has, and whether the typed
  // amount exceeds it (drives the red glow on the Amount input).
  const assignFromBal =
    kind === "assign"
      ? (() => {
          const src = businessId
            ? businessBalances.find((b) => b.id === businessId)
            : null
          let bal = businessId ? (src?.balance ?? 0) : unassigned
          if (
            edit?.type === "assign" &&
            (edit.businessId ?? null) === (businessId || null)
          )
            bal += edit.amount
          return bal
        })()
      : null
  const assignOver =
    assignFromBal != null && Number(amount) > assignFromBal + 0.009

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {edit ? "Edit transaction" : "Add transaction"}
          </DialogTitle>
          <DialogDescription>
            Record income, an expense, a transfer or a jar move.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {kinds.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  kind === k.id
                    ? "bg-foreground text-background"
                    : "border border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (৳)">
              <Input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                autoFocus
                aria-invalid={assignOver}
                className={
                  assignOver
                    ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/40"
                    : undefined
                }
              />
            </Field>
            <Field label="Date">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>

          {(kind === "jar_in" || kind === "jar_out") && (
            <Field label="Jar">
              <select
                className={selectCls}
                value={jarId}
                onChange={(e) => setJarId(e.target.value)}
              >
                <option value="">Select a jar…</option>
                {jars
                  .filter((j) => !j.archived)
                  .map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}

          {kind !== "salary" && kind !== "assign" && (
            <Field label={acctLabel}>
              <select
                className={selectCls}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">Select…</option>
                {accounts
                  .filter((a) => !a.archived)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}

          {kind === "salary" && (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Salary moves money from a business into your Personal balance. It
              doesn't change account balances or net worth — it just marks it as
              your take-home.
            </p>
          )}

          {(kind === "lend" || kind === "lend_repay") && (
            <Field label={kind === "lend" ? "Lend to (person)" : "Repaid by"}>
              <Input
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="e.g. Rahim"
              />
            </Field>
          )}
          {kind === "lend" && (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Lending leaves the account (lowers Available) but stays in Net
              worth as money owed to you. Record a Repayment when it comes back.
            </p>
          )}

          {kind === "assign" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="From">
                  <select
                    className={selectCls}
                    value={businessId}
                    onChange={(e) => setBusinessId(e.target.value)}
                  >
                    <option value="">Unassigned pool</option>
                    {businesses
                      .filter((b) => !b.archived)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="To">
                  <select
                    className={selectCls}
                    value={toBusinessId}
                    onChange={(e) => setToBusinessId(e.target.value)}
                  >
                    <option value="">Select…</option>
                    {businesses
                      .filter((b) => !b.archived && b.id !== businessId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
              {(() => {
                const src = businessId
                  ? businessBalances.find((b) => b.id === businessId)
                  : null
                const fromBal = assignFromBal ?? 0
                const fromName = businessId
                  ? (src?.name ?? "This source")
                  : "Unassigned pool"
                if (assignOver)
                  return (
                    <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                      That's more than {fromName} has.{" "}
                      {fromBal > 0.009
                        ? `Only ${taka(fromBal)} left to assign.`
                        : "Nothing left to assign."}
                    </p>
                  )
                return fromBal > 0.009 ? (
                  <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {fromName} has {taka(fromBal)} available to assign.
                  </p>
                ) : (
                  <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                    No{" "}
                    {businessId
                      ? `funds left in ${fromName}`
                      : "unassigned funds left"}
                    .
                  </p>
                )
              })()}
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                Issue funds from the unassigned pool (or a business) to a
                business or Personal. This only re-labels ownership — it doesn't
                change account balances or net worth.
              </p>
            </>
          )}

          {kind === "transfer" && (
            <Field label="To account">
              <select
                className={selectCls}
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
              >
                <option value="">Select…</option>
                {accounts
                  .filter((a) => !a.archived && a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}

          {(kind === "income" || kind === "expense") && (
            <Field label="Category">
              <Input
                list="finance-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Rent, Client payment"
              />
              <datalist id="finance-categories">
                {CATEGORY_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          )}

          {scoped ||
          kind === "assign" ||
          kind === "lend" ||
          kind === "lend_repay" ? (
            <Field label="Note">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional"
              />
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label={kind === "salary" ? "From business" : "Business"}>
                <select
                  className={selectCls}
                  value={businessId}
                  onChange={(e) => setBusinessId(e.target.value)}
                >
                  <option value="">
                    {kind === "salary" ? "Select…" : "None"}
                  </option>
                  {businesses
                    .filter(
                      (b) =>
                        !b.archived && (kind !== "salary" || !b.isPersonal),
                    )
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Note">
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
                />
              </Field>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending && <Loader2Icon className="size-4 animate-spin" />}
            {edit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AccountDialog({
  open,
  edit,
  onClose,
  onSaved,
}: {
  open: boolean
  edit: Overview["accounts"][number] | null
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState("")
  const [type, setType] = useState<"bank" | "mfs" | "cash" | "card" | "other">(
    "bank",
  )
  const [provider, setProvider] = useState("")
  const [opening, setOpening] = useState("")

  useEffect(() => {
    if (!open) return
    setName(edit?.name ?? "")
    setType((edit?.type as typeof type) ?? "bank")
    setProvider(edit?.provider ?? "")
    setOpening(edit ? String(edit.openingBalance) : "")
  }, [open, edit])

  const undoDelete = trpc.finance.deleteAccount.useMutation({
    onSuccess: onSaved,
  })
  const undoUpdate = trpc.finance.updateAccount.useMutation({
    onSuccess: onSaved,
  })
  const prevRef = useRef<Overview["accounts"][number] | null>(null)

  const create = trpc.finance.createAccount.useMutation({
    onSuccess: (data) => {
      onSaved()
      undoToast("Account added", () => undoDelete.mutate({ id: data.id }))
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const update = trpc.finance.updateAccount.useMutation({
    onSuccess: () => {
      onSaved()
      const p = prevRef.current
      if (p)
        undoToast("Account updated", () =>
          undoUpdate.mutate({
            id: p.id,
            name: p.name,
            type: p.type as typeof type,
            provider: p.provider ?? undefined,
            openingBalance: p.openingBalance,
            color: p.color ?? undefined,
            archived: p.archived,
          }),
        )
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const pending = create.isPending || update.isPending

  const save = () => {
    if (!name.trim()) return toast.error("Enter a name")
    const payload = {
      name: name.trim(),
      type,
      provider: provider || undefined,
      openingBalance: Number(opening) || 0,
    }
    if (edit) {
      prevRef.current = edit
      update.mutate({ id: edit.id, ...payload })
    } else create.mutate(payload)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edit ? "Edit account" : "Add account"}</DialogTitle>
          <DialogDescription>
            A bank account, MFS (bKash/Nagad), card or cash.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. City Bank · Current"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select
                className={selectCls}
                value={type}
                onChange={(e) => setType(e.target.value as typeof type)}
              >
                <option value="bank">Bank</option>
                <option value="mfs">MFS (bKash/Nagad)</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Provider">
              <Input
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="e.g. bKash"
              />
            </Field>
          </div>
          <Field label="Current / opening balance (৳)">
            <Input
              type="number"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              placeholder="0"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2Icon className="size-4 animate-spin" />}
            {edit ? "Save" : "Add account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function JarDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState("")
  const [target, setTarget] = useState("")
  const undoDelete = trpc.finance.deleteJar.useMutation({ onSuccess: onSaved })
  const create = trpc.finance.createJar.useMutation({
    onSuccess: (data) => {
      onSaved()
      undoToast("Jar created", () => undoDelete.mutate({ id: data.id }))
      setName("")
      setTarget("")
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Create jar</DialogTitle>
          <DialogDescription>
            A savings envelope with an optional target.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Taxes, Emergency fund"
            />
          </Field>
          <Field label="Target (৳, optional)">
            <Input
              type="number"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="0"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (!name.trim()) return toast.error("Enter a name")
              create.mutate({
                name: name.trim(),
                target: Number(target) || 0,
              })
            }}
            disabled={create.isPending}
          >
            {create.isPending && (
              <Loader2Icon className="size-4 animate-spin" />
            )}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BusinessDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState("")
  const undoDelete = trpc.finance.deleteBusiness.useMutation({
    onSuccess: onSaved,
  })
  const create = trpc.finance.createBusiness.useMutation({
    onSuccess: (data) => {
      onSaved()
      undoToast("Business added", () => undoDelete.mutate({ id: data.id }))
      setName("")
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add business</DialogTitle>
          <DialogDescription>
            A segment to group transactions (e.g. Business 1, Business 2).
          </DialogDescription>
        </DialogHeader>
        <Field label="Name">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Business 1"
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (!name.trim()) return toast.error("Enter a name")
              create.mutate({ name: name.trim() })
            }}
            disabled={create.isPending}
          >
            {create.isPending && (
              <Loader2Icon className="size-4 animate-spin" />
            )}
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
