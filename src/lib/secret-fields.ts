import { openSecret, sealSecret } from "@/lib/crypto"

/**
 * Server logins clients give us for their orders (RDP password, cPanel and
 * WordPress admin passwords) are encrypted at rest with AES-256-GCM
 * (SETTINGS_ENCRYPTION_KEY). The Prisma client in lib/prisma seals them on
 * every write and opens them on every read, so a copy of the database alone
 * reveals nothing. Usernames and URLs stay readable; only passwords are
 * sealed.
 */

const SEALED = "enc:v1:"

export const isSealed = (v: unknown) =>
  typeof v === "string" && v.startsWith(SEALED)

/** Seal a password string; empty / already sealed values pass through. */
export function sealPassword(v: unknown): unknown {
  if (typeof v !== "string" || v === "" || isSealed(v)) return v
  return sealSecret(v)
}

/** Open a sealed password; unreadable values become "" (never ciphertext). */
export function openPassword(v: string | null): string | null {
  if (v === null || !isSealed(v)) return v
  try {
    return openSecret(v)
  } catch (e) {
    console.error("[secret-fields] could not decrypt a stored password:", e)
    return ""
  }
}

function mapCredentialPasswords(
  creds: unknown,
  fn: (v: unknown) => unknown,
): unknown {
  if (!creds || typeof creds !== "object" || Array.isArray(creds)) return creds
  const out: Record<string, unknown> = { ...(creds as Record<string, unknown>) }
  for (const [k, v] of Object.entries(out)) {
    if (v && typeof v === "object" && !Array.isArray(v) && "password" in v) {
      const entry = v as Record<string, unknown>
      out[k] = { ...entry, password: fn(entry.password) }
    }
  }
  return out
}

/** credentials JSON ({ cpanel: {url, username, password}, wpAdmin: … }). */
export const sealCredentials = (creds: unknown) =>
  mapCredentialPasswords(creds, sealPassword)

export const openCredentials = (creds: unknown) =>
  mapCredentialPasswords(creds, (v) =>
    typeof v === "string" ? openPassword(v) : v,
  )

/** Seal the secret fields inside a serviceOrder create/update `data`. */
export function sealOrderData<T>(data: T): T {
  if (!data || typeof data !== "object") return data
  const d = { ...(data as Record<string, unknown>) }
  if ("rdpPassword" in d) {
    const v = d.rdpPassword
    if (v && typeof v === "object" && "set" in (v as object)) {
      d.rdpPassword = {
        ...(v as object),
        set: sealPassword((v as { set: unknown }).set),
      }
    } else d.rdpPassword = sealPassword(v)
  }
  if ("credentials" in d) d.credentials = sealCredentials(d.credentials)
  return d as T
}

/**
 * Encrypt any order passwords still stored in plain text (rows written
 * before encryption existed). Safe to run repeatedly: sealed values are
 * skipped. Run by the daily cron job.
 */
export async function sealStoredOrderSecrets(): Promise<{ sealed: number }> {
  if (!process.env.SETTINGS_ENCRYPTION_KEY) return { sealed: 0 }
  const { prismaBase } = await import("@/lib/prisma")
  const rows = await prismaBase.serviceOrder.findMany({
    select: { id: true, rdpPassword: true, credentials: true },
  })
  let sealed = 0
  for (const r of rows) {
    const rdp = sealPassword(r.rdpPassword)
    const creds = sealCredentials(r.credentials)
    const rdpChanged = rdp !== r.rdpPassword
    const credsChanged = JSON.stringify(creds) !== JSON.stringify(r.credentials)
    if (!rdpChanged && !credsChanged) continue
    await prismaBase.serviceOrder.update({
      where: { id: r.id },
      data: {
        ...(rdpChanged && { rdpPassword: rdp as string }),
        ...(credsChanged && { credentials: creds as object }),
      },
    })
    sealed++
  }
  return { sealed }
}
