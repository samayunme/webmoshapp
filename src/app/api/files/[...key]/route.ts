import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { canViewFile } from "@/lib/file-access"
import { cleanKey } from "@/lib/file-url"
import { signedR2Url } from "@/lib/r2"

// Every uploaded file is opened through here: check the signed-in user may
// see it, then redirect to a signed R2 link valid for 5 minutes. The bucket
// itself is private, so a copied link stops working once it expires.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "private, no-store" }

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) {
    return new Response("Unauthorized", { status: 401, headers: NO_STORE })
  }

  const { key: parts } = await params
  const key = cleanKey(parts.map((p) => decodeURIComponent(p)).join("/"))
  // Same answer for "doesn't exist" and "not yours": nothing to probe.
  if (!key || !(await canViewFile(session.user, key))) {
    return new Response("Not found", { status: 404, headers: NO_STORE })
  }

  const url = await signedR2Url(key, 300)
  if (!url) {
    return new Response("Storage unavailable", {
      status: 503,
      headers: NO_STORE,
    })
  }

  return new Response(null, {
    status: 302,
    headers: { Location: url, ...NO_STORE, "Referrer-Policy": "no-referrer" },
  })
}
