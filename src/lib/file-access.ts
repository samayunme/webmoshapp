import { prisma } from "@/lib/prisma"
import { fileUrlForms } from "@/lib/file-url"

type Viewer = { id: string; role?: string | null }

async function isMember(userId: string, organizationId: string | null) {
  if (!organizationId) return false
  const m = await prisma.member.findFirst({
    where: { userId, organizationId },
    select: { id: true },
  })
  return !!m
}

async function isMemberOfAny(userId: string, orgIds: (string | null)[]) {
  const ids = orgIds.filter((id): id is string => !!id)
  if (ids.length === 0) return false
  const m = await prisma.member.findFirst({
    where: { userId, organizationId: { in: ids } },
    select: { id: true },
  })
  return !!m
}

/**
 * May this signed-in user open the file stored under `key`? Deny by default:
 * access comes only from a database row that references the file.
 *
 * - Admins: everything.
 * - The uploader: their own uploads (key holds their id) — so a file can be
 *   previewed before the form that uses it is saved.
 * - Company documents and logos: members of that company.
 * - Ticket attachments: the ticket's owner and members of its company.
 * - Mail attachments: members of that company.
 * - Freelancer discussion attachments: the assigned freelancer.
 * - Custom-design files on an order: the company's members and freelancers
 *   assigned to a task on that order.
 * - Theme preview images: any signed-in user (it's the theme gallery).
 */
export async function canViewFile(user: Viewer, key: string) {
  if (user.role === "admin") return true

  // New uploads: companies/<field>/<uploaderId>/<uuid>.<ext>
  const parts = key.split("/")
  if (parts[0] === "companies" && parts.length === 4 && parts[2] === user.id)
    return true

  const forms = fileUrlForms(key)

  const [doc, org, theme] = await Promise.all([
    prisma.document.findMany({
      where: { value: { in: forms } },
      select: { organizationId: true },
      take: 20,
    }),
    prisma.organization.findMany({
      where: { logo: { in: forms } },
      select: { id: true },
      take: 20,
    }),
    prisma.theme.findFirst({
      where: { image: { in: forms } },
      select: { id: true },
    }),
  ])
  if (theme) return true
  if (
    await isMemberOfAny(user.id, [
      ...doc.map((d) => d.organizationId),
      ...org.map((o) => o.id),
    ])
  )
    return true

  const ticketMsgs = await prisma.ticketMessage.findMany({
    where: { attachments: { hasSome: forms } },
    select: { ticket: { select: { userId: true, organizationId: true } } },
    take: 20,
  })
  for (const m of ticketMsgs) {
    if (m.ticket.userId === user.id) return true
    if (await isMember(user.id, m.ticket.organizationId)) return true
  }

  const mails = await prisma.mail.findMany({
    where: { attachments: { hasSome: forms } },
    select: { organizationId: true },
    take: 20,
  })
  if (
    await isMemberOfAny(
      user.id,
      mails.map((m) => m.organizationId),
    )
  )
    return true

  const taskMsg = await prisma.taskMessage.findFirst({
    where: {
      attachments: { hasSome: forms },
      task: { assignedToId: user.id },
    },
    select: { id: true },
  })
  if (taskMsg) return true

  const orders = await prisma.serviceOrder.findMany({
    where: { customDesignUrl: { in: forms } },
    select: { id: true, organizationId: true },
    take: 20,
  })
  if (orders.length > 0) {
    if (
      await isMemberOfAny(
        user.id,
        orders.map((o) => o.organizationId),
      )
    )
      return true
    const task = await prisma.task.findFirst({
      where: {
        assignedToId: user.id,
        orderId: { in: orders.map((o) => o.id) },
      },
      select: { id: true },
    })
    if (task) return true
  }

  return false
}
