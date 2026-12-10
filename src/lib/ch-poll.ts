import { prisma } from "@/lib/prisma"
import { getCompaniesHouseProfile } from "@/lib/companies-house"
import { UK_INCORPORATED_STEP } from "@/lib/checklist-templates"
import { recomputeFormationStatus } from "@/lib/trpc/routers/service-orders"

// Poll Companies House for UK formations whose "Incorporated" step isn't ticked
// yet (and that have a company number saved). When CH shows an incorporation
// date, tick the step, save incorporatedOn, and recompute the formation status.
export async function pollUkFormations(): Promise<{
  checked: number
  incorporated: number
}> {
  const orgs = await prisma.organization.findMany({
    where: {
      deletedAt: null,
      type: "company",
      country: "uk",
      companyId: { not: null },
    },
    select: {
      id: true,
      companyId: true,
      checklistItems: { select: { id: true, label: true, done: true } },
    },
  })

  let checked = 0
  let incorporated = 0
  for (const o of orgs) {
    const step = o.checklistItems.find(
      (i) => i.label === UK_INCORPORATED_STEP && !i.done,
    )
    if (!step || !o.companyId) continue
    checked++
    const profile = await getCompaniesHouseProfile(o.companyId).catch(
      () => null,
    )
    if (!profile?.incorporationDate) continue
    await prisma.checklistItem.update({
      where: { id: step.id },
      data: {
        done: true,
        doneByEmail: "companies-house",
        doneAt: new Date(),
      },
    })
    await prisma.organization.update({
      where: { id: o.id },
      data: { incorporatedOn: new Date(profile.incorporationDate) },
    })
    await recomputeFormationStatus(o.id)
    incorporated++
  }
  return { checked, incorporated }
}
