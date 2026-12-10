// Default checklist step templates. Service templates seed `Service.checklistSteps`
// (admin-editable in the service editor); formation templates are config-based
// (UK/US), applied when a company is created. Ticking steps drives order/company
// status — see deriveChecklistStatus().

export const PROVIDER_STEPS = [
  "Documents received",
  "Application submitted",
  "Verification requested by provider",
  "Approved / rejected",
]

export const UK_FORMATION_STEPS = [
  "Details received",
  "ID documents verified",
  "Submitted to Companies House",
  "Incorporated (company number saved)",
  "Documents sent to client",
]

export const US_FORMATION_STEPS = [
  "Details received",
  "Filed with state",
  "EIN applied",
  "EIN received",
  "Documents sent",
]

export const WORDPRESS_STEPS = [
  "Requirements received",
  "Design / build in progress",
  "Review with client",
  "Delivered",
]

const GENERIC_STEPS = ["Started", "In progress", "Completed"]

// The label we auto-tick for UK companies when Companies House shows incorporation.
export const UK_INCORPORATED_STEP = "Incorporated (company number saved)"
export const UK_SUBMITTED_STEP = "Submitted to Companies House"

// Default steps for a service, chosen by its type/category. Used to seed
// Service.checklistSteps; admins can edit afterwards.
export function defaultStepsForService(service: {
  type?: string | null
  category?: string | null
}): string[] {
  if (service.type === "wordpress") return [...WORDPRESS_STEPS]
  const cat = service.category?.toLowerCase() ?? ""
  if (["stripe", "paypal", "wise", "payoneer"].includes(cat))
    return [...PROVIDER_STEPS]
  return [...GENERIC_STEPS]
}

// Default steps for a company formation, by country.
export function formationSteps(country?: string | null): string[] {
  return country?.toLowerCase() === "us"
    ? [...US_FORMATION_STEPS]
    : [...UK_FORMATION_STEPS]
}

export interface ChecklistLike {
  done: boolean
}

// Order/company status derived from checklist progress.
// none done = pending, some = processing, all = completed. A set action reason
// overrides to the "needs action" state (action_needed for orders, rejected for
// companies — the caller maps it).
export function deriveChecklistProgress(
  items: ChecklistLike[],
): "pending" | "processing" | "completed" {
  if (items.length === 0) return "pending"
  const done = items.filter((i) => i.done).length
  if (done === 0) return "pending"
  if (done === items.length) return "completed"
  return "processing"
}
