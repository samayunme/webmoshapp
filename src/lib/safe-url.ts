import { z } from "zod"
import { env } from "@/lib/env"

/** A normal web link. Blocks `javascript:`, `data:` and other schemes. */
export const httpUrl = z
  .string()
  .trim()
  .refine((v) => {
    try {
      const u = new URL(v)
      return u.protocol === "https:" || u.protocol === "http:"
    } catch {
      return false
    }
  }, "Enter a valid http(s) link")

/**
 * A file this app stored via /api/upload. Clients can't point a "document"
 * at an arbitrary site (phishing) or a script URL.
 */
export const uploadedFileUrl = z
  .string()
  .trim()
  .min(1)
  .refine(
    (v) => !!env.R2_PUBLIC_URL && v.startsWith(`${env.R2_PUBLIC_URL}/`),
    "Upload the file instead of pasting a link",
  )

/**
 * Loose link field (e.g. "example.com/cpanel" typed without a scheme):
 * accepts anything except script-running schemes.
 */
export const noScriptUrl = z
  .string()
  .trim()
  .refine(
    (v) => !/^(javascript|data|vbscript|file):/i.test(v.replace(/\s/g, "")),
    "That link type isn't allowed",
  )
