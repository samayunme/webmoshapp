// US state compliance rules — DATA, not logic. Edit this file to adjust per-state
// annual-report / registered-agent / BOI behavior; the compute helpers below turn
// these rules + an incorporation date into concrete due dates. Rules are
// best-effort defaults; confirm against the state's official schedule.

export interface StateRule {
  // Annual report cadence.
  annualReport?: {
    // "anniversary" = due on the incorporation anniversary (+ optional month offset);
    // "fixedDate" = due on a fixed month/day each year.
    basis: "anniversary" | "fixedDate"
    month?: number // 1-12, for fixedDate
    day?: number // 1-31, for fixedDate
    label?: string
  } | null
  // Registered-agent renewal interval, in months from incorporation (null = none tracked).
  registeredAgentRenewalMonths?: number | null
}

// FinCEN Beneficial Ownership Information (BOI): days after formation it is due.
// Set to null to disable BOI tracking globally (rules are in flux — keep in config).
export const BOI_DAYS_AFTER_FORMATION: number | null = 90

// Default applied to any state not listed explicitly.
export const DEFAULT_STATE_RULE: StateRule = {
  annualReport: { basis: "anniversary", label: "Annual report" },
  registeredAgentRenewalMonths: 12,
}

export const US_STATE_RULES: Record<string, StateRule> = {
  de: {
    annualReport: {
      basis: "fixedDate",
      month: 6,
      day: 1,
      label: "Franchise tax / annual report",
    },
    registeredAgentRenewalMonths: 12,
  },
  wy: {
    annualReport: { basis: "anniversary", label: "Annual report" },
    registeredAgentRenewalMonths: 12,
  },
  fl: {
    annualReport: {
      basis: "fixedDate",
      month: 5,
      day: 1,
      label: "Annual report",
    },
    registeredAgentRenewalMonths: 12,
  },
  ca: {
    annualReport: { basis: "anniversary", label: "Statement of information" },
    registeredAgentRenewalMonths: 12,
  },
  ny: {
    annualReport: null, // NY LLCs file biennial; tracked manually for now.
    registeredAgentRenewalMonths: 12,
  },
  tx: {
    annualReport: {
      basis: "fixedDate",
      month: 5,
      day: 15,
      label: "Franchise tax report",
    },
    registeredAgentRenewalMonths: 12,
  },
}

export function ruleForState(state: string | null | undefined): StateRule {
  const key = state?.trim().toLowerCase() ?? ""
  return US_STATE_RULES[key] ?? DEFAULT_STATE_RULE
}

// Next occurrence of a month/day on or after `from`.
function nextFixedDate(month: number, day: number, from: Date): Date {
  const y = from.getFullYear()
  let due = new Date(y, month - 1, day)
  if (due < from) due = new Date(y + 1, month - 1, day)
  return due
}

// Next anniversary of `incorporatedOn` on or after today.
function nextAnniversary(incorporatedOn: Date, from: Date): Date {
  const y = from.getFullYear()
  let due = new Date(y, incorporatedOn.getMonth(), incorporatedOn.getDate())
  if (due < from)
    due = new Date(y + 1, incorporatedOn.getMonth(), incorporatedOn.getDate())
  return due
}

export function usAnnualReportDue(
  state: string | null | undefined,
  incorporatedOn: Date | null,
  from = new Date(),
): { due: Date; label: string } | null {
  const rule = ruleForState(state).annualReport
  if (!rule) return null
  if (rule.basis === "fixedDate" && rule.month && rule.day)
    return {
      due: nextFixedDate(rule.month, rule.day, from),
      label: rule.label ?? "Annual report",
    }
  if (rule.basis === "anniversary" && incorporatedOn)
    return {
      due: nextAnniversary(incorporatedOn, from),
      label: rule.label ?? "Annual report",
    }
  return null
}

export function usRegisteredAgentDue(
  state: string | null | undefined,
  incorporatedOn: Date | null,
  from = new Date(),
): Date | null {
  const months = ruleForState(state).registeredAgentRenewalMonths
  if (!months || !incorporatedOn) return null
  // Next renewal anniversary (same month/day as incorporation).
  return nextAnniversary(incorporatedOn, from)
}

export function usBoiDue(incorporatedOn: Date | null): Date | null {
  if (BOI_DAYS_AFTER_FORMATION == null || !incorporatedOn) return null
  return new Date(
    incorporatedOn.getTime() + BOI_DAYS_AFTER_FORMATION * 24 * 60 * 60 * 1000,
  )
}
