"use client"

import { useState } from "react"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import Link from "next/link"
import {
  FileStackIcon,
  DownloadIcon,
  Loader2Icon,
  PenLineIcon,
  ArrowRightIcon,
} from "lucide-react"
import { CLIENT_TOOLS, type ClientTool } from "@/lib/pdf-tools/client-catalog"
import { PdfToolDialog } from "@/components/pdf-tool-dialog"

const statusPill: Record<string, string> = {
  queued: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  running: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  done: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  error: "bg-red-500/15 text-red-600 dark:text-red-400",
  expired: "bg-muted text-muted-foreground",
}

export default function PdfToolsPage() {
  const [activeTool, setActiveTool] = useState<ClientTool | null>(null)
  const { data: jobs } = trpc.pdfTools.listRecent.useQuery(undefined, {
    // Poll so queued/running jobs update without a manual refresh.
    refetchInterval: 3000,
  })

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <FileStackIcon className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            PDF Tools
          </h1>
          <p className="text-sm text-muted-foreground">
            Merge, split, compress, convert and edit PDFs — all inside the
            dashboard.
          </p>
        </div>
      </div>

      {/* Editor — the primary action */}
      <Link
        href="/admin/pdf-tools/editor"
        className="group flex items-center gap-4 rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-50 to-violet-50 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:from-sky-500/10 dark:to-violet-500/10"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white shadow-sm">
          <PenLineIcon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">Edit a PDF</p>
          <p className="text-sm text-muted-foreground">
            Change existing text, add text &amp; images, whiteout and highlight
            — then download.
          </p>
        </div>
        <ArrowRightIcon className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-sky-500" />
      </Link>

      {/* Tools */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CLIENT_TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActiveTool(tool)}
            className="group rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-sky-500/40 hover:shadow-md"
          >
            <p className="font-semibold text-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400">
              {tool.label}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {tool.description}
            </p>
          </button>
        ))}
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Recent jobs</CardTitle>
        </CardHeader>
        <CardContent>
          {!jobs?.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No jobs yet. Tool pages and the editor arrive in the next commits.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium capitalize text-foreground">
                      {job.tool.replace(/-/g, " ")}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {new Date(job.queuedAt).toLocaleString()}
                      {job.pageCount ? ` · ${job.pageCount} pages` : ""}
                      {job.error ? ` · ${job.error}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusPill[job.status] ?? statusPill.queued}`}
                    >
                      {(job.status === "queued" ||
                        job.status === "running") && (
                        <Loader2Icon className="size-3 animate-spin" />
                      )}
                      {job.status}
                    </span>
                    {job.status === "done" && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={`/api/pdf-tools/download/${job.id}`}>
                          <DownloadIcon className="size-3.5" />
                          Download
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <PdfToolDialog tool={activeTool} onClose={() => setActiveTool(null)} />
    </div>
  )
}
