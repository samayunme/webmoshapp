"use client"

import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import {
  ShieldIcon,
  Building2Icon,
  ShoppingCartIcon,
  WalletIcon,
  ConciergeBellIcon,
  LifeBuoyIcon,
  UsersIcon,
  UserCogIcon,
  CreditCardIcon,
  ArrowLeftRightIcon,
  MailIcon,
  SparklesIcon,
  SettingsIcon,
  CalendarClockIcon,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { AdminSidebar, ADMIN_PAGES } from "@/components/admin-sidebar"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { MobileTabBar, type MobileTab } from "@/components/mobile-tab-bar"
import { NotificationBell } from "@/components/notification-bell"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import Link from "next/link"
import { BrandLoader } from "@/components/brand-loader"

const breadcrumbTitles: Record<string, string> = {
  "/admin/my-tasks": "My tasks",
  "/admin": "Admin Dashboard",
  "/admin/packages": "Packages",
  "/admin/users": "Clients",
  "/admin/formations": "Formations",
  "/admin/documents": "Documents",
  "/admin/tickets": "Tickets",
  "/admin/emails": "Emails",
  "/admin/mcp": "AI MCP",
  "/admin/deadlines": "Deadlines",
  "/admin/wallet": "Wallet",
  "/admin/payments": "Payments",
  "/admin/finance": "Finance",
  "/admin/discussions": "Discussions",
  "/admin/settings": "Settings",
  "/admin/orders": "Orders",
  "/admin/invoices": "Invoices",
  "/admin/services": "Services",
  "/admin/coupons": "Coupons",
  "/admin/payouts": "Payouts",
  "/admin/exchange": "Exchange",
  "/admin/freelancers": "Freelancers",
  "/admin/states": "US States",
  "/admin/formations/trash": "Formations trash",
  "/admin/wordpress-demo": "WordPress",
  "/admin/tasks": "Tasks",
}

/** Exact match first, then the closest parent section (detail pages). */
function breadcrumbTitle(pathname: string): string {
  if (breadcrumbTitles[pathname]) return breadcrumbTitles[pathname]
  const parent = Object.keys(breadcrumbTitles)
    .filter((k) => k !== "/admin" && pathname.startsWith(`${k}/`))
    .sort((x, y) => y.length - x.length)[0]
  return parent ? breadcrumbTitles[parent] : "Admin"
}

const ADMIN_TABS: MobileTab[] = [
  { title: "Home", href: "/admin", icon: ShieldIcon, exact: true },
  { title: "Formations", href: "/admin/formations", icon: Building2Icon },
  { title: "Orders", href: "/admin/orders", icon: ShoppingCartIcon },
  { title: "Finance", href: "/admin/finance", icon: WalletIcon },
]
const ADMIN_MORE: MobileTab[] = [
  { title: "Services", href: "/admin/services", icon: ConciergeBellIcon },
  { title: "Tickets", href: "/admin/tickets", icon: LifeBuoyIcon },
  { title: "Clients", href: "/admin/users", icon: UsersIcon },
  { title: "Deadlines", href: "/admin/deadlines", icon: CalendarClockIcon },
  { title: "Freelancers", href: "/admin/freelancers", icon: UserCogIcon },
  { title: "Payments", href: "/admin/payments", icon: CreditCardIcon },
  { title: "Exchange", href: "/admin/exchange", icon: ArrowLeftRightIcon },
  { title: "Emails", href: "/admin/emails", icon: MailIcon },
  { title: "AI MCP", href: "/admin/mcp", icon: SparklesIcon },
  { title: "Settings", href: "/admin/settings", icon: SettingsIcon },
]

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { data: session, isPending } = authClient.useSession()
  const [searchOpen, setSearchOpen] = useState(false)

  // ⌘K / Ctrl+K opens Quick search anywhere in the admin area.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setSearchOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    if (!isPending && !session) {
      router.push("/")
      return
    }
    if (!isPending && session?.user?.role === "freelancer") {
      router.push("/freelancer")
      return
    }
    if (!isPending && session?.user?.role !== "admin") {
      router.push("/dashboard")
    }
  }, [session, isPending, router])

  if (isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <BrandLoader />
      </div>
    )
  }

  if (session?.user?.role !== "admin") return null

  const handleSignOut = async () => {
    await authClient.signOut()
    router.push("/")
  }

  return (
    <SidebarProvider className="board">
      <AdminSidebar
        user={{
          name: session.user?.name || "Admin",
          email: session.user?.email || "",
        }}
        onSignOut={handleSignOut}
        onSearch={() => setSearchOpen(true)}
      />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="flex flex-1 items-center gap-2 px-3 md:px-4">
            <SidebarTrigger className="text-muted-foreground" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList className="text-sm">
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <Link href="/admin">Webmosh</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                <BreadcrumbItem>
                  <BreadcrumbPage className="font-medium">
                    {breadcrumbTitle(pathname)}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div className="flex items-center gap-1 px-3 md:px-4">
            <NotificationBell />
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 pt-2 pb-24 md:px-6 md:pt-3 lg:pb-8">
          {children}
        </main>
        <MobileTabBar items={ADMIN_TABS} more={ADMIN_MORE} />
      </SidebarInset>
      <CommandDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        title="Quick search"
        description="Jump to any admin page"
      >
        <Command>
          <CommandInput placeholder="Search pages…" />
          <CommandList>
            <CommandEmpty>No page found.</CommandEmpty>
            {[...new Set(ADMIN_PAGES.map((p) => p.group))].map((group) => (
              <CommandGroup key={group} heading={group}>
                {ADMIN_PAGES.filter((p) => p.group === group).map((p) => (
                  <CommandItem
                    key={p.href}
                    value={`${p.title} ${p.group}`}
                    onSelect={() => {
                      setSearchOpen(false)
                      router.push(p.href)
                    }}
                  >
                    <p.icon className="size-4 text-muted-foreground" />
                    {p.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
      <Toaster />
    </SidebarProvider>
  )
}
