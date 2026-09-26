"use client"

import { FileStackIcon } from "lucide-react"

export default function PdfToolsPage() {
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

      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
        <p className="text-sm text-muted-foreground">
          The tools, job pipeline and editor are being built in this release.
        </p>
      </div>
    </div>
  )
}
