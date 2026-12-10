"use client"

import { useEffect } from "react"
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
import { AdminSidebar } from "@/components/admin-sidebar"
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
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"

const breadcrumbTitles: Record<string, string> = {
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
        <div className="size-5 animate-pulse rounded-full bg-sky-500/50" />
      </div>
    )
  }

  if (session?.user?.role !== "admin") return null

  const handleSignOut = async () => {
    await authClient.signOut()
    router.push("/")
  }

  return (
    <SidebarProvider>
      <AdminSidebar
        user={{
          name: session.user?.name || "Admin",
          email: session.user?.email || "",
        }}
        onSignOut={handleSignOut}
      />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background">
          <div className="flex flex-1 items-center gap-2 px-3">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbPage>
                    {breadcrumbTitles[pathname] ?? "Admin"}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div className="flex items-center gap-1 px-3">
            <NotificationBell />
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 pt-4 pb-24 md:px-6 md:pt-6 lg:pb-6">
          {children}
        </main>
        <MobileTabBar items={ADMIN_TABS} more={ADMIN_MORE} />
      </SidebarInset>
      <Toaster />
    </SidebarProvider>
  )
}
