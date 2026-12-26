"use client"

import { useMemo, useState, useRef, useEffect } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DateInput } from "@/components/ui/date-input"
import { Inner, KpiTile, Panel } from "@/components/board/widgets"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DeleteConfirmDialog } from "@/components/delete-confirm-dialog"
import {
  PlusIcon,
  Trash2Icon,
  XIcon,
  PencilIcon,
  CheckIcon,
  BanknoteIcon,
  ArrowRightIcon,
  ClockIcon,
  DollarSignIcon,
  ListIcon,
  PercentIcon,
  SearchIcon,
} from "lucide-react"
import { BrandLoader } from "@/components/brand-loader"

export const money = (n: number) =>
  n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const ALL = "__all__"

function todayInput() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
}

type TxForm = {
  date: string
  amount: string
  rate: string
  fromAccount: string
  toAccount: string
  remark: string
}

const emptyTx = (): TxForm => ({
  date: todayInput(),
  amount: "",
  rate: "",
  fromAccount: "",
  toAccount: "",
  remark: "",
})

type Tx = {
  id: string
  status: "pending" | "approved"
  date: string | Date
  amount: number
  rate: number
  fromAccount: string
  toAccount: string
  remark: string | null
  feePercent: number
  isFee: boolean
  createdAt?: string | Date
  updatedAt?: string | Date
}

export function ExchangeLedger({
  mode,
  userId,
}: {
  mode: "admin" | "client"
  userId?: string
}) {
  const isAdmin = mode === "admin"
  const utils = trpc.useUtils()

  // Filters
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [toAccount, setToAccount] = useState(ALL)
  const [fromAccount, setFromAccount] = useState(ALL)
  const [search, setSearch] = useState("")

  const filterInput = useMemo(
    () => ({
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(`${toDate}T23:59:59`) : undefined,
      fromAccount: fromAccount === ALL ? undefined : fromAccount,
      toAccount: toAccount === ALL ? undefined : toAccount,
    }),
    [fromDate, toDate, fromAccount, toAccount],
  )

  const adminList = trpc.exchange.list.useQuery(
    { userId: userId ?? "", ...filterInput },
    { enabled: isAdmin && !!userId },
  )
  const clientList = trpc.exchange.myList.useQuery(filterInput, {
    enabled: !isAdmin,
  })
  const data = isAdmin ? adminList.data : clientList.data
  const isLoading = isAdmin ? adminList.isLoading : clientList.isLoading

  const adminAccounts = trpc.exchange.accounts.useQuery(
    { userId: userId ?? "" },
    { enabled: isAdmin && !!userId },
  )
  const clientAccounts = trpc.exchange.myAccounts.useQuery(undefined, {
    enabled: !isAdmin,
  })
  const accounts = isAdmin ? adminAccounts.data : clientAccounts.data

  // Fee accrual summary + per-client fee percentage (admin sets it).
  const adminFee = trpc.exchange.feeSummary.useQuery(
    { userId: userId ?? "" },
    { enabled: isAdmin && !!userId },
  )
  const clientFee = trpc.exchange.myFeeSummary.useQuery(undefined, {
    enabled: !isAdmin,
  })
  const fee = isAdmin ? adminFee.data : clientFee.data

  const [feeInput, setFeeInput] = useState("")
  const [feeStartInput, setFeeStartInput] = useState("")
  useEffect(() => {
    if (adminFee.data) {
      setFeeInput(String(adminFee.data.feePercent))
      setFeeStartInput(
        adminFee.data.feeStartDate
          ? new Date(adminFee.data.feeStartDate).toISOString().slice(0, 10)
          : "",
      )
    }
  }, [adminFee.data])

  const [form, setForm] = useState<TxForm>(emptyTx)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<TxForm>(emptyTx)

  const invalidate = () => {
    utils.exchange.list.invalidate()
    utils.exchange.myList.invalidate()
    utils.exchange.accounts.invalidate()
    utils.exchange.myAccounts.invalidate()
    utils.exchange.enabledClients.invalidate()
    utils.exchange.feeSummary.invalidate()
    utils.exchange.myFeeSummary.invalidate()
  }

  const adminCreate = trpc.exchange.create.useMutation({
    onSuccess: () => {
      invalidate()
      setForm(emptyTx())
      toast.success("Transaction added")
    },
    onError: (e) => toast.error(e.message),
  })
  const clientCreate = trpc.exchange.myCreate.useMutation({
    onSuccess: () => {
      invalidate()
      setForm(emptyTx())
      toast.success("Submitted — awaiting admin approval")
    },
    onError: (e) => toast.error(e.message),
  })
  const update = trpc.exchange.update.useMutation({
    onSuccess: () => {
      invalidate()
      setEditId(null)
      toast.success("Transaction updated")
    },
    onError: (e) => toast.error(e.message),
  })
  const approve = trpc.exchange.approve.useMutation({
    onSuccess: () => {
      invalidate()
      toast.success("Transaction approved")
    },
    onError: (e) => toast.error(e.message),
  })
  const adminDelete = trpc.exchange.delete.useMutation({
    onSuccess: () => {
      invalidate()
      setDeleteId(null)
      toast.success("Transaction deleted")
    },
    onError: (e) => toast.error(e.message),
  })
  const clientDelete = trpc.exchange.myDelete.useMutation({
    onSuccess: () => {
      invalidate()
      setDeleteId(null)
      toast.success("Entry removed")
    },
    onError: (e) => toast.error(e.message),
  })
  const saveFee = trpc.exchange.setFeePercent.useMutation({
    onSuccess: () => {
      utils.exchange.feeSummary.invalidate()
      toast.success("Fee updated")
    },
    onError: (e) => toast.error(e.message),
  })

  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [withdrawForm, setWithdrawForm] = useState<TxForm>(emptyTx)
  const withdrawFee = trpc.exchange.withdrawFee.useMutation({
    onSuccess: () => {
      invalidate()
      setWithdrawOpen(false)
      toast.success("Fee withdrawn")
    },
    onError: (e) => toast.error(e.message),
  })

  const parse = (f: TxForm) => {
    const amount = parseFloat(f.amount)
    const rate = parseFloat(f.rate)
    if (!f.date) return toast.error("Pick a date."), null
    if (!amount || amount <= 0)
      return toast.error("Enter a valid amount."), null
    if (!rate || rate <= 0) return toast.error("Enter a valid rate."), null
    if (!f.fromAccount.trim()) return toast.error("Enter a From account."), null
    if (!f.toAccount.trim()) return toast.error("Enter a To account."), null
    return {
      date: new Date(f.date),
      amount,
      rate,
      fromAccount: f.fromAccount.trim(),
      toAccount: f.toAccount.trim(),
      remark: f.remark.trim() || undefined,
    }
  }

  const submit = () => {
    const parsed = parse(form)
    if (!parsed) return
    if (isAdmin) {
      if (!userId) return
      adminCreate.mutate({ userId, ...parsed })
    } else {
      clientCreate.mutate(parsed)
    }
  }

  const openEdit = (tx: Tx) => {
    setEditForm({
      date: new Date(tx.date).toISOString().slice(0, 10),
      amount: String(tx.amount),
      rate: String(tx.rate),
      fromAccount: tx.fromAccount,
      toAccount: tx.toAccount,
      remark: tx.remark ?? "",
    })
    setEditId(tx.id)
  }
  const submitEdit = () => {
    if (!editId) return
    const parsed = parse(editForm)
    if (parsed) update.mutate({ id: editId, ...parsed })
  }

  const doDelete = () => {
    if (!deleteId) return
    if (isAdmin) adminDelete.mutate({ id: deleteId })
    else clientDelete.mutate({ id: deleteId })
  }

  const submitFee = () => {
    if (!userId) return
    const p = parseFloat(feeInput)
    if (isNaN(p) || p < 0 || p > 100) {
      toast.error("Enter a fee percent between 0 and 100.")
      return
    }
    saveFee.mutate({
      userId,
      percent: p,
      startDate: feeStartInput ? new Date(feeStartInput) : null,
    })
  }

  const openWithdraw = () => {
    setWithdrawForm({
      ...emptyTx(),
      amount: fee ? (fee.outstandingFee || 0).toFixed(2) : "",
      remark: "Monthly fee withdrawal",
    })
    setWithdrawOpen(true)
  }
  const submitWithdraw = () => {
    if (!userId) return
    const parsed = parse(withdrawForm)
    if (parsed) withdrawFee.mutate({ userId, ...parsed })
  }

  const creating = adminCreate.isPending || clientCreate.isPending
  const setField = (patch: Partial<TxForm>) =>
    setForm((f) => ({ ...f, ...patch }))
  const hasFilters =
    fromDate || toDate || toAccount !== ALL || fromAccount !== ALL
  const items = (data?.items ?? []) as Tx[]
  const q = search.trim().toLowerCase()
  const shown = q
    ? items.filter((tx) =>
        [
          tx.fromAccount,
          tx.toAccount,
          tx.remark ?? "",
          String(tx.amount),
          money(tx.amount),
          String(tx.rate),
          new Date(tx.date).toLocaleDateString(),
          new Date(tx.date).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          tx.isFee ? "fee" : tx.status,
        ].some((v) => v.toLowerCase().includes(q)),
      )
    : items

  // Current fee settings used to show the per-row fee (gated by start date).
  const feePct = fee?.feePercent ?? 0
  const feeStart = fee?.feeStartDate ? new Date(fee.feeStartDate) : null
  const feeFor = (tx: Tx) =>
    !tx.isFee && feePct > 0 && (!feeStart || new Date(tx.date) >= feeStart)
      ? (tx.amount * feePct) / 100
      : 0
  const viewTx = viewId ? items.find((t) => t.id === viewId) : undefined

  return (
    <div className="space-y-5">
      {/* Key numbers */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiTile
          icon={ListIcon}
          label="Transactions"
          value={data?.count ?? 0}
        />
        <KpiTile
          icon={ClockIcon}
          label="Pending"
          value={data?.pendingCount ?? 0}
          change={
            (data?.pendingCount ?? 0) > 0 ? (
              <Chip tone="yellow">needs approval</Chip>
            ) : undefined
          }
        />
        <KpiTile
          icon={DollarSignIcon}
          label="Total amount"
          value={`$${money(data?.totalAmount ?? 0)}`}
        />
        <KpiTile
          icon={BanknoteIcon}
          label="Total in BDT"
          value={`৳${money(data?.totalBdt ?? 0)}`}
        />
        <KpiTile
          icon={PercentIcon}
          label="Fee charged"
          value={`$${money(fee?.accruedFee ?? 0)}`}
          change={
            fee?.feePercent ? (
              <Chip tone="red">{money(fee.feePercent)}%</Chip>
            ) : undefined
          }
        />
      </div>

      <div className={`grid gap-5 ${isAdmin ? "lg:grid-cols-3" : ""}`}>
        {/* New transaction */}
        <Panel className={isAdmin ? "lg:col-span-2" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">
                New transaction
              </p>
              <p className="text-xs text-muted-foreground">
                {isAdmin
                  ? "Added as approved."
                  : "Your entries are added once an admin approves them."}
              </p>
            </div>
          </div>
          <Inner className="mt-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Labeled label="Date">
                <DateInput
                  required
                  value={form.date}
                  onChange={(e) => setField({ date: e.target.value })}
                />
              </Labeled>
              <Labeled label="Amount (USD)">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={(e) => setField({ amount: e.target.value })}
                />
              </Labeled>
              <Labeled label="Rate (BDT)">
                <AutoInput
                  type="number"
                  placeholder="e.g. 125"
                  value={form.rate}
                  onChange={(v) => setField({ rate: v })}
                  options={accounts?.rates ?? []}
                />
              </Labeled>
              <Labeled label="From account">
                <AutoInput
                  placeholder="e.g. Payoneer"
                  value={form.fromAccount}
                  onChange={(v) => setField({ fromAccount: v })}
                  options={accounts?.from ?? []}
                />
              </Labeled>
              <Labeled label="To account">
                <AutoInput
                  placeholder="e.g. bKash"
                  value={form.toAccount}
                  onChange={(v) => setField({ toAccount: v })}
                  options={accounts?.to ?? []}
                />
              </Labeled>
              <Labeled label="Remark (optional)">
                <AutoInput
                  placeholder="Note…"
                  value={form.remark}
                  onChange={(v) => setField({ remark: v })}
                  options={accounts?.remarks ?? []}
                />
              </Labeled>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--board-line)] pt-4">
              <div>
                <p className="text-xs text-muted-foreground">Amount in BDT</p>
                <p className="text-lg font-semibold tabular-nums text-foreground">
                  ৳
                  {money(
                    (parseFloat(form.amount) || 0) *
                      (parseFloat(form.rate) || 0),
                  )}
                </p>
              </div>
              <Button disabled={creating} onClick={submit}>
                <PlusIcon className="size-4" />
                {creating
                  ? "Saving…"
                  : isAdmin
                    ? "Add transaction"
                    : "Submit for approval"}
              </Button>
            </div>
          </Inner>
        </Panel>

        {/* Fee control (admin) */}
        {isAdmin && (
          <Panel className="flex flex-col">
            <p className="text-sm font-medium text-foreground">Fee</p>
            <Inner className="mt-3 p-4">
              <p className="text-xs text-muted-foreground">Fee to withdraw</p>
              <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-400">
                ${money(fee?.outstandingFee ?? 0)}
              </p>
              <Button
                variant="outline"
                className="mt-3 w-full border-red-500/40 text-red-600 hover:text-red-600 dark:text-red-400 dark:hover:text-red-400"
                disabled={!fee || fee.outstandingFee <= 0}
                onClick={openWithdraw}
              >
                <BanknoteIcon className="size-4" />
                Withdraw fee
              </Button>
            </Inner>
            <Inner className="mt-2 flex-1 p-4">
              <div className="grid grid-cols-[5.5rem_1fr] gap-3">
                <Labeled label="Fee (%)">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    placeholder="0"
                    value={feeInput}
                    onChange={(e) => setFeeInput(e.target.value)}
                  />
                </Labeled>
                <Labeled label="Charge from">
                  <DateInput
                    placeholder="Every transaction"
                    value={feeStartInput}
                    onChange={(e) => setFeeStartInput(e.target.value)}
                  />
                </Labeled>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {feeStartInput
                  ? "Charged on transactions from this date onward."
                  : "Charged on every transaction. Set a date to limit it."}
              </p>
              <Button
                variant="outline"
                className="mt-3 w-full"
                disabled={saveFee.isPending}
                onClick={submitFee}
              >
                {saveFee.isPending ? "Saving…" : "Save fee"}
              </Button>
            </Inner>
          </Panel>
        )}
      </div>

      {/* Ledger */}
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-foreground">Transactions</p>
            <Chip tone="gray">
              {search.trim()
                ? `${shown.length} of ${items.length}`
                : items.length}
            </Chip>
          </div>
          <div className="relative w-full sm:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search account, remark, amount…"
              aria-label="Search transactions"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Labeled label="From date">
            <DateInput
              className="w-40"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </Labeled>
          <Labeled label="To date">
            <DateInput
              className="w-40"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </Labeled>
          <Labeled label="From account">
            <FilterSelect
              value={fromAccount}
              onChange={setFromAccount}
              options={accounts?.from ?? []}
            />
          </Labeled>
          <Labeled label="To account">
            <FilterSelect
              value={toAccount}
              onChange={setToAccount}
              options={accounts?.to ?? []}
            />
          </Labeled>
          {(hasFilters || search) && (
            <Button
              variant="ghost"
              onClick={() => {
                setFromDate("")
                setToDate("")
                setToAccount(ALL)
                setFromAccount(ALL)
                setSearch("")
              }}
            >
              <XIcon className="size-4" />
              Clear
            </Button>
          )}
        </div>

        <div className="mt-3 overflow-hidden rounded-xl bg-[var(--board-inner)] shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--board-line)] hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Fee</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Remark</TableHead>
                <TableHead className="text-right">Amount in BDT</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-10 text-center">
                    <BrandLoader size="sm" className="mx-auto" />
                  </TableCell>
                </TableRow>
              ) : shown.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={10}
                    className="py-12 text-center text-sm text-muted-foreground"
                  >
                    {search.trim()
                      ? `Nothing matches “${search.trim()}”.`
                      : `No transactions${hasFilters ? " match these filters" : " yet"}.`}
                  </TableCell>
                </TableRow>
              ) : (
                shown.map((tx) => {
                  const pending = tx.status === "pending"
                  const rowFee = feeFor(tx)
                  return (
                    <TableRow
                      key={tx.id}
                      tabIndex={0}
                      aria-label={`View transaction of $${money(tx.amount)} to ${tx.toAccount}`}
                      onClick={() => setViewId(tx.id)}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault()
                          setViewId(tx.id)
                        }
                      }}
                      className={`cursor-pointer border-[var(--board-line)] outline-none hover:bg-[var(--board-panel)]/70 focus-visible:bg-[var(--board-panel)] ${
                        tx.isFee
                          ? "bg-red-500/[0.05]"
                          : pending
                            ? "bg-amber-500/[0.05]"
                            : ""
                      }`}
                    >
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {new Date(tx.date).toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          tx.isFee ? "text-red-600 dark:text-red-400" : ""
                        }`}
                      >
                        ${money(tx.amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {rowFee ? `$${money(rowFee)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {money(tx.rate)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <span className="inline-flex max-w-44 items-center gap-2">
                          <AccountDot name={tx.fromAccount} />
                          <span className="truncate">{tx.fromAccount}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        <span className="inline-flex max-w-52 items-center gap-2">
                          <AccountDot name={tx.toAccount} />
                          <span className="truncate">{tx.toAccount}</span>
                        </span>
                      </TableCell>
                      <TableCell className="max-w-48 truncate text-sm text-muted-foreground">
                        {tx.remark || "—"}
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          tx.isFee
                            ? "text-red-600 dark:text-red-400"
                            : "text-foreground"
                        }`}
                      >
                        ৳{money(tx.amount * tx.rate)}
                      </TableCell>
                      <TableCell>
                        {tx.isFee ? (
                          <Chip tone="red">Fee</Chip>
                        ) : pending ? (
                          <Chip tone="yellow">Pending</Chip>
                        ) : (
                          <Chip tone="lime">Approved</Chip>
                        )}
                      </TableCell>
                      <TableCell>
                        <div
                          className="flex items-center justify-end gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isAdmin && pending && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-emerald-600 hover:text-emerald-600"
                              title="Approve"
                              disabled={approve.isPending}
                              onClick={() => approve.mutate({ id: tx.id })}
                            >
                              <CheckIcon className="size-4" />
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-foreground"
                              title="Edit"
                              onClick={() => openEdit(tx)}
                            >
                              <PencilIcon className="size-4" />
                            </Button>
                          )}
                          {(isAdmin || pending) && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-red-500"
                              title={
                                isAdmin ? "Delete" : "Remove pending entry"
                              }
                              onClick={() => setDeleteId(tx.id)}
                            >
                              <Trash2Icon className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Panel>

      {/* Transaction details */}
      <Dialog open={!!viewTx} onOpenChange={(o) => !o && setViewId(null)}>
        <DialogContent className="max-w-md">
          {viewTx && (
            <TxDetails
              tx={viewTx}
              fee={feeFor(viewTx)}
              feePct={feePct}
              isAdmin={isAdmin}
              approving={approve.isPending}
              onApprove={() =>
                approve.mutate(
                  { id: viewTx.id },
                  { onSuccess: () => setViewId(null) },
                )
              }
              onEdit={() => {
                setViewId(null)
                openEdit(viewTx)
              }}
              onDelete={() => {
                setViewId(null)
                setDeleteId(viewTx.id)
              }}
              onClose={() => setViewId(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Edit dialog (admin) */}
      <Dialog open={!!editId} onOpenChange={(o) => !o && setEditId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit transaction</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Date">
              <DateInput
                required
                value={editForm.date}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </Labeled>
            <Labeled label="Amount">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={editForm.amount}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, amount: e.target.value }))
                }
              />
            </Labeled>
            <Labeled label="Rate (BDT)">
              <AutoInput
                type="number"
                value={editForm.rate}
                onChange={(v) => setEditForm((f) => ({ ...f, rate: v }))}
                options={accounts?.rates ?? []}
              />
            </Labeled>
            <Labeled label="From account">
              <AutoInput
                value={editForm.fromAccount}
                onChange={(v) => setEditForm((f) => ({ ...f, fromAccount: v }))}
                options={accounts?.from ?? []}
              />
            </Labeled>
            <Labeled label="To account">
              <AutoInput
                value={editForm.toAccount}
                onChange={(v) => setEditForm((f) => ({ ...f, toAccount: v }))}
                options={accounts?.to ?? []}
              />
            </Labeled>
            <Labeled label="Remark (optional)">
              <AutoInput
                value={editForm.remark}
                onChange={(v) => setEditForm((f) => ({ ...f, remark: v }))}
                options={accounts?.remarks ?? []}
              />
            </Labeled>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditId(null)}>
              Cancel
            </Button>
            <Button onClick={submitEdit} disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Withdraw fee dialog (admin) */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Withdraw fee</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Records the accrued fee as an exchange transaction. It counts as a
            normal transaction and is shown in{" "}
            <span className="font-medium text-red-600 dark:text-red-400">
              red
            </span>
            .
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Date">
              <DateInput
                required
                value={withdrawForm.date}
                onChange={(e) =>
                  setWithdrawForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </Labeled>
            <Labeled label="Amount (fee)">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={withdrawForm.amount}
                onChange={(e) =>
                  setWithdrawForm((f) => ({ ...f, amount: e.target.value }))
                }
              />
            </Labeled>
            <Labeled label="Rate (BDT)">
              <AutoInput
                type="number"
                value={withdrawForm.rate}
                onChange={(v) => setWithdrawForm((f) => ({ ...f, rate: v }))}
                options={accounts?.rates ?? []}
              />
            </Labeled>
            <Labeled label="From account">
              <AutoInput
                value={withdrawForm.fromAccount}
                onChange={(v) =>
                  setWithdrawForm((f) => ({ ...f, fromAccount: v }))
                }
                options={accounts?.from ?? []}
              />
            </Labeled>
            <Labeled label="To account">
              <AutoInput
                value={withdrawForm.toAccount}
                onChange={(v) =>
                  setWithdrawForm((f) => ({ ...f, toAccount: v }))
                }
                options={accounts?.to ?? []}
              />
            </Labeled>
            <Labeled label="Remark (optional)">
              <AutoInput
                value={withdrawForm.remark}
                onChange={(v) => setWithdrawForm((f) => ({ ...f, remark: v }))}
                options={accounts?.remarks ?? []}
              />
            </Labeled>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={submitWithdraw}
              disabled={withdrawFee.isPending}
            >
              {withdrawFee.isPending ? "Withdrawing…" : "Withdraw fee"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete transaction"
        description="Delete this exchange transaction? This cannot be undone."
        onConfirm={doDelete}
        loading={adminDelete.isPending || clientDelete.isPending}
      />
    </div>
  )
}

/* ------------------------------- helpers -------------------------------- */

function fmtDate(d: string | Date, time = false) {
  return new Date(d).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
  })
}

function TxDetails({
  tx,
  fee,
  feePct,
  isAdmin,
  approving,
  onApprove,
  onEdit,
  onDelete,
  onClose,
}: {
  tx: Tx
  fee: number
  feePct: number
  isAdmin: boolean
  approving: boolean
  onApprove: () => void
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const pending = tx.status === "pending"
  const bdt = tx.amount * tx.rate
  const rows: [string, React.ReactNode][] = [
    ["Date", fmtDate(tx.date)],
    ["Rate", `৳${money(tx.rate)} per $1`],
    [
      `Fee${fee ? ` (${money(feePct)}%)` : ""}`,
      fee ? `$${money(fee)}` : tx.isFee ? "This is a fee withdrawal" : "None",
    ],
    ...(fee
      ? ([["After fee", `$${money(tx.amount - fee)}`]] as [string, string][])
      : []),
    ["Remark", tx.remark || "—"],
    ...(tx.createdAt
      ? ([["Recorded", fmtDate(tx.createdAt, true)]] as [string, string][])
      : []),
    ...(tx.updatedAt &&
    tx.createdAt &&
    new Date(tx.updatedAt).getTime() - new Date(tx.createdAt).getTime() > 1000
      ? ([["Last edited", fmtDate(tx.updatedAt, true)]] as [string, string][])
      : []),
  ]

  return (
    <>
      <DialogHeader>
        <div className="flex items-center gap-2">
          <DialogTitle>Transaction details</DialogTitle>
          {tx.isFee ? (
            <Chip tone="red">Fee</Chip>
          ) : pending ? (
            <Chip tone="yellow">Pending</Chip>
          ) : (
            <Chip tone="lime">Approved</Chip>
          )}
        </div>
        <DialogDescription className="font-mono text-xs">
          Ref {tx.id.slice(-8).toUpperCase()}
        </DialogDescription>
      </DialogHeader>

      {/* Amount */}
      <div className="rounded-xl bg-[var(--board-panel)] p-4 text-center">
        <p
          className={`text-3xl font-semibold tracking-tight tabular-nums ${
            tx.isFee ? "text-red-600 dark:text-red-400" : "text-foreground"
          }`}
        >
          ${money(tx.amount)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          ৳{money(bdt)}
        </p>
      </div>

      {/* From → To */}
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 rounded-xl border border-[var(--board-line)] p-3">
          <p className="text-xs text-muted-foreground">From</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm font-medium">
            <AccountDot name={tx.fromAccount} />
            <span className="truncate" title={tx.fromAccount}>
              {tx.fromAccount}
            </span>
          </p>
        </div>
        <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 rounded-xl border border-[var(--board-line)] p-3">
          <p className="text-xs text-muted-foreground">To</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm font-medium">
            <AccountDot name={tx.toAccount} />
            <span className="truncate" title={tx.toAccount}>
              {tx.toAccount}
            </span>
          </p>
        </div>
      </div>

      {/* Facts */}
      <dl className="divide-y divide-[var(--board-line)] text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-4 py-2">
            <dt className="shrink-0 text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium break-words">{v}</dd>
          </div>
        ))}
      </dl>

      <DialogFooter className="gap-2 sm:justify-between">
        <div className="flex gap-2">
          {(isAdmin || pending) && (
            <Button
              variant="outline"
              className="text-red-600 hover:text-red-600 dark:text-red-400"
              onClick={onDelete}
            >
              <Trash2Icon className="size-4" />
              {isAdmin ? "Delete" : "Remove"}
            </Button>
          )}
          {isAdmin && (
            <Button variant="outline" onClick={onEdit}>
              <PencilIcon className="size-4" />
              Edit
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          {isAdmin && pending ? (
            <Button disabled={approving} onClick={onApprove}>
              <CheckIcon className="size-4" />
              {approving ? "Approving…" : "Approve"}
            </Button>
          ) : (
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </DialogFooter>
    </>
  )
}

function Labeled({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  )
}

const CHIP = {
  lime: "bg-lime-200 text-lime-900 dark:bg-lime-400/20 dark:text-lime-300",
  yellow:
    "bg-yellow-200 text-yellow-900 dark:bg-yellow-400/20 dark:text-yellow-200",
  red: "bg-red-200 text-red-900 dark:bg-red-500/20 dark:text-red-300",
  gray: "bg-[var(--board-track)] text-muted-foreground",
} as const

function Chip({
  tone,
  children,
}: {
  tone: keyof typeof CHIP
  children: React.ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ${CHIP[tone]}`}
    >
      {children}
    </span>
  )
}

const DOTS = [
  "bg-sky-500",
  "bg-violet-500",
  "bg-lime-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-teal-500",
]

/** Small colour dot so the same account is easy to spot down the list. */
function AccountDot({ name }: { name: string }) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <span className={`size-2 shrink-0 rounded-full ${DOTS[h % DOTS.length]}`} />
  )
}

function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string
  onChange: (v: string) => void
  options: string[]
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All accounts</SelectItem>
        {options.map((a) => (
          <SelectItem key={a} value={a}>
            {a}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Input with a styled suggestion dropdown of previously-used values. */
function AutoInput({
  value,
  onChange,
  options,
  placeholder,
  type = "text",
}: {
  value: string
  onChange: (v: string) => void
  options: string[]
  placeholder?: string
  type?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const ref = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase()
    const base = q
      ? options.filter(
          (o) => o.toLowerCase().includes(q) && o.toLowerCase() !== q,
        )
      : options
    return base.slice(0, 8)
  }, [options, value])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [open])

  const choose = (v: string) => {
    onChange(v)
    setOpen(false)
    setActive(-1)
  }

  return (
    <div ref={ref} className="relative">
      <Input
        value={value}
        type={type}
        step={type === "number" ? "0.01" : undefined}
        min={type === "number" ? 0 : undefined}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open && e.key === "ArrowDown") {
            setOpen(true)
            return
          }
          if (!filtered.length) return
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((a) => (a + 1) % filtered.length)
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((a) => (a <= 0 ? filtered.length - 1 : a - 1))
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault()
            choose(filtered[active])
          } else if (e.key === "Escape") {
            setOpen(false)
          }
        }}
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border bg-popover p-1 shadow-md">
          {filtered.map((o, i) => (
            <li key={o}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                className={`block w-full truncate rounded px-2 py-1.5 text-left text-sm text-foreground ${
                  i === active ? "bg-muted" : "hover:bg-muted"
                }`}
              >
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
