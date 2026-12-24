import { prisma } from "@/lib/prisma"

// Public price list read by the marketing site (webmosh.com) so its package
// tables always match the dashboard. Only titles, countries and prices are
// exposed — nothing about clients. Never prerendered at build time.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60, s-maxage=60",
}

type PublicPackage = { title: string; country: string; price: number }

// In-memory cache: however many requests arrive, the database is asked at
// most once per CACHE_MS. Concurrent misses share one in-flight query, and if
// the database fails the last good list is served instead.
const CACHE_MS = 60_000
let cached: { packages: PublicPackage[]; at: number } | null = null
let inflight: Promise<PublicPackage[]> | null = null

function loadPackages(): Promise<PublicPackage[]> {
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return Promise.resolve(cached.packages)
  }
  if (!inflight) {
    inflight = prisma.package
      .findMany({
        select: { title: true, country: true, price: true },
        orderBy: { price: "asc" },
      })
      .then((packages) => {
        cached = { packages, at: Date.now() }
        return packages
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

export async function GET() {
  try {
    const packages = await loadPackages()
    return Response.json({ packages }, { headers: HEADERS })
  } catch {
    if (cached) {
      return Response.json({ packages: cached.packages }, { headers: HEADERS })
    }
    return Response.json(
      { error: "Unavailable" },
      { status: 503, headers: { ...HEADERS, "Cache-Control": "no-store" } },
    )
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS })
}
