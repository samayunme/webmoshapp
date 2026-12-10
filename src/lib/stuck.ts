import { prisma } from "@/lib/prisma"
import { CompanyStatus, ServiceOrderStatus } from "@/generated/prisma/enums"

// Default days-without-change before an order/formation is "stuck". Overridable
// globally via the `stuck_after_days` Setting and per-service via
// Service.stuckAfterDays.
export const DEFAULT_STUCK_DAYS = 5

export async function stuckThresholdDays(): Promise<number> {
  const s = await prisma.setting.findUnique({
    where: { key: "stuck_after_days" },
  })
  const n = s ? Number.parseInt(s.value, 10) : Number.NaN
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_STUCK_DAYS
}

export interface StuckItem {
  type: "order" | "formation"
  id: string
  name: string
  reason: string
  ageDays: number
  link: string
}

const ageInDays = (d: Date) =>
  Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000)

// Orders (by updatedAt) and formations (by createdAt) that haven't moved in
// longer than their threshold and aren't in a terminal state.
export async function stuckItems(): Promise<StuckItem[]> {
  const globalDays = await stuckThresholdDays()
  const out: StuckItem[] = []

  const orders = await prisma.serviceOrder.findMany({
    where: {
      status: {
        in: [
          ServiceOrderStatus.pending,
          ServiceOrderStatus.processing,
          ServiceOrderStatus.awaiting_quote,
          ServiceOrderStatus.action_needed,
        ],
      },
    },
    select: {
      id: true,
      status: true,
      updatedAt: true,
      service: { select: { title: true, stuckAfterDays: true } },
      organization: { select: { name: true } },
    },
  })
  for (const o of orders) {
    const threshold = o.service?.stuckAfterDays ?? globalDays
    const age = ageInDays(o.updatedAt)
    if (age < threshold) continue
    out.push({
      type: "order",
      id: o.id,
      name: `${o.service?.title ?? "Order"} · ${o.organization?.name ?? ""}`,
      reason: `No change in ${age}d (${o.status})`,
      ageDays: age,
      link: `/admin/orders/${o.id}`,
    })
  }

  const forms = await prisma.organization.findMany({
    where: {
      deletedAt: null,
      type: "company",
      status: { in: [CompanyStatus.pending, CompanyStatus.processing] },
    },
    select: { id: true, name: true, status: true, createdAt: true },
  })
  for (const f of forms) {
    const age = ageInDays(f.createdAt)
    if (age < globalDays) continue
    out.push({
      type: "formation",
      id: f.id,
      name: f.name,
      reason: `${f.status} for ${age}d`,
      ageDays: age,
      link: `/admin/formations/${f.id}`,
    })
  }

  return out.sort((a, b) => b.ageDays - a.ageDays)
}
