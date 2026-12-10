import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { logAudit } from "@/lib/audit"
import { mask, maskCredentials } from "@/lib/mcp-mask"
import { deadlinesForOrg } from "@/lib/compliance"
import { computeWalletBalance } from "@/lib/trpc/routers/wallet"
import type { AgentUser } from "@/lib/mcp-tools"

// Extra MCP tools (added without touching the core switch). Reads reuse prisma /
// routers; writes are the safe set only. Everything paginates and masks secrets.

async function caller(user: AgentUser) {
  const { appRouter } = await import("@/lib/trpc/routers")
  return appRouter.createCaller({ session: null, user })
}

type Args = Record<string, string | number | boolean | undefined> & {
  items?: unknown
}
const page = (a: Args) => ({
  take: Math.min(Math.max(Number(a.limit) || 50, 1), 200),
  skip: Math.max(Number(a.offset) || 0, 0),
})
const balanceOf = (inv: { amount: number; amountPaid: number }) =>
  Math.round((inv.amount - inv.amountPaid) * 100) / 100

// Organization ids a client belongs to.
async function clientOrgIds(userId: string): Promise<string[]> {
  const ms = await prisma.member.findMany({
    where: { userId },
    select: { organizationId: true },
  })
  return ms.map((m) => m.organizationId)
}

export const EXTRA_WRITE_TOOLS = new Set<string>([
  "toggle_checklist_item",
  "add_note",
  "reply_ticket",
  "create_draft_invoice",
])

export const EXTRA_TOOLS = [
  // ---- Invoices & payments ----
  {
    name: "get_invoice",
    description:
      "Full invoice detail: line items, amount, amount paid, balance due, discount/coupon, status, every payment (date, amount, method, status, who decided — references masked), linked company/order, and how many reminders were sent.",
    input_schema: {
      type: "object",
      properties: { invoice_id: { type: "string" } },
      required: ["invoice_id"],
    },
  },
  {
    name: "list_payments",
    description:
      "List wallet/invoice payments across all clients. Filters: date_from, date_to (ISO), client_id, method, status. References masked.",
    input_schema: {
      type: "object",
      properties: {
        date_from: { type: "string" },
        date_to: { type: "string" },
        client_id: { type: "string" },
        method: { type: "string" },
        status: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  // ---- Finance ----
  {
    name: "finance_overview",
    description:
      "Finance summary for the signed-in admin: available balance, in-jars, lent out, net worth, this month's income/expense, per-business balances. Optional month (YYYY-MM).",
    input_schema: {
      type: "object",
      properties: { month: { type: "string" } },
    },
  },
  {
    name: "finance_transactions",
    description:
      "Finance transactions (income/expense/transfer/etc). Optional month (YYYY-MM), businessId.",
    input_schema: {
      type: "object",
      properties: {
        month: { type: "string" },
        business_id: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "finance_accounts",
    description: "Finance accounts (bank/MFS/cash/card) with balances.",
    input_schema: { type: "object", properties: {} },
  },
  // ---- Wallet / payouts / exchange ----
  {
    name: "get_wallet",
    description: "A client's wallet balance.",
    input_schema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "list_wallet_transactions",
    description:
      "Wallet transactions. Filters: client_id, status, type (topup|payout|invoice_payment|external_payment).",
    input_schema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        status: { type: "string" },
        type: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "list_payouts",
    description:
      "Freelancer/client payout requests with status. Filter: status.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "list_exchange_transactions",
    description: "Currency-exchange transactions with status. Filter: status.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  // ---- Tickets / discussions / documents ----
  {
    name: "get_ticket",
    description: "A support ticket with its full message thread.",
    input_schema: {
      type: "object",
      properties: { ticket_id: { type: "string" } },
      required: ["ticket_id"],
    },
  },
  {
    name: "list_discussions",
    description: "Freelancer discussion threads with recent messages.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_documents",
    description:
      "Document metadata for a company or client (name, type, review status, upload date). Never returns file contents.",
    input_schema: {
      type: "object",
      properties: {
        company_id: { type: "string" },
        client_id: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  // ---- Queues / people / catalog ----
  {
    name: "list_wordpress_queue",
    description:
      "WordPress orders that still need a build task created (what the dashboard 'wordpress' count measures), each with reason and age in days.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_freelancers",
    description: "Freelancers with their status.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_service",
    description:
      "Full detail of one service (price, features, checklist steps).",
    input_schema: {
      type: "object",
      properties: { service_id: { type: "string" } },
      required: ["service_id"],
    },
  },
  {
    name: "get_package",
    description: "Full detail of one formation package.",
    input_schema: {
      type: "object",
      properties: { package_id: { type: "string" } },
      required: ["package_id"],
    },
  },
  {
    name: "get_coupon",
    description: "Full detail of one coupon.",
    input_schema: {
      type: "object",
      properties: { coupon_id: { type: "string" } },
      required: ["coupon_id"],
    },
  },
  // ---- Activity / reports / data quality ----
  {
    name: "list_activity",
    description:
      "Recent admin activity from the audit log (who did what, when). Optional action prefix filter.",
    input_schema: {
      type: "object",
      properties: {
        action: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "report_revenue",
    description:
      "Revenue report. group_by 'month' (paid amounts per YYYY-MM) or 'service' (paid amounts per service).",
    input_schema: {
      type: "object",
      properties: { group_by: { type: "string", enum: ["month", "service"] } },
    },
  },
  {
    name: "report_outstanding",
    description:
      "Total outstanding balance due across all open (non-draft) invoices, plus the count.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "report_completion_times",
    description: "Average days from order creation to completion, per service.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "data_quality",
    description:
      "Data problems that hide deadlines: companies with no country set, and UK companies with no company number.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "view_as_client",
    description:
      "Read-only view of exactly what a client sees in their portal: companies, order statuses + checklist progress, invoices + balances, documents list, and tickets. No login, no impersonation, no writes. Logged as 'viewed via MCP'.",
    input_schema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  // ---- Safe writes ----
  {
    name: "toggle_checklist_item",
    description:
      "Tick or untick a checklist step on an order or formation. Updates status automatically.",
    input_schema: {
      type: "object",
      properties: {
        item_id: { type: "string" },
        done: { type: "boolean" },
      },
      required: ["item_id", "done"],
    },
  },
  {
    name: "add_note",
    description:
      "Add an internal admin note to an order, company, client or ticket. Not shown to the client.",
    input_schema: {
      type: "object",
      properties: {
        target_type: {
          type: "string",
          enum: ["order", "company", "client", "ticket"],
        },
        target_id: { type: "string" },
        body: { type: "string" },
      },
      required: ["target_type", "target_id", "body"],
    },
  },
  {
    name: "reply_ticket",
    description: "Post an admin reply on a support ticket.",
    input_schema: {
      type: "object",
      properties: {
        ticket_id: { type: "string" },
        body: { type: "string" },
      },
      required: ["ticket_id", "body"],
    },
  },
  {
    name: "create_draft_invoice",
    description:
      "Create a DRAFT invoice (not sent, not visible to the client, no email). Admin reviews/sends it later in the app.",
    input_schema: {
      type: "object",
      properties: {
        company_id: { type: "string" },
        amount: { type: "number" },
        description: { type: "string" },
      },
      required: ["company_id", "amount"],
    },
  },
] as const

export const extraArgSchemas: Record<string, z.ZodTypeAny> = {
  get_invoice: z.object({ invoice_id: z.string().min(1) }),
  list_payments: z
    .object({
      date_from: z.string().optional(),
      date_to: z.string().optional(),
      client_id: z.string().optional(),
      method: z.string().optional(),
      status: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  finance_overview: z.object({ month: z.string().optional() }).passthrough(),
  finance_transactions: z
    .object({
      month: z.string().optional(),
      business_id: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  finance_accounts: z.object({}).passthrough(),
  get_wallet: z.object({ client_id: z.string().min(1) }),
  list_wallet_transactions: z
    .object({
      client_id: z.string().optional(),
      status: z.string().optional(),
      type: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  list_payouts: z
    .object({
      status: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  list_exchange_transactions: z
    .object({
      status: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  get_ticket: z.object({ ticket_id: z.string().min(1) }),
  list_discussions: z.object({}).passthrough(),
  list_documents: z
    .object({
      company_id: z.string().optional(),
      client_id: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  list_wordpress_queue: z.object({}).passthrough(),
  list_freelancers: z.object({}).passthrough(),
  get_service: z.object({ service_id: z.string().min(1) }),
  get_package: z.object({ package_id: z.string().min(1) }),
  get_coupon: z.object({ coupon_id: z.string().min(1) }),
  list_activity: z
    .object({
      action: z.string().optional(),
      limit: z.coerce.number().optional(),
      offset: z.coerce.number().optional(),
    })
    .passthrough(),
  report_revenue: z.object({
    group_by: z.enum(["month", "service"]).optional(),
  }),
  report_outstanding: z.object({}).passthrough(),
  report_completion_times: z.object({}).passthrough(),
  data_quality: z.object({}).passthrough(),
  view_as_client: z.object({ client_id: z.string().min(1) }),
  toggle_checklist_item: z.object({
    item_id: z.string().min(1),
    done: z.boolean(),
  }),
  add_note: z.object({
    target_type: z.enum(["order", "company", "client", "ticket"]),
    target_id: z.string().min(1),
    body: z.string().min(1).max(5000),
  }),
  reply_ticket: z.object({
    ticket_id: z.string().min(1),
    body: z.string().min(1).max(5000),
  }),
  create_draft_invoice: z.object({
    company_id: z.string().min(1),
    amount: z.coerce.number().nonnegative(),
    description: z.string().optional(),
  }),
}

async function notesFor(targetType: string, targetId: string) {
  const notes = await prisma.internalNote.findMany({
    where: { targetType, targetId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { body: true, authorEmail: true, createdAt: true },
  })
  return notes
}

export async function execExtraTool(
  name: string,
  a: Args,
  user: AgentUser,
): Promise<unknown> {
  const c = await caller(user)

  switch (name) {
    case "get_invoice": {
      const inv = await prisma.invoice.findUnique({
        where: { id: String(a.invoice_id) },
        include: {
          organization: { select: { id: true, name: true, country: true } },
          walletTransactions: {
            select: {
              amount: true,
              method: true,
              status: true,
              transactionId: true,
              createdAt: true,
              decidedAt: true,
              decidedBy: { select: { email: true, name: true } },
            },
          },
        },
      })
      if (!inv) return { error: "Invoice not found." }
      const order = await prisma.serviceOrder.findFirst({
        where: { invoiceId: inv.id },
        select: { id: true, serviceId: true },
      })
      const reminders = await prisma.auditLog.count({
        where: { action: "invoice.reminder", targetId: inv.id },
      })
      return {
        id: inv.id,
        number: inv.number,
        status: inv.status,
        isDraft: inv.isDraft,
        currency: "USD",
        items: inv.items ?? null,
        amount: inv.amount,
        amountPaid: inv.amountPaid,
        balanceDue: balanceOf(inv),
        discountAmount: inv.discountAmount ?? 0,
        couponCode: inv.couponCode ?? null,
        dueDate: null, // not stored in schema
        company: inv.organization,
        orderId: order?.id ?? null,
        remindersSent: reminders,
        payments: inv.walletTransactions.map((p) => ({
          date: p.createdAt,
          amount: p.amount,
          method: p.method,
          status: p.status,
          reference: mask(p.transactionId),
          confirmedBy: p.decidedBy?.email ?? null,
          confirmedAt: p.decidedAt,
        })),
      }
    }

    case "list_payments": {
      const { take, skip } = page(a)
      const from = a.date_from ? new Date(String(a.date_from)) : undefined
      const to = a.date_to ? new Date(String(a.date_to)) : undefined
      const rows = await prisma.walletTransaction.findMany({
        where: {
          type: {
            in: ["invoice_payment", "external_payment", "topup"],
          },
          ...(a.client_id ? { userId: String(a.client_id) } : {}),
          ...(a.method ? { method: String(a.method) } : {}),
          ...(a.status ? { status: String(a.status) as never } : {}),
          ...(from || to
            ? {
                createdAt: {
                  ...(from ? { gte: from } : {}),
                  ...(to ? { lte: to } : {}),
                },
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          amount: true,
          method: true,
          status: true,
          type: true,
          transactionId: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
          invoice: { select: { number: true } },
        },
      })
      return rows.map((r) => ({
        ...r,
        transactionId: mask(r.transactionId),
      }))
    }

    case "finance_overview": {
      const o = await c.finance.overview({ month: a.month as string })
      return {
        totals: o.totals,
        month: o.month,
        businessBalances: o.businessBalances,
      }
    }
    case "finance_transactions": {
      const { take, skip } = page(a)
      const o = await c.finance.overview({
        month: a.month as string,
        businessId: a.business_id as string,
      })
      return o.transactions.slice(skip, skip + take)
    }
    case "finance_accounts": {
      const o = await c.finance.overview({})
      return {
        accounts: o.accounts,
        jars: o.jars,
        businesses: o.businessBalances,
      }
    }

    case "get_wallet": {
      const balance = await computeWalletBalance(String(a.client_id))
      return { clientId: String(a.client_id), balance }
    }
    case "list_wallet_transactions": {
      const { take, skip } = page(a)
      const rows = await prisma.walletTransaction.findMany({
        where: {
          ...(a.client_id ? { userId: String(a.client_id) } : {}),
          ...(a.status ? { status: String(a.status) as never } : {}),
          ...(a.type ? { type: String(a.type) as never } : {}),
        },
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          type: true,
          status: true,
          amount: true,
          method: true,
          transactionId: true,
          createdAt: true,
          user: { select: { id: true, email: true } },
        },
      })
      return rows.map((r) => ({ ...r, transactionId: mask(r.transactionId) }))
    }
    case "list_payouts": {
      const rows = await c.payouts.listAll()
      return rows
    }
    case "list_exchange_transactions": {
      const { take, skip } = page(a)
      return prisma.exchangeTransaction.findMany({
        where: a.status ? { status: String(a.status) as never } : undefined,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          status: true,
          amount: true,
          rate: true,
          createdAt: true,
          user: { select: { id: true, email: true } },
        },
      })
    }

    case "get_ticket": {
      const t = await prisma.ticket.findUnique({
        where: { id: String(a.ticket_id) },
        include: {
          user: { select: { id: true, name: true, email: true } },
          messages: {
            orderBy: { createdAt: "asc" },
            select: {
              body: true,
              fromAdmin: true,
              createdAt: true,
            },
          },
        },
      })
      if (!t) return { error: "Ticket not found." }
      const notes = await notesFor("ticket", t.id)
      return {
        id: t.id,
        subject: t.subject,
        status: t.status,
        client: t.user,
        messages: t.messages,
        internalNotes: notes,
      }
    }
    case "list_discussions": {
      return c.discussions.allThreads()
    }
    case "list_documents": {
      const { take, skip } = page(a)
      const orgIds = a.client_id
        ? await clientOrgIds(String(a.client_id))
        : a.company_id
          ? [String(a.company_id)]
          : []
      if (orgIds.length === 0) return []
      return prisma.document.findMany({
        where: { organizationId: { in: orgIds } },
        orderBy: { updatedAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          name: true,
          status: true,
          organizationId: true,
          createdAt: true,
          updatedAt: true,
        },
      })
    }

    case "list_wordpress_queue": {
      const rows = await prisma.serviceOrder.findMany({
        where: { service: { type: "wordpress" }, tasks: { none: {} } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          status: true,
          createdAt: true,
          organization: { select: { name: true } },
        },
      })
      const now = Date.now()
      return rows.map((o) => ({
        id: o.id,
        company: o.organization?.name ?? null,
        status: o.status,
        reason: "No build task created yet",
        ageDays: Math.floor((now - o.createdAt.getTime()) / 86_400_000),
        link: `/admin/orders/${o.id}`,
      }))
    }
    case "list_freelancers": {
      return c.freelancers.list()
    }
    case "get_service": {
      return prisma.service.findUnique({ where: { id: String(a.service_id) } })
    }
    case "get_package": {
      return prisma.package.findUnique({ where: { id: String(a.package_id) } })
    }
    case "get_coupon": {
      return prisma.coupon.findUnique({ where: { id: String(a.coupon_id) } })
    }

    case "list_activity": {
      const { take, skip } = page(a)
      return prisma.auditLog.findMany({
        where: a.action
          ? { action: { startsWith: String(a.action) } }
          : undefined,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          action: true,
          actorEmail: true,
          targetType: true,
          targetId: true,
          createdAt: true,
        },
      })
    }

    case "report_revenue": {
      if (a.group_by === "service") {
        const orders = await prisma.serviceOrder.findMany({
          where: { invoiceId: { not: null } },
          select: {
            invoiceId: true,
            service: { select: { title: true } },
          },
        })
        const invIds = orders
          .map((o) => o.invoiceId)
          .filter((x): x is string => !!x)
        const invs = await prisma.invoice.findMany({
          where: { id: { in: invIds } },
          select: { id: true, amountPaid: true },
        })
        const paidById = new Map(invs.map((i) => [i.id, i.amountPaid]))
        const byService = new Map<string, number>()
        for (const o of orders) {
          const key = o.service?.title ?? "—"
          const paid = o.invoiceId ? (paidById.get(o.invoiceId) ?? 0) : 0
          byService.set(key, (byService.get(key) ?? 0) + paid)
        }
        return [...byService.entries()]
          .map(([service, revenue]) => ({ service, revenue }))
          .sort((x, y) => y.revenue - x.revenue)
      }
      const invs = await prisma.invoice.findMany({
        where: { deletedAt: null, isDraft: false, amountPaid: { gt: 0 } },
        select: { amountPaid: true, updatedAt: true },
      })
      const byMonth = new Map<string, number>()
      for (const i of invs) {
        const k = i.updatedAt.toISOString().slice(0, 7)
        byMonth.set(k, (byMonth.get(k) ?? 0) + i.amountPaid)
      }
      return [...byMonth.entries()]
        .map(([month, revenue]) => ({ month, revenue }))
        .sort((x, y) => x.month.localeCompare(y.month))
    }
    case "report_outstanding": {
      const invs = await prisma.invoice.findMany({
        where: {
          deletedAt: null,
          isDraft: false,
          status: { in: ["unpaid", "partially_paid", "processing"] },
        },
        select: { amount: true, amountPaid: true },
      })
      const total = invs.reduce((s, i) => s + balanceOf(i), 0)
      return {
        outstandingTotal: Math.round(total * 100) / 100,
        invoices: invs.length,
      }
    }
    case "report_completion_times": {
      const orders = await prisma.serviceOrder.findMany({
        where: { status: "completed" },
        select: {
          createdAt: true,
          updatedAt: true,
          service: { select: { title: true } },
        },
      })
      const agg = new Map<string, { total: number; n: number }>()
      for (const o of orders) {
        const key = o.service?.title ?? "—"
        const days =
          (o.updatedAt.getTime() - o.createdAt.getTime()) / 86_400_000
        const cur = agg.get(key) ?? { total: 0, n: 0 }
        cur.total += days
        cur.n += 1
        agg.set(key, cur)
      }
      return [...agg.entries()].map(([service, v]) => ({
        service,
        avgDaysToComplete: Math.round((v.total / v.n) * 10) / 10,
        completed: v.n,
      }))
    }
    case "data_quality": {
      const orgs = await prisma.organization.findMany({
        where: { deletedAt: null, type: "company" },
        select: { id: true, name: true, country: true, companyId: true },
      })
      return {
        missingCountry: orgs
          .filter((o) => !o.country)
          .map((o) => ({ id: o.id, name: o.name })),
        ukMissingCompanyNumber: orgs
          .filter(
            (o) => (o.country ?? "").toLowerCase() === "uk" && !o.companyId,
          )
          .map((o) => ({ id: o.id, name: o.name })),
      }
    }

    case "view_as_client": {
      const userId = String(a.client_id)
      const client = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, phone: true },
      })
      if (!client) return { error: "Client not found." }
      const orgIds = await clientOrgIds(userId)
      const [companies, orders, invoices, documents, tickets, balance] =
        await Promise.all([
          prisma.organization.findMany({
            where: { id: { in: orgIds }, deletedAt: null },
            select: { id: true, name: true, status: true, companyId: true },
          }),
          prisma.serviceOrder.findMany({
            where: { organizationId: { in: orgIds } },
            select: {
              id: true,
              status: true,
              service: { select: { title: true } },
              checklistItems: { select: { done: true } },
            },
          }),
          prisma.invoice.findMany({
            where: {
              organizationId: { in: orgIds },
              deletedAt: null,
              isDraft: false,
            },
            select: {
              number: true,
              amount: true,
              amountPaid: true,
              status: true,
            },
          }),
          prisma.document.findMany({
            where: { organizationId: { in: orgIds } },
            select: { name: true, status: true, createdAt: true },
          }),
          prisma.ticket.findMany({
            where: { userId },
            select: { id: true, subject: true, status: true },
          }),
          computeWalletBalance(userId),
        ])
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: "mcp:view_as_client",
        targetType: "user",
        targetId: userId,
        meta: { note: "viewed via MCP" },
      })
      return {
        client,
        walletBalance: balance,
        companies,
        orders: orders.map((o) => ({
          id: o.id,
          service: o.service?.title ?? null,
          status: o.status,
          checklist: `${o.checklistItems.filter((i) => i.done).length}/${o.checklistItems.length}`,
        })),
        invoices: invoices.map((i) => ({
          number: i.number,
          amount: i.amount,
          balanceDue: balanceOf(i),
          status: i.status,
        })),
        documents,
        tickets,
      }
    }

    // ---- Safe writes ----
    case "toggle_checklist_item": {
      return c.serviceOrders.toggleChecklistItem({
        itemId: String(a.item_id),
        done: Boolean(a.done),
      })
    }
    case "add_note": {
      const note = await prisma.internalNote.create({
        data: {
          targetType: String(a.target_type),
          targetId: String(a.target_id),
          body: String(a.body),
          authorId: user.id,
          authorEmail: user.email,
        },
      })
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: "mcp:add_note",
        targetType: String(a.target_type),
        targetId: String(a.target_id),
      })
      return { id: note.id, ok: true }
    }
    case "reply_ticket": {
      const msg = await prisma.ticketMessage.create({
        data: {
          ticketId: String(a.ticket_id),
          senderId: user.id,
          fromAdmin: true,
          body: String(a.body),
        },
      })
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: "mcp:reply_ticket",
        targetType: "ticket",
        targetId: String(a.ticket_id),
      })
      return { id: msg.id, ok: true }
    }
    case "create_draft_invoice": {
      const inv = await prisma.invoice.create({
        data: {
          organizationId: String(a.company_id),
          amount: Number(a.amount),
          description: a.description ? String(a.description) : null,
          isDraft: true,
        },
      })
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: "mcp:create_draft_invoice",
        targetType: "invoice",
        targetId: inv.id,
        meta: { amount: Number(a.amount) },
      })
      return { id: inv.id, number: inv.number, isDraft: true }
    }

    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

// Build enhanced extras the core get_* tools reuse.
export async function companyDeadlinesAndExtras(orgId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      name: true,
      country: true,
      state: true,
      companyId: true,
      incorporatedOn: true,
      registeredAddress: true,
      ein: true,
      confirmationStatementDue: true,
      accountsFilingDue: true,
      needsActionReason: true,
      directors: {
        select: { firstName: true, lastName: true, email: true, phone: true },
      },
      documents: {
        select: { name: true, status: true, createdAt: true },
      },
      serviceOrders: { select: { id: true, serviceId: true, status: true } },
      checklistItems: {
        orderBy: { position: "asc" },
        select: { label: true, done: true, doneByEmail: true, doneAt: true },
      },
    },
  })
  if (!org) return null
  const deadlines = await deadlinesForOrg(org).catch(() => [])
  return {
    companyNumber: org.companyId ?? null,
    incorporatedOn: org.incorporatedOn ?? null,
    registeredAddress: org.registeredAddress ?? null,
    ein: mask(org.ein),
    countryMissing: !org.country,
    directors: org.directors, // no ID/DOB fields selected
    documents: org.documents,
    orders: org.serviceOrders,
    checklist: org.checklistItems,
    deadlines: deadlines.map((d) => ({
      kind: d.kind,
      label: d.label,
      due: d.due,
      days: d.days,
    })),
    actionNeeded: org.needsActionReason ?? null,
  }
}
