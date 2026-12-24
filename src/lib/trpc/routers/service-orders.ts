import { z } from "zod"
import { toStoredFileUrl } from "@/lib/file-url"
import { httpUrl, noScriptUrl } from "@/lib/safe-url"
import {
  adminProcedure,
  assertOrgMember,
  protectedProcedure,
  router,
} from "../server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import {
  CompanyStatus,
  PaymentStatus,
  ServiceOrderStatus,
  WalletTxStatus,
  WalletTxType,
} from "@/generated/prisma/enums"
import {
  emailAdminNewOrder,
  emailUserNewInvoice,
  emailUserOrderStatus,
  emailUserStatusUpdate,
  emailUserCompanyCompleted,
} from "@/lib/notify"
import { createAdminNotification } from "@/lib/notifications"
import { round2 } from "@/lib/invoice-pay"
import { formatOrderNumber } from "@/lib/order-number"
import { logAudit } from "@/lib/audit"
import {
  defaultStepsForService,
  deriveChecklistProgress,
  formationSteps,
} from "@/lib/checklist-templates"

// Copy the formation checklist template onto a new company (drives its status).
export async function createFormationChecklist(
  organizationId: string,
  country: string | null,
) {
  const steps = formationSteps(country)
  await prisma.checklistItem.createMany({
    data: steps.map((label, i) => ({ organizationId, label, position: i })),
  })
}

// Recompute a formation's CompanyStatus from its checklist + action-needed flag.
export async function recomputeFormationStatus(orgId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      status: true,
      needsActionReason: true,
      checklistItems: { select: { done: true } },
    },
  })
  if (!org) return null
  let next: CompanyStatus
  if (org.needsActionReason) {
    next = CompanyStatus.rejected
  } else {
    const p = deriveChecklistProgress(org.checklistItems)
    if (p === "completed") next = CompanyStatus.completed
    else if (p === "processing") next = CompanyStatus.processing
    else next = CompanyStatus.pending
  }
  if (next === org.status) return org
  const updated = await prisma.organization.update({
    where: { id: orgId },
    data: { status: next },
  })
  if (next === CompanyStatus.completed)
    await emailUserCompanyCompleted(orgId).catch(() => {})
  else await emailUserStatusUpdate(orgId, next).catch(() => {})
  return updated
}

// Recompute a service order's status from its checklist + action-needed flag, and
// email the client if it changed. awaiting_quote is preserved until work starts.
async function recomputeServiceOrderStatus(orderId: string) {
  const order = await prisma.serviceOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      needsActionReason: true,
      organizationId: true,
      serviceId: true,
      checklistItems: { select: { done: true } },
    },
  })
  if (!order) return null
  let next: ServiceOrderStatus
  if (order.needsActionReason) {
    next = ServiceOrderStatus.action_needed
  } else {
    const p = deriveChecklistProgress(order.checklistItems)
    if (p === "completed") next = ServiceOrderStatus.completed
    else if (p === "processing") next = ServiceOrderStatus.processing
    else next = ServiceOrderStatus.pending
    // Keep an unstarted custom order in its quote state.
    if (
      next === ServiceOrderStatus.pending &&
      order.status === ServiceOrderStatus.awaiting_quote
    )
      next = ServiceOrderStatus.awaiting_quote
  }
  if (next === order.status) return order
  const updated = await prisma.serviceOrder.update({
    where: { id: orderId },
    data: { status: next },
  })
  const svc = await prisma.service.findUnique({
    where: { id: order.serviceId },
    select: { title: true },
  })
  await emailUserOrderStatus(
    order.organizationId,
    order.id,
    svc?.title ?? "your service",
    next,
  ).catch(() => {})
  return updated
}

/**
 * Friendly order number for a single order: its 1-based position among all
 * orders created that calendar day, followed by the date (NNDDMMYYYY).
 */
async function orderNoFor(createdAt: Date): Promise<string> {
  const start = new Date(
    createdAt.getFullYear(),
    createdAt.getMonth(),
    createdAt.getDate(),
  )
  const seq = await prisma.serviceOrder.count({
    where: { createdAt: { gte: start, lte: createdAt } },
  })
  return formatOrderNumber(createdAt, seq)
}

/** Attach `orderNo` to a full set of orders in-memory (global daily sequence). */
function withOrderNos<T extends { id: string; createdAt: Date }>(
  allOrders: T[],
): (T & { orderNo: string })[] {
  const asc = [...allOrders].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  )
  const perDay: Record<string, number> = {}
  const seqById = new Map<string, number>()
  for (const o of asc) {
    const key = `${o.createdAt.getFullYear()}-${o.createdAt.getMonth()}-${o.createdAt.getDate()}`
    perDay[key] = (perDay[key] ?? 0) + 1
    seqById.set(o.id, perDay[key])
  }
  return allOrders.map((o) => ({
    ...o,
    orderNo: formatOrderNumber(o.createdAt, seqById.get(o.id) ?? 1),
  }))
}

/**
 * Who a refund for `invoiceId` should be credited to. Prefer whoever actually
 * paid it (a wallet/external payment recorded against the invoice); otherwise
 * fall back to the organization's owner. Returns null if neither can be found.
 */
async function resolveRefundRecipient(
  invoiceId: string,
  organizationId: string,
) {
  const payment = await prisma.walletTransaction.findFirst({
    where: {
      invoiceId,
      type: {
        in: [WalletTxType.invoice_payment, WalletTxType.external_payment],
      },
      status: WalletTxStatus.approved,
    },
    orderBy: { createdAt: "desc" },
    select: { userId: true },
  })
  if (payment) return payment.userId

  const owner = await prisma.member.findFirst({
    where: { organizationId, role: "owner" },
    select: { userId: true },
  })
  return owner?.userId ?? null
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

async function getOrCreatePersonalOrg(user: {
  id: string
  name?: string | null
}) {
  const existing = await prisma.member.findFirst({
    where: {
      userId: user.id,
      organization: { type: "personal", deletedAt: null },
    },
    select: { organizationId: true },
  })
  if (existing) return existing.organizationId

  const name = user.name?.trim() || "My Account"
  const slug = `${slugify(name) || "account"}-${user.id.slice(-6)}`
  const org = await auth.api.createOrganization({
    body: { name, slug },
    headers: await headers(),
  })
  await prisma.organization.update({
    where: { id: org.id },
    data: {
      country: "uk",
      type: "personal",
      status: CompanyStatus.completed,
    },
  })
  return org.id
}

export const wordpressInputSchema = z
  .object({
    mode: z.enum(["demo", "custom"]),
    themeId: z.string().optional(),
    customDesignUrl: httpUrl.optional(),
    credentials: z.object({
      cpanel: z
        .object({
          url: noScriptUrl.optional(),
          username: z.string().optional(),
          password: z.string().optional(),
        })
        .optional(),
      wpAdmin: z
        .object({
          url: noScriptUrl.optional(),
          username: z.string().optional(),
          password: z.string().optional(),
        })
        .optional(),
    }),
    contact: z.object({
      company: z.string().min(1),
      address: z.string().min(1),
      email: z.string().email(),
      phone: z.string().min(1),
    }),
  })
  .optional()

export type WordpressInput = z.infer<typeof wordpressInputSchema>

export const rdpInputSchema = z
  .object({
    host: z.string().min(1),
    username: z.string().min(1),
    password: z.string().min(1),
    port: z.string().optional(),
  })
  .optional()

export type RdpInput = z.infer<typeof rdpInputSchema>

export const requirementsInputSchema = z
  .array(z.object({ label: z.string(), value: z.string() }))
  .optional()

export type RequirementsInput = z.infer<typeof requirementsInputSchema>

export async function purchaseServiceCore({
  organizationId,
  serviceId,
  wordpress,
  rdp,
  requirements,
}: {
  organizationId: string
  serviceId: string
  wordpress: WordpressInput
  rdp?: RdpInput
  requirements?: RequirementsInput
}) {
  const svc = await prisma.service.findUnique({ where: { id: serviceId } })
  if (!svc) throw new Error("Service not found")

  const isWordpress = svc.type === "wordpress"
  if (isWordpress && !wordpress) {
    throw new Error("WordPress details are required for this service")
  }
  if (svc.requiresRdp && !rdp) {
    throw new Error("RDP access details are required for this service")
  }
  // Every requirement defined on the service must have a non-empty answer.
  if (svc.requirements.length > 0) {
    const answered = new Map(
      (requirements ?? []).map((r) => [r.label, r.value.trim()]),
    )
    const missing = svc.requirements.filter((label) => !answered.get(label))
    if (missing.length > 0) {
      throw new Error(`Please provide: ${missing.join(", ")}`)
    }
  }
  if (wordpress?.mode === "demo" && !wordpress.themeId) {
    throw new Error("Please select a demo theme")
  }
  if (wordpress?.mode === "custom" && !wordpress.customDesignUrl) {
    throw new Error("Please provide a design URL or Figma link")
  }

  const hasCpanelCreds =
    !!wordpress?.credentials?.cpanel?.url ||
    !!wordpress?.credentials?.cpanel?.username ||
    !!wordpress?.credentials?.cpanel?.password
  const hasWpCreds =
    !!wordpress?.credentials?.wpAdmin?.url ||
    !!wordpress?.credentials?.wpAdmin?.username ||
    !!wordpress?.credentials?.wpAdmin?.password
  if (isWordpress && !hasCpanelCreds && !hasWpCreds) {
    throw new Error("Please provide cPanel or WP-admin access details")
  }

  const isCustomAwaitingQuote = isWordpress && wordpress?.mode === "custom"

  let invoiceId: string | null = null
  let invoicePayload: {
    id: string
    number: number
    amount: number
    status: PaymentStatus
  } | null = null
  if (!isCustomAwaitingQuote) {
    const invoice = await prisma.invoice.create({
      data: {
        organizationId,
        amount: svc.price,
        description: svc.title,
        items: [{ title: svc.title, amount: svc.price }],
        status: PaymentStatus.unpaid,
      },
    })
    invoiceId = invoice.id
    invoicePayload = {
      id: invoice.id,
      number: invoice.number,
      amount: invoice.amount,
      status: invoice.status,
    }
  }

  const order = await prisma.serviceOrder.create({
    data: {
      organizationId,
      serviceId,
      invoiceId,
      status: isCustomAwaitingQuote
        ? ServiceOrderStatus.awaiting_quote
        : ServiceOrderStatus.pending,
      themeId: wordpress?.themeId ?? null,
      customDesignUrl: wordpress?.customDesignUrl ?? null,
      credentials: wordpress?.credentials ?? undefined,
      contactCompany: wordpress?.contact.company ?? null,
      contactAddress: wordpress?.contact.address ?? null,
      contactEmail: wordpress?.contact.email ?? null,
      contactPhone: wordpress?.contact.phone ?? null,
      rdpHost: rdp?.host ?? null,
      rdpUsername: rdp?.username ?? null,
      rdpPassword: rdp?.password ?? null,
      rdpPort: rdp?.port ?? null,
      requirementValues:
        svc.requirements.length > 0 && requirements
          ? requirements
              .filter((r) => svc.requirements.includes(r.label))
              .map((r) => ({ label: r.label, value: r.value.trim() }))
          : undefined,
    },
  })

  // Copy the service's checklist template onto the new order (drives its status).
  const steps =
    svc.checklistSteps.length > 0
      ? svc.checklistSteps
      : defaultStepsForService(svc)
  if (steps.length > 0) {
    await prisma.checklistItem.createMany({
      data: steps.map((label, i) => ({
        serviceOrderId: order.id,
        label,
        position: i,
      })),
    })
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  })
  await emailAdminNewOrder(svc.title, org?.name ?? "a company").catch(() => {})
  await createAdminNotification({
    kind: "order.placed",
    title: `New order: ${svc.title}`,
    body: `${org?.name ?? "A customer"} placed an order.`,
    link: "/admin/orders",
  })

  if (invoicePayload) {
    await emailUserNewInvoice(organizationId, {
      id: invoicePayload.id,
      amount: invoicePayload.amount,
      description: svc.title,
    }).catch(() => {})
  }

  return {
    ...order,
    invoice: invoicePayload,
    service: { id: svc.id, title: svc.title, price: svc.price, type: svc.type },
  }
}

async function attachInvoiceAndService(
  orders: Awaited<ReturnType<typeof prisma.serviceOrder.findMany>>,
) {
  const invoiceIds = orders
    .map((o) => o.invoiceId)
    .filter((id): id is string => !!id)
  const invoices = invoiceIds.length
    ? await prisma.invoice.findMany({
        where: { id: { in: invoiceIds } },
        select: { id: true, number: true, amount: true, status: true },
      })
    : []
  const invoiceMap = new Map(invoices.map((i) => [i.id, i]))

  const serviceIds = [...new Set(orders.map((o) => o.serviceId))]
  const services = await prisma.service.findMany({
    where: { id: { in: serviceIds } },
    select: {
      id: true,
      title: true,
      price: true,
      type: true,
      requiresRdp: true,
    },
  })
  const svcMap = new Map(services.map((s) => [s.id, s]))

  const themeIds = [
    ...new Set(orders.map((o) => o.themeId).filter((id): id is string => !!id)),
  ]
  const themes = themeIds.length
    ? await prisma.theme.findMany({
        where: { id: { in: themeIds } },
        select: { id: true, title: true, image: true, demoUrl: true },
      })
    : []
  const themeMap = new Map(themes.map((t) => [t.id, t]))

  return orders.map((o) => ({
    ...o,
    invoice: (o.invoiceId && invoiceMap.get(o.invoiceId)) || null,
    service: svcMap.get(o.serviceId) ?? null,
    theme: (o.themeId && themeMap.get(o.themeId)) || null,
  }))
}

export const serviceOrdersRouter = router({
  list: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .query(async ({ input, ctx }) => {
      await assertOrgMember(ctx.user.id, input.organizationId)
      const orders = await prisma.serviceOrder.findMany({
        where: { organizationId: input.organizationId },
        orderBy: { createdAt: "desc" },
      })
      const enriched = await attachInvoiceAndService(orders)
      return Promise.all(
        enriched.map(async (o) => ({
          ...o,
          orderNo: await orderNoFor(o.createdAt),
        })),
      )
    }),

  /** A company's orders — viewable by its members and by any admin. */
  listForCompany: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") {
        await assertOrgMember(ctx.user.id, input.organizationId)
      }
      const orders = await prisma.serviceOrder.findMany({
        where: { organizationId: input.organizationId },
        orderBy: { createdAt: "desc" },
      })
      const enriched = await attachInvoiceAndService(orders)
      return Promise.all(
        enriched.map(async (o) => ({
          ...o,
          orderNo: await orderNoFor(o.createdAt),
        })),
      )
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.id },
      })
      if (!order) return null
      const member = await prisma.member.findFirst({
        where: { userId: ctx.user.id, organizationId: order.organizationId },
        select: { id: true },
      })
      if (!member) return null
      const enriched = await attachInvoiceAndService([order])
      return { ...enriched[0], orderNo: await orderNoFor(order.createdAt) }
    }),

  /** Client: cancel their own order (only before work starts and while unpaid). */
  cancel: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.id },
      })
      if (!order) throw new Error("Order not found")
      await assertOrgMember(ctx.user.id, order.organizationId)

      if (
        order.status === ServiceOrderStatus.processing ||
        order.status === ServiceOrderStatus.completed
      ) {
        throw new Error(
          "This order is already in progress and can't be cancelled — please contact support.",
        )
      }
      if (order.invoiceId) {
        const inv = await prisma.invoice.findUnique({
          where: { id: order.invoiceId },
          select: { status: true },
        })
        if (
          inv &&
          (inv.status === PaymentStatus.paid ||
            inv.status === PaymentStatus.partially_paid ||
            inv.status === PaymentStatus.processing)
        ) {
          throw new Error(
            "This order has a payment against it — please contact support to cancel.",
          )
        }
      }

      // Tasks referencing this order have onDelete: SetNull, so they survive.
      await prisma.serviceOrder.delete({ where: { id: order.id } })
      if (order.invoiceId) {
        const shareCount = await prisma.serviceOrder.count({
          where: { invoiceId: order.invoiceId },
        })
        if (shareCount === 0) {
          await prisma.invoice.update({
            where: { id: order.invoiceId },
            data: { deletedAt: new Date() },
          })
        }
      }

      const org = await prisma.organization.findUnique({
        where: { id: order.organizationId },
        select: { name: true },
      })
      await createAdminNotification({
        kind: "order.placed",
        title: "Order cancelled",
        body: `${org?.name ?? "A customer"} cancelled an order.`,
        link: "/admin/orders",
      }).catch(() => {})

      return { ok: true }
    }),

  listForUser: protectedProcedure.query(async ({ ctx }) => {
    const members = await prisma.member.findMany({
      where: { userId: ctx.user.id, organization: { deletedAt: null } },
      select: { organizationId: true },
    })
    const orgIds = members.map((m) => m.organizationId)
    if (!orgIds.length) return []
    const [orders, orgs] = await Promise.all([
      prisma.serviceOrder.findMany({
        where: { organizationId: { in: orgIds } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.organization.findMany({
        where: { id: { in: orgIds } },
        select: { id: true, name: true },
      }),
    ])
    const orgMap = new Map(orgs.map((o) => [o.id, o]))
    const enriched = await attachInvoiceAndService(orders)
    return Promise.all(
      enriched.map(async (o) => ({
        ...o,
        organization: orgMap.get(o.organizationId) ?? null,
        orderNo: await orderNoFor(o.createdAt),
      })),
    )
  }),

  listAll: adminProcedure.query(async () => {
    const orders = await prisma.serviceOrder.findMany({
      orderBy: { createdAt: "desc" },
    })
    const orderNoById = new Map(
      withOrderNos(orders).map((o) => [o.id, o.orderNo]),
    )
    const enriched = await attachInvoiceAndService(orders)
    const orgIds = [...new Set(orders.map((o) => o.organizationId))]
    const orgs = orgIds.length
      ? await prisma.organization.findMany({
          where: { id: { in: orgIds } },
          select: {
            id: true,
            name: true,
            members: {
              where: { role: "owner" },
              select: {
                user: { select: { id: true, name: true, email: true } },
              },
              take: 1,
            },
          },
        })
      : []
    const orgMap = new Map(orgs.map((o) => [o.id, o]))
    return enriched.map((o) => {
      const org = orgMap.get(o.organizationId)
      return {
        ...o,
        organization: org ? { id: org.id, name: org.name } : null,
        owner: org?.members[0]?.user ?? null,
        orderNo: orderNoById.get(o.id) ?? "",
      }
    })
  }),

  /** Admin: a single enriched order (same shape as listAll rows). */
  adminGetById: adminProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.id },
      })
      if (!order) return null
      const enriched = await attachInvoiceAndService([order])
      const org = await prisma.organization.findUnique({
        where: { id: order.organizationId },
        select: {
          id: true,
          name: true,
          members: {
            where: { role: "owner" },
            select: { user: { select: { id: true, name: true, email: true } } },
            take: 1,
          },
        },
      })
      return {
        ...enriched[0],
        organization: org ? { id: org.id, name: org.name } : null,
        owner: org?.members[0]?.user ?? null,
        orderNo: await orderNoFor(order.createdAt),
      }
    }),

  updateStatus: adminProcedure
    .input(
      z.object({ id: z.string(), status: z.nativeEnum(ServiceOrderStatus) }),
    )
    .mutation(async ({ input }) => {
      const updated = await prisma.serviceOrder.update({
        where: { id: input.id },
        data: { status: input.status },
      })
      const svc = await prisma.service.findUnique({
        where: { id: updated.serviceId },
        select: { title: true },
      })
      await emailUserOrderStatus(
        updated.organizationId,
        updated.id,
        svc?.title ?? "your service",
        input.status,
      ).catch(() => {})
      return updated
    }),

  /** Admin: the checklist steps for an order, in order. */
  checklist: adminProcedure
    .input(z.object({ orderId: z.string() }))
    .query(({ input }) =>
      prisma.checklistItem.findMany({
        where: { serviceOrderId: input.orderId },
        orderBy: { position: "asc" },
      }),
    ),

  /** Admin: tick/untick a checklist step; recomputes order status + audits it. */
  toggleChecklistItem: adminProcedure
    .input(z.object({ itemId: z.string(), done: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const item = await prisma.checklistItem.update({
        where: { id: input.itemId },
        data: {
          done: input.done,
          doneById: input.done ? ctx.user.id : null,
          doneByEmail: input.done ? ctx.user.email : null,
          doneAt: input.done ? new Date() : null,
        },
      })
      if (item.serviceOrderId) {
        await logAudit({
          actorId: ctx.user.id,
          actorEmail: ctx.user.email,
          action: input.done ? "checklist.tick" : "checklist.untick",
          targetType: "service_order",
          targetId: item.serviceOrderId,
          meta: { label: item.label },
        })
        await recomputeServiceOrderStatus(item.serviceOrderId)
      }
      if (item.organizationId) {
        await logAudit({
          actorId: ctx.user.id,
          actorEmail: ctx.user.email,
          action: input.done ? "checklist.tick" : "checklist.untick",
          targetType: "organization",
          targetId: item.organizationId,
          meta: { label: item.label },
        })
        await recomputeFormationStatus(item.organizationId)
      }
      return item
    }),

  /** Admin: flag/clear "action needed" (rejected/blocked) on an order. */
  setNeedsAction: adminProcedure
    .input(z.object({ orderId: z.string(), reason: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const reason = input.reason?.trim() || null
      await prisma.serviceOrder.update({
        where: { id: input.orderId },
        data: { needsActionReason: reason },
      })
      await logAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: reason ? "checklist.action_needed" : "checklist.action_cleared",
        targetType: "service_order",
        targetId: input.orderId,
        meta: reason ? { reason } : undefined,
      })
      return recomputeServiceOrderStatus(input.orderId)
    }),

  /** Admin: modify any field of an order (status, requirements, price). */
  adminUpdate: adminProcedure
    .input(
      z.object({
        id: z.string(),
        status: z.nativeEnum(ServiceOrderStatus).optional(),
        amount: z.number().nonnegative().optional(),
        themeId: z.string().nullable().optional(),
        customDesignUrl: z
          .string()
          .transform(toStoredFileUrl)
          .nullable()
          .optional(),
        contactCompany: z.string().nullable().optional(),
        contactAddress: z.string().nullable().optional(),
        contactEmail: z.string().nullable().optional(),
        contactPhone: z.string().nullable().optional(),
        credentials: z.any().optional(),
        rdpHost: z.string().nullable().optional(),
        rdpUsername: z.string().nullable().optional(),
        rdpPassword: z.string().nullable().optional(),
        rdpPort: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.id },
      })
      if (!order) throw new Error("Order not found")

      const updated = await prisma.serviceOrder.update({
        where: { id: input.id },
        data: {
          ...(input.status !== undefined && { status: input.status }),
          ...(input.themeId !== undefined && { themeId: input.themeId }),
          ...(input.customDesignUrl !== undefined && {
            customDesignUrl: input.customDesignUrl,
          }),
          ...(input.contactCompany !== undefined && {
            contactCompany: input.contactCompany,
          }),
          ...(input.contactAddress !== undefined && {
            contactAddress: input.contactAddress,
          }),
          ...(input.contactEmail !== undefined && {
            contactEmail: input.contactEmail,
          }),
          ...(input.contactPhone !== undefined && {
            contactPhone: input.contactPhone,
          }),
          ...(input.credentials !== undefined && {
            credentials: input.credentials,
          }),
          ...(input.rdpHost !== undefined && { rdpHost: input.rdpHost }),
          ...(input.rdpUsername !== undefined && {
            rdpUsername: input.rdpUsername,
          }),
          ...(input.rdpPassword !== undefined && {
            rdpPassword: input.rdpPassword,
          }),
          ...(input.rdpPort !== undefined && { rdpPort: input.rdpPort }),
        },
      })

      // Adjust the linked invoice price when asked. Guard against invoices that
      // are shared by several orders (e.g. onboarding multi-service checkout).
      if (input.amount !== undefined && order.invoiceId) {
        const shareCount = await prisma.serviceOrder.count({
          where: { invoiceId: order.invoiceId },
        })
        if (shareCount > 1) {
          throw new Error(
            "This invoice covers multiple orders — edit the amount from the Invoices page instead.",
          )
        }
        const svc = await prisma.service.findUnique({
          where: { id: order.serviceId },
          select: { title: true },
        })
        await prisma.invoice.update({
          where: { id: order.invoiceId },
          data: {
            amount: input.amount,
            items: [{ title: svc?.title ?? "Service", amount: input.amount }],
          },
        })
      }

      return updated
    }),

  /**
   * Admin: delete an order (optionally the linked invoice too).
   *
   * If the linked invoice has money paid against it and no other order still
   * points to it, that paid amount is automatically refunded to the client's
   * wallet and the invoice is voided (soft-deleted) — money can't be returned
   * while a "paid" record lingers. Unpaid invoices are only removed when the
   * admin ticks `deleteInvoice`.
   */
  remove: adminProcedure
    .input(z.object({ id: z.string(), deleteInvoice: z.boolean().optional() }))
    .mutation(async ({ input, ctx }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.id },
      })
      if (!order) throw new Error("Order not found")

      // Tasks referencing this order have onDelete: SetNull, so they survive.
      await prisma.serviceOrder.delete({ where: { id: input.id } })

      let refund: { amount: number; userId: string } | null = null

      if (order.invoiceId) {
        // Only touch the invoice if no other order still points to it.
        const shareCount = await prisma.serviceOrder.count({
          where: { invoiceId: order.invoiceId },
        })
        if (shareCount === 0) {
          const invoice = await prisma.invoice.findUnique({
            where: { id: order.invoiceId },
            select: {
              id: true,
              number: true,
              amountPaid: true,
              organizationId: true,
              deletedAt: true,
            },
          })
          const paid = invoice ? round2(invoice.amountPaid) : 0

          if (invoice && !invoice.deletedAt && paid > 0) {
            // Refund the paid amount to the payer's wallet and void the invoice.
            const userId = await resolveRefundRecipient(
              invoice.id,
              invoice.organizationId,
            )
            if (userId) {
              await prisma.$transaction([
                prisma.walletTransaction.create({
                  data: {
                    userId,
                    type: WalletTxType.topup,
                    status: WalletTxStatus.approved,
                    amount: paid,
                    method: "refund",
                    invoiceId: invoice.id,
                    note: "Refund for deleted order",
                    adminNote: `Auto-refund: order deleted (invoice #${invoice.number})`,
                    decidedAt: new Date(),
                    decidedById: ctx.user.id,
                  },
                }),
                prisma.invoice.update({
                  where: { id: invoice.id },
                  data: {
                    deletedAt: new Date(),
                    amountPaid: 0,
                    status: PaymentStatus.unpaid,
                  },
                }),
              ])
              refund = { amount: paid, userId }

              await createAdminNotification({
                kind: "wallet.topup_submitted",
                title: `Refund issued: $${paid.toFixed(2)}`,
                body: `An order was deleted; $${paid.toFixed(2)} from invoice #${invoice.number} was refunded to the client's wallet.`,
                link: "/admin/wallet",
              }).catch(() => {})
            }
          } else if (input.deleteInvoice && invoice && !invoice.deletedAt) {
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: { deletedAt: new Date() },
            })
          }
        }
      }

      return { ok: true, refund }
    }),

  /**
   * The most recent RDP details saved on any order for this organization.
   * Used to pre-fill the RDP form when ordering another RDP-required service
   * for a company that already has RDP access on file. Member-only.
   */
  latestRdp: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .query(async ({ input, ctx }) => {
      const member = await prisma.member.findFirst({
        where: { organizationId: input.organizationId, userId: ctx.user.id },
        select: { id: true },
      })
      if (!member) return null
      const order = await prisma.serviceOrder.findFirst({
        where: { organizationId: input.organizationId, rdpHost: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { rdpHost: true, rdpUsername: true, rdpPassword: true },
      })
      if (!order?.rdpHost) return null
      return {
        host: order.rdpHost ?? "",
        username: order.rdpUsername ?? "",
        password: order.rdpPassword ?? "",
      }
    }),

  /**
   * For each of the user's companies that has ordered a WordPress site, the
   * status of its most recent one. Used to annotate the company picker.
   */
  wordpressStatusByOrg: protectedProcedure.query(async ({ ctx }) => {
    const memberships = await prisma.member.findMany({
      where: { userId: ctx.user.id },
      select: { organizationId: true },
    })
    const orgIds = memberships.map((m) => m.organizationId)
    if (orgIds.length === 0) return []
    const orders = await prisma.serviceOrder.findMany({
      where: {
        organizationId: { in: orgIds },
        service: { type: "wordpress" },
      },
      orderBy: { createdAt: "desc" },
      select: { organizationId: true, status: true },
    })
    const seen = new Set<string>()
    const out: { organizationId: string; status: string }[] = []
    for (const o of orders) {
      if (seen.has(o.organizationId)) continue
      seen.add(o.organizationId)
      out.push({ organizationId: o.organizationId, status: o.status })
    }
    return out
  }),

  purchase: protectedProcedure
    .input(
      z.object({
        organizationId: z.string(),
        serviceId: z.string(),
        wordpress: wordpressInputSchema,
        rdp: rdpInputSchema,
        requirements: requirementsInputSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await assertOrgMember(ctx.user.id, input.organizationId)
      return purchaseServiceCore({
        organizationId: input.organizationId,
        serviceId: input.serviceId,
        wordpress: input.wordpress,
        rdp: input.rdp,
        requirements: input.requirements,
      })
    }),

  /**
   * Onboarding-only: purchase one service (typically WordPress) without
   * requiring a formed company. Provisions a personal org on the fly.
   */
  purchaseAsPersonal: protectedProcedure
    .input(
      z.object({
        serviceId: z.string(),
        wordpress: wordpressInputSchema,
        rdp: rdpInputSchema,
        requirements: requirementsInputSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const organizationId = await getOrCreatePersonalOrg(ctx.user)
      return purchaseServiceCore({
        organizationId,
        serviceId: input.serviceId,
        wordpress: input.wordpress,
        rdp: input.rdp,
        requirements: input.requirements,
      })
    }),

  /** Admin: issue a quoted invoice for a custom WordPress order awaiting quote. */
  quoteCustomOrder: adminProcedure
    .input(
      z.object({
        orderId: z.string(),
        amount: z.number().positive(),
        description: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const order = await prisma.serviceOrder.findUnique({
        where: { id: input.orderId },
      })
      if (!order) throw new Error("Order not found")
      if (order.invoiceId) throw new Error("Order already has an invoice")

      const svc = await prisma.service.findUnique({
        where: { id: order.serviceId },
        select: { title: true },
      })
      const description =
        input.description?.trim() ||
        (svc?.title
          ? `${svc.title} — custom design quote`
          : "Custom design quote")

      const invoice = await prisma.invoice.create({
        data: {
          organizationId: order.organizationId,
          amount: input.amount,
          description,
          items: [{ title: description, amount: input.amount }],
          status: PaymentStatus.unpaid,
        },
      })

      const updated = await prisma.serviceOrder.update({
        where: { id: order.id },
        data: {
          invoiceId: invoice.id,
          status: ServiceOrderStatus.pending,
        },
      })

      await emailUserNewInvoice(order.organizationId, {
        id: invoice.id,
        amount: invoice.amount,
        description: invoice.description,
      }).catch(() => {})

      return {
        ...updated,
        invoice: {
          id: invoice.id,
          number: invoice.number,
          amount: invoice.amount,
          status: invoice.status,
        },
      }
    }),

  /**
   * Onboarding-only: for a user without a company, purchase 1+ services and
   * create the personal account they'll be attached to. Returns the invoice
   * so the client can redirect them to the payment page.
   */
  checkoutPersonal: protectedProcedure
    .input(z.object({ serviceIds: z.array(z.string()).min(1) }))
    .mutation(async ({ input, ctx }) => {
      const services = await prisma.service.findMany({
        where: { id: { in: input.serviceIds } },
        select: { id: true, title: true, price: true, type: true },
      })
      if (services.length !== input.serviceIds.length) {
        throw new Error("One or more services could not be found.")
      }
      if (services.some((s) => s.type === "wordpress")) {
        throw new Error(
          "WordPress services must be checked out individually with theme + hosting details.",
        )
      }

      const organizationId = await getOrCreatePersonalOrg(ctx.user)

      const items = services.map((s) => ({ title: s.title, amount: s.price }))
      const total = items.reduce((sum, i) => sum + i.amount, 0)
      const description = services.map((s) => s.title).join(", ")

      const invoice = await prisma.invoice.create({
        data: {
          organizationId,
          amount: total,
          description,
          items,
          status: PaymentStatus.unpaid,
        },
      })

      for (const svc of services) {
        await prisma.serviceOrder.create({
          data: {
            organizationId,
            serviceId: svc.id,
            invoiceId: invoice.id,
          },
        })
      }

      await emailUserNewInvoice(organizationId, {
        id: invoice.id,
        amount: invoice.amount,
        description: invoice.description,
      }).catch(() => {})

      return {
        organizationId,
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        amount: invoice.amount,
        items,
      }
    }),
})
