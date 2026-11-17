"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { LucideIcon } from "lucide-react"
import { MoreHorizontalIcon } from "lucide-react"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

export type MobileTab = {
  title: string
  href: string
  icon: LucideIcon
  badge?: number
  // When true, only the exact path is active (for section roots like /admin).
  exact?: boolean
}

function matches(pathname: string, t: MobileTab) {
  return t.exact
    ? pathname === t.href
    : pathname === t.href || pathname.startsWith(`${t.href}/`)
}

function Badge({ count }: { count?: number }) {
  if (!count) return null
  return (
    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[9px] font-bold text-white">
      {count > 99 ? "99+" : count}
    </span>
  )
}

// Fixed bottom navigation shown on phones/tablets; the sidebar takes over at lg.
export function MobileTabBar({
  items,
  more = [],
}: {
  items: MobileTab[]
  more?: MobileTab[]
}) {
  const pathname = usePathname()
  const moreActive = more.some((t) => matches(pathname, t))

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {items.map((t) => {
        const active = matches(pathname, t)
        const Icon = t.icon
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
              active
                ? "text-sky-600 dark:text-sky-400"
                : "text-muted-foreground"
            }`}
          >
            <span className="relative">
              <Icon className="size-5" />
              <Badge count={t.badge} />
            </span>
            <span className="max-w-full truncate px-1">{t.title}</span>
          </Link>
        )
      })}
      {more.length > 0 && (
        <Sheet>
          <SheetTrigger asChild>
            <button
              type="button"
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                moreActive
                  ? "text-sky-600 dark:text-sky-400"
                  : "text-muted-foreground"
              }`}
            >
              <MoreHorizontalIcon className="size-5" />
              <span>More</span>
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <SheetHeader>
              <SheetTitle>Menu</SheetTitle>
            </SheetHeader>
            <div className="grid grid-cols-4 gap-2 px-4 pb-6">
              {more.map((t) => {
                const active = matches(pathname, t)
                const Icon = t.icon
                return (
                  <SheetClose asChild key={t.href}>
                    <Link
                      href={t.href}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs font-medium transition-colors ${
                        active
                          ? "border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <span className="relative">
                        <Icon className="size-5" />
                        <Badge count={t.badge} />
                      </span>
                      <span className="w-full truncate">{t.title}</span>
                    </Link>
                  </SheetClose>
                )
              })}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </nav>
  )
}
