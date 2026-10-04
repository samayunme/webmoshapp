"use client"

import type { FormValues } from "../page"
import { trpc } from "@/lib/trpc/client"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ExternalLinkIcon, CheckCircle2Icon } from "lucide-react"

interface StepReviewProps {
  data: FormValues
  note: string
  onNoteChange: (v: string) => void
}

const DOB_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

function formatDob(s?: string) {
  if (!s) return "—"
  const [y, m, d] = s.split("-")
  if (!y || !m || !d) return s
  return `${Number(d)} ${DOB_MONTHS[Number(m) - 1] ?? m} ${y}`
}

export function StepReview({ data, note, onNoteChange }: StepReviewProps) {
  const { data: allPackages } = trpc.packages.list.useQuery()
  const { data: allServices } = trpc.services.list.useQuery()

  const selectedPackage = (allPackages ?? []).find(
    (p) => p.id === data.packageId,
  )
  const selectedServices = (allServices ?? []).filter((s) =>
    data.serviceIds?.includes(s.id),
  )
  const wordpressOrders = (data.wordpressOrders ?? []).map((o) => ({
    ...o,
    service: (allServices ?? []).find((s) => s.id === o.serviceId),
  }))

  const packagePrice = selectedPackage?.price ?? 0
  const servicesTotal = selectedServices.reduce((sum, s) => sum + s.price, 0)
  const grandTotal = packagePrice + servicesTotal

  const director = data.director
  const companyRows = [
    {
      title: "Country",
      value:
        data.country === "uk"
          ? "United Kingdom"
          : data.country === "us"
            ? "United States"
            : "—",
    },
    { title: "Company Name", value: data.companyName || "—" },
    {
      title: "SIC Code",
      value: data.sicCode
        ? `${data.sicCode} — ${data.sicDescription || ""}`
        : "—",
    },
    { title: "Website", value: data.website || "—" },
  ]

  const directorRows = [
    {
      title: "Full Name",
      value: director?.firstName
        ? `${director.firstName} ${director.lastName}`
        : "—",
    },
    { title: "Email", value: director?.email || "—" },
    { title: "Phone", value: director?.phone || "—" },
    { title: "Date of Birth", value: formatDob(director?.dateOfBirth) },
    { title: "Residential Address", value: director?.address || "—" },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Review & Place Order</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review your company formation details before placing the order.
        </p>
      </div>

      {/* Company details */}
      <InfoCard title="Company details">
        {companyRows.map((s) => (
          <Row key={s.title} label={s.title} value={s.value} />
        ))}
      </InfoCard>

      {/* Director */}
      <InfoCard title="Director">
        {directorRows.map((s) => (
          <Row key={s.title} label={s.title} value={s.value} />
        ))}
      </InfoCard>

      {/* Documents */}
      <InfoCard title="Documents">
        <DocRow label="Passport" url={data.passportUrl} />
        <DocRow label="Bank Statement" url={data.bankStatementUrl} />
      </InfoCard>

      {/* Package summary */}
      <div className="rounded-xl border border-border">
        <div className="border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold">Formation Package</h3>
        </div>
        {selectedPackage ? (
          <div className="flex items-center justify-between px-5 py-3.5">
            <div>
              <span className="text-sm font-medium">
                {selectedPackage.title}
              </span>
              {selectedPackage.description && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedPackage.description}
                </p>
              )}
            </div>
            <span className="text-sm font-semibold">
              ${selectedPackage.price}
            </span>
          </div>
        ) : (
          <div className="px-5 py-3.5 text-sm text-muted-foreground">
            None selected
          </div>
        )}
      </div>

      {/* Services summary */}
      <div className="rounded-xl border border-border">
        <div className="border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold">Additional Services</h3>
        </div>
        {selectedServices.length > 0 ? (
          selectedServices.map((svc) => (
            <div
              key={svc.id}
              className="flex items-center justify-between px-5 py-3.5 border-b border-border last:border-b-0"
            >
              <div>
                <span className="text-sm font-medium">{svc.title}</span>
                {svc.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {svc.description}
                  </p>
                )}
              </div>
              <span className="text-sm font-semibold">${svc.price}</span>
            </div>
          ))
        ) : (
          <div className="px-5 py-3.5 text-sm text-muted-foreground">
            No additional services selected
          </div>
        )}
      </div>

      {/* WordPress — separate orders */}
      {wordpressOrders.length > 0 && (
        <div className="rounded-xl border border-border">
          <div className="border-b border-border px-5 py-3">
            <h3 className="text-sm font-semibold">Web development</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Each is placed as its own order with a separate invoice.
            </p>
          </div>
          {wordpressOrders.map((o) => {
            const isCustom = o.wordpress.mode === "custom"
            return (
              <div
                key={o.serviceId}
                className="flex items-center justify-between px-5 py-3.5 border-b border-border last:border-b-0"
              >
                <div>
                  <span className="text-sm font-medium">
                    {o.service?.title ?? "WordPress website"}
                  </span>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {isCustom
                      ? "Custom design — quoted after review"
                      : "Demo theme"}
                  </p>
                </div>
                <span className="text-sm font-semibold">
                  {isCustom ? "Quoted" : `$${o.service?.price ?? 0}`}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Total */}
      <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-5 py-4">
        <div>
          <span className="text-base font-semibold">Formation Total</span>
          {wordpressOrders.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Web development billed separately
            </p>
          )}
        </div>
        <span className="text-xl font-bold">${grandTotal}</span>
      </div>

      {/* Note to the team */}
      <div className="rounded-xl border border-border p-5">
        <Label htmlFor="formation-note" className="text-sm font-semibold">
          Add a note{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <p className="mb-2 mt-0.5 text-xs text-muted-foreground">
          Anything we should know? Special instructions, preferred share
          structure, etc.
        </p>
        <Textarea
          id="formation-note"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Write a note for our team…"
          rows={4}
        />
      </div>

      <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 px-5 py-4">
        <p className="text-sm text-muted-foreground">
          By placing this order, you agree to our{" "}
          <span className="underline underline-offset-2">Terms of Service</span>{" "}
          and authorize us to file the company formation on your behalf.
        </p>
      </div>
    </div>
  )
}

function InfoCard({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="border-b border-border bg-muted/30 px-5 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <div className="divide-y divide-border">{children}</div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-right text-sm font-medium">
        {value}
      </span>
    </div>
  )
}

function DocRow({ label, url }: { label: string; url?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          <CheckCircle2Icon className="size-4 text-emerald-500" />
          Uploaded
          <ExternalLinkIcon className="size-3.5" />
        </a>
      ) : (
        <span className="text-sm font-medium text-muted-foreground">—</span>
      )}
    </div>
  )
}
