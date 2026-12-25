"use client"

/**
 * Small building blocks for the "board" dashboard look (see
 * src/app/board-theme.css): KPI cards with a change pill, a segmented
 * toggle, status chips, initials avatars and a rounded bar chart.
 */

import Link from "next/link"
import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react"
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts"
import { cn } from "@/lib/utils"

/* ---------- Change pill ---------- */

/** Percent change from `prev` to `now`; null when there's no baseline. */
export function percentChange(now: number, prev: number): number | null {
  if (prev === 0) return now === 0 ? 0 : null
  return ((now - prev) / prev) * 100
}

export function DeltaPill({
  value,
  className,
}: {
  value: number | null
  className?: string
}) {
  if (value === null)
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400",
          className,
        )}
      >
        New
      </span>
    )
  const up = value > 0
  const flat = Math.abs(value) < 0.05
  const Icon = up ? ArrowUpRightIcon : ArrowDownRightIcon
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
        flat
          ? "bg-muted text-muted-foreground"
          : up
            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
            : "bg-rose-500/12 text-rose-700 dark:text-rose-400",
        className,
      )}
    >
      {!flat && <Icon className="size-3" />}
      {flat ? "0.0%" : `${up ? "+" : ""}${value.toFixed(1)}%`}
    </span>
  )
}

/* ---------- KPI card ---------- */

export function KpiCard({
  label,
  value,
  delta,
  hint,
  icon: Icon,
  href,
}: {
  label: string
  value: string | number
  delta?: number | null
  hint?: string
  icon?: React.ComponentType<{ className?: string }>
  href?: string
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
        {Icon && (
          <span className="flex size-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
            <Icon className="size-3.5" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end gap-2">
        <span className="text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">
          {value}
        </span>
        {delta !== undefined && <DeltaPill value={delta} className="mb-0.5" />}
      </div>
      {hint && (
        <p className="mt-2 truncate text-xs text-muted-foreground">{hint}</p>
      )}
    </>
  )
  const cls =
    "block rounded-2xl border border-border bg-card p-4 shadow-[var(--board-shadow-card)] transition-colors"
  return href ? (
    <Link href={href} className={cn(cls, "hover:border-foreground/15")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/* ---------- Stat strip (several small figures in one card) ---------- */

export function StatStrip({
  items,
}: {
  items: {
    label: string
    value: string | number
    href?: string
    tone?: "danger"
  }[]
}) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--board-shadow-card)] lg:grid-cols-4">
      {items.map((it, i) => {
        const inner = (
          <>
            <span
              className={cn(
                "block text-xl font-semibold tracking-tight tabular-nums",
                it.tone === "danger" && Number(it.value) > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-foreground",
              )}
            >
              {it.value}
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {it.label}
            </span>
          </>
        )
        const cls = cn(
          "block px-4 py-3.5",
          i % 2 === 1 && "border-l border-border",
          i >= 2 && "border-t border-border lg:border-t-0",
          i === 2 && "lg:border-l",
        )
        return it.href ? (
          <Link
            key={it.label}
            href={it.href}
            className={cn(cls, "transition-colors hover:bg-muted/50")}
          >
            {inner}
          </Link>
        ) : (
          <div key={it.label} className={cls}>
            {inner}
          </div>
        )
      })}
    </div>
  )
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[10px] bg-muted p-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-all",
              active
                ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className="tabular-nums opacity-60">{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Status chip ---------- */

const CHIP: Record<string, string> = {
  green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  blue: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  amber: "bg-amber-500/14 text-amber-700 dark:text-amber-400",
  red: "bg-rose-500/12 text-rose-700 dark:text-rose-400",
  violet: "bg-violet-500/12 text-violet-700 dark:text-violet-400",
  gray: "bg-muted text-muted-foreground",
}

const STATUS_TONE: Record<string, keyof typeof CHIP> = {
  completed: "green",
  paid: "green",
  approved: "green",
  active: "green",
  processing: "blue",
  submitted: "blue",
  pending: "amber",
  awaiting_quote: "violet",
  action_needed: "red",
  rejected: "red",
  unpaid: "amber",
  partially_paid: "amber",
  open: "blue",
  closed: "gray",
}

export function StatusChip({
  status,
  label,
  className,
}: {
  status: string
  label?: string
  className?: string
}) {
  const tone = CHIP[STATUS_TONE[status] ?? "gray"]
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tone,
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-80" />
      {label ??
        status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}
    </span>
  )
}

/* ---------- Initials avatar ---------- */

const AVATAR_TONES = [
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-pink-500/15 text-pink-700 dark:text-pink-300",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300",
]

export function InitialsAvatar({
  name,
  image,
  className,
}: {
  name: string
  image?: string | null
  className?: string
}) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  const tone =
    AVATAR_TONES[
      [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length
    ]
  if (image)
    return (
      // biome-ignore lint/performance/noImgElement: tiny remote avatar
      <img
        src={image}
        alt=""
        referrerPolicy="no-referrer"
        className={cn("size-8 shrink-0 rounded-full object-cover", className)}
      />
    )
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        tone,
        className,
      )}
    >
      {initials}
    </span>
  )
}

/** "Joined today", "2 days ago", "3 weeks ago", … */
export function relativeDay(d: Date | string) {
  const days = Math.floor(
    (Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24),
  )
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  if (days < 7) return `${days} days ago`
  if (days < 30) {
    const w = Math.floor(days / 7)
    return w === 1 ? "A week ago" : `${w} weeks ago`
  }
  const m = Math.floor(days / 30)
  return m <= 1 ? "A month ago" : `${m} months ago`
}

/* ---------- Rounded bar chart ---------- */

export function RoundedBars({
  data,
  xKey,
  yKey,
  label,
  money = false,
  height = 200,
}: {
  data: Record<string, string | number>[]
  xKey: string
  yKey: string
  label: string
  money?: boolean
  height?: number
}) {
  const lastIndex = data.length - 1
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
          barCategoryGap="22%"
        >
          <XAxis
            dataKey={xKey}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <Tooltip
            cursor={false}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              fontSize: 12,
              color: "var(--popover-foreground)",
            }}
            formatter={(v) => [
              money ? `$${Number(v).toLocaleString()}` : String(v),
              label,
            ]}
          />
          {/* Grey full-height track behind each bar; latest period solid. */}
          <Bar
            dataKey={yKey}
            radius={8}
            background={{ fill: "var(--muted)", radius: 8 }}
            shape={(props: unknown) => {
              const p = props as {
                x: number
                y: number
                width: number
                height: number
                index: number
              }
              return (
                <rect
                  x={p.x}
                  y={p.y}
                  width={p.width}
                  height={Math.max(p.height, 0)}
                  rx={8}
                  fill="var(--chart-1)"
                  opacity={p.index === lastIndex ? 1 : 0.5}
                />
              )
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
