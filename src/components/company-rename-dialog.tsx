"use client"

import { useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  SearchIcon,
  CheckCircle2Icon,
  XCircleIcon,
  Loader2Icon,
} from "lucide-react"

type Suffix = "LTD" | "LIMITED"

/** Split a UK name into its base and LTD/LIMITED suffix (defaults to LTD). */
function splitName(
  full: string,
  isUk: boolean,
): { base: string; suffix: Suffix } {
  if (!isUk) return { base: full, suffix: "LTD" }
  const m = full.trim().match(/^(.*?)\s+(LTD|LIMITED)$/i)
  if (m) {
    return {
      base: m[1].trim(),
      suffix: m[2].toUpperCase() === "LIMITED" ? "LIMITED" : "LTD",
    }
  }
  return { base: full.trim(), suffix: "LTD" }
}

export function CompanyRenameDialog({
  open,
  onOpenChange,
  orgId,
  country,
  currentName,
  requireSearch,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  orgId: string
  country: string | null | undefined
  currentName: string
  /** Pending companies must find an available name before saving. */
  requireSearch: boolean
}) {
  const utils = trpc.useUtils()
  const isUk = country === "uk"
  const initial = splitName(currentName, isUk)
  const [name, setName] = useState(initial.base)
  const [suffix, setSuffix] = useState<Suffix>(initial.suffix)
  const [result, setResult] = useState<{
    available: boolean
    note?: string
    normalizedName?: string
  } | null>(null)

  // The full name to check/save: UK names always carry an LTD/LIMITED suffix.
  const fullName = isUk
    ? `${name
        .trim()
        .replace(/\s+(ltd|limited)$/i, "")
        .trim()} ${suffix}`.trim()
    : name.trim()

  const canSearch = requireSearch && (country === "uk" || country === "us")

  const check = trpc.companies.checkName.useMutation({
    onSuccess: (r) => setResult(r),
    onError: (e) => toast.error(e.message),
  })

  const rename = trpc.companies.rename.useMutation({
    onSuccess: () => {
      utils.companies.myCompanies.invalidate?.()
      utils.companies.getOverview.invalidate?.()
      utils.companies.getById.invalidate?.()
      utils.companies.listAll.invalidate?.()
      toast.success("Company name updated")
      onOpenChange(false)
    },
    onError: (e) => toast.error(e.message),
  })

  const runCheck = () => {
    if (!name.trim()) return
    if (country === "uk" || country === "us") {
      setResult(null)
      check.mutate({ name: fullName, country })
    }
  }

  const save = () => {
    const finalName = (result?.normalizedName ?? fullName).trim()
    if (!finalName) return
    rename.mutate({ organizationId: orgId, name: finalName })
  }

  const saveDisabled =
    rename.isPending || !name.trim() || (canSearch && !result?.available)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change company name</DialogTitle>
          <DialogDescription>
            {canSearch
              ? "Search for an available company name, then save it."
              : "Enter the new company name."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex gap-2">
            <Input
              autoFocus
              value={name}
              placeholder="Company name"
              onChange={(e) => {
                setName(e.target.value)
                setResult(null)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canSearch) runCheck()
              }}
            />
            {canSearch && (
              <Button
                type="button"
                variant="outline"
                onClick={runCheck}
                disabled={check.isPending || !name.trim()}
                className="shrink-0"
              >
                {check.isPending ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : (
                  <SearchIcon className="size-4" />
                )}
                Check
              </Button>
            )}
          </div>

          {isUk && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Ending</span>
              {(["LTD", "LIMITED"] as Suffix[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSuffix(s)
                    setResult(null)
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    suffix === s
                      ? "border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                      : "border-border text-muted-foreground hover:bg-muted/40"
                  }`}
                >
                  {s}
                </button>
              ))}
              <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
                {fullName}
              </span>
            </div>
          )}

          {canSearch && result && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                result.available
                  ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-400"
              }`}
            >
              {result.available ? (
                <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
              ) : (
                <XCircleIcon className="mt-0.5 size-4 shrink-0" />
              )}
              <div>
                <p className="font-medium">
                  {result.available
                    ? `"${result.normalizedName ?? fullName}" is available`
                    : "That name isn't available"}
                </p>
                {result.note && (
                  <p className="mt-0.5 text-xs opacity-80">{result.note}</p>
                )}
              </div>
            </div>
          )}

          {canSearch && !result && (
            <p className="text-xs text-muted-foreground">
              Check availability before saving.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saveDisabled}>
            {rename.isPending ? "Saving…" : "Save name"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
