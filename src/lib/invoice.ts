// Shared model + helpers for the public invoice generator. Used by both the
// on-screen editor and the PDF generator so numbers/formatting stay identical.

export interface InvoiceLineItem {
  id: string
  description: string
  quantity: number
  rate: number
}

export interface Adjustment {
  enabled: boolean
  value: number
  isPercent: boolean
}

export interface InvoiceData {
  logo: string | null // data URL
  title: string
  number: string
  from: string
  billTo: string
  shipTo: string
  date: string
  paymentTerms: string
  dueDate: string
  poNumber: string
  items: InvoiceLineItem[]
  notes: string
  terms: string
  currency: string // ISO code, e.g. "USD"
  discount: Adjustment
  tax: Adjustment
  shipping: { enabled: boolean; value: number }
  amountPaid: number
  // Section/field labels — editable so the invoice can be relabelled/translated.
  labels: InvoiceLabels
  theme: string // theme id, see THEMES
}

export const THEMES: { id: string; label: string; accent: string }[] = [
  { id: "classic", label: "Classic", accent: "#0f172a" },
  { id: "ocean", label: "Ocean", accent: "#0369a1" },
  { id: "emerald", label: "Emerald", accent: "#047857" },
  { id: "violet", label: "Violet", accent: "#6d28d9" },
  { id: "rose", label: "Rose", accent: "#be123c" },
  { id: "amber", label: "Amber", accent: "#b45309" },
  { id: "graphite", label: "Graphite", accent: "#334155" },
]

export function themeAccent(id: string): string {
  return THEMES.find((t) => t.id === id)?.accent ?? "#0f172a"
}

export interface InvoiceLabels {
  billTo: string
  shipTo: string
  date: string
  paymentTerms: string
  dueDate: string
  poNumber: string
  notes: string
  terms: string
}

export const DEFAULT_LABELS: InvoiceLabels = {
  billTo: "Bill To",
  shipTo: "Ship To",
  date: "Date",
  paymentTerms: "Payment Terms",
  dueDate: "Due Date",
  poNumber: "PO Number",
  notes: "Notes",
  terms: "Terms",
}

export const CURRENCIES: { code: string; symbol: string; label: string }[] = [
  { code: "USD", symbol: "$", label: "USD — US Dollar" },
  { code: "EUR", symbol: "€", label: "EUR — Euro" },
  { code: "GBP", symbol: "£", label: "GBP — British Pound" },
  { code: "JPY", symbol: "¥", label: "JPY — Japanese Yen" },
  { code: "CNY", symbol: "¥", label: "CNY — Chinese Yuan" },
  { code: "CAD", symbol: "$", label: "CAD — Canadian Dollar" },
  { code: "AUD", symbol: "$", label: "AUD — Australian Dollar" },
  { code: "SGD", symbol: "$", label: "SGD — Singapore Dollar" },
  { code: "AED", symbol: "د.إ", label: "AED — UAE Dirham" },
  { code: "INR", symbol: "₹", label: "INR — Indian Rupee" },
  { code: "BDT", symbol: "৳", label: "BDT — Bangladeshi Taka" },
]

// Symbols that the PDF's standard font (WinAnsi) can actually render. For any
// other currency the PDF falls back to the ISO code so it never crashes.
const PDF_SAFE_SYMBOLS = new Set(["$", "€", "£", "¥"])

export function currencySymbol(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? "$"
}

export function formatMoney(
  amount: number,
  code: string,
  forPdf = false,
): string {
  const symbol = currencySymbol(code)
  const n = Number.isFinite(amount) ? amount : 0
  const body = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const sign = n < 0 ? "-" : ""
  const prefix = !forPdf || PDF_SAFE_SYMBOLS.has(symbol) ? symbol : `${code} `
  return `${sign}${prefix}${body}`
}

export interface InvoiceTotals {
  subtotal: number
  discountAmount: number
  taxAmount: number
  shipping: number
  total: number
  balance: number
}

export function computeTotals(data: InvoiceData): InvoiceTotals {
  const subtotal = data.items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.rate) || 0),
    0,
  )
  const discountAmount = data.discount.enabled
    ? data.discount.isPercent
      ? (subtotal * (Number(data.discount.value) || 0)) / 100
      : Number(data.discount.value) || 0
    : 0
  const afterDiscount = subtotal - discountAmount
  const taxAmount = data.tax.enabled
    ? data.tax.isPercent
      ? (afterDiscount * (Number(data.tax.value) || 0)) / 100
      : Number(data.tax.value) || 0
    : 0
  const shipping = data.shipping.enabled ? Number(data.shipping.value) || 0 : 0
  const total = afterDiscount + taxAmount + shipping
  const balance = total - (Number(data.amountPaid) || 0)
  return { subtotal, discountAmount, taxAmount, shipping, total, balance }
}

export function emptyInvoice(): InvoiceData {
  return {
    logo: null,
    title: "INVOICE",
    number: "1",
    from: "",
    billTo: "",
    shipTo: "",
    date: "",
    paymentTerms: "",
    dueDate: "",
    poNumber: "",
    items: [{ id: uid(), description: "", quantity: 1, rate: 0 }],
    notes: "",
    terms: "",
    currency: "USD",
    discount: { enabled: false, value: 0, isPercent: true },
    tax: { enabled: false, value: 0, isPercent: true },
    shipping: { enabled: false, value: 0 },
    amountPaid: 0,
    labels: { ...DEFAULT_LABELS },
    theme: "classic",
  }
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10)
}

const MONTHS_SHORT = [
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

// Render an ISO date (yyyy-mm-dd) as "Nov 1, 2026"; leave any other string as-is.
export function formatMaybeDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "")
  if (!m) return s
  return `${MONTHS_SHORT[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}, ${m[1]}`
}
