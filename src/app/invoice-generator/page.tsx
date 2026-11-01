"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  PlusIcon,
  Trash2Icon,
  DownloadIcon,
  ImagePlusIcon,
  RefreshCwIcon,
  XIcon,
  RotateCcwIcon,
  Loader2Icon,
  CheckIcon,
} from "lucide-react"
import {
  type InvoiceData,
  type InvoiceLineItem,
  type InvoiceLabels,
  CURRENCIES,
  THEMES,
  DEFAULT_LABELS,
  currencySymbol,
  themeAccent,
  computeTotals,
  formatMoney,
  emptyInvoice,
  uid,
} from "@/lib/invoice"
import { downloadInvoicePdf } from "@/lib/invoice-generator-pdf"
import { InvoiceDatePicker } from "@/components/invoice-date-picker"
import { WebmoshFooter } from "@/components/webmosh-footer"

const STORAGE_KEY = "webmosh-invoice-generator"
const DEFAULT_KEY = "webmosh-invoice-default"

export default function InvoiceGeneratorPage() {
  const [data, setData] = useState<InvoiceData>(emptyInvoice)
  const [downloadState, setDownloadState] = useState<
    "idle" | "working" | "done"
  >("idle")
  const [defaultState, setDefaultState] = useState<"idle" | "saving" | "saved">(
    "idle",
  )
  const logoInputRef = useRef<HTMLInputElement>(null)

  // Restore the last draft (per-browser convenience only).
  useEffect(() => {
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(DEFAULT_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        setData({
          ...emptyInvoice(),
          ...parsed,
          labels: { ...DEFAULT_LABELS, ...(parsed.labels ?? {}) },
        })
      }
    } catch {}
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {}
  }, [data])

  const set = (patch: Partial<InvoiceData>) =>
    setData((d) => ({ ...d, ...patch }))
  const setLabel = (key: keyof InvoiceLabels, value: string) =>
    setData((d) => ({ ...d, labels: { ...d.labels, [key]: value } }))
  const setItem = (id: string, patch: Partial<InvoiceLineItem>) =>
    setData((d) => ({
      ...d,
      items: d.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }))
  const addItem = () =>
    setData((d) => ({
      ...d,
      items: [...d.items, { id: uid(), description: "", quantity: 1, rate: 0 }],
    }))
  const removeItem = (id: string) =>
    setData((d) => ({
      ...d,
      items:
        d.items.length > 1 ? d.items.filter((it) => it.id !== id) : d.items,
    }))

  const onLogo = (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo must be under 5 MB")
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const src = String(reader.result)
      // Downscale so the logo stays small enough to persist in localStorage
      // (and embeds cleanly in the PDF). Keeps transparency via PNG.
      const img = new window.Image()
      img.onload = () => {
        const maxDim = 480
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement("canvas")
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          set({ logo: src })
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        set({ logo: canvas.toDataURL("image/png") })
      }
      img.onerror = () => set({ logo: src })
      img.src = src
    }
    reader.readAsDataURL(file)
  }

  const reset = () => {
    if (!confirm("Start a new invoice? This clears the current one.")) return
    // Start from the saved default (logo + details) if one exists, else blank.
    try {
      const def = localStorage.getItem(DEFAULT_KEY)
      if (def) {
        const parsed = JSON.parse(def)
        setData({
          ...emptyInvoice(),
          ...parsed,
          labels: { ...DEFAULT_LABELS, ...(parsed.labels ?? {}) },
        })
        return
      }
    } catch {}
    setData(emptyInvoice())
  }

  const saveDefault = async () => {
    setDefaultState("saving")
    try {
      // Brief delay so the loading state is visible (the write itself is sync).
      await new Promise((r) => setTimeout(r, 450))
      // Saves the whole invoice — logo, addresses, items, notes, theme — to
      // this browser so new invoices (via Reset) start from it.
      localStorage.setItem(DEFAULT_KEY, JSON.stringify(data))
      setDefaultState("saved")
      toast.success("Default saved to this browser")
      setTimeout(() => setDefaultState("idle"), 2200)
    } catch {
      setDefaultState("idle")
      toast.error("Could not save — the logo may be too large for the browser")
    }
  }

  const download = async () => {
    setDownloadState("working")
    try {
      await downloadInvoicePdf(data)
      setDownloadState("done")
      toast.success("Invoice PDF downloaded")
      setTimeout(() => setDownloadState("idle"), 2200)
    } catch (e) {
      console.error(e)
      setDownloadState("idle")
      toast.error("Could not generate the PDF")
    }
  }

  const totals = computeTotals(data)
  const sym = currencySymbol(data.currency)
  const fmt = (n: number) => formatMoney(n, data.currency)
  const accent = themeAccent(data.theme)

  return (
    <div className="invoice-surface min-h-dvh bg-gradient-to-b from-slate-100 to-slate-200/60 text-slate-900">
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Paper */}
          <div className="min-w-0 flex-1">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-10">
              {/* Header: logo + title */}
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  {data.logo ? (
                    <div className="group relative w-fit">
                      {/* biome-ignore lint/performance/noImgElement: user-uploaded data URL */}
                      <img
                        src={data.logo}
                        alt="Logo"
                        className="max-h-24 max-w-[200px] rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => set({ logo: null })}
                        className="absolute -right-2 -top-2 hidden size-6 items-center justify-center rounded-full bg-slate-900 text-white group-hover:flex"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="flex h-28 w-52 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 text-slate-400 transition-colors hover:border-slate-300 hover:bg-slate-50"
                    >
                      <ImagePlusIcon className="size-5" />
                      <span className="text-sm font-medium">Add Your Logo</span>
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) =>
                      e.target.files?.[0] && onLogo(e.target.files[0])
                    }
                  />
                </div>

                <div className="sm:text-right">
                  <input
                    value={data.title}
                    onChange={(e) => set({ title: e.target.value })}
                    style={{ color: accent }}
                    className="w-full bg-transparent text-right text-4xl font-extrabold uppercase tracking-tight outline-none placeholder:text-slate-300 sm:w-64"
                    placeholder="INVOICE"
                  />
                  <div className="inv-group mt-3 flex items-center justify-end gap-1 rounded-lg border border-slate-200 px-3 py-1.5">
                    <span className="text-slate-400">#</span>
                    <input
                      value={data.number}
                      onChange={(e) => set({ number: e.target.value })}
                      className="w-full bg-transparent text-right outline-none"
                      placeholder="1"
                    />
                  </div>
                </div>
              </div>

              {/* From + meta */}
              <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2">
                <div className="space-y-4">
                  <Area
                    value={data.from}
                    onChange={(v) => set({ from: v })}
                    placeholder="Who is this from?"
                    rows={3}
                    className="inv-firstline"
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <SectionLabel
                        value={data.labels.billTo}
                        onChange={(v) => setLabel("billTo", v)}
                      />
                      <Area
                        value={data.billTo}
                        onChange={(v) => set({ billTo: v })}
                        placeholder="Who is this to?"
                        rows={3}
                        className="inv-firstline"
                      />
                    </div>
                    <div>
                      <SectionLabel
                        value={data.labels.shipTo}
                        onChange={(v) => setLabel("shipTo", v)}
                      />
                      <Area
                        value={data.shipTo}
                        onChange={(v) => set({ shipTo: v })}
                        placeholder="(optional)"
                        rows={3}
                        className="inv-firstline"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 lg:pl-8">
                  <MetaRow
                    label={data.labels.date}
                    onLabelChange={(v) => setLabel("date", v)}
                    value={data.date}
                    onChange={(v) => set({ date: v })}
                    kind="calendar"
                  />
                  <MetaRow
                    label={data.labels.paymentTerms}
                    onLabelChange={(v) => setLabel("paymentTerms", v)}
                    value={data.paymentTerms}
                    onChange={(v) => set({ paymentTerms: v })}
                    placeholder="e.g. Net 30"
                  />
                  <MetaRow
                    label={data.labels.dueDate}
                    onLabelChange={(v) => setLabel("dueDate", v)}
                    value={data.dueDate}
                    onChange={(v) => set({ dueDate: v })}
                    kind="calendar"
                  />
                  <MetaRow
                    label={data.labels.poNumber}
                    onLabelChange={(v) => setLabel("poNumber", v)}
                    value={data.poNumber}
                    onChange={(v) => set({ poNumber: v })}
                    placeholder="Optional"
                  />
                </div>
              </div>

              {/* Items */}
              <div className="mt-8 overflow-hidden rounded-xl border border-slate-200">
                <div
                  style={{ backgroundColor: accent }}
                  className="grid grid-cols-[1fr_90px_120px_120px_36px] items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-white"
                >
                  <span>Item</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Rate</span>
                  <span className="text-right">Amount</span>
                  <span />
                </div>
                <div className="divide-y divide-slate-100">
                  {data.items.map((it) => {
                    const amount = (it.quantity || 0) * (it.rate || 0)
                    return (
                      <div
                        key={it.id}
                        className="group grid grid-cols-[1fr_90px_120px_120px_36px] items-center gap-2 px-4 py-2"
                      >
                        <input
                          value={it.description}
                          onChange={(e) =>
                            setItem(it.id, { description: e.target.value })
                          }
                          placeholder="Description of item/service…"
                          className="w-full rounded-md bg-transparent px-2 py-1.5 outline-none placeholder:text-slate-400 hover:bg-slate-50 focus:bg-slate-50 focus:ring-1 focus:ring-slate-300"
                        />
                        <input
                          type="number"
                          min={0}
                          value={it.quantity}
                          onChange={(e) =>
                            setItem(it.id, { quantity: Number(e.target.value) })
                          }
                          className="w-full rounded-md bg-transparent px-2 py-1.5 text-right outline-none hover:bg-slate-50 focus:bg-slate-50 focus:ring-1 focus:ring-slate-300"
                        />
                        <div className="inv-group flex items-center rounded-md hover:bg-slate-50 focus-within:bg-slate-50">
                          <span className="pl-2 text-slate-400">{sym}</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={it.rate}
                            onChange={(e) =>
                              setItem(it.id, { rate: Number(e.target.value) })
                            }
                            className="w-full bg-transparent px-1 py-1.5 text-right outline-none"
                          />
                        </div>
                        <span className="px-2 text-right text-sm font-medium tabular-nums">
                          {fmt(amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(it.id)}
                          className="flex size-7 items-center justify-center rounded-md text-slate-300 opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
                          title="Remove"
                        >
                          <Trash2Icon className="size-4" />
                        </button>
                      </div>
                    )
                  })}
                </div>
                <button
                  type="button"
                  onClick={addItem}
                  className="flex w-full items-center justify-center gap-1.5 bg-slate-50 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
                >
                  <PlusIcon className="size-4" />
                  Line Item
                </button>
              </div>

              {/* Notes/Terms + Totals */}
              <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <SectionLabel
                      value={data.labels.notes}
                      onChange={(v) => setLabel("notes", v)}
                    />
                    <Area
                      value={data.notes}
                      onChange={(v) => set({ notes: v })}
                      placeholder="Notes — any relevant information not already covered"
                      rows={3}
                    />
                  </div>
                  <div>
                    <SectionLabel
                      value={data.labels.terms}
                      onChange={(v) => setLabel("terms", v)}
                    />
                    <Area
                      value={data.terms}
                      onChange={(v) => set({ terms: v })}
                      placeholder="Terms and conditions — late fees, payment methods, delivery schedule"
                      rows={3}
                    />
                  </div>
                </div>

                <div className="space-y-3 lg:pl-8">
                  <TotalRow label="Subtotal" value={fmt(totals.subtotal)} />

                  {/* Discount */}
                  <AdjustmentRow
                    label="Discount"
                    adj={data.discount}
                    onToggle={() =>
                      set({
                        discount: {
                          ...data.discount,
                          enabled: !data.discount.enabled,
                        },
                      })
                    }
                    onValue={(value) =>
                      set({ discount: { ...data.discount, value } })
                    }
                    onPercent={(isPercent) =>
                      set({ discount: { ...data.discount, isPercent } })
                    }
                    sym={sym}
                  />

                  {/* Tax */}
                  <AdjustmentRow
                    label="Tax"
                    adj={data.tax}
                    onToggle={() =>
                      set({ tax: { ...data.tax, enabled: !data.tax.enabled } })
                    }
                    onValue={(value) => set({ tax: { ...data.tax, value } })}
                    onPercent={(isPercent) =>
                      set({ tax: { ...data.tax, isPercent } })
                    }
                    sym={sym}
                  />

                  {/* Shipping */}
                  {data.shipping.enabled ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-slate-600">Shipping</span>
                      <div className="flex items-center gap-1.5">
                        <div className="inv-group flex items-center rounded-md border border-slate-200">
                          <span className="pl-2 text-slate-400">{sym}</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={data.shipping.value}
                            onChange={(e) =>
                              set({
                                shipping: {
                                  ...data.shipping,
                                  value: Number(e.target.value),
                                },
                              })
                            }
                            className="w-24 bg-transparent px-1 py-1.5 text-right outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            set({ shipping: { enabled: false, value: 0 } })
                          }
                          className="text-slate-300 hover:text-red-500"
                        >
                          <XIcon className="size-4" />
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Add links */}
                  <div className="flex gap-4 text-sm font-medium text-emerald-600">
                    {!data.tax.enabled && (
                      <button
                        type="button"
                        onClick={() =>
                          set({ tax: { ...data.tax, enabled: true } })
                        }
                        className="hover:underline"
                      >
                        + Tax
                      </button>
                    )}
                    {!data.discount.enabled && (
                      <button
                        type="button"
                        onClick={() =>
                          set({ discount: { ...data.discount, enabled: true } })
                        }
                        className="hover:underline"
                      >
                        + Discount
                      </button>
                    )}
                    {!data.shipping.enabled && (
                      <button
                        type="button"
                        onClick={() =>
                          set({ shipping: { ...data.shipping, enabled: true } })
                        }
                        className="hover:underline"
                      >
                        + Shipping
                      </button>
                    )}
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold">Total</span>
                      <span className="text-base font-bold tabular-nums">
                        {fmt(totals.total)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-600">Amount Paid</span>
                    <div className="inv-group flex items-center rounded-md border border-slate-200">
                      <span className="pl-2 text-slate-400">{sym}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={data.amountPaid}
                        onChange={(e) =>
                          set({ amountPaid: Number(e.target.value) })
                        }
                        className="w-28 bg-transparent px-1 py-1.5 text-right outline-none"
                      />
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold">Balance Due</span>
                      <span className="text-lg font-bold tabular-nums">
                        {fmt(totals.balance)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-xs text-slate-400">
              Your invoice is saved only in this browser. Nothing is uploaded.
            </p>
          </div>

          {/* Sidebar actions */}
          <aside className="w-full shrink-0 space-y-4 lg:sticky lg:top-6 lg:w-72">
            <button
              type="button"
              onClick={download}
              disabled={downloadState === "working"}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-80"
              style={{ backgroundColor: accent }}
            >
              {downloadState === "working" ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  Generating…
                </>
              ) : downloadState === "done" ? (
                <>
                  <CheckIcon className="size-4" />
                  Downloaded
                </>
              ) : (
                <>
                  <DownloadIcon className="size-4" />
                  Download PDF
                </>
              )}
            </button>
            <button
              type="button"
              onClick={reset}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
            >
              <RotateCcwIcon className="size-4" />
              Reset
            </button>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-3 text-sm font-semibold text-slate-900">
                Invoice Settings
              </p>

              <div className="mb-1 text-xs font-medium text-slate-500">
                Theme
              </div>
              <div className="mb-4 flex flex-wrap gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    onClick={() => set({ theme: t.id })}
                    className={`size-7 rounded-full ring-2 ring-offset-2 transition ${
                      data.theme === t.id
                        ? "ring-slate-900"
                        : "ring-transparent hover:ring-slate-300"
                    }`}
                    style={{ backgroundColor: t.accent }}
                  />
                ))}
              </div>

              <label
                htmlFor="inv-currency"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Currency
              </label>
              <select
                id="inv-currency"
                value={data.currency}
                onChange={(e) => set({ currency: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={saveDefault}
                  disabled={defaultState === "saving"}
                  className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold disabled:opacity-70"
                  style={{
                    color: defaultState === "saved" ? "#059669" : accent,
                  }}
                >
                  {defaultState === "saving" ? (
                    <>
                      <Loader2Icon className="size-4 animate-spin" />
                      Saving…
                    </>
                  ) : defaultState === "saved" ? (
                    <>
                      <CheckIcon className="size-4" />
                      Default saved
                    </>
                  ) : (
                    "Save as default"
                  )}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <WebmoshFooter />
    </div>
  )
}

function SectionLabel({
  value,
  onChange,
}: {
  value: string
  onChange: (v: string) => void
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="mb-1 w-full rounded-lg border border-transparent bg-transparent px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 outline-none hover:bg-slate-50 focus:text-slate-700"
    />
  )
}

function Area({
  value,
  onChange,
  placeholder,
  rows = 3,
  className = "",
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  className?: string
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className={`w-full resize-none rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5 ${className}`}
    />
  )
}

function MetaRow({
  label,
  onLabelChange,
  value,
  onChange,
  type = "text",
  kind = "text",
  placeholder,
}: {
  label: string
  onLabelChange: (v: string) => void
  value: string
  onChange: (v: string) => void
  type?: string
  kind?: "text" | "calendar"
  placeholder?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <input
        value={label}
        onChange={(e) => onLabelChange(e.target.value)}
        className="h-9 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-3 text-sm font-medium text-slate-600 outline-none hover:bg-slate-50 focus:text-slate-900"
      />
      {kind === "calendar" ? (
        <InvoiceDatePicker
          value={value}
          onChange={onChange}
          placeholder="Select date"
          className="w-48 shrink-0"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 w-48 shrink-0 rounded-lg border border-slate-200 bg-transparent px-3 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
        />
      )}
    </div>
  )
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-600">{label}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </div>
  )
}

function AdjustmentRow({
  label,
  adj,
  onToggle,
  onValue,
  onPercent,
  sym,
}: {
  label: string
  adj: { enabled: boolean; value: number; isPercent: boolean }
  onToggle: () => void
  onValue: (v: number) => void
  onPercent: (v: boolean) => void
  sym: string
}) {
  if (!adj.enabled) return null
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-slate-600">{label}</span>
      <div className="flex items-center gap-1.5">
        <div className="inv-group flex items-center rounded-md border border-slate-200">
          {!adj.isPercent && <span className="pl-2 text-slate-400">{sym}</span>}
          <input
            type="number"
            min={0}
            step="0.01"
            value={adj.value}
            onChange={(e) => onValue(Number(e.target.value))}
            className="w-20 bg-transparent px-2 py-1.5 text-right outline-none"
          />
          {adj.isPercent && <span className="pr-2 text-slate-400">%</span>}
        </div>
        <button
          type="button"
          onClick={() => onPercent(!adj.isPercent)}
          title="Toggle % / amount"
          className="flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
        >
          <RefreshCwIcon className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="text-slate-300 hover:text-red-500"
          title={`Remove ${label}`}
        >
          <XIcon className="size-4" />
        </button>
      </div>
    </div>
  )
}
