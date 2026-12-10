import { oAuthProtectedResourceMetadata } from "better-auth/plugins"
import { auth } from "@/lib/auth"

// Protected-resource metadata pointing MCP clients at the auth server.
export const dynamic = "force-dynamic"
export const GET = oAuthProtectedResourceMetadata(auth)
