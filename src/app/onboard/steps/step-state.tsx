"use client"

import { useEffect, useState } from "react"
import { trpc } from "@/lib/trpc/client"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface StepStateProps {
  onNext: (data: { state: string }) => void
  initialValue?: string
  formId?: string
  /** Lets the wizard disable "Continue" until a state is picked. */
  onReady?: (ready: boolean) => void
  /** Hide the heading when embedded in a combined step. */
  compact?: boolean
}

/**
 * US-only: which state to register the LLC in. The state's filing fee is added
 * to the formation invoice, so the selected state's fee is summarised below
 * the dropdown.
 */
export function StepState({
  onNext,
  initialValue,
  formId = "step-form",
  onReady,
  compact,
}: StepStateProps) {
  const [selected, setSelected] = useState(initialValue ?? "")
  const { data: states, isLoading } = trpc.usStates.list.useQuery()

  useEffect(() => {
    onReady?.(!!selected)
  }, [selected, onReady])

  const chosen = (states ?? []).find((s) => s.code === selected)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    onNext({ state: selected })
  }

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2
          className={
            compact ? "text-base font-semibold" : "text-xl font-semibold"
          }
        >
          Select State
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose your registration state.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${formId}-state`} className="sr-only">
          Registration state
        </Label>
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger id={`${formId}-state`} className="w-full">
            <SelectValue
              placeholder={isLoading ? "Loading states…" : "Select State"}
            />
          </SelectTrigger>
          <SelectContent>
            {(states ?? []).map((s) => (
              <SelectItem key={s.id} value={s.code}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!isLoading && !states?.length && (
          <p className="text-sm text-muted-foreground">
            No states are available right now. Please contact support.
          </p>
        )}
      </div>

      {/* Fee summary for the chosen state */}
      {chosen && (
        <div className="rounded-xl border border-border bg-card px-5 py-4">
          <p className="font-semibold text-foreground">{chosen.name}</p>
          <div className="mt-1 flex items-baseline justify-between gap-4">
            <span className="text-sm text-muted-foreground">
              One time State fee
            </span>
            <span className="text-base font-semibold text-foreground">
              ${chosen.fee}
            </span>
          </div>
          {chosen.note && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {chosen.note}
            </p>
          )}
        </div>
      )}
    </form>
  )
}
