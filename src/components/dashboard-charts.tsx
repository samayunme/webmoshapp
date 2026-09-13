"use client"

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--popover-foreground)",
  fontSize: 12,
  boxShadow: "var(--shadow-md)",
} as const

const axisTick = { fill: "var(--muted-foreground)", fontSize: 12 } as const

/** Vibrant per-status colours that read well in both light and dark. */
const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  processing: "#0ea5e9",
  completed: "#10b981",
  awaiting_quote: "#8b5cf6",
  approved: "#10b981",
  rejected: "#ef4444",
}

function prettyStatus(s: string) {
  return s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
}

export function RevenueAreaChart({
  data,
  label = "Revenue",
  color = "#8b5cf6",
}: {
  data: { month: string; revenue: number }[]
  label?: string
  color?: string
}) {
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        >
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.5} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="month"
            tick={axisTick}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={axisTick}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v: number) =>
              v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`
            }
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ stroke: "var(--border)" }}
            formatter={(v) => [`$${Number(v).toLocaleString()}`, label]}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke={color}
            strokeWidth={2.5}
            fill="url(#revenueFill)"
            dot={{ r: 3, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function OrdersBarChart({
  data,
}: {
  data: { status: string; count: number }[]
}) {
  const rows = data.map((d) => ({ ...d, label: prettyStatus(d.status) }))
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            tick={axisTick}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={axisTick}
            axisLine={false}
            tickLine={false}
            width={32}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ fill: "var(--muted)", opacity: 0.4 }}
            formatter={(v) => [Number(v), "Count"]}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {rows.map((r) => (
              <Cell
                key={r.status}
                fill={STATUS_COLORS[r.status] ?? "#6366f1"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
