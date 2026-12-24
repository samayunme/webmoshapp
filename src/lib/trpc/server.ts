import { initTRPC, TRPCError } from "@trpc/server"
import superjson from "superjson"
import { auth } from "../auth"
import { prisma } from "../prisma"
import { headers } from "next/headers"
import { serveFileUrls } from "../file-url"

export async function assertOrgMember(userId: string, organizationId: string) {
  const member = await prisma.member.findFirst({
    where: { userId, organizationId },
    select: { id: true },
  })
  if (!member) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Not a member of this organization",
    })
  }
}

/** Admins can reach any organization; everyone else must be a member. */
export async function assertOrgAccess(
  user: { id: string; role?: string | null },
  organizationId: string,
) {
  if (user.role === "admin") return
  await assertOrgMember(user.id, organizationId)
}

export async function createTRPCContext() {
  const session = await auth.api.getSession({
    headers: await headers(),
  })

  return {
    session,
    user: session?.user ?? null,
  }
}

const t = initTRPC
  .context<Awaited<ReturnType<typeof createTRPCContext>>>()
  .create({
    transformer: superjson,
  })

export const router = t.router

// Responses never carry a direct bucket link: stored file URLs are swapped for
// /api/files/… which checks access and hands out a short-lived signed link.
const baseProcedure = t.procedure.use(async ({ next }) => {
  const result = await next()
  return result.ok ? { ...result, data: serveFileUrls(result.data) } : result
})

export const publicProcedure = baseProcedure

const enforceUserIsAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" })
  }
  return next({
    ctx: {
      user: ctx.user,
    },
  })
})

export const protectedProcedure = baseProcedure.use(enforceUserIsAuthed)

const enforceUserIsAdmin = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" })
  }
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN" })
  }
  return next({
    ctx: {
      user: ctx.user,
    },
  })
})

export const adminProcedure = baseProcedure.use(enforceUserIsAdmin)

const enforceUserIsFreelancer = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" })
  }
  if (ctx.user.role !== "freelancer") {
    throw new TRPCError({ code: "FORBIDDEN" })
  }
  return next({
    ctx: {
      user: ctx.user,
    },
  })
})

export const freelancerProcedure = baseProcedure.use(enforceUserIsFreelancer)

const enforceAdminOrFreelancer = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" })
  }
  if (ctx.user.role !== "admin" && ctx.user.role !== "freelancer") {
    throw new TRPCError({ code: "FORBIDDEN" })
  }
  return next({
    ctx: {
      user: ctx.user,
    },
  })
})

export const adminOrFreelancerProcedure = baseProcedure.use(
  enforceAdminOrFreelancer,
)
