"use client"

import type { FormValues } from "../page"
import { trpc } from "@/lib/trpc/client"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Building2Icon,
  UserIcon,
  FileTextIcon,
  PackageIcon,
  SparklesIcon,
  GlobeIcon,
  StickyNoteIcon,
  ExternalLinkIcon,
  CheckCircle2Icon,
  ShieldCheckIcon,
} from "lucide-react"

interface StepReviewProps {
  data: FormValues
  note: string
  onNoteChange: (v: string) => void
}

type Tone = "sky" | "violet" | "emerald" | "amber"
const chip: Record<Tone, string> = {
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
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
  const { data: allStates } = trpc.usStates.list.useQuery(undefined, {
    enabled: data.country === "us",
  })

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

  const selectedState =
    data.country === "us"
      ? (allStates ?? []).find((s) => s.code === data.state)
      : undefined

  const packagePrice = selectedPackage?.price ?? 0
  const servicesTotal = selectedServices.reduce((sum, s) => sum + s.price, 0)
  const stateFee = selectedState?.fee ?? 0
  const grandTotal = packagePrice + servicesTotal + stateFee

  const director = data.director
  const companyItems: DetailItem[] = [
    {
      label: "Country",
      value:
        data.country === "uk"
          ? "United Kingdom"
          : data.country === "us"
            ? "United States"
            : "—",
    },
    { label: "Company Name", value: data.companyName || "—" },
    ...(data.country === "us"
      ? [
          {
            label: "State",
            value: selectedState
              ? `${selectedState.name} (${selectedState.code})`
              : "—",
          },
        ]
      : []),
    {
      label: "SIC Code",
      value: data.sicCode
        ? `${data.sicCode} — ${data.sicDescription || ""}`
        : "—",
      full: true,
    },
    { label: "Website", value: data.website || "—", full: true },
  ]

  const directorItems: DetailItem[] = [
    {
      label: "Full Name",
      value: director?.firstName
        ? `${director.firstName} ${director.lastName}`
        : "—",
    },
    { label: "Email", value: director?.email || "—" },
    { label: "Phone", value: director?.phone || "—" },
    { label: "Date of Birth", value: formatDob(director?.dateOfBirth) },
    {
      label: "Residential Address",
      value: director?.address || "—",
      full: true,
    },
  ]

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-600 dark:text-sky-400">
          Final step
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
          Review &amp; Place Order
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Please confirm everything below is correct before you place the order.
        </p>
      </div>

      <div className="space-y-5">
        <SectionCard icon={Building2Icon} tone="sky" title="Company details">
          <DetailGrid items={companyItems} />
        </SectionCard>

        <SectionCard icon={UserIcon} tone="violet" title="Director">
          <DetailGrid items={directorItems} />
        </SectionCard>

        <SectionCard icon={FileTextIcon} tone="emerald" title="Documents">
          <div className="divide-y divide-border">
            <DocRow label="Passport" url={data.passportUrl} />
            <DocRow label="Bank Statement" url={data.bankStatementUrl} />
          </div>
        </SectionCard>

        <SectionCard icon={PackageIcon} tone="amber" title="Formation Package">
          {selectedPackage ? (
            <div className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {selectedPackage.title}
                </p>
                {selectedPackage.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {selectedPackage.description}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-base font-semibold text-foreground">
                ${selectedPackage.price}
              </span>
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-muted-foreground">
              None selected
            </p>
          )}
        </SectionCard>

        <SectionCard icon={SparklesIcon} tone="sky" title="Additional Services">
          {selectedServices.length > 0 ? (
            <div className="divide-y divide-border">
              {selectedServices.map((svc) => (
                <div
                  key={svc.id}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {svc.title}
                    </p>
                    {svc.description && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {svc.description}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-foreground">
                    ${svc.price}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-muted-foreground">
              No additional services selected
            </p>
          )}
        </SectionCard>

        {wordpressOrders.length > 0 && (
          <SectionCard icon={GlobeIcon} tone="violet" title="Web development">
            <div className="divide-y divide-border">
              {wordpressOrders.map((o) => {
                const isCustom = o.wordpress.mode === "custom"
                return (
                  <div
                    key={o.serviceId}
                    className="flex items-center justify-between gap-4 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {o.service?.title ?? "WordPress website"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {isCustom
                          ? "Custom design — quoted after review"
                          : "Demo theme — billed separately"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-foreground">
                      {isCustom ? "Quoted" : `$${o.service?.price ?? 0}`}
                    </span>
                  </div>
                )
              })}
            </div>
          </SectionCard>
        )}

        {/* Note */}
        <SectionCard icon={StickyNoteIcon} tone="amber" title="Add a note">
          <div className="px-5 py-4">
            <Label htmlFor="formation-note" className="sr-only">
              Note
            </Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Anything we should know? Special instructions, preferred share
              structure, etc. (optional)
            </p>
            <Textarea
              id="formation-note"
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Write a note for our team…"
              rows={4}
            />
          </div>
        </SectionCard>

        {/* Total */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-50 to-violet-50 px-6 py-5 shadow-sm dark:from-sky-500/10 dark:to-violet-500/10">
          <div>
            <p className="text-base font-semibold text-foreground">
              Formation Total
            </p>
            {selectedState && (
              <p className="text-xs text-muted-foreground">
                Includes ${stateFee} {selectedState.name} state filing fee
              </p>
            )}
            {wordpressOrders.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Web development billed separately
              </p>
            )}
          </div>
          <span className="text-2xl font-bold tracking-tight text-foreground">
            ${grandTotal}
          </span>
        </div>

        {/* Terms */}
        <div
          data-neu="well"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-5 py-4"
        >
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            By placing this order, you agree to our{" "}
            <span className="font-medium text-foreground underline underline-offset-2">
              Terms of Service
            </span>{" "}
            and authorize us to file the company formation on your behalf.
          </p>
        </div>
      </div>
    </div>
  )
}

interface DetailItem {
  label: string
  value: string
  full?: boolean
}

function SectionCard({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: typeof Building2Icon
  tone: Tone
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <span
          className={`flex size-9 items-center justify-center rounded-lg ${chip[tone]}`}
        >
          <Icon className="size-5" />
        </span>
        <h3 className="font-semibold text-foreground">{title}</h3>
      </div>
      {children}
    </div>
  )
}

function DetailGrid({ items }: { items: DetailItem[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className={it.full ? "sm:col-span-2" : ""}>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {it.label}
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-foreground">
            {it.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function DocRow({ label, url }: { label: string; url?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <span className="text-sm font-medium text-foreground">{label}</span>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-sky-600 transition-colors hover:bg-muted dark:text-sky-400"
        >
          <CheckCircle2Icon className="size-4 text-emerald-500" />
          View
          <ExternalLinkIcon className="size-3.5" />
        </a>
      ) : (
        <span className="text-sm font-medium text-muted-foreground">—</span>
      )}
    </div>
  )
}
