"use client"

/**
 * Dashboard widgets in the "board" style: soft grey panels holding white
 * inner cards, a period toggle, lime bar/area charts over grey tracks, an
 * activity heatmap and compact KPI tiles. Colours come from
 * src/app/board-theme.css (--board-panel, --board-inner, --board-track …).
 */

import { cn } from "@/lib/utils"

/* ---------- Panel ---------- */

export function Panel({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-2xl bg-[var(--board-panel)] p-4 sm:p-5",
        className,
      )}
    >
      {children}
    </section>
  )
}

/** White card that sits inside a Panel. */
export function Inner({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "rounded-xl bg-[var(--board-inner)] p-3 shadow-[0_1px_2px_rgb(0_0_0/0.05)]",
        className,
      )}
    >
      {children}
    </div>
  )
}

/* ---------- Change pill (solid tint, like the reference) ---------- */

export function Change({ now, prev }: { now: number; prev: number }) {
  if (prev === 0 && now === 0) return <Pill tone="flat">0.00%</Pill>
  if (prev === 0) return <Pill tone="up">New</Pill>
  const pct = ((now - prev) / prev) * 100
  if (Math.abs(pct) < 0.005) return <Pill tone="flat">0.00%</Pill>
  return (
    <Pill tone={pct > 0 ? "up" : "down"}>
      {pct > 0 ? "+" : ""}
      {pct.toFixed(1)}%
    </Pill>
  )
}

function Pill({
  tone,
  children,
}: {
  tone: "up" | "down" | "flat"
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        tone === "up" &&
          "bg-lime-200 text-lime-800 dark:bg-lime-400/20 dark:text-lime-300",
        tone === "down" &&
          "bg-red-200 text-red-800 dark:bg-red-400/20 dark:text-red-300",
        tone === "flat" &&
          "bg-neutral-200 text-neutral-600 dark:bg-white/10 dark:text-neutral-300",
      )}
    >
      {children}
    </span>
  )
}

/* ---------- Period toggle ---------- */

export type Period = "weekly" | "monthly" | "yearly"

export function PeriodToggle({
  value,
  onChange,
}: {
  value: Period
  onChange: (p: Period) => void
}) {
  return (
    <div role="tablist" className="flex items-center gap-0.5">
      {(["weekly", "monthly", "yearly"] as const).map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={value === p}
          onClick={() => onChange(p)}
          className={cn(
            "h-7 rounded-lg px-2.5 text-sm capitalize transition-colors",
            value === p
              ? "bg-[var(--board-inner)] font-medium text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {p}
        </button>
      ))}
    </div>
  )
}

/* ---------- Widget heading: label, big value, change, right slot ---------- */

export function WidgetHead({
  label,
  value,
  change,
  right,
}: {
  label: string
  value: React.ReactNode
  change?: React.ReactNode
  right?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <div className="mt-0.5 flex items-center gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {value}
          </span>
          {change}
        </div>
      </div>
      {right}
    </div>
  )
}

/* ---------- Charts ---------- */

const LIME = "#84cc16"

function money(v: number) {
  if (v >= 1000) return `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K`
  return `$${v}`
}

export function TrackBars({
  data,
  dataKey,
  isMoney = false,
  height = 200,
}: {
  data: { label: string }[]
  dataKey: string
  isMoney?: boolean
  height?: number
}) {
  const values = data.map(
    (d) => Number((d as Record<string, unknown>)[dataKey]) || 0,
  )
  const top = niceMax(Math.max(0, ...values))
  const ticks = [top, (top * 2) / 3, top / 3, 0]
  const fmt = (v: number) =>
    isMoney ? money(Math.round(v)) : String(Math.round(v))
  return (
    <div className="flex w-full gap-2" style={{ height }}>
      {/* Y axis */}
      <div className="flex flex-col justify-between pb-6 text-right text-xs text-muted-foreground tabular-nums">
        {ticks.map((t) => (
          <span key={t} className="leading-none">
            {fmt(t)}
          </span>
        ))}
      </div>
      {/* Columns: grey track with a lime fill, label underneath */}
      <div className="flex min-w-0 flex-1 gap-1.5 sm:gap-2.5">
        {data.map((d, i) => {
          const v = values[i]
          const pct = top ? (v / top) * 100 : 0
          return (
            <div
              key={d.label}
              className="flex min-w-0 flex-1 flex-col items-center gap-2"
              title={`${d.label}: ${isMoney ? `$${v.toLocaleString()}` : v}`}
            >
              <div className="relative w-full flex-1 overflow-hidden rounded-[10px] bg-[var(--board-track)]">
                <div
                  className="absolute inset-x-0 bottom-0 rounded-[10px] bg-lime-500 transition-[height] duration-500"
                  style={{ height: `${v > 0 ? Math.max(pct, 4) : 0}%` }}
                />
              </div>
              <span
                className={cn(
                  "h-4 truncate text-xs text-muted-foreground",
                  data.length > 8 && i % 2 === 1 && "invisible sm:visible",
                )}
              >
                {d.label}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Round an axis maximum up to a tidy number (3 even steps). */
function niceMax(v: number) {
  if (v <= 0) return 3
  const step = v / 3
  const mag = 10 ** Math.floor(Math.log10(step))
  const nice = [1, 2, 2.5, 5, 10].find((m) => m * mag >= step) ?? 10
  return nice * mag * 3
}

export function LimeArea({
  data,
  dataKey,
  name,
  height = 200,
}: {
  data: { label: string }[]
  dataKey: string
  name: string
  height?: number
}) {
  const values = data.map(
    (d) => Number((d as Record<string, unknown>)[dataKey]) || 0,
  )
  const top = niceMax(Math.max(0, ...values))
  const ticks = [top, (top * 2) / 3, top / 3, 0]
  const n = Math.max(values.length - 1, 1)
  // Smooth-ish line in a 0..100 box; the SVG stretches to the plot area.
  const pts = values.map((v, i) => [(i / n) * 100, 100 - (v / top) * 100])
  const line = pts
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`
      const [px, py] = pts[i - 1]
      const cx = (px + x) / 2
      return `C${cx},${py} ${cx},${y} ${x},${y}`
    })
    .join(" ")
  const area = `${line} L100,100 L0,100 Z`
  return (
    <div className="flex w-full gap-2" style={{ height }}>
      <div className="flex flex-col justify-between pb-6 text-right text-xs text-muted-foreground tabular-nums">
        {ticks.map((t) => (
          <span key={t} className="leading-none">
            {Math.round(t)}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="relative flex-1">
          {/* grid lines */}
          {ticks.map((t, i) => (
            <span
              key={t}
              className="absolute inset-x-0 border-t border-[var(--board-track)]"
              style={{ top: `${(i / 3) * 100}%` }}
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={`${name} trend`}
          >
            <defs>
              <linearGradient id="limeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={LIME} stopOpacity={0.25} />
                <stop offset="100%" stopColor={LIME} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <path d={area} fill="url(#limeFill)" />
            <path
              d={line}
              fill="none"
              stroke={LIME}
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
          </svg>
          {/* hover targets with exact values */}
          <div className="absolute inset-0 flex">
            {data.map((d, i) => (
              <span
                key={d.label}
                className="flex-1"
                title={`${d.label}: ${values[i]} ${name.toLowerCase()}`}
              />
            ))}
          </div>
        </div>
        <div className="flex h-4 justify-between text-xs text-muted-foreground">
          {data.map((d, i) => (
            <span
              key={d.label}
              className={
                data.length > 8 && i % 2 === 1 ? "hidden sm:inline" : ""
              }
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- Activity heatmap (weeks as columns, Mon–Sun rows) ---------- */

const HEAT = [
  "bg-[var(--board-track)]",
  "bg-violet-200 dark:bg-violet-900",
  "bg-violet-300 dark:bg-violet-700",
  "bg-violet-500",
  "bg-violet-700 dark:bg-violet-400",
]

export function Heatmap({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  const level = (c: number) =>
    c === 0 ? 0 : Math.min(4, Math.ceil((c / max) * 4))
  const labelled: boolean[] = []
  const weeks: { date: string; count: number }[][] = []
  days.forEach((d, i) => {
    if (i % 7 === 0) weeks.push([])
    weeks[weeks.length - 1].push(d)
  })
  return (
    <div className="w-full overflow-x-auto">
      <div
        className="grid gap-[3px]"
        style={{
          gridTemplateColumns: `repeat(${weeks.length}, minmax(10px, 1fr))`,
        }}
      >
        {weeks.map((w) => (
          <div key={w[0].date} className="grid grid-rows-7 gap-[3px]">
            {w.map((d) => (
              <span
                key={d.date}
                title={`${new Date(d.date).toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                })}: ${d.count} event${d.count === 1 ? "" : "s"}`}
                className={cn(
                  "aspect-square rounded-[3px]",
                  HEAT[level(d.count)],
                )}
              />
            ))}
          </div>
        ))}
        {weeks.map((w, i) => {
          const d = new Date(w[0].date)
          const prev = i > 0 ? new Date(weeks[i - 1][0].date) : null
          const show =
            (!prev || prev.getMonth() !== d.getMonth()) &&
            !labelled.slice(Math.max(0, i - 3), i).some(Boolean)
          labelled[i] = show
          return (
            <span
              key={`m-${w[0].date}`}
              className="mt-1 text-[11px] whitespace-nowrap text-muted-foreground"
            >
              {show ? d.toLocaleDateString("en-US", { month: "short" }) : ""}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- KPI tile ---------- */

export function KpiTile({
  icon: Icon,
  label,
  value,
  change,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: React.ReactNode
  change?: React.ReactNode
}) {
  return (
    <Panel className="p-4">
      <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--board-inner)] shadow-[0_1px_2px_rgb(0_0_0/0.06)]">
        <Icon className="size-[18px] text-foreground" />
      </span>
      <p className="mt-3 text-sm text-muted-foreground">{label}</p>
      <div className="mt-0.5 flex items-center gap-2">
        <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
          {value}
        </span>
        {change}
      </div>
    </Panel>
  )
}

/* ---------- Solid status chip ---------- */

const SOLID: Record<string, string> = {
  completed: "bg-lime-200 text-lime-900 dark:bg-lime-400/20 dark:text-lime-300",
  processing: "bg-sky-200 text-sky-900 dark:bg-sky-400/20 dark:text-sky-300",
  pending:
    "bg-yellow-200 text-yellow-900 dark:bg-yellow-400/20 dark:text-yellow-200",
  awaiting_quote:
    "bg-violet-200 text-violet-900 dark:bg-violet-400/20 dark:text-violet-300",
  action_needed: "bg-red-200 text-red-900 dark:bg-red-400/20 dark:text-red-300",
  // invoice statuses
  paid: "bg-lime-200 text-lime-900 dark:bg-lime-400/20 dark:text-lime-300",
  unpaid:
    "bg-yellow-200 text-yellow-900 dark:bg-yellow-400/20 dark:text-yellow-200",
  partially_paid:
    "bg-orange-200 text-orange-900 dark:bg-orange-400/20 dark:text-orange-300",
  rejected: "bg-red-200 text-red-900 dark:bg-red-400/20 dark:text-red-300",
}

export function SolidChip({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        SOLID[status] ?? "bg-neutral-200 text-neutral-700",
      )}
    >
      {status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}
    </span>
  )
}
