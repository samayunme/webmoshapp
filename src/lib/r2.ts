import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { env } from "@/lib/env"
import { fileKeyFromUrl, storedFileUrl } from "@/lib/file-url"

function getClient() {
  const endpoint = env.R2_ENDPOINT
  const accessKey = env.R2_ACCESS_KEY
  const secretKey = env.R2_SECRET_KEY
  if (!endpoint || !accessKey || !secretKey) return null

  return new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
  })
}

/**
 * Store a file and return its canonical (database) URL. With `ownerId` the
 * key becomes `<folder>/<ownerId>/<uuid>.<ext>` so the uploader can open it.
 */
export async function uploadToR2(
  file: File,
  options: {
    folder?: string
    ext?: string
    contentType?: string
    ownerId?: string
  } = {},
): Promise<string | null> {
  const client = getClient()
  if (!client) return null

  const bucket = env.R2_BUCKET
  if (!bucket || !env.R2_PUBLIC_URL) return null

  const ext = options.ext ?? file.name.split(".").pop() ?? "png"
  const folder = options.folder ?? "logos"
  const owner = options.ownerId?.replace(/[^A-Za-z0-9_-]/g, "")
  const key = owner
    ? `${folder}/${owner}/${crypto.randomUUID()}.${ext}`
    : `${folder}/${crypto.randomUUID()}.${ext}`

  const buffer = Buffer.from(await file.arrayBuffer())

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: options.contentType ?? file.type,
      // Images and PDFs open in the browser; everything else downloads.
      ContentDisposition: /^(image\/|application\/pdf$)/.test(
        options.contentType ?? file.type,
      )
        ? "inline"
        : "attachment",
    }),
  )

  return storedFileUrl(key)
}

export async function deleteFromR2(url: string): Promise<boolean> {
  const client = getClient()
  if (!client) return false

  const bucket = env.R2_BUCKET
  const key = fileKeyFromUrl(url)
  if (!bucket || !key) return false

  try {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    return true
  } catch {
    return false
  }
}

/** A link to a private object that stops working after `expiresIn` seconds. */
export async function signedR2Url(
  key: string,
  expiresIn = 300,
): Promise<string | null> {
  const client = getClient()
  const bucket = env.R2_BUCKET
  if (!client || !bucket) return null
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn },
  )
}
