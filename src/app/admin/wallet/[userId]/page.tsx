"use client"

import { Fragment, use, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import type { inferRouterOutputs } from "@trpc/server"
import type { AppRouter } from "@/lib/trpc/routers"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import {
  ArrowLeftIcon,
  WalletIcon,
  SlidersHorizontalIcon,
  CheckIcon,
  XIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "lucide-react"
import {
  statusBadge,
  typeMeta,
  txLabel,
  bankLabels,
  AdjustBalanceDialog,
} from "@/components/admin-wallet-shared"
import { BrandLoader } from "@/components/brand-loader"

type WalletTx = inferRouterOutputs<AppRouter>["wallet"]["listAll"][number]

export default function AdminClientWalletPage({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  const { userId } = use(params)
  const utils = trpc.useUtils()

  const { data: detail, isLoading } = trpc.wallet.clientDetail.useQuery({
    userId,
  })
  const { data: txs } = trpc.wallet.listAll.useQuery({ userId })

  const [adjustOpen, setAdjustOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [decision, setDecision] = useState<{
    tx: WalletTx
    action: "approve" | "reject"
  } | null>(null)
  const [adminNote, setAdminNote] = useState("")

  const invalidate = () => {
    utils.wallet.listAll.invalidate()
    utils.wallet.clientBalances.invalidate()
    utils.wallet.clientDetail.invalidate()
  }

  const approve = trpc.wallet.approve.useMutation({
    onSuccess: () => {
      invalidate()
      toast.success("Transaction approved")
      setDecision(null)
      setAdminNote("")
    },
    onError: (e) => toast.error(e.message),
  })
  const reject = trpc.wallet.reject.useMutation({
    onSuccess: () => {
      invalidate()
      toast.success("Transaction rejected")
      setDecision(null)
      setAdminNote("")
    },
    onError: (e) => toast.error(e.message),
  })

  const submitDecision = () => {
    if (!decision) return
    const input = { id: decision.tx.id, adminNote: adminNote || undefined }
    if (decision.action === "approve") approve.mutate(input)
    else reject.mutate(input)
  }

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <p className="text-sm text-muted-foreground">Client not found.</p>
      </div>
    )
  }

  const { user, balance } = detail
  const adjustClient = {
    userId: user.id,
    name: user.name,
    available: balance.available,
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          asChild
          className="size-9 shrink-0"
        >
          <Link href="/admin/wallet">
            <ArrowLeftIcon className="size-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight text-foreground">
            {user.name}
          </h1>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAdjustOpen(true)}>
          <SlidersHorizontalIcon className="size-3.5" />
          Adjust balance
        </Button>
      </div>

      {/* Balance summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Available</CardDescription>
            <CardTitle className="text-2xl">
              ${balance.available.toFixed(2)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Added</CardDescription>
            <CardTitle className="text-2xl">
              ${balance.added.toFixed(2)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Spent</CardDescription>
            <CardTitle className="text-2xl">
              ${balance.spent.toFixed(2)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending top-up</CardDescription>
            <CardTitle className="text-2xl">
              {balance.pendingTopup > 0
                ? `$${balance.pendingTopup.toFixed(2)}`
                : "—"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Transactions</CardTitle>
          <CardDescription>
            Every top-up, payout, invoice payment and refund on this wallet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!txs?.length ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <WalletIcon className="size-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                No transactions yet.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead className="hidden md:table-cell">
                    Reference
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {txs.map((tx) => {
                  const meta = typeMeta[tx.type] ?? typeMeta.topup
                  const bank = (tx.bankDetails ?? null) as Record<
                    string,
                    string
                  > | null
                  const isExpanded = expanded === tx.id
                  const isCredit = tx.type === "topup"
                  return (
                    <Fragment key={tx.id}>
                      <TableRow>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <meta.icon className="size-4 text-muted-foreground" />
                            {txLabel(tx)}
                          </div>
                        </TableCell>
                        <TableCell
                          className={`font-semibold ${
                            isCredit ? "text-emerald-600" : "text-foreground"
                          }`}
                        >
                          {isCredit ? "+" : "−"}${tx.amount.toFixed(2)}
                        </TableCell>
                        <TableCell className="hidden max-w-48 md:table-cell">
                          <p className="truncate text-sm text-muted-foreground">
                            {(tx.type === "invoice_payment" ||
                              tx.type === "external_payment") &&
                            tx.invoice ? (
                              <Link
                                href={`/admin/invoices/${tx.invoice.id}`}
                                className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                              >
                                Invoice #{tx.invoice.number}
                              </Link>
                            ) : (
                              (tx.method ?? "—")
                            )}
                            {tx.transactionId ? ` · ${tx.transactionId}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`${statusBadge[tx.status]} hover:${statusBadge[tx.status]} capitalize`}
                          >
                            {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {(bank || tx.note || tx.adminNote) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                title="Details"
                                onClick={() =>
                                  setExpanded(isExpanded ? null : tx.id)
                                }
                              >
                                {isExpanded ? (
                                  <ChevronUpIcon className="size-4" />
                                ) : (
                                  <ChevronDownIcon className="size-4" />
                                )}
                              </Button>
                            )}
                            {tx.status === "pending" && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-emerald-600"
                                  onClick={() =>
                                    setDecision({ tx, action: "approve" })
                                  }
                                >
                                  <CheckIcon className="size-3.5" />
                                  Approve
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-destructive"
                                  onClick={() =>
                                    setDecision({ tx, action: "reject" })
                                  }
                                >
                                  <XIcon className="size-3.5" />
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow className="bg-muted/30">
                          <TableCell colSpan={6}>
                            <div className="grid gap-2 py-1 sm:grid-cols-3">
                              {bank &&
                                Object.entries(bank)
                                  .filter(([, v]) => v)
                                  .map(([k, v]) => (
                                    <div key={k}>
                                      <p className="text-xs text-muted-foreground">
                                        {bankLabels[k] ?? k}
                                      </p>
                                      <p className="text-sm font-medium">{v}</p>
                                    </div>
                                  ))}
                              {tx.note && (
                                <div className="sm:col-span-3">
                                  <p className="text-xs text-muted-foreground">
                                    Client note
                                  </p>
                                  <p className="text-sm">{tx.note}</p>
                                </div>
                              )}
                              {tx.adminNote && (
                                <div className="sm:col-span-3">
                                  <p className="text-xs text-muted-foreground">
                                    Admin note
                                  </p>
                                  <p className="text-sm">{tx.adminNote}</p>
                                </div>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AdjustBalanceDialog
        client={adjustOpen ? adjustClient : null}
        onClose={() => setAdjustOpen(false)}
      />

      <Dialog
        open={!!decision}
        onOpenChange={(open) => {
          if (!open) {
            setDecision(null)
            setAdminNote("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          {decision && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {decision.action === "approve" ? "Approve" : "Reject"}{" "}
                  {(
                    typeMeta[decision.tx.type]?.label ?? "transaction"
                  ).toLowerCase()}{" "}
                  of ${decision.tx.amount.toFixed(2)}
                </DialogTitle>
                <DialogDescription>
                  {decision.tx.type === "topup"
                    ? decision.action === "approve"
                      ? "The amount will be credited to the client's wallet."
                      : "The top-up will be rejected and nothing is credited."
                    : decision.tx.type === "external_payment"
                      ? decision.action === "approve"
                        ? "Confirm you received this Bangla QR payment — the invoice will be credited by this amount."
                        : "Rejecting marks the payment as failed; the invoice will not be credited."
                      : decision.action === "approve"
                        ? "Approving deducts the amount from the client's wallet — make sure you've sent the money."
                        : "Rejecting unlocks the amount back into the client's available balance."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="wallet-admin-note">Note (optional)</Label>
                <Textarea
                  id="wallet-admin-note"
                  rows={2}
                  placeholder="Visible to the client"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button
                  variant={
                    decision.action === "approve" ? "default" : "destructive"
                  }
                  className="w-full"
                  disabled={approve.isPending || reject.isPending}
                  onClick={submitDecision}
                >
                  {approve.isPending || reject.isPending
                    ? "Working…"
                    : decision.action === "approve"
                      ? "Approve"
                      : "Reject"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
