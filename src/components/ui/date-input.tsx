"use client"

import * as React from "react"
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

/**
 * Drop-in replacement for `<Input type="date">` with a styled calendar.
 * Value is the same `yyyy-mm-dd` string, and `onChange` receives an
 * input-like event (`e.target.value`), so existing handlers and
 * react-hook-form `{...field}` keep working.
 */

type ChangeLike = { target: { value: string; name?: string } }

type Props = {
  value?: string | null
  onChange?: (e: ChangeLike) => void
  onBlur?: () => void
  name?: string
  id?: string
  placeholder?: string
  className?: string
  disabled?: boolean
  /** Earliest / latest selectable date, `yyyy-mm-dd`. */
  min?: string
  max?: string
  /** Hide the clear (×) button. */
  required?: boolean
  ref?: React.Ref<HTMLButtonElement>
  "aria-label"?: string
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("en-US", { month: "short" }),
)

const pad = (n: number) => String(n).padStart(2, "0")
const toIso = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
function fromIso(s?: string | null) {
  if (!s) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (!m) return null
  return new Date(+m[1], +m[2] - 1, +m[3])
}
const sameDay = (a: Date | null, b: Date | null) =>
  !!a && !!b && toIso(a) === toIso(b)

export function DateInput({
  value,
  onChange,
  onBlur,
  name,
  id,
  placeholder = "Pick a date",
  className,
  disabled,
  min,
  max,
  required,
  ref,
  "aria-label": ariaLabel,
}: Props) {
  const selected = fromIso(value)
  const minD = fromIso(min)
  const maxD = fromIso(max)
  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState<"days" | "months" | "years">("days")
  const [cursor, setCursor] = React.useState(() => selected ?? new Date())
  const gridRef = React.useRef<HTMLDivElement>(null)

  // Re-centre on the selected date each time the picker opens.
  React.useEffect(() => {
    if (open) {
      setCursor(selected ?? new Date())
      setView("days")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const emit = (v: string) => onChange?.({ target: { value: v, name } })
  const pick = (d: Date) => {
    emit(toIso(d))
    setOpen(false)
    onBlur?.()
  }
  const outOfRange = (d: Date) => (!!minD && d < minD) || (!!maxD && d > maxD)

  const y = cursor.getFullYear()
  const m = cursor.getMonth()
  const first = new Date(y, m, 1)
  const offset = (first.getDay() + 6) % 7 // Monday first
  const days = Array.from(
    { length: 42 },
    (_, i) => new Date(y, m, 1 - offset + i),
  )
  const today = new Date()
  const yearStart = y - (y % 12)

  const shift = (n: number) => {
    if (view === "days") setCursor(new Date(y, m + n, 1))
    else if (view === "months") setCursor(new Date(y + n, m, 1))
    else setCursor(new Date(y + n * 12, m, 1))
  }

  // Arrow-key navigation inside the day grid.
  const onGridKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }
    if (!(e.key in step)) return
    e.preventDefault()
    const focused = (document.activeElement as HTMLElement)?.dataset?.day
    const base = fromIso(focused) ?? selected ?? today
    const next = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + step[e.key],
    )
    if (next.getMonth() !== m || next.getFullYear() !== y) setCursor(next)
    requestAnimationFrame(() =>
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-day="${toIso(next)}"]`)
        ?.focus(),
    )
  }

  const label =
    selected?.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }) ?? ""

  return (
    <Popover open={open} onOpenChange={(o) => !disabled && setOpen(o)}>
      <div className={cn("relative w-full", className)}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            id={id}
            name={name}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            data-slot="input"
            className={cn(
              "flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-transparent px-2.5 text-left text-base shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
              selected && !required && "pr-8",
              open && "border-ring ring-3 ring-ring/30",
            )}
          >
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
            <span
              className={cn("truncate", !selected && "text-muted-foreground")}
            >
              {label || placeholder}
            </span>
          </button>
        </PopoverTrigger>
        {selected && !required && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => emit("")}
          >
            <XIcon className="size-3.5" />
          </button>
        )}
      </div>

      <PopoverContent
        align="start"
        className="w-[18.5rem] gap-0 rounded-2xl p-3"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          requestAnimationFrame(() =>
            gridRef.current
              ?.querySelector<HTMLElement>(
                '[data-selected="true"], [data-today="true"]',
              )
              ?.focus(),
          )
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-sm font-semibold hover:bg-muted"
            onClick={() =>
              setView(
                view === "days"
                  ? "months"
                  : view === "months"
                    ? "years"
                    : "days",
              )
            }
          >
            {view === "days" &&
              cursor.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
            {view === "months" && y}
            {view === "years" && `${yearStart} – ${yearStart + 11}`}
          </button>
          <div className="flex gap-1">
            <button
              type="button"
              aria-label="Previous"
              className="flex size-8 items-center justify-center rounded-lg border border-[var(--board-line,var(--border))] hover:bg-muted"
              onClick={() => shift(-1)}
            >
              <ChevronLeftIcon className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Next"
              className="flex size-8 items-center justify-center rounded-lg border border-[var(--board-line,var(--border))] hover:bg-muted"
              onClick={() => shift(1)}
            >
              <ChevronRightIcon className="size-4" />
            </button>
          </div>
        </div>

        {view === "days" && (
          <div ref={gridRef} onKeyDown={onGridKey}>
            <div className="grid grid-cols-7 pb-1">
              {WEEKDAYS.map((d) => (
                <span
                  key={d}
                  className="py-1 text-center text-xs font-medium text-muted-foreground"
                >
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((d) => {
                const inMonth = d.getMonth() === m
                const isSel = sameDay(d, selected)
                const isToday = sameDay(d, today)
                const off = outOfRange(d)
                return (
                  <button
                    key={toIso(d)}
                    type="button"
                    data-day={toIso(d)}
                    data-selected={isSel || undefined}
                    data-today={isToday || undefined}
                    tabIndex={isSel || (!selected && isToday) ? 0 : -1}
                    disabled={off}
                    onClick={() => pick(d)}
                    className={cn(
                      "mx-auto flex size-9 items-center justify-center rounded-lg text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                      inMonth ? "text-foreground" : "text-muted-foreground/50",
                      !isSel && "hover:bg-muted",
                      isToday &&
                        !isSel &&
                        "font-semibold text-primary ring-1 ring-primary/40 ring-inset",
                      isSel &&
                        "bg-primary font-semibold text-primary-foreground shadow-sm",
                      off && "pointer-events-none opacity-30",
                    )}
                  >
                    {d.getDate()}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {view === "months" && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {MONTHS.map((name, i) => {
              const isSel =
                selected?.getFullYear() === y && selected.getMonth() === i
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setCursor(new Date(y, i, 1))
                    setView("days")
                  }}
                  className={cn(
                    "h-11 rounded-lg text-sm hover:bg-muted",
                    isSel &&
                      "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                  )}
                >
                  {name}
                </button>
              )
            })}
          </div>
        )}

        {view === "years" && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {Array.from({ length: 12 }, (_, i) => yearStart + i).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setCursor(new Date(yr, m, 1))
                  setView("months")
                }}
                className={cn(
                  "h-11 rounded-lg text-sm tabular-nums hover:bg-muted",
                  selected?.getFullYear() === yr &&
                    "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                  yr === today.getFullYear() &&
                    selected?.getFullYear() !== yr &&
                    "font-semibold text-primary",
                )}
              >
                {yr}
              </button>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="mt-2 flex items-center justify-between border-t border-[var(--board-line,var(--border))] pt-2">
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
            disabled={!selected || required}
            onClick={() => {
              emit("")
              setOpen(false)
            }}
          >
            Clear
          </button>
          <button
            type="button"
            className="rounded-lg bg-[var(--board-accent-soft,var(--muted))] px-3 py-1 text-sm font-medium text-primary hover:opacity-80 disabled:opacity-40"
            disabled={outOfRange(
              new Date(today.getFullYear(), today.getMonth(), today.getDate()),
            )}
            onClick={() =>
              pick(
                new Date(
                  today.getFullYear(),
                  today.getMonth(),
                  today.getDate(),
                ),
              )
            }
          >
            Today
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
