import { prisma } from "@/lib/prisma"
import { getCompaniesHouseDates } from "@/lib/companies-house"
import { emailComplianceReminder } from "@/lib/notify"
import {
  usAnnualReportDue,
  usRegisteredAgentDue,
  usBoiDue,
} from "@/lib/us-compliance"

export type DeadlineKind =
  | "confirmation"
  | "accounts"
  | "us_annual_report"
  | "registered_agent"
  | "boi"

export interface Deadline {
  orgId: string
  orgName: string
  country: string | null
  kind: DeadlineKind
  label: string
  due: Date
  days: number // days from now (negative = overdue)
}

const LABELS: Record<DeadlineKind, string> = {
  confirmation: "Confirmation statement",
  accounts: "Annual accounts",
  us_annual_report: "Annual report",
  registered_agent: "Registered agent renewal",
  boi: "BOI / FinCEN report",
}

type OrgForCompliance = {
  id: string
  name: string
  country: string | null
  state: string | null
  companyId: string | null
  incorporatedOn: Date | null
  confirmationStatementDue: Date | null
  accountsFilingDue: Date | null
}

const daysUntil = (d: Date) =>
  Math.floor((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24))

// Compute every compliance deadline for one company. UK pulls from stored fields,
// falling back to live Companies House dates; US derives from the per-state config.
export async function deadlinesForOrg(
  org: OrgForCompliance,
  { fetchCh = true }: { fetchCh?: boolean } = {},
): Promise<Deadline[]> {
  const out: Deadline[] = []
  const push = (kind: DeadlineKind, due: Date | null, label?: string) => {
    if (!due) return
    out.push({
      orgId: org.id,
      orgName: org.name,
      country: org.country,
      kind,
      label: label ?? LABELS[kind],
      due,
      days: daysUntil(due),
    })
  }

  const isUk = (org.country ?? "uk").toLowerCase() !== "us"
  if (isUk) {
    let confirmation = org.confirmationStatementDue
    let accounts = org.accountsFilingDue
    if (fetchCh && org.companyId && (!confirmation || !accounts)) {
      const d = await getCompaniesHouseDates(org.companyId).catch(() => null)
      if (d) {
        confirmation =
          confirmation ??
          (d.confirmationNextDue ? new Date(d.confirmationNextDue) : null)
        accounts =
          accounts ?? (d.accountsNextDue ? new Date(d.accountsNextDue) : null)
      }
    }
    push("confirmation", confirmation)
    push("accounts", accounts)
  } else {
    const ar = usAnnualReportDue(org.state, org.incorporatedOn)
    if (ar) push("us_annual_report", ar.due, ar.label)
    push(
      "registered_agent",
      usRegisteredAgentDue(org.state, org.incorporatedOn),
    )
    push("boi", usBoiDue(org.incorporatedOn))
  }
  return out
}

const ORG_SELECT = {
  id: true,
  name: true,
  country: true,
  state: true,
  companyId: true,
  incorporatedOn: true,
  confirmationStatementDue: true,
  accountsFilingDue: true,
} as const

// One company's deadlines (used by the admin "Send reminder" button).
export async function deadlinesForOrgId(orgId: string): Promise<Deadline[]> {
  const org = await prisma.organization.findFirst({
    where: { id: orgId, deletedAt: null },
    select: ORG_SELECT,
  })
  return org ? deadlinesForOrg(org) : []
}

// All deadlines across all live companies, sorted by due date (soonest first).
export async function allDeadlines(
  opts: { fetchCh?: boolean } = {},
): Promise<Deadline[]> {
  const orgs = await prisma.organization.findMany({
    where: { deletedAt: null, type: "company" },
    select: ORG_SELECT,
  })
  const lists = await Promise.all(orgs.map((o) => deadlinesForOrg(o, opts)))
  return lists.flat().sort((a, b) => a.due.getTime() - b.due.getTime())
}

// Send reminders at 30 / 14 / 7 days before each deadline. Idempotent: one row
// per (org, kind, due, offset) — a unique-constraint hit means "already sent".
// Sends the single most-urgent not-yet-sent offset per deadline per run.
export async function runComplianceReminders(): Promise<{ sent: number }> {
  const OFFSETS = [30, 14, 7]
  const items = await allDeadlines({ fetchCh: true })
  let sent = 0
  for (const d of items) {
    const qualifying = OFFSETS.filter((o) => d.days <= o)
    if (qualifying.length === 0) continue // too far out yet
    const offsetDays = Math.min(...qualifying)
    try {
      await prisma.complianceReminder.create({
        data: {
          organizationId: d.orgId,
          kind: d.kind,
          dueDate: d.due,
          offsetDays,
        },
      })
    } catch {
      continue // unique violation → this offset already reminded
    }
    await emailComplianceReminder({
      organizationId: d.orgId,
      orgName: d.orgName,
      label: d.label,
      due: d.due,
      days: d.days,
    }).catch(() => {})
    sent++
  }
  return { sent }
}
