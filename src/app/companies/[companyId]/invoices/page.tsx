"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { trpc } from "@/lib/trpc/client"
import { Card, CardContent } from "@/components/ui/card"
import { ReceiptIcon, ArrowRightIcon } from "lucide-react"
import { formatInvoiceNumber } from "@/lib/invoice-number"
import { BrandLoader } from "@/components/brand-loader"

// Same status colours as the account-wide invoices page.
const statusMap: Record<string, { label: string; className: string }> = {
  unpaid: {
    label: "Unpaid",
    className:
      "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  },
  partially_paid: {
    label: "Partially paid",
    className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  },
  processing: {
    label: "Processing",
    className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  },
  paid: {
    label: "Paid",
    className:
      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  },
  rejected: {
    label: "Rejected",
    className: "bg-red-500/10 text-red-600 dark:text-red-400 ring-red-500/20",
  },
}

export default function InvoicesPage() {
  const params = useParams()
  const companyId =
    typeof params?.companyId === "string" ? params.companyId : ""
  const { data: invoices, isLoading } = trpc.invoices.list.useQuery(
    { organizationId: companyId },
    { enabled: !!companyId },
  )
  type EnrichedInvoice = NonNullable<typeof invoices>[number] & {
    item: { type: "service" | "package"; title: string } | null
  }

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Invoices
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          View and pay your invoices.
        </p>
      </div>

      {invoices?.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <ReceiptIcon className="size-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No payments yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {invoices?.map((inv) => {
            const st = statusMap[inv.status] ?? statusMap.unpaid
            const item = (inv as EnrichedInvoice).item
            return (
              <Link
                key={inv.id}
                href={`/companies/${companyId}/invoices/${inv.id}`}
                className="flex items-center justify-between rounded-xl border border-border p-4 transition-colors hover:bg-muted/50"
              >
                <div className="flex items-center gap-4">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
                    <ReceiptIcon className="size-5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <p className="text-sm font-medium text-foreground">
                        ${inv.amount}
                      </p>
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatInvoiceNumber(inv.number)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {inv.description || (item ? item.title : "Formation")} —{" "}
                      {new Date(inv.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${st.className}`}
                  >
                    {st.label}
                  </span>
                  <ArrowRightIcon className="size-4 text-muted-foreground" />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
