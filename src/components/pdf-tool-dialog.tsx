"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { UploadCloudIcon, FileIcon, XIcon } from "lucide-react"
import type { ClientTool } from "@/lib/pdf-tools/client-catalog"

function uploadJob(
  tool: string,
  files: File[],
  options: Record<string, unknown>,
  onProgress: (fraction: number) => void,
): Promise<{ jobId: string }> {
  return new Promise((resolve, reject) => {
    const fd = new FormData()
    fd.append("tool", tool)
    fd.append("options", JSON.stringify(options))
    for (const f of files) fd.append("file", f)

    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/api/pdf-tools/jobs")
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total)
    }
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) resolve(body)
        else reject(new Error(body?.error ?? "Upload failed"))
      } catch {
        reject(new Error("Upload failed"))
      }
    }
    xhr.onerror = () => reject(new Error("Network error"))
    xhr.send(fd)
  })
}

export function PdfToolDialog({
  tool,
  onClose,
}: {
  tool: ClientTool | null
  onClose: () => void
}) {
  const utils = trpc.useUtils()
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)

  const reset = () => {
    setFiles([])
    setValues({})
    setProgress(null)
    setDragOver(false)
  }

  const close = () => {
    reset()
    onClose()
  }

  if (!tool) return null

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const incoming = Array.from(list)
    setFiles((prev) =>
      tool.multiple ? [...prev, ...incoming] : incoming.slice(0, 1),
    )
  }

  const val = (key: string, fallback = "") => values[key] ?? fallback

  const submit = async () => {
    if (files.length < tool.minFiles) {
      toast.error(`Add at least ${tool.minFiles} file(s).`)
      return
    }
    try {
      setProgress(0)
      const options = tool.buildOptions(values)
      await uploadJob(tool.id, files, options, setProgress)
      await utils.pdfTools.listRecent.invalidate()
      toast.success("Job started — it'll appear in Recent jobs.")
      close()
    } catch (e) {
      setProgress(null)
      toast.error(e instanceof Error ? e.message : "Failed to start job")
    }
  }

  return (
    <Dialog open={!!tool} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tool.label}</DialogTitle>
          <DialogDescription>{tool.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Dropzone */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              addFiles(e.dataTransfer.files)
            }}
            className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragOver
                ? "border-sky-500 bg-sky-500/5"
                : "border-border hover:bg-muted/40"
            }`}
          >
            <UploadCloudIcon className="size-7 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">
              Drag &amp; drop or click to choose{" "}
              {tool.multiple ? "files" : "a file"}
            </span>
            <span className="text-xs text-muted-foreground">
              {tool.accept.includes("pdf") ? "PDF" : "JPG / PNG"} · up to 100 MB
            </span>
            <input
              ref={inputRef}
              type="file"
              accept={tool.accept}
              multiple={tool.multiple}
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
          </button>

          {/* Selected files */}
          {files.length > 0 && (
            <div className="space-y-1.5">
              {files.map((f, i) => (
                <div
                  key={`${f.name}-${i}`}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {(f.size / 1024 / 1024).toFixed(1)} MB
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
                    className="shrink-0 text-muted-foreground hover:text-red-500"
                  >
                    <XIcon className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Tool options */}
          {tool.fields.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {tool.fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs">{field.label}</Label>
                  {field.type === "select" ? (
                    <Select
                      value={val(field.key, field.default)}
                      onValueChange={(v) =>
                        setValues((s) => ({ ...s, [field.key]: v }))
                      }
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {field.options.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      type={field.type === "number" ? "number" : "text"}
                      min={field.type === "number" ? field.min : undefined}
                      placeholder={
                        field.type === "text" ? field.placeholder : undefined
                      }
                      value={val(
                        field.key,
                        field.type === "number" ? String(field.default) : "",
                      )}
                      onChange={(e) =>
                        setValues((s) => ({
                          ...s,
                          [field.key]: e.target.value,
                        }))
                      }
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {progress !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={progress !== null}>
            {progress !== null ? "Uploading…" : "Run"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
