import { z } from "zod"
import { adminProcedure, protectedProcedure, router } from "../server"
import { prisma } from "@/lib/prisma"
import { fileKeyFromUrl, toStoredFileUrl } from "@/lib/file-url"
import { httpUrl } from "@/lib/safe-url"

const themeSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().min(1, "Description is required"),
  // An uploaded image (either link form) or an external http(s) link.
  image: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || !!fileKeyFromUrl(v) || httpUrl.safeParse(v).success,
      "Upload an image or enter a valid link",
    )
    .transform(toStoredFileUrl)
    .optional(),
  demoUrl: z.string().url().optional().or(z.literal("")),
})

export const themesRouter = router({
  list: protectedProcedure.query(() =>
    prisma.theme.findMany({ orderBy: { createdAt: "desc" } }),
  ),

  getById: adminProcedure
    .input(z.object({ id: z.string() }))
    .query(({ input }) => prisma.theme.findUnique({ where: { id: input.id } })),

  create: adminProcedure.input(themeSchema).mutation(({ input }) =>
    prisma.theme.create({
      data: {
        title: input.title,
        description: input.description,
        image: input.image || null,
        demoUrl: input.demoUrl || null,
      },
    }),
  ),

  update: adminProcedure
    .input(z.object({ id: z.string() }).merge(themeSchema.partial()))
    .mutation(({ input }) => {
      const { id, image, demoUrl, ...rest } = input
      return prisma.theme.update({
        where: { id },
        data: {
          ...rest,
          ...(image !== undefined ? { image: image || null } : {}),
          ...(demoUrl !== undefined ? { demoUrl: demoUrl || null } : {}),
        },
      })
    }),

  delete: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input }) => prisma.theme.delete({ where: { id: input.id } })),
})
