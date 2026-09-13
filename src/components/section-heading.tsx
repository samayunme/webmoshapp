import type { LucideIcon } from "lucide-react"

type Tone = "violet" | "sky" | "amber" | "emerald" | "rose" | "red"

const chip: Record<Tone, string> = {
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  red: "bg-red-500/10 text-red-600 dark:text-red-400",
}

/** Colourful icon-chip section header, matching the company profile view. */
export function SectionHeading({
  icon: Icon,
  tone = "sky",
  children,
}: {
  icon: LucideIcon
  tone?: Tone
  children: React.ReactNode
}) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`flex size-8 items-center justify-center rounded-lg ${chip[tone]}`}
      >
        <Icon className="size-4" />
      </span>
      {children}
    </span>
  )
}
