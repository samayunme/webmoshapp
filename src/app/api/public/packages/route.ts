import { prisma } from "@/lib/prisma"

// Public price list read by the marketing site (webmosh.com) so its package
// tables always match the dashboard. Only titles, countries and prices are
// exposed — nothing about clients. Read per request (cached briefly by the
// browser/CDN), never prerendered at build time.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60, s-maxage=60",
}

export async function GET() {
  try {
    const packages = await prisma.package.findMany({
      select: { title: true, country: true, price: true },
      orderBy: { price: "asc" },
    })
    return Response.json({ packages }, { headers: HEADERS })
  } catch {
    return Response.json(
      { error: "Unavailable" },
      { status: 503, headers: { ...HEADERS, "Cache-Control": "no-store" } },
    )
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS })
}
