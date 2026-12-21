import { timingSafeEqual } from "node:crypto"
import type { NextRequest } from "next/server"
import { runComplianceReminders } from "@/lib/compliance"
import { pollUkFormations } from "@/lib/ch-poll"

// Daily background job, triggered by an external scheduler. Protect with
// CRON_SECRET and POST with `Authorization: Bearer $CRON_SECRET`. Idempotent:
// safe to run repeatedly (reminders dedupe; CH poll only ticks once).
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret)
    return Response.json({ error: "CRON_SECRET not set" }, { status: 503 })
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

  return Response.json({ ok: true, reminders, companiesHouse })
}
