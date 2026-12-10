// Masking helpers for MCP output. Never return secrets or sensitive identifiers
// in full — keep only enough to recognize a record (last 4 chars).

export function mask(value: string | null | undefined): string | null {
  if (!value) return null
  const s = String(value)
  if (s.length <= 4) return "••••"
  return `••••${s.slice(-4)}`
}

// Fully redact — for passwords/keys/tokens we never echo at all.
export function redact(value: string | null | undefined): string | null {
  return value ? "••••••••" : null
}

// Strip/mask any credential-shaped blob (order RDP / cPanel / wpAdmin, etc.).
export function maskCredentials(creds: unknown): unknown {
  if (!creds || typeof creds !== "object") return null
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(creds as Record<string, unknown>)) {
    if (v && typeof v === "object") {
      out[k] = maskCredentials(v)
    } else if (/pass|secret|token|key/i.test(k)) {
      out[k] = redact(v as string)
    } else if (/user|url|host|port|email/i.test(k)) {
      out[k] = v
    } else {
      out[k] = typeof v === "string" ? mask(v) : v
    }
  }
  return out
}
