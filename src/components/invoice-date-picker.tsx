"use client"

import { useState } from "react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const pad = (n: number) => String(n).padStart(2, "0")

function parseISO(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "")
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}

function formatDisplay(s: string): string {
  const p = parseISO(s)
  if (!p) return ""
  return `${MONTHS_SHORT[p.m - 1]} ${p.d}, ${p.y}`
}

export function InvoiceDatePicker({
  value,
  onChange,
  placeholder = "Select date",
  className = "",
}: {
  value: string
  onChange: (iso: string) => void
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const today = new Date()
  const sel = parseISO(value)
  const [viewY, setViewY] = useState(sel?.y ?? today.getFullYear())
  const [viewM, setViewM] = useState(sel?.m ?? today.getMonth() + 1) // 1-12

  const syncToValue = () => {
    const s = parseISO(value)
    setViewY(s?.y ?? today.getFullYear())
    setViewM(s?.m ?? today.getMonth() + 1)
  }

  const daysInMonth = new Date(viewY, viewM, 0).getDate()
  const firstWeekday = new Date(viewY, viewM - 1, 1).getDay()
  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const prevMonth = () => {
    if (viewM === 1) {
      setViewM(12)
      setViewY((y) => y - 1)
    } else setViewM((m) => m - 1)
  }
  const nextMonth = () => {
    if (viewM === 12) {
      setViewM(1)
      setViewY((y) => y + 1)
    } else setViewM((m) => m + 1)
  }

  const years = Array.from(
    { length: 21 },
    (_, i) => today.getFullYear() - 10 + i,
  )

  const isSelected = (d: number) =>
    sel && sel.y === viewY && sel.m === viewM && sel.d === d
  const isToday = (d: number) =>
    today.getFullYear() === viewY &&
    today.getMonth() + 1 === viewM &&
    today.getDate() === d

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) syncToValue()
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-transparent px-3 text-sm text-slate-900 outline-none transition hover:border-slate-300 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5 ${className}`}
        >
          {value ? (
            formatDisplay(value)
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl">
        {/* Header */}
        <div className="mb-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={prevMonth}
            className="flex size-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          <select
            value={viewM}
            onChange={(e) => setViewM(Number(e.target.value))}
            className="h-7 flex-1 rounded-md bg-transparent px-1 text-sm font-semibold outline-none hover:bg-slate-50"
          >
            {MONTHS_SHORT.map((label, i) => (
              <option key={label} value={i + 1}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={viewY}
            onChange={(e) => setViewY(Number(e.target.value))}
            className="h-7 rounded-md bg-transparent px-1 text-sm font-semibold outline-none hover:bg-slate-50"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={nextMonth}
            className="flex size-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <ChevronRightIcon className="size-4" />
          </button>
        </div>

        {/* Weekday row */}
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="flex h-7 items-center justify-center text-xs font-semibold text-slate-500"
            >
              {w}
            </div>
          ))}
        </div>

        {/* Days grid */}
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d, i) =>
            d === null ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed-order blank cells
              <div key={`b${i}`} />
            ) : (
              <button
                key={d}
                type="button"
                onClick={() => {
                  onChange(`${viewY}-${pad(viewM)}-${pad(d)}`)
                  setOpen(false)
                }}
                className={`flex h-8 w-9 items-center justify-center rounded-md border text-sm transition-colors ${
                  isSelected(d)
                    ? "border-amber-300 bg-amber-200 font-semibold text-slate-900"
                    : isToday(d)
                      ? "border-sky-300 bg-white text-slate-900 hover:bg-slate-50"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {d}
              </button>
            ),
          )}
        </div>

        {value && (
          <button
            type="button"
            onClick={() => {
              onChange("")
              setOpen(false)
            }}
            className="mt-2 w-full rounded-md py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50"
          >
            Clear
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}
