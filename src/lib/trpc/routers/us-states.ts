import { z } from "zod"
import { adminProcedure, protectedProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"

const stateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Use the 2-letter code")
    .max(2, "Use the 2-letter code")
    .transform((c) => c.toUpperCase()),
  name: z.string().trim().min(1, "Name is required"),
  fee: z.number().min(0, "Fee must be non-negative"),
  note: z.string().trim().optional(),
  active: z.boolean().optional(),
  position: z.number().int().optional(),
})

const ORDER = [{ position: "asc" as const }, { name: "asc" as const }]

export const usStatesRouter = router({
  /** States offered in onboarding — active only. */
  list: protectedProcedure.query(() =>
    prisma.usState.findMany({ where: { active: true }, orderBy: ORDER }),
  ),

  /** Every state, including disabled ones, for the admin screen. */
  listAll: adminProcedure.query(() =>
    prisma.usState.findMany({ orderBy: ORDER }),
  ),

  create: adminProcedure
    .input(stateSchema)
    .mutation(({ input }) =>
      prisma.usState.create({ data: { ...input, note: input.note || null } }),
    ),

  update: adminProcedure
    .input(z.object({ id: z.string() }).merge(stateSchema.partial()))
    .mutation(({ input }) => {
      const { id, ...data } = input
      return prisma.usState.update({
        where: { id },
        data: {
          ...data,
          ...(data.note !== undefined && { note: data.note || null }),
        },
      })
    }),

  delete: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input }) =>
      prisma.usState.delete({ where: { id: input.id } }),
    ),
})
