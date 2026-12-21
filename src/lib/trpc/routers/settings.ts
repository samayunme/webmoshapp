import { z } from "zod"
import { adminProcedure, protectedProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"
import { sealSecret } from "@/lib/crypto"

// Secrets are read server-side only and never sent to any browser, admin
// included.
const SECRET_KEYS = new Set(["stripe_secret_key"])

// The only settings a client or freelancer page needs (rates and the details
// printed on invoices).
const PUBLIC_KEYS = new Set([
  "usd_to_bdt_rate",
  "bkash_number",
  "stripe_publishable_key",
  "invoice_from_name",
  "invoice_from_address",
  "invoice_from_phone",
  "invoice_from_email",
])

export const settingsRouter = router({
  getAll: protectedProcedure.query(async ({ ctx }) => {
    const isAdmin = ctx.user.role === "admin"
    const rows = await prisma.setting.findMany()
    const map: Record<string, string> = {}
    for (const row of rows) {
      if (SECRET_KEYS.has(row.key)) continue
      if (!isAdmin && !PUBLIC_KEYS.has(row.key)) continue
      map[row.key] = row.value
    }
    return map
  }),

  update: adminProcedure
    .input(
      z.object({
        usdToBdtRate: z.string().optional().default(""),
        bkashNumber: z.string().optional().default(""),
        stripePublishableKey: z.string().optional().default(""),
        stripeSecretKey: z.string().optional().default(""),
        invoiceFromName: z.string().optional(),
        invoiceFromAddress: z.string().optional(),
        invoiceFromPhone: z.string().optional(),
        invoiceFromEmail: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      // Skipped when empty (avoid wiping secrets/rate)
      const guarded = [
        { key: "usd_to_bdt_rate", value: input.usdToBdtRate },
        { key: "bkash_number", value: input.bkashNumber },
        { key: "stripe_publishable_key", value: input.stripePublishableKey },
        { key: "stripe_secret_key", value: input.stripeSecretKey },
      ]
      for (const { key, value: raw } of guarded) {
        if (!raw) continue
        const value = SECRET_KEYS.has(key) ? sealSecret(raw) : raw
        await prisma.setting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        })
      }

      // Always upserted (empty allowed) when provided
      const invoiceFields: [string, string | undefined][] = [
        ["invoice_from_name", input.invoiceFromName],
        ["invoice_from_address", input.invoiceFromAddress],
        ["invoice_from_phone", input.invoiceFromPhone],
        ["invoice_from_email", input.invoiceFromEmail],
      ]
      for (const [key, value] of invoiceFields) {
        if (value === undefined) continue
        await prisma.setting.upsert({
          where: { key },
          create: { key, value },
          update: { value },
        })
      }
    }),
})
