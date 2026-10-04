import { promises as fs } from "node:fs"
import path from "node:path"
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { env } from "@/lib/env"

/**
 * Private storage for the PDF Tools module. Never uses the public R2 helper in
 * `@/lib/r2` (that returns a public URL). Two interchangeable backends:
 *
 *  - "r2":    objects live under the private `pdf-tools/` prefix; downloads use
 *             short-lived presigned GET URLs.
 *  - "local": objects live under a private dir outside `public/`; downloads are
 *             streamed by the admin-gated download route (no public path).
 *
 * All keys are namespaced under PREFIX so nothing collides with existing uploads.
 */

export const PDF_TOOLS_PREFIX = "pdf-tools"

export interface PdfStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
  /** Presigned URL for direct download (R2). `null` → stream via the route. */
  signedUrl(key: string, ttlSeconds: number): Promise<string | null>
}

/** Build a namespaced object key, e.g. `pdf-tools/<jobId>/<name>`. */
export function storageKey(...parts: string[]): string {
  return [PDF_TOOLS_PREFIX, ...parts].join("/")
}

let r2Client: S3Client | null = null
function getR2(): S3Client {
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: env.R2_ENDPOINT,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY,
        secretAccessKey: env.R2_SECRET_KEY,
      },
    })
  }
  return r2Client
}

const r2Storage: PdfStorage = {
  async put(key, body, contentType) {
    await getR2().send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    )
  },
  async get(key) {
    const res = await getR2().send(
      new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key }),
    )
    const bytes = await res.Body?.transformToByteArray()
    if (!bytes) throw new Error(`Object not found: ${key}`)
    return Buffer.from(bytes)
  },
  async delete(key) {
    await getR2().send(
      new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: key }),
    )
  },
  async signedUrl(key, ttlSeconds) {
    return getSignedUrl(
      getR2(),
      new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key }),
      { expiresIn: ttlSeconds },
    )
  },
}

function localPath(key: string): string {
  // Confine everything to PDF_TOOLS_DIR; reject path traversal.
  const base = path.resolve(env.PDF_TOOLS_DIR)
  const full = path.resolve(base, key)
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error("Invalid storage key")
  }
  return full
}

const localStorage: PdfStorage = {
  async put(key, body) {
    const full = localPath(key)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, body)
  },
  async get(key) {
    return fs.readFile(localPath(key))
  },
  async delete(key) {
    await fs.rm(localPath(key), { force: true })
  },
  async signedUrl() {
    // No direct URL for local files — the admin-gated route streams them.
    return null
  },
}

export function getStorage(): PdfStorage {
  return env.PDF_TOOLS_STORAGE === "local" ? localStorage : r2Storage
}
