# PDF Tools module — plan (Step 0)

Status: **awaiting approval — no code written yet.**

## 1. Repo facts (what we're building on)

| Area | Finding |
|---|---|
| Framework | **Next.js 16.2.7**, App Router, **webpack** (`next dev --webpack` / `next build --webpack`), `output: "standalone"`. React 19.2.4 + React Compiler (babel plugin). |
| Language/quality | TypeScript strict; **Biome** for lint/format (`bun run lint` / `format`). Package manager: **bun**. |
| Routing | App Router under `src/app`. Admin area is **`/admin/*`** (there is no `/dashboard`; clients use `/companies`, `/account`). API via **tRPC v11** routers in `src/lib/trpc/routers` + a few `route.ts` handlers (`/api/upload`). |
| Auth/session | **Better Auth 1.6** (`@/lib/auth`, `authClient`). Server checks `auth.api.getSession({ headers })`. tRPC has **`adminProcedure`** (`enforceUserIsAdmin`). Admin pages gated by `src/app/admin/layout.tsx` (`session.user.role === "admin"`). |
| Roles | `admin`, `user` (client), `freelancer`, `null`. |
| DB / ORM | **Prisma 7.8** + `@prisma/adapter-pg` → **Postgres**. Generated client at `src/generated/prisma`. Migrations in `prisma/migrations`, applied at boot by `entrypoint.sh` (`prisma migrate deploy`). (`kysely` is present but incidental.) |
| UI | **shadcn/ui** (Radix + Tailwind v4), `lucide-react`, `sonner` toasts, `recharts`. Established patterns: `Card`, `Dialog`, `Button`, colourful section headers, `CompaniesTable`, etc. |
| File storage | **Cloudflare R2** via `@/lib/r2` (`uploadToR2`/`deleteFromR2`). **⚠ Returns a PUBLIC URL** (`R2_PUBLIC_URL/key`). `@aws-sdk/client-s3` **and** `@aws-sdk/s3-request-presigner` are already installed (presigner unused so far). Env: `R2_ENDPOINT/ACCESS_KEY/SECRET_KEY/BUCKET/PUBLIC_URL`. |
| Background jobs | **None.** No Redis, no pg-boss/BullMQ, no cron/scheduler anywhere in the repo. |
| Deployment | **Docker** (`Dockerfile`, base `oven/bun:1` = Debian, multi-stage → standalone). `docker-compose.yml` defines **only Postgres** for local dev. Hosted on **Coolify** (builds the Dockerfile as a single service). `entrypoint.sh` runs migrations then `bun run server.js`. |
| Tests | **No test runner installed.** Will use **`bun test`** (built-in) + fixtures. |
| PDF libs present | `@react-pdf/renderer` (used by Internet Bills). **Not** present: `pdf-lib`, `pdfjs-dist`, `fabric`/`konva`, `pg-boss`. |

## 2. Proposed placement & integration

- **Route:** `src/app/admin/pdf-tools/` (landing + tool pages + `[jobId]`), plus the editor at `src/app/admin/pdf-tools/editor`.
  - Note: the brief said `/dashboard/pdf-tools`, but this app has no `/dashboard`; the admin surface is `/admin`. **Proposing `/admin/pdf-tools`** so it inherits the existing admin auth gate. → _needs your OK_.
- **Nav:** add a **"PDF Tools"** item to `src/components/admin-sidebar.tsx` (icon `FileTextIcon`/`ScissorsIcon`), reusing the existing collapsible-submenu pattern (landing + a few sub-links: Editor, All tools, Recent jobs). Breadcrumb entry in `admin/layout.tsx`.
- **Auth:** reuse **`adminProcedure`** for all tRPC calls; upload/download `route.ts` handlers call `auth.api.getSession` and require `role === "admin"`. No new auth system.
- **API:** new tRPC router `pdfTools` (create job, get status, list recent, save/list signatures) registered in `src/lib/trpc/routers/index.ts`. Binary upload + download stay as `route.ts` handlers (tRPC isn't for large binaries).

## 3. Architecture

### 3.1 Job pipeline
Postgres is the source of truth (`pdf_jobs`). Recommended queue: **`pg-boss`** (Postgres-backed, **no Redis**) — matches the brief's preference and reuses the existing DB.

Two deployment shapes (decision needed — see §8):
- **A. In-process worker (recommended for Phase 1).** A pg-boss singleton starts with the Next server, `concurrency = 1`. Simplest to deploy on the current single-image Coolify setup. Tools run as **low-priority, memory-capped child processes**, so they can't starve the app/Postgres.
- **B. Separate worker container.** A `worker` service in `docker-compose` sharing DB + storage. Cleaner isolation and matches "could move to a separate server later," but the Coolify single-Dockerfile flow would need to switch to a compose deploy. Designed so we can move A→B later with only config changes (same `pg-boss` queue, same storage adapter, same tool registry).

Flow: `upload (route.ts) → validate (magic bytes) → store input → create pdf_jobs row + pg-boss send → worker picks up → runTool() → store output → mark done → client polls status → signed download`.

### 3.2 Tool adapter (the extensibility contract)
```ts
// one interface; adding a tool = one file + one registry entry
interface PdfTool {
  id: string                        // "merge" | "split" | ...
  input: ZodSchema                  // options validation
  run(ctx: ToolContext): Promise<ToolOutput>  // ctx: input file paths, opts, tmpdir, signal
}
runTool(toolId, inputs, options) → output
```
- **In-process (pdf-lib) tools:** merge, split, delete pages, rotate, organize, jpg→pdf, pdf→image (via pdfjs render) — done in Node/bun, no external binary.
- **External-binary tools** wrapped behind a single `runCommand()` adapter: **compress** (Ghostscript), **protect/unlock** (qpdf). Each binary gets its own thin adapter module so it's swappable.
- **Client-side apply:** the visual editor applies its JSON op-list with **pdf-lib in the browser** ("Apply changes" → download), keeping server load ~zero. Server-side apply only as a fallback for very large files.

### 3.3 Coordinate handling
Editor stores ops in **PDF points** normalised per page, with page rotation + per-page size captured at load. A shared `screen↔pdf` transform util (tested) converts using each page's `width/height/rotation`, so rotated and mixed-size pages apply correctly.

### 3.4 Storage (private + signed)
- New **private** storage adapter `src/lib/pdf-tools/storage.ts` with two backends:
  - **R2 (default):** private prefix `pdf-tools/{jobId}/…`, uploaded **without** a public URL; downloads via **presigned GET** (`@aws-sdk/s3-request-presigner`, already installed), short TTL.
  - **Local disk:** `${PDF_TOOLS_DIR}` (private, outside `public/`), downloads streamed through the admin-gated `route.ts`.
- **Never** reuse `uploadToR2` (it returns a public URL). ⚠ Confirm the R2 bucket has no public bucket policy, or provision a dedicated private bucket. → _needs your OK_.
- **Auto-delete after 2h:** a pg-boss **scheduled job** (cron) deletes expired storage keys + flips `pdf_jobs.status = expired`. Download links are presigned with ≤ the remaining lifetime.

### 3.5 Resource limits
- `PDF_TOOLS_CONCURRENCY=1` (configurable).
- Child processes wrapped: `nice -n 15 ionice -c3 bash -c 'ulimit -v 1500000; <tool>'` → ~1.5 GB address-space cap + low CPU/IO priority (or Docker `mem_limit: 1500m` in shape B).
- `PDF_TOOLS_JOB_TIMEOUT=180` (s), `PDF_TOOLS_MAX_UPLOAD_MB=100`, `PDF_TOOLS_MAX_PAGES=500` — all env-configurable; enforced before and during jobs (AbortSignal).
- Heavy tools (LibreOffice, OCR, Chromium) are **Phase 2** and will start **on demand**, never as daemons.

## 4. New dependencies & system packages

- **npm (bun add):** `pdf-lib`, `pdfjs-dist`, `fabric`, `pg-boss`. (S3 + presigner already present.)
- **System packages (added to the Dockerfile runner stage via `apt-get`):** `qpdf`, `ghostscript`, `mupdf-tools`. Debian-based bun image → apt available.
- **Image size:** qpdf ≈ 3 MB, Ghostscript ≈ 60–90 MB (+ fonts), mupdf-tools ≈ 30 MB → **~+120–150 MB** over the current image. LibreOffice/OCR (Phase 2, ~1 GB) would go in a **separate on-demand image**, not this one.
- No Redis. No second UI lib. No second auth system.

## 5. Data model (Prisma migration)

```prisma
model PdfJob {
  id          String   @id @default(cuid())
  tool        String                     // registry id
  status      String   @default("queued") // queued|running|done|error|expired
  inputKeys   String[]                    // storage keys
  outputKey   String?
  pageCount   Int?
  options     Json?
  error       String?
  createdById String
  queuedAt    DateTime @default(now())
  startedAt   DateTime?
  finishedAt  DateTime?
  expiresAt   DateTime?
  @@index([createdById]) @@index([status]) @@map("pdf_job")
}

model PdfSignature {              // "save my signature for reuse"
  id          String   @id @default(cuid())
  userId      String
  key         String                     // stored PNG in private storage
  createdAt   DateTime @default(now())
  @@index([userId]) @@map("pdf_signature")
}
```

## 6. Phase 1 build order (small commits, in sequence)

1. **Scaffolding** — deps, `pdf_jobs`/`pdf_signature` migration, storage adapter (private R2 + presigned + local fallback), tool registry + `runTool` skeleton, sidebar/breadcrumb entry, env additions + `.env.example`.
2. **Job pipeline e2e** — upload route (magic-byte validation), `pdfTools` tRPC (create/status/list), pg-boss worker (concurrency 1, timeout, mem/nice wrapper), signed download route, 2-hour cleanup schedule. Ship with a trivial "copy" tool to prove the loop, then a "Recent jobs" list on the landing page.
3. **Upload component** — drag & drop (PDF + images), progress, client-side size/type pre-check.
4. **pdf-lib tools** — merge (reorder + ranges), split (ranges / every page), delete pages, rotate, organize (thumbnail drag-reorder), jpg→pdf, pdf→jpg/png.
5. **Binary tools** — compress (Ghostscript presets), protect/unlock (qpdf), each behind its adapter, with clean failure on bad/encrypted/corrupt input.
6. **Visual editor v1** — pdfjs render + text layer, Fabric overlay, op-list model + `screen↔pdf` transform, tools (text/image/whiteout/shape/highlight/freehand/signature with draw|type|upload + save-for-reuse), undo/redo, zoom, thumbnails, client-side "Apply changes" → download.
7. **Tests + docs** — `bun test` unit tests per tool against `test/fixtures/` (rotated, mixed-size, password-protected, corrupted), one e2e (upload→job→download); update `docker-compose`, `.env.example`, README.

## 7. Security & robustness (applied throughout)
- Every route/tRPC/download requires **admin** auth; downloads additionally require a valid **presigned/expiring** URL.
- File type validated by **magic bytes** (not extension) at upload and before each tool.
- Malformed/encrypted/corrupt PDFs → caught, mapped to a **readable error**, job marked `error`; worker/app never crash (child-process isolation + try/catch + timeout).

## 8. Open questions / conflicts needing your decision
1. **Path:** OK to use **`/admin/pdf-tools`** (repo has no `/dashboard`)?
2. **Worker shape:** Start with **A (in-process pg-boss, concurrency 1)** for the current single-image Coolify deploy, and extract to **B (separate worker container)** later? Or set up the compose worker now (changes how Coolify deploys)?
3. **Storage privacy:** Can the existing R2 bucket be treated as private (no public policy) for the `pdf-tools/` prefix, or should I provision/point to a **dedicated private bucket**? (The current `uploadToR2` is public and won't be reused.)
4. **Runtime:** app runs on **bun** (`oven/bun`). I'll verify `pg-boss` + `child_process` + the CLI tools under bun early; acceptable to fall back to a Node-based worker process if any incompatibility shows up?
5. **Deploy note:** the live Coolify GitHub auth for `samayunme/webmoshapp` still needs connecting before any of this deploys — unrelated to this module but worth remembering.

---
Once you approve (and answer §8), I'll implement Phase 1 in the commit order above and stop for review.
