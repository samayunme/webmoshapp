import { TRPCError } from "@trpc/server"
import { z } from "zod"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"
import {
  CompanyStatus,
  DocumentStatus,
  ExchangeTxStatus,
  PaymentStatus,
  PayoutStatus,
  ServiceOrderStatus,
  TaskStatus,
  TicketStatus,
  WalletTxStatus,
} from "@/generated/prisma/enums"
import { getCompaniesHouseDates } from "@/lib/companies-house"
import { allDeadlines, deadlinesForOrgId } from "@/lib/compliance"
import { emailComplianceReminder } from "@/lib/notify"
import { logAudit } from "@/lib/audit"
import { stuckItems } from "@/lib/stuck"
import { createAdminNotification } from "@/lib/notifications"

/** Bucket a date-diff (in days from now) into overdue/30/60/90. */
function bucketByDays(days: number): "overdue" | "d30" | "d60" | "d90" {
  if (days < 0) return "overdue"
  if (days <= 30) return "d30"
  if (days <= 60) return "d60"
  return "d90"
}

/** Ticket priority derived from status + age (no schema change required). */
function ticketPriority(t: {
  status: TicketStatus
  createdAt: Date
  updatedAt: Date
}): "high" | "medium" | "low" {
  if (t.status !== TicketStatus.open) return "low"
  const ageHours = (Date.now() - new Date(t.updatedAt).getTime()) / 36e5
  if (ageHours >= 24) return "high"
  const totalAgeHours = (Date.now() - new Date(t.createdAt).getTime()) / 36e5
  if (totalAgeHours >= 4) return "medium"
  return "low"
}

export const adminRouter = router({
  /**
   * Counts of items needing admin attention per sidebar section. One query,
   * polled by the admin sidebar to render the badge next to each tab.
   */
  // Badge/dashboard counts — each is "items needing admin attention" of that kind:
  //  formations  = companies awaiting setup (CompanyStatus.pending)
  //  wordpress   = paid WordPress orders with no build task created yet
  //  orders      = service orders not yet started (pending or awaiting_quote)
  //  tickets     = open support tickets
  //  freelancers = tasks submitted for review (in_review)
  //  discussions = unread task messages from freelancers
  //  payouts     = payout requests pending a decision
  //  invoices    = invoices with a submitted payment to verify (processing)
  //  wallet      = wallet top-ups pending approval
  //  exchange    = currency-exchange requests pending
  //  stuck       = orders/formations unchanged past their "stuck" threshold
  actionCounts: adminProcedure.query(async () => {
    const [
      formations,
      wordpress,
      orders,
      tickets,
      freelancers,
      discussions,
      payouts,
      invoices,
      wallet,
      exchange,
    ] = await Promise.all([
      prisma.organization.count({
        where: {
          deletedAt: null,
          type: "company",
          status: CompanyStatus.pending,
        },
      }),
      prisma.serviceOrder.count({
        where: { service: { type: "wordpress" }, tasks: { none: {} } },
      }),
      prisma.serviceOrder.count({
        where: {
          status: {
            in: [ServiceOrderStatus.pending, ServiceOrderStatus.awaiting_quote],
          },
        },
      }),
      prisma.ticket.count({ where: { status: TicketStatus.open } }),
      prisma.task.count({ where: { status: TaskStatus.in_review } }),
      prisma.taskMessage.count({
        where: { fromAdmin: false, readByAdmin: false },
      }),
      prisma.payout.count({ where: { status: PayoutStatus.pending } }),
      prisma.invoice.count({
        where: { deletedAt: null, status: PaymentStatus.processing },
      }),
      prisma.walletTransaction.count({
        where: { status: WalletTxStatus.pending },
      }),
      prisma.exchangeTransaction.count({
        where: { status: ExchangeTxStatus.pending },
      }),
    ])
    const stuck = (await stuckItems()).length
    return {
      formations,
      wordpress,
      orders,
      tickets,
      freelancers,
      discussions,
      payouts,
      invoices,
      wallet,
      exchange,
      stuck,
    }
  }),

  /** Orders/formations that haven't moved past their "stuck" threshold. */
  stuck: adminProcedure.query(() => stuckItems()),

  /**
   * 1. Compliance deadline tracker — companies with confirmation-statement or
   *    annual-accounts filings due in the next 90 days, bucketed by urgency.
   *    Enriches UK companies with live Companies House dates.
   */
  complianceDeadlines: adminProcedure.query(async () => {
    const orgs = await prisma.organization.findMany({
      where: { deletedAt: null, type: "company" },
      select: {
        id: true,
        name: true,
        country: true,
        companyId: true,
        status: true,
        confirmationStatementDue: true,
        accountsFilingDue: true,
      },
    })

    // Enrich UK companies with live CH dates (only when DB is missing them).
    const enriched = await Promise.all(
      orgs.map(async (o) => {
        if (
          o.country !== "uk" ||
          !o.companyId ||
          (o.confirmationStatementDue && o.accountsFilingDue)
        ) {
          return o
        }
        const dates = await getCompaniesHouseDates(o.companyId).catch(
          () => null,
        )
        if (!dates) return o
        return {
          ...o,
          confirmationStatementDue:
            o.confirmationStatementDue ??
            (dates.confirmationNextDue
              ? new Date(dates.confirmationNextDue)
              : null),
          accountsFilingDue:
            o.accountsFilingDue ??
            (dates.accountsNextDue ? new Date(dates.accountsNextDue) : null),
        }
      }),
    )

    type Bucket = "overdue" | "d30" | "d60" | "d90"
    type Kind = "confirmation" | "accounts"
    const items: {
      orgId: string
      orgName: string
      country: string | null
      kind: Kind
      due: Date
      days: number
      bucket: Bucket
    }[] = []

    for (const o of enriched) {
      for (const [kind, due] of [
        ["confirmation", o.confirmationStatementDue],
        ["accounts", o.accountsFilingDue],
      ] as [Kind, Date | null][]) {
        if (!due) continue
        const days = Math.floor(
          (new Date(due).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
        )
        if (days > 90) continue
        items.push({
          orgId: o.id,
          orgName: o.name,
          country: o.country ?? null,
          kind,
          due: new Date(due),
          days,
          bucket: bucketByDays(days),
        })
      }
    }

    items.sort((a, b) => a.days - b.days)

    const counts = {
      overdue: items.filter((i) => i.bucket === "overdue").length,
      d30: items.filter((i) => i.bucket === "d30").length,
      d60: items.filter((i) => i.bucket === "d60").length,
      d90: items.filter((i) => i.bucket === "d90").length,
    }
    return { items, counts }
  }),

  /**
   * Full deadlines list for the Deadlines page: every live company's UK/US
   * compliance deadlines, soonest first, filterable by country + status.
   */
  deadlines: adminProcedure
    .input(
      z
        .object({
          country: z.enum(["uk", "us"]).optional(),
          status: z.enum(["overdue", "soon", "upcoming"]).optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      let items = await allDeadlines()
      if (input?.country)
        items = items.filter(
          (i) => (i.country ?? "uk").toLowerCase() === input.country,
        )
      if (input?.status === "overdue") items = items.filter((i) => i.days < 0)
      else if (input?.status === "soon")
        items = items.filter((i) => i.days >= 0 && i.days <= 30)
      else if (input?.status === "upcoming")
        items = items.filter((i) => i.days > 30)
      return items
    }),

  /**
   * One-click "create order" from a deadline so a filing becomes billable work.
   * Creates an awaiting_quote service order against a reusable "Compliance filing"
   * service; the admin then issues a quote through the normal flow.
   */
  createDeadlineOrder: adminProcedure
    .input(z.object({ organizationId: z.string(), label: z.string().min(1) }))
    .mutation(async ({ input }) => {
      let svc = await prisma.service.findFirst({
        where: { title: "Compliance filing" },
      })
      if (!svc)
        svc = await prisma.service.create({
          data: {
            title: "Compliance filing",
            description: "Annual compliance filing handled by Webmosh.",
            features: ["Filing prepared and submitted"],
            price: 0,
            type: "general",
          },
        })
      const order = await prisma.serviceOrder.create({
        data: {
          organizationId: input.organizationId,
          serviceId: svc.id,
          status: ServiceOrderStatus.awaiting_quote,
          requirementValues: [{ label: "Filing", value: input.label }],
        },
      })
      await createAdminNotification({
        kind: "order.placed",
        title: `Filing order: ${input.label}`,
        body: "Created from a compliance deadline — issue a quote to bill it.",
        link: "/admin/orders",
      })
      return { id: order.id }
    }),

  /**
   * Admin "Send reminder" on the Deadlines page: email the company owner about
   * one filing now. The deadline is looked up server-side (never trusted from
   * the browser); the admin copy is skipped since the admin sent it.
   */
  sendDeadlineReminder: adminProcedure
    .input(
      z.object({
        organizationId: z.string().min(1),
        kind: z.enum([
          "confirmation",
          "accounts",
          "us_annual_report",
          "registered_agent",
          "boi",
        ]),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const d = (await deadlinesForOrgId(input.organizationId)).find(
        (x) => x.kind === input.kind,
      )
      if (!d)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That deadline no longer exists for this company.",
        })
      const { clientEmail } = await emailComplianceReminder({
        organizationId: d.orgId,
        orgName: d.orgName,
        label: d.label,
        due: d.due,
        days: d.days,
        toAdmin: false,
      })
      if (!clientEmail)
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Not sent: this company has no owner email, or the client reminder email is switched off in Emails.",
        })
      await logAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: "deadline.reminder_sent",
        targetType: "organization",
        targetId: d.orgId,
        meta: { filing: d.label, due: d.due.toISOString(), to: clientEmail },
      })
      return { sentTo: clientEmail }
    }),

  /** Documents awaiting admin review (status = submitted). */
  docsToReview: adminProcedure.query(async () => {
    const docs = await prisma.document.findMany({
      where: { status: DocumentStatus.submitted },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: {
        id: true,
        name: true,
        value: true,
        createdAt: true,
        updatedAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            directors: {
              select: { firstName: true, lastName: true },
              take: 3,
            },
          },
        },
      },
    })
    return docs.map((d) => ({
      ...d,
      directorNames: d.organization?.directors
        .map((dir) => `${dir.firstName} ${dir.lastName}`.trim())
        .filter(Boolean),
    }))
  }),

  /**
   * Prioritized invoice feed for the dashboard.
   * Order: processing (verify now) → rejected → unpaid → paid, then newest first.
   * Returns latest 8 across all statuses.
   */
  invoicesToReview: adminProcedure.query(async () => {
    const invoices = await prisma.invoice.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        id: true,
        number: true,
        amount: true,
        description: true,
        status: true,
        paymentMethod: true,
        transactionId: true,
        createdAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            members: {
              where: { role: "owner" },
              take: 1,
              select: {
                user: { select: { name: true, email: true } },
              },
            },
          },
        },
      },
    })
    const priority: Record<string, number> = {
      processing: 0,
      rejected: 1,
      unpaid: 2,
      paid: 3,
    }
    const sorted = invoices
      .map((inv) => ({
        ...inv,
        owner: inv.organization?.members?.[0]?.user ?? null,
      }))
      .sort((a, b) => {
        const diff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9)
        if (diff !== 0) return diff
        return b.createdAt.getTime() - a.createdAt.getTime()
      })
    return sorted.slice(0, 4)
  }),

  /** Recent orders — most-recent service orders across all clients. */
  recentOrders: adminProcedure.query(async () => {
    const orders = await prisma.serviceOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        status: true,
        createdAt: true,
        service: { select: { title: true } },
        organization: { select: { id: true, name: true } },
        invoiceId: true,
      },
    })
    const ids = orders.map((o) => o.invoiceId).filter((x): x is string => !!x)
    const invoices = ids.length
      ? await prisma.invoice.findMany({
          where: { id: { in: ids } },
          select: { id: true, amount: true },
        })
      : []
    const amountOf = new Map(invoices.map((i) => [i.id, i.amount]))
    return orders.map(({ invoiceId, ...o }) => ({
      ...o,
      amount: invoiceId ? (amountOf.get(invoiceId) ?? null) : null,
    }))
  }),

  /**
   * Home dashboard KPIs: this calendar month vs last month (for the change
   * pills), plus the newest client sign-ups.
   */
  /**
   * Home dashboard in one round trip: period series (weekly / monthly /
   * yearly) for revenue and new orders, KPI totals with month-on-month
   * change, newest clients and a 26-week daily activity grid.
   */
  dashboard: adminProcedure.query(async () => {
    const now = new Date()
    const DAY = 86_400_000
    const since = new Date(now.getFullYear() - 10, 0, 1)

    const [paid, orders, orgs, tickets, users, clientTotal] = await Promise.all(
      [
        prisma.invoice.findMany({
          where: {
            status: PaymentStatus.paid,
            deletedAt: null,
            createdAt: { gte: since },
          },
          select: { amount: true, createdAt: true },
        }),
        prisma.serviceOrder.findMany({
          where: { createdAt: { gte: since } },
          select: { createdAt: true },
        }),
        prisma.organization.findMany({
          where: { deletedAt: null, type: "company" },
          select: { createdAt: true, status: true },
        }),
        prisma.ticket.findMany({
          select: { createdAt: true, status: true },
        }),
        prisma.user.findMany({
          where: { role: "user" },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            createdAt: true,
            _count: { select: { members: true } },
          },
        }),
        prisma.user.count({ where: { role: "user" } }),
      ],
    )

    // ---- period buckets ----
    type Bucket = { label: string; start: Date; end: Date }
    const weekStart = (d: Date) => {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
      x.setDate(x.getDate() - ((x.getDay() + 6) % 7)) // Monday
      return x
    }
    const buckets = (period: "weekly" | "monthly" | "yearly", back = 0) => {
      const out: Bucket[] = []
      if (period === "weekly") {
        const w0 = weekStart(now)
        for (let i = 11 + back; i >= back; i--) {
          const start = new Date(w0.getTime() - i * 7 * DAY)
          const end = new Date(start.getTime() + 7 * DAY)
          out.push({
            label: start.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
            }),
            start,
            end,
          })
        }
      } else if (period === "monthly") {
        for (let i = 11 + back; i >= back; i--) {
          const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
          const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
          out.push({
            label: start.toLocaleDateString("en-US", { month: "short" }),
            start,
            end,
          })
        }
      } else {
        for (let i = 4 + back; i >= back; i--) {
          const y = now.getFullYear() - i
          out.push({
            label: String(y),
            start: new Date(y, 0, 1),
            end: new Date(y + 1, 0, 1),
          })
        }
      }
      return out
    }
    const sumIn = (b: Bucket) =>
      paid
        .filter((r) => r.createdAt >= b.start && r.createdAt < b.end)
        .reduce((a, r) => a + r.amount, 0)
    const countIn = (b: Bucket) =>
      orders.filter((r) => r.createdAt >= b.start && r.createdAt < b.end).length
    const series = (period: "weekly" | "monthly" | "yearly") => {
      const cur = buckets(period)
      const back = period === "yearly" ? 5 : 12
      const prev = buckets(period, back)
      const points = cur.map((b) => ({
        label: b.label,
        revenue: Math.round(sumIn(b) * 100) / 100,
        orders: countIn(b),
      }))
      const revenue = points.reduce((a, p) => a + p.revenue, 0)
      const ordersTotal = points.reduce((a, p) => a + p.orders, 0)
      return {
        points,
        revenue: { now: revenue, prev: prev.reduce((a, b) => a + sumIn(b), 0) },
        orders: {
          now: ordersTotal,
          prev: prev.reduce((a, b) => a + countIn(b), 0),
        },
      }
    }

    // ---- KPIs: totals + this month vs last month ----
    const mStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const lStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const monthly = (rows: { createdAt: Date }[]) => ({
      now: rows.filter((r) => r.createdAt >= mStart).length,
      prev: rows.filter((r) => r.createdAt >= lStart && r.createdAt < mStart)
        .length,
    })

    // ---- activity grid: last 26 weeks, one cell per day ----
    const gridStart = new Date(weekStart(now).getTime() - 25 * 7 * DAY)
    const days = new Map<string, number>()
    const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    for (const r of [...orders, ...orgs, ...tickets]) {
      if (r.createdAt < gridStart) continue
      days.set(key(r.createdAt), (days.get(key(r.createdAt)) ?? 0) + 1)
    }
    const activity: { date: string; count: number }[] = []
    for (let i = 0; i < 26 * 7; i++) {
      const d = new Date(gridStart.getTime() + i * DAY)
      if (d > now) break
      activity.push({ date: d.toISOString(), count: days.get(key(d)) ?? 0 })
    }

    return {
      series: {
        weekly: series("weekly"),
        monthly: series("monthly"),
        yearly: series("yearly"),
      },
      kpis: {
        clients: { total: clientTotal, ...monthly(users) },
        formations: { total: orgs.length, ...monthly(orgs) },
        orders: {
          total: await prisma.serviceOrder.count(),
          ...monthly(orders),
        },
        tickets: {
          total: tickets.filter((t) => t.status !== TicketStatus.closed).length,
          ...monthly(tickets),
        },
      },
      formations: {
        completed: orgs.filter((o) => o.status === CompanyStatus.completed)
          .length,
        pending: orgs.filter((o) => o.status === CompanyStatus.pending).length,
        processing: orgs.filter((o) => o.status === CompanyStatus.processing)
          .length,
      },
      recentClients: users.slice(0, 12).map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        image: u.image,
        createdAt: u.createdAt,
        companies: u._count.members,
      })),
      activity,
    }
  }),

  /** Paged, filterable order list for the dashboard table. */
  dashboardOrders: adminProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(1000).default(1),
        status: z.nativeEnum(ServiceOrderStatus).optional(),
        country: z.enum(["uk", "us"]).optional(),
        search: z.string().trim().max(100).optional(),
      }),
    )
    .query(async ({ input }) => {
      const PAGE = 8
      const where = {
        ...(input.status ? { status: input.status } : {}),
        ...(input.country || input.search
          ? {
              organization: {
                ...(input.country
                  ? {
                      country: {
                        equals: input.country,
                        mode: "insensitive" as const,
                      },
                    }
                  : {}),
                ...(input.search
                  ? {
                      name: {
                        contains: input.search,
                        mode: "insensitive" as const,
                      },
                    }
                  : {}),
              },
            }
          : {}),
      }
      const [total, rows] = await Promise.all([
        prisma.serviceOrder.count({ where }),
        prisma.serviceOrder.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (input.page - 1) * PAGE,
          take: PAGE,
          select: {
            id: true,
            status: true,
            createdAt: true,
            invoiceId: true,
            service: { select: { title: true } },
            organization: { select: { id: true, name: true, country: true } },
          },
        }),
      ])
      const ids = rows.map((r) => r.invoiceId).filter((x): x is string => !!x)
      const invoices = ids.length
        ? await prisma.invoice.findMany({
            where: { id: { in: ids } },
            select: { id: true, amount: true },
          })
        : []
      const amountOf = new Map(invoices.map((i) => [i.id, i.amount]))
      return {
        total,
        pageSize: PAGE,
        rows: rows.map(({ invoiceId, ...r }) => ({
          ...r,
          amount: invoiceId ? (amountOf.get(invoiceId) ?? null) : null,
        })),
      }
    }),

  homeKpis: adminProcedure.query(async () => {
    const now = new Date()
    const thisStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const range = (gte: Date, lt: Date) => ({ gte, lt })
    const nextStart = new Date(now.getFullYear(), now.getMonth() + 1, 1)

    const sumPaid = async (gte: Date, lt: Date) =>
      (
        await prisma.invoice.aggregate({
          where: {
            status: PaymentStatus.paid,
            deletedAt: null,
            createdAt: range(gte, lt),
          },
          _sum: { amount: true },
        })
      )._sum.amount ?? 0
    const countOrgs = (gte: Date, lt: Date) =>
      prisma.organization.count({
        where: { deletedAt: null, type: "company", createdAt: range(gte, lt) },
      })
    const countClients = (gte: Date, lt: Date) =>
      prisma.user.count({ where: { role: "user", createdAt: range(gte, lt) } })
    const countOrders = (gte: Date, lt: Date) =>
      prisma.serviceOrder.count({ where: { createdAt: range(gte, lt) } })

    const [
      revenueNow,
      revenuePrev,
      formationsNow,
      formationsPrev,
      clientsNow,
      clientsPrev,
      ordersNow,
      ordersPrev,
      recentClients,
    ] = await Promise.all([
      sumPaid(thisStart, nextStart),
      sumPaid(lastStart, thisStart),
      countOrgs(thisStart, nextStart),
      countOrgs(lastStart, thisStart),
      countClients(thisStart, nextStart),
      countClients(lastStart, thisStart),
      countOrders(thisStart, nextStart),
      countOrders(lastStart, thisStart),
      prisma.user.findMany({
        where: { role: "user" },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          createdAt: true,
          _count: { select: { members: true } },
        },
      }),
    ])

    return {
      revenue: { now: revenueNow, prev: revenuePrev },
      formations: { now: formationsNow, prev: formationsPrev },
      clients: { now: clientsNow, prev: clientsPrev },
      orders: { now: ordersNow, prev: ordersPrev },
      recentClients: recentClients.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        image: u.image,
        createdAt: u.createdAt,
        companies: u._count.members,
      })),
    }
  }),

  /** Recent tickets across all clients with derived priority. */
  recentTickets: adminProcedure.query(async () => {
    const tickets = await prisma.ticket.findMany({
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: {
        id: true,
        subject: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { name: true, email: true } },
        organization: { select: { id: true, name: true } },
      },
    })
    return tickets.map((t) => ({
      ...t,
      priority: ticketPriority(t),
    }))
  }),

  /**
   * 5. Recent activity — synthesized from updated timestamps across the core
   *    tables. Not a strict audit log (no actor attribution) but reflects
   *    everything that has recently changed.
   */
  recentActivity: adminProcedure.query(async () => {
    const [orgs, docs, invoices, orders, tickets] = await Promise.all([
      prisma.organization.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.document.findMany({
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          name: true,
          status: true,
          updatedAt: true,
          organization: { select: { id: true, name: true } },
        },
      }),
      prisma.invoice.findMany({
        where: { deletedAt: null },
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          amount: true,
          status: true,
          updatedAt: true,
          organization: { select: { id: true, name: true } },
        },
      }),
      prisma.serviceOrder.findMany({
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          status: true,
          updatedAt: true,
          serviceId: true,
          organization: { select: { id: true, name: true } },
        },
      }),
      prisma.ticket.findMany({
        orderBy: { updatedAt: "desc" },
        take: 6,
        select: {
          id: true,
          subject: true,
          status: true,
          updatedAt: true,
        },
      }),
    ])

    type Entry = {
      id: string
      when: Date
      kind: "formation" | "document" | "invoice" | "order" | "ticket"
      title: string
      subtitle: string
      href: string
      status: string
    }
    const entries: Entry[] = []
    for (const o of orgs) {
      entries.push({
        id: `org-${o.id}`,
        when: o.createdAt,
        kind: "formation",
        title: o.name,
        subtitle: "Formation submitted",
        href: `/admin/formations/${o.id}`,
        status: o.status,
      })
    }
    for (const d of docs) {
      entries.push({
        id: `doc-${d.id}`,
        when: d.updatedAt,
        kind: "document",
        title: d.name,
        subtitle: `Document · ${d.organization?.name ?? "—"}`,
        href: d.organization
          ? `/admin/formations/${d.organization.id}`
          : "/admin/formations",
        status: d.status,
      })
    }
    for (const inv of invoices) {
      entries.push({
        id: `inv-${inv.id}`,
        when: inv.updatedAt,
        kind: "invoice",
        title: `$${inv.amount} · ${inv.organization?.name ?? "—"}`,
        subtitle: "Invoice",
        href: "/admin/invoices",
        status: inv.status,
      })
    }
    for (const so of orders) {
      entries.push({
        id: `ord-${so.id}`,
        when: so.updatedAt,
        kind: "order",
        title: so.organization?.name ?? "Order",
        subtitle: "Service order",
        href: "/admin/orders",
        status: so.status,
      })
    }
    for (const t of tickets) {
      entries.push({
        id: `tkt-${t.id}`,
        when: t.updatedAt,
        kind: "ticket",
        title: t.subject,
        subtitle: "Support ticket",
        href: `/admin/tickets/${t.id}`,
        status: t.status,
      })
    }

    entries.sort((a, b) => b.when.getTime() - a.when.getTime())
    return entries.slice(0, 12)
  }),

  /** Lightweight list of clients + their (non-deleted) companies for pickers. */
  clientsWithCompanies: adminProcedure.query(async () => {
    const users = await prisma.user.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        members: {
          where: { organization: { deletedAt: null } },
          select: {
            organization: {
              select: { id: true, name: true, country: true },
            },
          },
        },
      },
    })
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      companies: u.members.map((m) => m.organization),
    }))
  }),

  /** Individual client profile — aggregate everything across their orgs. */
  clientProfile: adminProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ input }) => {
      const user = await prisma.user.findUnique({
        where: { id: input.userId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          image: true,
          role: true,
          banned: true,
          banReason: true,
          createdAt: true,
        },
      })
      if (!user) throw new Error("User not found")

      const memberships = await prisma.member.findMany({
        where: { userId: user.id, organization: { deletedAt: null } },
        select: {
          organizationId: true,
          organization: {
            select: {
              id: true,
              name: true,
              country: true,
              status: true,
              companyId: true,
              createdAt: true,
            },
          },
        },
      })
      const orgIds = memberships.map((m) => m.organizationId)

      const [documents, invoices, orders, tickets] = await Promise.all([
        prisma.document.findMany({
          where: { organizationId: { in: orgIds } },
          orderBy: { updatedAt: "desc" },
          take: 50,
          select: {
            id: true,
            name: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            value: true,
            rejectReason: true,
            organization: { select: { id: true, name: true } },
          },
        }),
        prisma.invoice.findMany({
          where: { organizationId: { in: orgIds }, deletedAt: null },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            amount: true,
            description: true,
            status: true,
            createdAt: true,
            organization: { select: { id: true, name: true } },
          },
        }),
        prisma.serviceOrder.findMany({
          where: { organizationId: { in: orgIds } },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            status: true,
            createdAt: true,
            serviceId: true,
            organization: { select: { id: true, name: true } },
          },
        }),
        prisma.ticket.findMany({
          where: { userId: user.id },
          orderBy: { updatedAt: "desc" },
          take: 50,
          select: {
            id: true,
            subject: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            organization: { select: { id: true, name: true } },
          },
        }),
      ])

      const totalPaid = invoices
        .filter((i) => i.status === "paid")
        .reduce((s, i) => s + i.amount, 0)

      return {
        user,
        companies: memberships.map((m) => m.organization),
        documents,
        invoices,
        orders,
        tickets,
        totals: {
          companies: memberships.length,
          documents: documents.length,
          invoices: invoices.length,
          orders: orders.length,
          tickets: tickets.length,
          paid: totalPaid,
        },
      }
    }),

  /** Update basic client details. */
  updateClient: adminProcedure
    .input(
      z.object({
        userId: z.string(),
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        phone: z.string().nullable().optional(),
        address: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const { userId, ...data } = input
      return prisma.user.update({
        where: { id: userId },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
        },
      })
    }),

  /** Suspend / un-suspend a client (uses Better Auth's banned column). */
  setClientSuspended: adminProcedure
    .input(
      z.object({
        userId: z.string(),
        suspended: z.boolean(),
        reason: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      return prisma.user.update({
        where: { id: input.userId },
        data: {
          banned: input.suspended,
          banReason: input.suspended ? (input.reason ?? null) : null,
          banExpires: null,
        },
        select: { id: true, banned: true, banReason: true },
      })
    }),

  /**
   * Hard-delete a client and their solo organizations.
   * Cascade rules drop sessions, members, tickets, invitations, and accounts
   * automatically. Any organization where they were the only member is soft-
   * deleted so it stops appearing in listings. Admins cannot delete themselves.
   */
  deleteClient: adminProcedure
    .input(z.object({ userId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (input.userId === ctx.user.id) {
        throw new Error("You cannot delete your own account.")
      }
      const target = await prisma.user.findUnique({
        where: { id: input.userId },
        select: { id: true, role: true },
      })
      if (!target) throw new Error("Client not found.")
      if (target.role === "admin") {
        throw new Error(
          "Refusing to delete another admin. Demote them to user first.",
        )
      }

      // Find orgs where this user is a member. Soft-delete any org where
      // they were the sole member; leave shared orgs untouched (other
      // members lose this user but keep the company).
      const memberships = await prisma.member.findMany({
        where: { userId: input.userId },
        select: {
          organizationId: true,
          organization: {
            select: {
              id: true,
              deletedAt: true,
              _count: { select: { members: true } },
            },
          },
        },
      })
      const soloOrgIds = memberships
        .filter(
          (m) =>
            m.organization &&
            !m.organization.deletedAt &&
            m.organization._count.members === 1,
        )
        .map((m) => m.organizationId)

      await prisma.$transaction(async (tx) => {
        if (soloOrgIds.length > 0) {
          await tx.organization.updateMany({
            where: { id: { in: soloOrgIds } },
            data: { deletedAt: new Date() },
          })
        }
        await tx.user.delete({ where: { id: input.userId } })
      })

      return { ok: true, orphanedOrgs: soloOrgIds.length }
    }),
})
