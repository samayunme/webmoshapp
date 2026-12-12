"use client"

import { useEffect, useState } from "react"
import { trpc } from "@/lib/trpc/client"
import { CheckIcon } from "lucide-react"

interface StepStateProps {
  onNext: (data: { state: string }) => void
  initialValue?: string
  formId?: string
  /** Lets the wizard disable "Next" until a state is picked. */
  onReady?: (ready: boolean) => void
}

/**
 * US-only step: which state to register the LLC in. The state's filing fee is
 * added to the formation invoice, so the price is shown on each card.
 */
export function StepState({
  onNext,
  initialValue,
  formId = "step-form",
  onReady,
}: StepStateProps) {
  const [selected, setSelected] = useState(initialValue ?? "")
  const { data: states, isLoading } = trpc.usStates.list.useQuery()

  useEffect(() => {
    onReady?.(!!selected)
  }, [selected, onReady])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    onNext({ state: selected })
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-5 animate-pulse rounded-full bg-sky-500/50" />
      </div>
    )
  }

  if (!states?.length) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold">Choose a State</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            No states are available right now. Please contact support.
          </p>
        </div>
      </div>
    )
  }

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Choose a State</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Select the state to register your LLC in. The state filing fee is
          added to your invoice.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {states.map((s) => {
          const isSelected = selected === s.code
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s.code)}
              className={`relative rounded-xl border p-5 text-left transition-all ${
                isSelected
                  ? "border-sky-500 bg-sky-500/5 ring-1 ring-sky-500"
                  : "border-border bg-background hover:border-sky-500/50"
              }`}
            >
              {isSelected && (
                <div className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-full bg-sky-500 text-white">
                  <CheckIcon className="size-3.5" />
                </div>
              )}

              <h3 className="font-semibold text-foreground">{s.name}</h3>
              <p className="mt-0.5 text-xs uppercase tracking-wide text-muted-foreground">
                {s.code}
              </p>

              {s.note && (
                <p className="mt-2 text-xs text-muted-foreground">{s.note}</p>
              )}

              <div className="mt-4 text-lg font-bold text-foreground">
                ${s.fee}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  state fee
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </form>
  )
}
