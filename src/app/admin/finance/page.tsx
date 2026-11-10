"use client"

import { useEffect, useState } from "react"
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
  const [acctOpen, setAcctOpen] = useState(false)
  const [jarOpen, setJarOpen] = useState(false)
  const [bizOpen, setBizOpen] = useState(false)
  const [detailBiz, setDetailBiz] = useState<string | null>(null)

  const utils = trpc.useUtils()
  const { data, isLoading } = trpc.finance.overview.useQuery(undefined)
  const invalidate = () => utils.finance.overview.invalidate()

  const delTxn = trpc.finance.deleteTransaction.useMutation({
    onSuccess: invalidate,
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
  const jars = data.jars.filter((j) => !j.archived)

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
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <DownloadIcon className="size-4" />
            Export
          </Button>
          <Button size="sm" onClick={() => setTxnOpen(true)}>
            <PlusIcon className="size-4" />
            Add transaction
          </Button>
        </div>
      </div>

      {/* Segment balances — click a business to see its full statistics */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        <BalanceCard
          label="Net worth"
          value={taka(data.totals.netWorth)}
          tone="emerald"
          primary
        />
        {data.businessBalances.map((b) => (
          <BalanceCard
            key={b.id}
            label={b.name}
            value={taka(b.balance)}
            tone={b.isPersonal ? "violet" : "sky"}
            color={b.color}
            onClick={() => setDetailBiz(b.id)}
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

      {/* Stat cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="In jars"
          value={taka(data.totals.inJars)}
          hint="Set aside in jars"
          tone="emerald"
          icon={PiggyBankIcon}
        />
        <StatCard
          label="Available"
          value={taka(data.totals.available)}
          hint="Across all accounts"
          tone="sky"
          icon={LandmarkIcon}
        />
        <StatCard
          label={`Income · ${MONTH_NAMES[new Date().getMonth()].slice(0, 3)}`}
          value={taka(data.month.income)}
          hint="This month"
          tone="emerald"
          icon={TrendingUpIcon}
        />
        <StatCard
          label={`Expense · ${MONTH_NAMES[new Date().getMonth()].slice(0, 3)}`}
          value={taka(data.month.expense)}
          hint={`Net ${taka(data.month.net)}`}
          tone="rose"
          icon={TrendingDownIcon}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: charts + transactions */}
        <div className="space-y-6 lg:col-span-2">
          {/* Transactions (first) */}
          <div className="rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Transactions
              </h2>
              <span className="text-xs text-muted-foreground">
                {data.transactions.length} shown
              </span>
            </div>
            {data.transactions.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                No transactions yet. Add your first income or expense.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.transactions.map((t) => (
                  <TransactionRow
                    key={t.id}
                    t={t}
                    onDelete={() => delTxn.mutate({ id: t.id })}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Trend (under transactions) */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Income vs expense
              </h2>
              <span className="text-xs text-muted-foreground">
                Last 6 months
              </span>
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
            onAdd={() => setAcctOpen(true)}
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
                      className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5"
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
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {/* Jars */}
          <Section title="Jars" onAdd={() => setJarOpen(true)} addLabel="Jar">
            {jars.length === 0 ? (
              <EmptyHint text="Create savings jars with targets (e.g. Taxes, Emergency)." />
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
                      className="rounded-xl border border-border px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <PiggyBankIcon className="size-3.5 text-violet-500" />
                          {j.name}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {taka(j.balance)}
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

          {/* Spending by category */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Spending by category
            </h2>
            {data.byCategory.length === 0 ? (
              <EmptyHint text="No expenses this month." />
            ) : (
              <div className="space-y-2.5">
                {data.byCategory.slice(0, 7).map((c) => {
                  const pct =
                    data.month.expense > 0
                      ? (c.amount / data.month.expense) * 100
                      : 0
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
        onClose={() => setTxnOpen(false)}
        accounts={data.accounts}
        jars={data.jars}
        businesses={data.businesses}
        onSaved={invalidate}
      />
      <AccountDialog
        open={acctOpen}
        onClose={() => setAcctOpen(false)}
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
      <BusinessDetailDialog
        businessId={detailBiz}
        onClose={() => setDetailBiz(null)}
        onChanged={invalidate}
      />
    </div>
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
  primary,
  onClick,
}: {
  label: string
  value: string
  tone: "emerald" | "sky" | "violet"
  color?: string | null
  primary?: boolean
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
      className={`min-w-[160px] flex-1 rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors ${
        primary ? "border-emerald-500/40" : "border-border"
      } ${onClick ? "hover:border-sky-400/60 hover:bg-muted/40" : ""}`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="size-2 rounded-full"
          style={color ? { backgroundColor: color } : undefined}
        >
          {!color && <span className={`block size-2 rounded-full ${dot}`} />}
        </span>
        <span className="truncate text-xs font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums text-foreground">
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
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <span
          className={`flex size-7 items-center justify-center rounded-lg ${toneCls}`}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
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
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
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
}

function TransactionRow({ t, onDelete }: { t: TxnRow; onDelete: () => void }) {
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
            : (t.accountName ?? "—")
  return (
    <div className="group flex items-center gap-3 px-5 py-3">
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
      <button
        type="button"
        onClick={onDelete}
        className="shrink-0 text-muted-foreground/40 opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
        title="Delete"
      >
        <Trash2Icon className="size-4" />
      </button>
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
const KINDS: { id: TxnKind; label: string }[] = [
  { id: "income", label: "Income" },
  { id: "expense", label: "Expense" },
  { id: "transfer", label: "Transfer" },
  { id: "salary", label: "Salary" },
  { id: "jar_in", label: "To jar" },
  { id: "jar_out", label: "From jar" },
]

function TransactionDialog({
  open,
  onClose,
  accounts,
  jars,
  businesses,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  accounts: Overview["accounts"]
  jars: Overview["jars"]
  businesses: Overview["businesses"]
  onSaved: () => void
}) {
  const [kind, setKind] = useState<TxnKind>("expense")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [accountId, setAccountId] = useState("")
  const [toAccountId, setToAccountId] = useState("")
  const [jarId, setJarId] = useState("")
  const [businessId, setBusinessId] = useState("")
  const [category, setCategory] = useState("")
  const [note, setNote] = useState("")

  const create = trpc.finance.createTransaction.useMutation({
    onSuccess: () => {
      onSaved()
      toast.success("Transaction added")
      setAmount("")
      setNote("")
      setCategory("")
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  const submit = () => {
    const amt = Number(amount)
    if (!amt || amt <= 0) return toast.error("Enter an amount")
    if ((kind === "jar_in" || kind === "jar_out") && !jarId)
      return toast.error("Pick a jar")
    if (kind === "transfer" && !toAccountId)
      return toast.error("Pick a destination account")
    if (kind === "salary" && !businessId)
      return toast.error("Pick a business to draw salary from")
    create.mutate({
      type: kind,
      amount: amt,
      date,
      note: note || undefined,
      category: category || undefined,
      accountId: accountId || undefined,
      toAccountId: kind === "transfer" ? toAccountId || undefined : undefined,
      jarId:
        kind === "jar_in" || kind === "jar_out"
          ? jarId || undefined
          : undefined,
      businessId: businessId || undefined,
    })
  }

  const acctLabel =
    kind === "income" || kind === "jar_out"
      ? "To account"
      : kind === "transfer"
        ? "From account"
        : "Account"

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add transaction</DialogTitle>
          <DialogDescription>
            Record income, an expense, a transfer or a jar move.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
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

          {kind !== "salary" && (
            <Field
              label={
                kind === "jar_in" || kind === "jar_out"
                  ? `${acctLabel} (optional)`
                  : acctLabel
              }
            >
              <select
                className={selectCls}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">
                  {kind === "jar_in" || kind === "jar_out"
                    ? "None (virtual)"
                    : "Select…"}
                </option>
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
                    (b) => !b.archived && (kind !== "salary" || !b.isPersonal),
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
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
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

function AccountDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState("")
  const [type, setType] = useState<"bank" | "mfs" | "cash" | "card" | "other">(
    "bank",
  )
  const [provider, setProvider] = useState("")
  const [opening, setOpening] = useState("")

  const create = trpc.finance.createAccount.useMutation({
    onSuccess: () => {
      onSaved()
      toast.success("Account added")
      setName("")
      setProvider("")
      setOpening("")
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add account</DialogTitle>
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
          <Button
            onClick={() => {
              if (!name.trim()) return toast.error("Enter a name")
              create.mutate({
                name: name.trim(),
                type,
                provider: provider || undefined,
                openingBalance: Number(opening) || 0,
              })
            }}
            disabled={create.isPending}
          >
            {create.isPending && (
              <Loader2Icon className="size-4 animate-spin" />
            )}
            Add account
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
  const create = trpc.finance.createJar.useMutation({
    onSuccess: () => {
      onSaved()
      toast.success("Jar created")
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
  const create = trpc.finance.createBusiness.useMutation({
    onSuccess: () => {
      onSaved()
      toast.success("Business added")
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

function BusinessDetailDialog({
  businessId,
  onClose,
  onChanged,
}: {
  businessId: string | null
  onClose: () => void
  onChanged: () => void
}) {
  const { data } = trpc.finance.businessDetail.useQuery(
    { businessId: businessId ?? "" },
    { enabled: !!businessId },
  )
  const [name, setName] = useState("")
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (data?.business.name) setName(data.business.name)
    setEditing(false)
  }, [data?.business.name])

  const utils = trpc.useUtils()
  const rename = trpc.finance.updateBusiness.useMutation({
    onSuccess: () => {
      onChanged()
      if (businessId) utils.finance.businessDetail.invalidate({ businessId })
      setEditing(false)
      toast.success("Renamed")
    },
    onError: (e) => toast.error(e.message),
  })
  const remove = trpc.finance.deleteBusiness.useMutation({
    onSuccess: () => {
      onChanged()
      toast.success("Business deleted")
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open={!!businessId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {data?.business.name ?? "Business"}
            {data?.business.isPersonal && (
              <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                Personal
              </span>
            )}
          </DialogTitle>
          <DialogDescription>
            Full statistics and transactions.
          </DialogDescription>
        </DialogHeader>

        {!data ? (
          <div className="flex justify-center py-10">
            <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Edit name */}
            {editing ? (
              <div className="flex items-center gap-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
                <Button
                  size="sm"
                  onClick={() =>
                    businessId &&
                    name.trim() &&
                    rename.mutate({ id: businessId, name: name.trim() })
                  }
                  disabled={rename.isPending}
                >
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Rename
              </button>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <MiniStat label="Balance" value={taka(data.balance)} strong />
              <MiniStat
                label={data.business.isPersonal ? "Salary in" : "Salary drawn"}
                value={taka(data.salary)}
              />
              <MiniStat
                label="Income"
                value={taka(data.income)}
                tone="emerald"
              />
              <MiniStat
                label="Expense"
                value={taka(data.expense)}
                tone="rose"
              />
            </div>

            {/* Transactions */}
            <div className="rounded-xl border border-border">
              <p className="border-b border-border px-4 py-2 text-xs font-semibold text-muted-foreground">
                Transactions ({data.transactions.length})
              </p>
              {data.transactions.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                  No transactions for this business yet.
                </p>
              ) : (
                <div className="max-h-64 divide-y divide-border overflow-y-auto">
                  {data.transactions.map((t) => {
                    const meta = TXN_META[t.type]
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm text-foreground">
                            {t.category || t.note || meta.label}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {new Date(t.date).toLocaleDateString()}
                            {t.sourceBusiness
                              ? ` · from ${t.sourceBusiness}`
                              : t.accountName
                                ? ` · ${t.accountName}`
                                : ""}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold tabular-nums ${meta.cls}`}
                        >
                          {meta.sign}
                          {taka(t.amount)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {data && !data.business.isPersonal ? (
            <Button
              variant="ghost"
              className="text-rose-500 hover:text-rose-600"
              onClick={() => {
                if (
                  businessId &&
                  confirm(
                    "Delete this business? Its transactions stay but become untagged.",
                  )
                )
                  remove.mutate({ id: businessId })
              }}
              disabled={remove.isPending}
            >
              <Trash2Icon className="size-4" />
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MiniStat({
  label,
  value,
  tone,
  strong,
}: {
  label: string
  value: string
  tone?: "emerald" | "rose"
  strong?: boolean
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "rose"
        ? "text-rose-600 dark:text-rose-400"
        : "text-foreground"
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`mt-1 tabular-nums ${strong ? "text-lg font-bold" : "text-base font-semibold"} ${cls}`}
      >
        {value}
      </p>
    </div>
  )
}
