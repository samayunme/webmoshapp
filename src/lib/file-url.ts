import { env } from "@/lib/env"

/**
 * Uploaded files live in a private R2 bucket. The database keeps the
 * canonical form `${R2_PUBLIC_URL}/<key>` (older rows already use it), while
 * the browser only ever sees `/api/files/<key>`: that route checks who is
 * asking and redirects to a short-lived signed URL.
 */
export const FILE_ROUTE = "/api/files/"

const KEY_RE = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/

function r2Base() {
  return (env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "")
}

/** A safe object key, or null (rejects `..`, odd characters, empty). */
export function cleanKey(key: string): string | null {
  if (!key || key.length > 300 || !KEY_RE.test(key)) return null
  if (key.split("/").some((seg) => seg === "." || seg === "..")) return null
  return key
}

/** The R2 object key behind a stored or app-served file URL, else null. */
export function fileKeyFromUrl(value: string): string | null {
  const v = value.trim()
  const base = r2Base()
  let rest: string | null = null
  if (base && v.startsWith(`${base}/`)) rest = v.slice(base.length + 1)
  else if (v.startsWith(FILE_ROUTE)) rest = v.slice(FILE_ROUTE.length)
  else {
    const app = (env.APP_URL ?? "").replace(/\/+$/, "")
    if (app && v.startsWith(`${app}${FILE_ROUTE}`))
      rest = v.slice(app.length + FILE_ROUTE.length)
  }
  if (rest === null) return null
  try {
    rest = decodeURIComponent(rest.split(/[?#]/)[0])
  } catch {
    return null
  }
  return cleanKey(rest)
}

/** Form stored in the database. */
export function storedFileUrl(key: string) {
  return `${r2Base()}/${key}`
}

/** Form handed to the browser. */
export function servedFileUrl(key: string) {
  return `${FILE_ROUTE}${key}`
}

/** Both spellings a row might hold for one file (for lookups). */
export function fileUrlForms(key: string) {
  return [storedFileUrl(key), servedFileUrl(key)]
}

/** Accept either form; return the stored form, or the input unchanged. */
export function toStoredFileUrl(value: string) {
  const key = fileKeyFromUrl(value)
  return key ? storedFileUrl(key) : value
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/**
 * Replace every stored file URL inside an API response with its served form,
 * so no page ever links straight to the bucket. Only strings in plain
 * objects/arrays are touched (Dates, Decimals etc. pass through).
 */
export function serveFileUrls<T>(value: T, depth = 0): T {
  if (depth > 12) return value
  if (typeof value === "string") {
    const base = r2Base()
    if (!base || !value.startsWith(`${base}/`)) return value
    const key = fileKeyFromUrl(value)
    return (key ? servedFileUrl(key) : value) as T
  }
  if (Array.isArray(value)) {
    let changed = false
    const out = value.map((item) => {
      const next = serveFileUrls(item, depth + 1)
      if (next !== item) changed = true
      return next
    })
    return (changed ? out : value) as T
  }
  if (isPlainObject(value)) {
    let changed = false
    const out: Record<string, unknown> = {}
    for (const [k, item] of Object.entries(value)) {
      const next = serveFileUrls(item, depth + 1)
      if (next !== item) changed = true
      out[k] = next
    }
    return (changed ? out : value) as T
  }
  return value
}
