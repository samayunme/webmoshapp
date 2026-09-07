import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import {
  renderInternetBillPdf,
  type InternetBillData,
} from "@/lib/internet-bill-pdf"

export const runtime = "nodejs"

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined
  const t = v.trim()
  return t.length > 0 ? t : undefined
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return new Response("Unauthorized", { status: 401 })
  if (session.user?.role !== "admin") {
    return new Response("Forbidden", { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return new Response("Invalid JSON", { status: 400 })
  }

  const billerName = str(body.billerName)
  const customerName = str(body.customerName)
  if (!billerName || !customerName) {
    return new Response("billerName and customerName are required", {
      status: 400,
    })
  }

  const data: InternetBillData = {
    logoUrl: str(body.logoUrl),
    brandTagline: str(body.brandTagline),
    documentTitle: str(body.documentTitle),
    accentColor: str(body.accentColor),
    greetingTitle: str(body.greetingTitle),
    greetingSubtitle: str(body.greetingSubtitle),
    currencyPrefix: str(body.currencyPrefix) ?? "",
    currencyWord: str(body.currencyWord),
    dueDate: str(body.dueDate),
    idLabel: str(body.idLabel),
    idValue: str(body.idValue),
    customerName,
    customerEmail: str(body.customerEmail),
    customerAddress: str(body.customerAddress),
    billPeriod: str(body.billPeriod),
    billerName,
    invoiceNumber: str(body.invoiceNumber),
    invoiceDate: str(body.invoiceDate),
    vatRegNumber: str(body.vatRegNumber),
    description: str(body.description),
    packageName: str(body.packageName),
    total: num(body.total),
    vatPercent: num(body.vatPercent),
    previousBalance: num(body.previousBalance),
    amountInWordsOverride: str(body.amountInWordsOverride),
    noteText: str(body.noteText),
    supportPhone: str(body.supportPhone),
    footerAddress: str(body.footerAddress),
    footerEmail: str(body.footerEmail),
    footerPhone: str(body.footerPhone),
  }

  let pdf: Buffer
  try {
    pdf = await renderInternetBillPdf(data)
  } catch {
    // Logo fetch/render issue — retry without the logo so the bill still emits.
    pdf = await renderInternetBillPdf({ ...data, logoUrl: undefined })
  }

  const safeName = (data.invoiceNumber || data.customerName || "bill")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="bill-${safeName}.pdf"`,
    },
  })
}
