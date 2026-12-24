import { timingSafeEqual } from "node:crypto"
import type { NextRequest } from "next/server"
import { runComplianceReminders } from "@/lib/compliance"
import { pollUkFormations } from "@/lib/ch-poll"
import { sealStoredOrderSecrets } from "@/lib/secret-fields"

// Daily background job, triggered by an external scheduler. Protect with
// CRON_SECRET and POST with `Authorization: Bearer $CRON_SECRET`. Idempotent:
// safe to run repeatedly (reminders dedupe; CH poll only ticks once).
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    // Don't reveal configuration to callers; note it in the server log only.
    console.warn("[cron] CRON_SECRET is not set; refusing to run")
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const given = Buffer.from(req.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return Response.json({ error: "Unauthorized" }, { status: 401 })

  const reminders = await runComplianceReminders().catch((e) => ({
    error: String(e),
  }))
  const companiesHouse = await pollUkFormations().catch((e) => ({
    error: String(e),
  }))

  const passwords = await sealStoredOrderSecrets().catch((e) => ({
    error: String(e),
  }))

  return Response.json({ ok: true, reminders, companiesHouse, passwords })
}
