import { z } from "zod"
import { TRPCError } from "@trpc/server"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"

const ACCOUNT_TYPES = ["bank", "mfs", "cash", "card", "other"] as const
const TXN_TYPES = [
  "income",
  "expense",
  "transfer",
  "jar_in",
  "jar_out",
  "salary",
  "assign",
  "lend",
  "lend_repay",
] as const

type TxnType = (typeof TXN_TYPES)[number]

// Shapes used to restore a deleted/created row for Undo. Validation is loose on
// purpose — this just re-inserts data the admin already owned; ownerId is always
// forced server-side. superjson keeps Date fields intact over the wire.
const storedTxn = z.object({
  id: z.string(),
  type: z.string(),
  amount: z.number(),
  date: z.date(),
  note: z.string().nullish(),
  category: z.string().nullish(),
  accountId: z.string().nullish(),
  toAccountId: z.string().nullish(),
  businessId: z.string().nullish(),
  toBusinessId: z.string().nullish(),
  jarId: z.string().nullish(),
  counterparty: z.string().nullish(),
  createdAt: z.date(),
})
const storedAccount = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  provider: z.string().nullish(),
  openingBalance: z.number(),
  color: z.string().nullish(),
  archived: z.boolean(),
  createdAt: z.date(),
})
const storedJar = z.object({
  id: z.string(),
  name: z.string(),
  target: z.number(),
  color: z.string().nullish(),
  archived: z.boolean(),
  createdAt: z.date(),
})
const storedBusiness = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().nullish(),
  isPersonal: z.boolean(),
  archived: z.boolean(),
  createdAt: z.date(),
})
type StoredTxn = z.infer<typeof storedTxn>
const txnInsert = (ownerId: string, t: StoredTxn) => ({
  id: t.id,
  ownerId,
  type: t.type as TxnType,
  amount: t.amount,
  date: t.date,
  note: t.note ?? null,
  category: t.category ?? null,
  accountId: t.accountId ?? null,
  toAccountId: t.toAccountId ?? null,
  businessId: t.businessId ?? null,
  toBusinessId: t.toBusinessId ?? null,
  jarId: t.jarId ?? null,
  counterparty: t.counterparty ?? null,
  createdAt: t.createdAt,
})

interface TxnRow {
  type: TxnType
  amount: number
  accountId: string | null
  toAccountId: string | null
  jarId: string | null
}

// Running balance of an account from its transactions.
function accountBalance(opening: number, id: string, txns: TxnRow[]): number {
  let bal = opening
  for (const t of txns) {
    if (
      (t.type === "income" ||
        t.type === "jar_out" ||
        t.type === "lend_repay") &&
      t.accountId === id
    )
      bal += t.amount
    if (
      (t.type === "expense" || t.type === "jar_in" || t.type === "lend") &&
      t.accountId === id
    )
      bal -= t.amount
    if (t.type === "transfer") {
      if (t.accountId === id) bal -= t.amount
      if (t.toAccountId === id) bal += t.amount
    }
  }
  return bal
}

function jarBalance(id: string, txns: TxnRow[]): number {
  let bal = 0
  for (const t of txns) {
    if (t.jarId !== id) continue
    if (t.type === "jar_in") bal += t.amount
    if (t.type === "jar_out") bal -= t.amount
  }
  return bal
}

function monthRange(month?: string) {
  const now = new Date()
  let y = now.getFullYear()
  let m = now.getMonth() // 0-based
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    y = Number(month.slice(0, 4))
    m = Number(month.slice(5, 7)) - 1
  }
  return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1), y, m }
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

// How much can still be assigned from a source: a business's current balance,
// or (when fromBusinessId is empty) the unassigned pool = net worth minus every
// segment's balance. excludeTxnId drops a row being edited so re-saving it works.
async function assignableFrom(
  ownerId: string,
  fromBusinessId: string | null | undefined,
  excludeTxnId?: string,
): Promise<number> {
  const [accounts, jars, businesses, txnsAll] = await Promise.all([
    prisma.financeAccount.findMany({ where: { ownerId } }),
    prisma.financeJar.findMany({ where: { ownerId } }),
    prisma.financeBusiness.findMany({ where: { ownerId } }),
    prisma.financeTransaction.findMany({ where: { ownerId } }),
  ])
  const txns = excludeTxnId
    ? txnsAll.filter((t) => t.id !== excludeTxnId)
    : txnsAll
  const txRows: TxnRow[] = txns.map((t) => ({
    type: t.type as TxnType,
    amount: t.amount,
    accountId: t.accountId,
    toAccountId: t.toAccountId,
    jarId: t.jarId,
  }))
  const available = accounts
    .filter((a) => !a.archived)
    .reduce((s, a) => s + accountBalance(a.openingBalance, a.id, txRows), 0)
  const inJars = jars
    .filter((j) => !j.archived)
    .reduce((s, j) => s + jarBalance(j.id, txRows), 0)
  let lentOut = 0
  const salaryByBiz = new Map<string, number>()
  const assignIn = new Map<string, number>()
  const assignOut = new Map<string, number>()
  const incomeByBiz = new Map<string, number>()
  const expenseByBiz = new Map<string, number>()
  let totalSalary = 0
  for (const t of txns) {
    if (t.type === "lend") lentOut += t.amount
    else if (t.type === "lend_repay") lentOut -= t.amount
    if (t.type === "salary" && t.businessId) {
      totalSalary += t.amount
      salaryByBiz.set(
        t.businessId,
        (salaryByBiz.get(t.businessId) ?? 0) + t.amount,
      )
    }
    if (t.type === "assign") {
      if (t.toBusinessId)
        assignIn.set(
          t.toBusinessId,
          (assignIn.get(t.toBusinessId) ?? 0) + t.amount,
        )
      if (t.businessId)
        assignOut.set(
          t.businessId,
          (assignOut.get(t.businessId) ?? 0) + t.amount,
        )
    }
    if (t.businessId && t.type === "income")
      incomeByBiz.set(
        t.businessId,
        (incomeByBiz.get(t.businessId) ?? 0) + t.amount,
      )
    if (t.businessId && t.type === "expense")
      expenseByBiz.set(
        t.businessId,
        (expenseByBiz.get(t.businessId) ?? 0) + t.amount,
      )
  }
  const balanceOf = (b: { id: string; isPersonal: boolean }) => {
    const income = incomeByBiz.get(b.id) ?? 0
    const expense = expenseByBiz.get(b.id) ?? 0
    const base = b.isPersonal
      ? totalSalary + income - expense
      : income - expense - (salaryByBiz.get(b.id) ?? 0)
    return base + (assignIn.get(b.id) ?? 0) - (assignOut.get(b.id) ?? 0)
  }
  if (fromBusinessId) {
    const b = businesses.find((x) => x.id === fromBusinessId)
    return b ? balanceOf(b) : 0
  }
  const assignedTotal = businesses.reduce((s, b) => s + balanceOf(b), 0)
  return available + inJars + lentOut - assignedTotal
}

export const financeRouter = router({
  // --- Everything the dashboard needs in one round trip. ---
  overview: adminProcedure
    .input(
      z
        .object({
          month: z.string().optional(),
          businessId: z.string().optional(),
          accountId: z.string().optional(),
          trendMode: z.enum(["daily", "weekly", "monthly"]).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const ownerId = ctx.user.id
      const { start, end } = monthRange(input?.month)

      const [accounts, jars, businessesRaw, allTxns] = await Promise.all([
        prisma.financeAccount.findMany({
          where: { ownerId },
          orderBy: { createdAt: "asc" },
        }),
        prisma.financeJar.findMany({
          where: { ownerId },
          orderBy: { createdAt: "asc" },
        }),
        prisma.financeBusiness.findMany({
          where: { ownerId },
          orderBy: { createdAt: "asc" },
        }),
        prisma.financeTransaction.findMany({
          where: { ownerId },
          orderBy: { date: "desc" },
        }),
      ])

      // Ensure a built-in "Personal" segment exists (owner's take-home).
      const businesses = [...businessesRaw]
      if (!businesses.some((b) => b.isPersonal)) {
        const personal = await prisma.financeBusiness.create({
          data: { ownerId, name: "Personal", isPersonal: true },
        })
        businesses.push(personal)
      }

      const txRows: TxnRow[] = allTxns.map((t) => ({
        type: t.type as TxnType,
        amount: t.amount,
        accountId: t.accountId,
        toAccountId: t.toAccountId,
        jarId: t.jarId,
      }))

      const accountsOut = accounts.map((a) => ({
        ...a,
        balance: accountBalance(a.openingBalance, a.id, txRows),
      }))
      const jarsOut = jars.map((j) => ({
        ...j,
        balance: jarBalance(j.id, txRows),
      }))

      const available = accountsOut
        .filter((a) => !a.archived)
        .reduce((s, a) => s + a.balance, 0)
      const inJars = jarsOut
        .filter((j) => !j.archived)
        .reduce((s, j) => s + j.balance, 0)

      // Money lent out: still part of net worth (a receivable) but not spendable.
      let lentOut = 0
      const lentByPerson = new Map<string, number>()
      for (const t of allTxns) {
        if (t.type !== "lend" && t.type !== "lend_repay") continue
        const p = t.counterparty?.trim() || "Someone"
        const delta = t.type === "lend" ? t.amount : -t.amount
        lentOut += delta
        lentByPerson.set(p, (lentByPerson.get(p) ?? 0) + delta)
      }
      const lends = [...lentByPerson.entries()]
        .map(([person, outstanding]) => ({ person, outstanding }))
        .filter((l) => Math.abs(l.outstanding) > 0.009)
        .sort((a, b) => b.outstanding - a.outstanding)

      // Per-segment balances. A business keeps income - expense - salary drawn,
      // plus assigns in and minus assigns out. "Personal" also collects all
      // salary drawn. Assign/salary don't touch accounts (pure reclassification).
      let totalSalary = 0
      const salaryByBiz = new Map<string, number>()
      const assignIn = new Map<string, number>()
      const assignOut = new Map<string, number>()
      for (const t of allTxns) {
        if (t.type === "salary" && t.businessId) {
          totalSalary += t.amount
          salaryByBiz.set(
            t.businessId,
            (salaryByBiz.get(t.businessId) ?? 0) + t.amount,
          )
        }
        if (t.type === "assign") {
          if (t.toBusinessId)
            assignIn.set(
              t.toBusinessId,
              (assignIn.get(t.toBusinessId) ?? 0) + t.amount,
            )
          if (t.businessId)
            assignOut.set(
              t.businessId,
              (assignOut.get(t.businessId) ?? 0) + t.amount,
            )
        }
      }
      const incExp = (bizId: string) => {
        let income = 0
        let expense = 0
        for (const t of allTxns) {
          if (t.businessId !== bizId) continue
          if (t.type === "income") income += t.amount
          else if (t.type === "expense") expense += t.amount
        }
        return { income, expense }
      }
      const businessBalances = businesses
        .filter((b) => !b.archived)
        .map((b) => {
          const { income, expense } = incExp(b.id)
          const base = b.isPersonal
            ? totalSalary + income - expense
            : income - expense - (salaryByBiz.get(b.id) ?? 0)
          const balance =
            base + (assignIn.get(b.id) ?? 0) - (assignOut.get(b.id) ?? 0)
          return {
            id: b.id,
            name: b.name,
            color: b.color,
            isPersonal: b.isPersonal,
            balance,
          }
        })
        .sort((a, b) => Number(a.isPersonal) - Number(b.isPersonal))

      // Money not yet assigned to any segment = net worth minus what every
      // business/Personal already holds. This is the "Unassigned pool" source.
      const assignedTotal = businessBalances.reduce((s, b) => s + b.balance, 0)
      const unassigned = available + inJars + lentOut - assignedTotal

      // Month figures (optionally filtered by business).
      const bizFilter = input?.businessId
      const inMonth = allTxns.filter(
        (t) =>
          t.date >= start &&
          t.date < end &&
          (!bizFilter || t.businessId === bizFilter),
      )
      const monthIncome = inMonth
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0)
      const monthExpense = inMonth
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0)

      // Income/expense trend — daily (14d), weekly (8w) or monthly (6m).
      const trendMode = input?.trendMode ?? "monthly"
      const trend: { month: string; income: number; expense: number }[] = []
      const bucket = (s: Date, e: Date, label: string) => {
        const rows = allTxns.filter(
          (t) =>
            t.date >= s &&
            t.date < e &&
            (!bizFilter || t.businessId === bizFilter),
        )
        trend.push({
          month: label,
          income: rows
            .filter((t) => t.type === "income")
            .reduce((a, t) => a + t.amount, 0),
          expense: rows
            .filter((t) => t.type === "expense")
            .reduce((a, t) => a + t.amount, 0),
        })
      }
      const now = new Date()
      if (trendMode === "daily") {
        const startDay = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
        )
        for (let i = 6; i >= 0; i--) {
          const s = new Date(startDay)
          s.setDate(startDay.getDate() - i)
          const e = new Date(s)
          e.setDate(s.getDate() + 1)
          bucket(s, e, WEEKDAYS[s.getDay()])
        }
      } else if (trendMode === "weekly") {
        const tomorrow = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1,
        )
        for (let i = 7; i >= 0; i--) {
          const e = new Date(tomorrow)
          e.setDate(tomorrow.getDate() - i * 7)
          const s = new Date(e)
          s.setDate(e.getDate() - 7)
          bucket(s, e, `${s.getDate()} ${MONTHS[s.getMonth()]}`)
        }
      } else {
        for (let i = 5; i >= 0; i--) {
          const s = new Date(now.getFullYear(), now.getMonth() - i, 1)
          const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
          bucket(s, e, MONTHS[s.getMonth()])
        }
      }

      // Expense-by-category for the selected month.
      const catMap = new Map<string, number>()
      for (const t of inMonth) {
        if (t.type !== "expense") continue
        const key = t.category?.trim() || "Uncategorised"
        catMap.set(key, (catMap.get(key) ?? 0) + t.amount)
      }
      const byCategory = [...catMap.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount)

      // Filtered transaction list for the table.
      const accName = new Map(accounts.map((a) => [a.id, a.name]))
      const jarName = new Map(jars.map((j) => [j.id, j.name]))
      const bizName = new Map(businesses.map((b) => [b.id, b.name]))
      const transactions = allTxns
        .filter(
          (t) =>
            (!input?.businessId || t.businessId === input.businessId) &&
            (!input?.accountId ||
              t.accountId === input.accountId ||
              t.toAccountId === input.accountId),
        )
        .slice(0, 300)
        .map((t) => ({
          id: t.id,
          type: t.type as TxnType,
          amount: t.amount,
          date: t.date,
          note: t.note,
          category: t.category,
          accountId: t.accountId,
          toAccountId: t.toAccountId,
          jarId: t.jarId,
          businessId: t.businessId,
          toBusinessId: t.toBusinessId,
          counterparty: t.counterparty,
          accountName: t.accountId ? (accName.get(t.accountId) ?? null) : null,
          toAccountName: t.toAccountId
            ? (accName.get(t.toAccountId) ?? null)
            : null,
          jarName: t.jarId ? (jarName.get(t.jarId) ?? null) : null,
          businessName: t.businessId
            ? (bizName.get(t.businessId) ?? null)
            : null,
          toBusinessName: t.toBusinessId
            ? (bizName.get(t.toBusinessId) ?? null)
            : null,
        }))

      return {
        accounts: accountsOut,
        jars: jarsOut,
        businesses,
        totals: {
          available,
          inJars,
          lentOut,
          netWorth: available + inJars + lentOut,
          unassigned,
        },
        lends,
        businessBalances,
        month: {
          income: monthIncome,
          expense: monthExpense,
          net: monthIncome - monthExpense,
        },
        trend,
        byCategory,
        transactions,
      }
    }),

  // --- A single business's full stats + transactions ---
  businessDetail: adminProcedure
    .input(z.object({ businessId: z.string() }))
    .query(async ({ ctx, input }) => {
      const ownerId = ctx.user.id
      const biz = await prisma.financeBusiness.findFirst({
        where: { id: input.businessId, ownerId },
      })
      if (!biz) throw new TRPCError({ code: "NOT_FOUND" })

      const [all, accounts, allBiz, jars] = await Promise.all([
        prisma.financeTransaction.findMany({
          where: { ownerId },
          orderBy: { date: "desc" },
        }),
        prisma.financeAccount.findMany({ where: { ownerId } }),
        prisma.financeBusiness.findMany({ where: { ownerId } }),
        prisma.financeJar.findMany({ where: { ownerId } }),
      ])
      const accName = new Map(accounts.map((a) => [a.id, a.name]))
      const bizName = new Map(allBiz.map((b) => [b.id, b.name]))
      const jarMeta = new Map(jars.map((j) => [j.id, j]))

      // Personal collects every salary draw; a business shows its own rows.
      // Assigns to/from this segment are included too.
      const rows = all.filter(
        (t) =>
          t.businessId === biz.id ||
          (t.type === "assign" && t.toBusinessId === biz.id) ||
          (biz.isPersonal && t.type === "salary"),
      )
      const income = rows
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0)
      const expense = rows
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0)
      const salary = rows
        .filter((t) => t.type === "salary")
        .reduce((s, t) => s + t.amount, 0)
      const assignInAmt = rows
        .filter((t) => t.type === "assign" && t.toBusinessId === biz.id)
        .reduce((s, t) => s + t.amount, 0)
      const assignOutAmt = rows
        .filter((t) => t.type === "assign" && t.businessId === biz.id)
        .reduce((s, t) => s + t.amount, 0)
      const balance =
        (biz.isPersonal
          ? salary + income - expense
          : income - expense - salary) +
        assignInAmt -
        assignOutAmt

      // Jars this segment has funded and people it has lent to. These sit
      // inside the segment's balance (they don't reduce it) but are shown
      // separately so you can see what's set aside vs. spendable.
      const jarAgg = new Map<string, number>()
      const lendAgg = new Map<string, number>()
      for (const t of all) {
        if (t.businessId !== biz.id) continue
        if (t.type === "jar_in" && t.jarId)
          jarAgg.set(t.jarId, (jarAgg.get(t.jarId) ?? 0) + t.amount)
        else if (t.type === "jar_out" && t.jarId)
          jarAgg.set(t.jarId, (jarAgg.get(t.jarId) ?? 0) - t.amount)
        else if (t.type === "lend") {
          const p = t.counterparty?.trim() || "Someone"
          lendAgg.set(p, (lendAgg.get(p) ?? 0) + t.amount)
        } else if (t.type === "lend_repay") {
          const p = t.counterparty?.trim() || "Someone"
          lendAgg.set(p, (lendAgg.get(p) ?? 0) - t.amount)
        }
      }
      const jarsOut = [...jarAgg.entries()]
        .map(([jarId, bal]) => {
          const j = jarMeta.get(jarId)
          return {
            id: jarId,
            name: j?.name ?? "Jar",
            color: j?.color ?? null,
            target: j?.target ?? 0,
            balance: bal,
          }
        })
        .filter((j) => Math.abs(j.balance) > 0.009)
      const lends = [...lendAgg.entries()]
        .map(([person, outstanding]) => ({ person, outstanding }))
        .filter((l) => Math.abs(l.outstanding) > 0.009)
        .sort((a, b) => b.outstanding - a.outstanding)
      const inJars = jarsOut.reduce((s, j) => s + j.balance, 0)
      const lentOut = lends.reduce((s, l) => s + l.outstanding, 0)
      const availableSeg = balance - inJars - lentOut

      const catMap = new Map<string, number>()
      for (const t of rows) {
        if (t.type !== "expense") continue
        const k = t.category?.trim() || "Uncategorised"
        catMap.set(k, (catMap.get(k) ?? 0) + t.amount)
      }
      const byCategory = [...catMap.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount)

      return {
        business: { id: biz.id, name: biz.name, isPersonal: biz.isPersonal },
        income,
        expense,
        salary,
        balance,
        available: availableSeg,
        inJars,
        lentOut,
        jars: jarsOut,
        lends,
        byCategory,
        transactions: rows.slice(0, 300).map((t) => ({
          id: t.id,
          type: t.type as TxnType,
          amount: t.amount,
          date: t.date,
          note: t.note,
          category: t.category,
          accountId: t.accountId,
          toAccountId: t.toAccountId,
          jarId: t.jarId,
          businessId: t.businessId,
          toBusinessId: t.toBusinessId,
          accountName: t.accountId ? (accName.get(t.accountId) ?? null) : null,
          businessName: t.businessId
            ? (bizName.get(t.businessId) ?? null)
            : null,
          toBusinessName: t.toBusinessId
            ? (bizName.get(t.toBusinessId) ?? null)
            : null,
        })),
      }
    }),

  // --- Accounts ---
  createAccount: adminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        type: z.enum(ACCOUNT_TYPES),
        provider: z.string().optional(),
        openingBalance: z.number().default(0),
        color: z.string().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      prisma.financeAccount.create({
        data: { ...input, ownerId: ctx.user.id },
      }),
    ),

  updateAccount: adminProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        type: z.enum(ACCOUNT_TYPES).optional(),
        provider: z.string().nullish(),
        openingBalance: z.number().optional(),
        color: z.string().nullish(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input
      await assertOwned("financeAccount", id, ctx.user.id)
      return prisma.financeAccount.update({ where: { id }, data })
    }),

  deleteAccount: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("financeAccount", input.id, ctx.user.id)
      const where = {
        ownerId: ctx.user.id,
        OR: [{ accountId: input.id }, { toAccountId: input.id }],
      }
      const [account, transactions] = await Promise.all([
        prisma.financeAccount.findUniqueOrThrow({ where: { id: input.id } }),
        prisma.financeTransaction.findMany({ where }),
      ])
      await prisma.financeTransaction.deleteMany({ where })
      await prisma.financeAccount.delete({ where: { id: input.id } })
      return { account, transactions }
    }),

  restoreAccount: adminProcedure
    .input(
      z.object({ account: storedAccount, transactions: z.array(storedTxn) }),
    )
    .mutation(async ({ ctx, input }) => {
      const ownerId = ctx.user.id
      const a = input.account
      await prisma.financeAccount.create({
        data: {
          id: a.id,
          ownerId,
          name: a.name,
          type: a.type as (typeof ACCOUNT_TYPES)[number],
          provider: a.provider ?? null,
          openingBalance: a.openingBalance,
          color: a.color ?? null,
          archived: a.archived,
          createdAt: a.createdAt,
        },
      })
      if (input.transactions.length)
        await prisma.financeTransaction.createMany({
          data: input.transactions.map((t) => txnInsert(ownerId, t)),
        })
      return { ok: true }
    }),

  // --- Businesses ---
  createBusiness: adminProcedure
    .input(z.object({ name: z.string().min(1), color: z.string().optional() }))
    .mutation(({ ctx, input }) =>
      prisma.financeBusiness.create({
        data: { ...input, ownerId: ctx.user.id },
      }),
    ),

  updateBusiness: adminProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        color: z.string().nullish(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input
      await assertOwned("financeBusiness", id, ctx.user.id)
      return prisma.financeBusiness.update({ where: { id }, data })
    }),

  deleteBusiness: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("financeBusiness", input.id, ctx.user.id)
      const [business, affected] = await Promise.all([
        prisma.financeBusiness.findUniqueOrThrow({ where: { id: input.id } }),
        prisma.financeTransaction.findMany({
          where: { ownerId: ctx.user.id, businessId: input.id },
          select: { id: true },
        }),
      ])
      await prisma.financeTransaction.updateMany({
        where: { ownerId: ctx.user.id, businessId: input.id },
        data: { businessId: null },
      })
      await prisma.financeBusiness.delete({ where: { id: input.id } })
      return { business, txnIds: affected.map((a) => a.id) }
    }),

  restoreBusiness: adminProcedure
    .input(z.object({ business: storedBusiness, txnIds: z.array(z.string()) }))
    .mutation(async ({ ctx, input }) => {
      const ownerId = ctx.user.id
      const b = input.business
      await prisma.financeBusiness.create({
        data: {
          id: b.id,
          ownerId,
          name: b.name,
          color: b.color ?? null,
          isPersonal: b.isPersonal,
          archived: b.archived,
          createdAt: b.createdAt,
        },
      })
      if (input.txnIds.length)
        await prisma.financeTransaction.updateMany({
          where: { ownerId, id: { in: input.txnIds } },
          data: { businessId: b.id },
        })
      return { ok: true }
    }),

  // --- Jars ---
  createJar: adminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        target: z.number().default(0),
        color: z.string().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      prisma.financeJar.create({ data: { ...input, ownerId: ctx.user.id } }),
    ),

  updateJar: adminProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        target: z.number().optional(),
        color: z.string().nullish(),
        archived: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input
      await assertOwned("financeJar", id, ctx.user.id)
      return prisma.financeJar.update({ where: { id }, data })
    }),

  deleteJar: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("financeJar", input.id, ctx.user.id)
      const [jar, transactions] = await Promise.all([
        prisma.financeJar.findUniqueOrThrow({ where: { id: input.id } }),
        prisma.financeTransaction.findMany({
          where: { ownerId: ctx.user.id, jarId: input.id },
        }),
      ])
      await prisma.financeTransaction.deleteMany({
        where: { ownerId: ctx.user.id, jarId: input.id },
      })
      await prisma.financeJar.delete({ where: { id: input.id } })
      return { jar, transactions }
    }),

  restoreJar: adminProcedure
    .input(z.object({ jar: storedJar, transactions: z.array(storedTxn) }))
    .mutation(async ({ ctx, input }) => {
      const ownerId = ctx.user.id
      const j = input.jar
      await prisma.financeJar.create({
        data: {
          id: j.id,
          ownerId,
          name: j.name,
          target: j.target,
          color: j.color ?? null,
          archived: j.archived,
          createdAt: j.createdAt,
        },
      })
      if (input.transactions.length)
        await prisma.financeTransaction.createMany({
          data: input.transactions.map((t) => txnInsert(ownerId, t)),
        })
      return { ok: true }
    }),

  // --- Transactions ---
  createTransaction: adminProcedure
    .input(
      z.object({
        type: z.enum(TXN_TYPES),
        amount: z.number().positive(),
        date: z.string().optional(),
        note: z.string().optional(),
        category: z.string().optional(),
        accountId: z.string().nullish(),
        toAccountId: z.string().nullish(),
        businessId: z.string().nullish(),
        toBusinessId: z.string().nullish(),
        jarId: z.string().nullish(),
        counterparty: z.string().nullish(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Every cash movement must touch a real account so balances stay
      // consistent; salary/assign are pure segment reclassifications.
      const needsAccount =
        input.type === "income" ||
        input.type === "expense" ||
        input.type === "transfer" ||
        input.type === "jar_in" ||
        input.type === "jar_out" ||
        input.type === "lend" ||
        input.type === "lend_repay"
      if (needsAccount && !input.accountId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pick an account",
        })
      if (
        (input.type === "lend" || input.type === "lend_repay") &&
        !input.counterparty?.trim()
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Enter who the money is with",
        })
      if (input.type === "transfer" && !input.toAccountId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Transfer needs a destination account",
        })
      if ((input.type === "jar_in" || input.type === "jar_out") && !input.jarId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Jar move needs a jar",
        })
      if (input.type === "salary" && !input.businessId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Salary needs a business to draw from",
        })
      if (input.type === "assign" && !input.toBusinessId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Assign needs a destination segment",
        })
      if (input.type === "assign") {
        const avail = await assignableFrom(ctx.user.id, input.businessId)
        if (input.amount > avail + 0.009)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: input.businessId
              ? `Only ${Math.round(avail)} left in that source to assign`
              : avail > 0.009
                ? `Only ${Math.round(avail)} left in the unassigned pool`
                : "No unassigned funds left to assign",
          })
      }
      return prisma.financeTransaction.create({
        data: {
          ownerId: ctx.user.id,
          type: input.type,
          amount: input.amount,
          date: input.date ? new Date(input.date) : new Date(),
          note: input.note || null,
          category: input.category || null,
          accountId: input.accountId || null,
          toAccountId: input.toAccountId || null,
          businessId: input.businessId || null,
          toBusinessId: input.toBusinessId || null,
          jarId: input.jarId || null,
          counterparty: input.counterparty?.trim() || null,
        },
      })
    }),

  updateTransaction: adminProcedure
    .input(
      z.object({
        id: z.string(),
        type: z.enum(TXN_TYPES),
        amount: z.number().positive(),
        date: z.string().optional(),
        note: z.string().optional(),
        category: z.string().optional(),
        accountId: z.string().nullish(),
        toAccountId: z.string().nullish(),
        businessId: z.string().nullish(),
        toBusinessId: z.string().nullish(),
        jarId: z.string().nullish(),
        counterparty: z.string().nullish(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertOwned("financeTransaction", input.id, ctx.user.id)
      const needsAccount =
        input.type === "income" ||
        input.type === "expense" ||
        input.type === "transfer" ||
        input.type === "jar_in" ||
        input.type === "jar_out" ||
        input.type === "lend" ||
        input.type === "lend_repay"
      if (needsAccount && !input.accountId)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Pick an account" })
      if (
        (input.type === "lend" || input.type === "lend_repay") &&
        !input.counterparty?.trim()
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Enter who the money is with",
        })
      if (input.type === "transfer" && !input.toAccountId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Transfer needs a destination account",
        })
      if ((input.type === "jar_in" || input.type === "jar_out") && !input.jarId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Jar move needs a jar",
        })
      if (input.type === "salary" && !input.businessId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Salary needs a business to draw from",
        })
      if (input.type === "assign" && !input.toBusinessId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Assign needs a destination segment",
        })
      if (input.type === "assign") {
        const avail = await assignableFrom(
          ctx.user.id,
          input.businessId,
          input.id,
        )
        if (input.amount > avail + 0.009)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: input.businessId
              ? `Only ${Math.round(avail)} left in that source to assign`
              : avail > 0.009
                ? `Only ${Math.round(avail)} left in the unassigned pool`
                : "No unassigned funds left to assign",
          })
      }
      return prisma.financeTransaction.update({
        where: { id: input.id },
        data: {
          type: input.type,
          amount: input.amount,
          date: input.date ? new Date(input.date) : undefined,
          note: input.note || null,
          category: input.category || null,
          accountId: input.accountId || null,
          toAccountId: input.toAccountId || null,
          businessId: input.businessId || null,
          toBusinessId: input.toBusinessId || null,
          jarId: input.jarId || null,
          counterparty: input.counterparty?.trim() || null,
        },
      })
    }),

  deleteTransaction: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertOwned("financeTransaction", input.id, ctx.user.id)
      return prisma.financeTransaction.delete({ where: { id: input.id } })
    }),

  restoreTransaction: adminProcedure
    .input(storedTxn)
    .mutation(({ ctx, input }) =>
      prisma.financeTransaction.create({
        data: txnInsert(ctx.user.id, input),
      }),
    ),
})

// Ensure a row belongs to the current admin before mutating it.
async function assertOwned(
  model:
    | "financeAccount"
    | "financeBusiness"
    | "financeJar"
    | "financeTransaction",
  id: string,
  ownerId: string,
) {
  // @ts-expect-error dynamic model access is fine here
  const row = await prisma[model].findUnique({ where: { id } })
  if (!row || row.ownerId !== ownerId)
    throw new TRPCError({ code: "NOT_FOUND" })
}
