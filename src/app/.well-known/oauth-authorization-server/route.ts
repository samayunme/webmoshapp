import { oAuthDiscoveryMetadata } from "better-auth/plugins"
import { auth } from "@/lib/auth"

// OAuth authorization-server metadata so MCP clients discover the login flow.
export const dynamic = "force-dynamic"
export const GET = oAuthDiscoveryMetadata(auth)
