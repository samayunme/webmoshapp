import { z } from "zod"
import { adminProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"

/**
 * Per-admin favorite (pinned) clients on the admin Clients list. Each admin
 * keeps their own set. `list` returns the favorited client ids; `toggle` adds
 * or removes one.
 */
export const favoritesRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const rows = await prisma.adminFavoriteClient.findMany({
      where: { adminId: ctx.user.id },
      select: { clientId: true },
    })
    return rows.map((r) => r.clientId)
  }),

  toggle: adminProcedure
    .input(z.object({ clientId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const existing = await prisma.adminFavoriteClient.findUnique({
        where: {
          adminId_clientId: {
            adminId: ctx.user.id,
            clientId: input.clientId,
          },
        },
        select: { id: true },
      })
      if (existing) {
        await prisma.adminFavoriteClient.delete({ where: { id: existing.id } })
        return { favorited: false }
      }
      await prisma.adminFavoriteClient.create({
        data: { adminId: ctx.user.id, clientId: input.clientId },
      })
      return { favorited: true }
    }),
})
