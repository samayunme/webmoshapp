"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  DownloadIcon,
  UploadIcon,
  Loader2Icon,
  ImageIcon,
  XIcon,
  SaveIcon,
  RotateCcwIcon,
} from "lucide-react"
import { toast } from "sonner"

// The "biller profile" — the reusable branding/biller/footer fields that are
// saved to this browser and auto-loaded on every future bill. Per-bill fields
// (customer, amounts, invoice number/date, period) are deliberately excluded.
const PROFILE_FIELDS = [
  "logoUrl",
  "brandTagline",
  "documentTitle",
  "accentColor",
  "idLabel",
  "billerName",
  "vatRegNumber",
  "description",
  "packageName",
  "currencyPrefix",
  "currencyWord",
  "vatPercent",
  "previousBalance",
  "greetingTitle",
  "greetingSubtitle",
  "noteText",
  "supportPhone",
  "footerAddress",
  "footerEmail",
  "footerPhone",
] as const

const PROFILE_KEY = "webmosh:internet-bill-profile"

type BillForm = {
  // Branding
  logoUrl: string
  brandTagline: string
  documentTitle: string
  accentColor: string
  // Customer
  idLabel: string
  idValue: string
  customerName: string
  customerEmail: string
  customerAddress: string
  billPeriod: string
  // Biller
  billerName: string
  invoiceNumber: string
  invoiceDate: string
  vatRegNumber: string
  // Bill details
  description: string
  packageName: string
  total: string
  vatPercent: string
  previousBalance: string
  currencyPrefix: string
  currencyWord: string
  amountInWordsOverride: string
  // Messaging
  greetingTitle: string
  greetingSubtitle: string
  dueDate: string
  noteText: string
  // Footer
  supportPhone: string
  footerAddress: string
  footerEmail: string
  footerPhone: string
}

const initialForm: BillForm = {
  logoUrl: "",
  brandTagline: "",
  documentTitle: "Invoice",
  accentColor: "#8a2d3b",
  idLabel: "ACCOUNT ID",
  idValue: "",
  customerName: "",
  customerEmail: "",
  customerAddress: "",
  billPeriod: "",
  billerName: "",
  invoiceNumber: "",
  invoiceDate: "",
  vatRegNumber: "",
  description: "Monthly Subscription Fee",
  packageName: "",
  total: "",
  vatPercent: "5",
  previousBalance: "0",
  currencyPrefix: "TK.",
  currencyWord: "Taka",
  amountInWordsOverride: "",
  greetingTitle: "Thank you, for being with us!",
  greetingSubtitle: "We're glad to have you as a valued member.",
  dueDate: "",
  noteText: "",
  supportPhone: "",
  footerAddress: "",
  footerEmail: "",
  footerPhone: "",
}

/** Formats a Date as "12 Aug 2026". */
function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint ? <p className="text-[11px] text-muted-foreground/70">{hint}</p> : null}
    </div>
  )
}

export default function InternetBillsPage() {
  const [form, setForm] = useState<BillForm>(initialForm)
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const set = <K extends keyof BillForm>(key: K, value: BillForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  // Load the saved biller profile (this browser) on first mount.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROFILE_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<BillForm>
      setForm((f) => {
        const next = { ...f }
        for (const key of PROFILE_FIELDS) {
          const v = saved[key]
          if (typeof v === "string") next[key] = v
        }
        return next
      })
    } catch {
      // ignore malformed/absent profile
    }
  }, [])

  function saveProfile() {
    const profile: Partial<BillForm> = {}
    for (const key of PROFILE_FIELDS) profile[key] = form[key]
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
      toast.success("Saved as your default biller")
    } catch {
      toast.error("Couldn't save default")
    }
  }

  function clearProfile() {
    try {
      localStorage.removeItem(PROFILE_KEY)
    } catch {
      // ignore
    }
    setForm((f) => {
      const next = { ...f }
      for (const key of PROFILE_FIELDS) next[key] = initialForm[key]
      return next
    })
    toast.success("Default cleared")
  }

  const totals = useMemo(() => {
    const total = Number(form.total) || 0
    const vatPercent = Number(form.vatPercent) || 0
    const prev = Number(form.previousBalance) || 0
    const net = vatPercent > 0 ? total / (1 + vatPercent / 100) : total
    const vat = total - net
    const payable = total + prev
    const fmt = (n: number) =>
      `${form.currencyPrefix} ${n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`.trim()
    return {
      net: fmt(net),
      vat: fmt(vat),
      total: fmt(total),
      payable: fmt(payable),
    }
  }, [form.total, form.vatPercent, form.previousBalance, form.currencyPrefix])

  // A single calendar input — the due date — drives every date on the bill:
  //   bill period = (due − 1 month) → due,  invoice date = due − 4 days.
  const [dueDateISO, setDueDateISO] = useState("")

  const dates = useMemo(() => {
    const empty = { due: "", invoice: "", period: "", mm: "", yyyy: "" }
    if (!dueDateISO) return empty
    const due = new Date(`${dueDateISO}T00:00:00`)
    if (Number.isNaN(due.getTime())) return empty
    const invoice = new Date(due)
    invoice.setDate(invoice.getDate() - 4)
    const start = new Date(due)
    const dueDay = start.getDate()
    start.setMonth(start.getMonth() - 1)
    // Month-end clamp: e.g. 31 Mar − 1 month has no 31 Feb, so JS rolls into
    // March — pull it back to the last day of the intended month instead.
    if (start.getDate() !== dueDay) start.setDate(0)
    return {
      due: fmtDate(due),
      invoice: fmtDate(invoice),
      period: `${fmtDate(start)} - ${fmtDate(due)}`,
      mm: String(invoice.getMonth() + 1).padStart(2, "0"),
      yyyy: String(invoice.getFullYear()),
    }
  }, [dueDateISO])

  // Invoice number = Client ID / invoice month / invoice year (e.g.
  // 883766/08/2026) — the month/year come from the derived invoice date.
  const [manualInvoiceNumber, setManualInvoiceNumber] = useState(false)

  const computedInvoiceNumber = useMemo(() => {
    const id = form.idValue.trim()
    if (!id || !dates.mm) return ""
    return `${id}/${dates.mm}/${dates.yyyy}`
  }, [form.idValue, dates.mm, dates.yyyy])

  const effectiveInvoiceNumber = manualInvoiceNumber
    ? form.invoiceNumber
    : computedInvoiceNumber

  async function handleLogo(file: File) {
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("internet-bill-logo", file)
      const res = await fetch("/api/upload", { method: "POST", body: fd })
      const json = (await res.json()) as {
        files?: { url: string }[]
        error?: string
      }
      if (!res.ok || !json.files?.[0]?.url) {
        throw new Error(json.error || "Upload failed")
      }
      set("logoUrl", json.files[0].url)
      toast.success("Logo uploaded")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const canGenerate =
    form.billerName.trim().length > 0 &&
    form.customerName.trim().length > 0 &&
    !generating

  async function generate() {
    if (!canGenerate) {
      toast.error("Biller name and customer name are required")
      return
    }
    setGenerating(true)
    try {
      const payload = {
        ...form,
        dueDate: dates.due,
        invoiceDate: dates.invoice,
        billPeriod: dates.period,
        invoiceNumber: effectiveInvoiceNumber,
        total: Number(form.total) || 0,
        vatPercent: Number(form.vatPercent) || 0,
        previousBalance: Number(form.previousBalance) || 0,
      }
      const res = await fetch("/api/internet-bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        throw new Error((await res.text()) || "Failed to generate bill")
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      const safe =
        (effectiveInvoiceNumber || form.customerName || "bill")
          .replace(/[^a-z0-9]+/gi, "-")
          .replace(/^-+|-+$/g, "")
          .toLowerCase() || "bill"
      a.download = `bill-${safe}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("Bill generated")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to generate bill")
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            Internet Bills
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fill in the details and generate a subscription bill PDF. Every
            field — including branding and logo — is yours to set.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" onClick={saveProfile} title="Remember the biller, branding & footer fields on this browser">
            <SaveIcon className="size-4" />
            Save as default
          </Button>
          <Button onClick={generate} disabled={!canGenerate}>
            {generating ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon className="size-4" />
            )}
            {generating ? "Generating…" : "Generate & download"}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <SaveIcon className="size-3.5 shrink-0" />
        <span>
          Fill in your biller, branding &amp; footer once, then{" "}
          <span className="font-medium text-foreground">Save as default</span> —
          they&apos;ll auto-load on every future bill. Customer and amount fields
          stay blank each time.
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 shrink-0 text-xs"
          onClick={clearProfile}
        >
          <RotateCcwIcon className="size-3.5" />
          Reset
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Branding */}
        <Card>
          <CardHeader>
            <CardTitle>Branding</CardTitle>
            <CardDescription>
              The logo, name, and colours that appear on the bill.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Logo">
              <div className="flex items-center gap-3">
                <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
                  {form.logoUrl ? (
                    <Image
                      src={form.logoUrl}
                      alt="Logo"
                      width={64}
                      height={64}
                      className="size-full object-contain"
                      unoptimized
                    />
                  ) : (
                    <ImageIcon className="size-6 text-muted-foreground/40" />
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleLogo(file)
                      e.target.value = ""
                    }}
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                    >
                      {uploading ? (
                        <Loader2Icon className="size-4 animate-spin" />
                      ) : (
                        <UploadIcon className="size-4" />
                      )}
                      {uploading ? "Uploading…" : "Upload logo"}
                    </Button>
                    {form.logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => set("logoUrl", "")}
                      >
                        <XIcon className="size-4" />
                        Remove
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground/70">
                    PNG or SVG with transparent background works best.
                  </p>
                </div>
              </div>
            </Field>

            <Field
              label="Brand tagline"
              hint="Shown under the logo and in the footer."
            >
              <Input
                value={form.brandTagline}
                onChange={(e) => set("brandTagline", e.target.value)}
                placeholder="A Brand of Your Company Ltd."
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Document title">
                <Input
                  value={form.documentTitle}
                  onChange={(e) => set("documentTitle", e.target.value)}
                  placeholder="Invoice"
                />
              </Field>
              <Field label="Accent colour" hint="Headline & total colour.">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) => set("accentColor", e.target.value)}
                    className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-1"
                    aria-label="Accent colour"
                  />
                  <Input
                    value={form.accentColor}
                    onChange={(e) => set("accentColor", e.target.value)}
                    className="font-mono"
                  />
                </div>
              </Field>
            </div>
          </CardContent>
        </Card>

        {/* Biller */}
        <Card>
          <CardHeader>
            <CardTitle>Biller</CardTitle>
            <CardDescription>Who is issuing this bill.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Biller name *">
              <Input
                value={form.billerName}
                onChange={(e) => set("billerName", e.target.value)}
                placeholder="Your Company"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Invoice number">
                {manualInvoiceNumber ? (
                  <Input
                    value={form.invoiceNumber}
                    onChange={(e) => set("invoiceNumber", e.target.value)}
                    placeholder="000000/08/2026"
                  />
                ) : (
                  <Input
                    value={computedInvoiceNumber}
                    readOnly
                    disabled
                    className="font-mono"
                    placeholder="Enter Client ID to auto-generate"
                  />
                )}
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground/70">
                    {manualInvoiceNumber
                      ? "Manual entry"
                      : "Auto: Client ID / month / year"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setManualInvoiceNumber((v) => !v)}
                    className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    {manualInvoiceNumber ? "Use auto number" : "Enter manually"}
                  </button>
                </div>
              </Field>
              <Field
                label="Invoice date"
                hint="Auto: 4 days before the due date."
              >
                <Input
                  value={dates.invoice}
                  readOnly
                  disabled
                  placeholder="Set the due date"
                />
              </Field>
            </div>
            <Field label="VAT reg number">
              <Input
                value={form.vatRegNumber}
                onChange={(e) => set("vatRegNumber", e.target.value)}
                placeholder="00000000000"
              />
            </Field>
          </CardContent>
        </Card>

        {/* Customer */}
        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
            <CardDescription>Who is being billed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Account ID label" hint="Label for the ID row.">
                <Input
                  value={form.idLabel}
                  onChange={(e) => set("idLabel", e.target.value)}
                  placeholder="ACCOUNT ID"
                />
              </Field>
              <Field label="Account / Client ID">
                <Input
                  value={form.idValue}
                  onChange={(e) => set("idValue", e.target.value)}
                  placeholder="883766"
                />
              </Field>
            </div>
            <Field label="Customer name *">
              <Input
                value={form.customerName}
                onChange={(e) => set("customerName", e.target.value)}
                placeholder="MD Shoel Rana"
              />
            </Field>
            <Field label="Customer email">
              <Input
                value={form.customerEmail}
                onChange={(e) => set("customerEmail", e.target.value)}
                placeholder="customer@example.com"
              />
            </Field>
            <Field label="Customer address">
              <Textarea
                rows={2}
                value={form.customerAddress}
                onChange={(e) => set("customerAddress", e.target.value)}
                placeholder="House-706, ..."
              />
            </Field>
            <Field
              label="Bill period"
              hint="Auto: one month before the due date → due date."
            >
              <Input
                value={dates.period}
                readOnly
                disabled
                placeholder="Set the due date"
              />
            </Field>
          </CardContent>
        </Card>

        {/* Bill details */}
        <Card>
          <CardHeader>
            <CardTitle>Bill details</CardTitle>
            <CardDescription>
              Enter the tax-inclusive total; net and VAT are computed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Description">
              <Input
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Monthly Subscription Fee"
              />
            </Field>
            <Field label="Package">
              <Input
                value={form.packageName}
                onChange={(e) => set("packageName", e.target.value)}
                placeholder="125 Mbps Unlimited"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Currency prefix">
                <Input
                  value={form.currencyPrefix}
                  onChange={(e) => set("currencyPrefix", e.target.value)}
                  placeholder="TK."
                />
              </Field>
              <Field label="Total (incl. VAT)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.total}
                  onChange={(e) => set("total", e.target.value)}
                  placeholder="1999"
                />
              </Field>
              <Field label="VAT %">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.vatPercent}
                  onChange={(e) => set("vatPercent", e.target.value)}
                  placeholder="5"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Previous balance">
                <Input
                  type="number"
                  step="0.01"
                  value={form.previousBalance}
                  onChange={(e) => set("previousBalance", e.target.value)}
                  placeholder="0"
                />
              </Field>
              <Field label="Currency in words">
                <Input
                  value={form.currencyWord}
                  onChange={(e) => set("currencyWord", e.target.value)}
                  placeholder="Taka"
                />
              </Field>
            </div>
            <Field
              label="Amount in words (override)"
              hint="Leave blank to auto-generate from the total payable."
            >
              <Input
                value={form.amountInWordsOverride}
                onChange={(e) => set("amountInWordsOverride", e.target.value)}
                placeholder="Auto-generated"
              />
            </Field>

            {/* Live computed preview */}
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <div className="flex justify-between py-0.5">
                <span className="text-muted-foreground">Net price</span>
                <span className="font-medium">{totals.net}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-muted-foreground">
                  VAT ({Number(form.vatPercent) || 0}%)
                </span>
                <span className="font-medium">{totals.vat}</span>
              </div>
              <div className="mt-1 flex justify-between border-t border-border pt-1.5">
                <span className="font-semibold">Total payable</span>
                <span className="font-bold">{totals.payable}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Messaging & footer */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Messaging &amp; footer</CardTitle>
            <CardDescription>
              Greeting, due date, note, and footer contact details.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Greeting title">
              <Input
                value={form.greetingTitle}
                onChange={(e) => set("greetingTitle", e.target.value)}
                placeholder="Thank you, for being with us!"
              />
            </Field>
            <Field
              label="Due date"
              hint={
                dates.due
                  ? `Shows as “${dates.due}” · sets bill period & invoice date`
                  : "Pick from the calendar — drives every date on the bill."
              }
            >
              <Input
                type="date"
                value={dueDateISO}
                onChange={(e) => setDueDateISO(e.target.value)}
              />
            </Field>
            <Field label="Greeting subtitle">
              <Input
                value={form.greetingSubtitle}
                onChange={(e) => set("greetingSubtitle", e.target.value)}
                placeholder="We're glad to have you as a valued member."
              />
            </Field>
            <Field label="24/7 support phone">
              <Input
                value={form.supportPhone}
                onChange={(e) => set("supportPhone", e.target.value)}
                placeholder="09642363693"
              />
            </Field>
            <Field
              label="Footer address"
              hint="Press Enter to split it onto multiple lines."
            >
              <Textarea
                rows={2}
                value={form.footerAddress}
                onChange={(e) => set("footerAddress", e.target.value)}
                placeholder={"Uday Tower, Level 12, 57 & 57/A,\nGulshan Avenue, Dhaka-1212."}
              />
            </Field>
            <Field label="Footer email">
              <Input
                value={form.footerEmail}
                onChange={(e) => set("footerEmail", e.target.value)}
                placeholder="info@company.com"
              />
            </Field>
            <Field label="Footer phone / fax">
              <Input
                value={form.footerPhone}
                onChange={(e) => set("footerPhone", e.target.value)}
                placeholder="Phone: +88 02 9882314, Fax: +88 0992732"
              />
            </Field>
            <Field label="Note" hint="Small print at the bottom of the bill.">
              <Input
                value={form.noteText}
                onChange={(e) => set("noteText", e.target.value)}
                placeholder="Note: Cheque in favour of ..."
              />
            </Field>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={generate} disabled={!canGenerate} size="lg">
          {generating ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <DownloadIcon className="size-4" />
          )}
          {generating ? "Generating…" : "Generate & download bill"}
        </Button>
      </div>
    </div>
  )
}
