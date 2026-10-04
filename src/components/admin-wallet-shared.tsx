"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ReceiptIcon,
  PlusIcon,
  MinusIcon,
} from "lucide-react"

export const statusBadge: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-500",
  approved: "bg-emerald-500/15 text-emerald-500",
  rejected: "bg-red-500/15 text-red-500",
}

export const typeMeta: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  topup: { label: "Top-up", icon: ArrowDownLeftIcon },
  payout: { label: "Payout", icon: ArrowUpRightIcon },
  invoice_payment: { label: "Invoice payment (wallet)", icon: ReceiptIcon },
  external_payment: { label: "Invoice payment (Bangla QR)", icon: ReceiptIcon },
}

/** Label a transaction, distinguishing admin adjustments and refunds. */
export function txLabel(tx: { type: string; method: string | null }) {
  if (tx.method === "refund") return "Refund"
  if (tx.method === "admin") {
    return tx.type === "topup" ? "Adjustment (added)" : "Adjustment (removed)"
  }
  return typeMeta[tx.type]?.label ?? tx.type
}

export const bankLabels: Record<string, string> = {
  accountName: "Account holder",
  accountNumber: "Account number",
  bankName: "Bank",
  branch: "Branch",
  routingNumber: "Routing number",
  swift: "SWIFT",
  iban: "IBAN",
}

/** The bits of a client the adjust dialog needs. */
export type AdjustClient = {
  userId: string
  name: string
  available: number
}

export function AdjustBalanceDialog({
  client,
  onClose,
}: {
  client: AdjustClient | null
  onClose: () => void
}) {
  const utils = trpc.useUtils()
  const [direction, setDirection] = useState<"add" | "remove">("add")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")

  const reset = () => {
    setDirection("add")
    setAmount("")
    setNote("")
  }

  const adjust = trpc.wallet.adjustBalance.useMutation({
    onSuccess: () => {
      utils.wallet.clientBalances.invalidate()
      utils.wallet.listAll.invalidate()
      utils.wallet.clientDetail.invalidate()
      toast.success("Balance updated")
      reset()
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  const submit = () => {
    if (!client) return
    const amt = parseFloat(amount)
    if (!amt || amt <= 0) {
      toast.error("Enter an amount greater than 0.")
      return
    }
    if (direction === "remove" && amt > client.available) {
      toast.error(
        `Can't remove more than the available balance ($${client.available.toFixed(2)}).`,
      )
      return
    }
    adjust.mutate({
      userId: client.userId,
      direction,
      amount: amt,
      note: note.trim() || undefined,
    })
  }

  return (
    <Dialog
      open={!!client}
      onOpenChange={(o) => {
        if (!o) {
          reset()
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        {client && (
          <>
            <DialogHeader>
              <DialogTitle>Adjust balance</DialogTitle>
              <DialogDescription>
                {client.name} · current available{" "}
                <span className="font-semibold text-foreground">
                  ${client.available.toFixed(2)}
                </span>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDirection("add")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border p-2.5 text-sm font-medium transition-colors ${
                    direction === "add"
                      ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600"
                      : "border-border text-muted-foreground hover:bg-muted/40"
                  }`}
                >
                  <PlusIcon className="size-4" />
                  Add funds
                </button>
                <button
                  type="button"
                  onClick={() => setDirection("remove")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border p-2.5 text-sm font-medium transition-colors ${
                    direction === "remove"
                      ? "border-red-500/50 bg-red-500/10 text-red-600"
                      : "border-border text-muted-foreground hover:bg-muted/40"
                  }`}
                >
                  <MinusIcon className="size-4" />
                  Remove funds
                </button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="adjust-amount">Amount (USD)</Label>
                <Input
                  id="adjust-amount"
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 50.00"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="adjust-note">Reason / note (optional)</Label>
                <Textarea
                  id="adjust-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Visible to the client on their transaction"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant={direction === "add" ? "default" : "destructive"}
                className="w-full"
                disabled={adjust.isPending}
                onClick={submit}
              >
                {adjust.isPending
                  ? "Working…"
                  : direction === "add"
                    ? "Add to balance"
                    : "Remove from balance"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
