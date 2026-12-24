import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client"
import { env } from "@/lib/env"
import {
  openCredentials,
  openPassword,
  sealOrderData,
} from "@/lib/secret-fields"

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL })

/** Raw client: reads/writes stored values as-is (used by the backfill). */
const prismaBase = new PrismaClient({ adapter })

// Order passwords are sealed on write and opened on read (see secret-fields).
// Typed as the plain client: the opened fields keep their original types, and
// code that names Prisma.TransactionClient keeps compiling.
const prisma = prismaBase.$extends({
  query: {
    serviceOrder: {
      async $allOperations({ operation, args, query }) {
        const a = args as Record<string, unknown>
        if ("data" in a) {
          a.data = Array.isArray(a.data)
            ? a.data.map(sealOrderData)
            : sealOrderData(a.data)
        }
        if (operation === "upsert") {
          a.create = sealOrderData(a.create)
          a.update = sealOrderData(a.update)
        }
        return query(args)
      },
    },
  },
  result: {
    serviceOrder: {
      rdpPassword: {
        needs: { rdpPassword: true },
        compute: (o) => openPassword(o.rdpPassword),
      },
      credentials: {
        needs: { credentials: true },
        compute: (o) => openCredentials(o.credentials) as typeof o.credentials,
      },
    },
  },
}) as unknown as PrismaClient

export { prisma, prismaBase }
