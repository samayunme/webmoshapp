"use client"

import { useEffect } from "react"
import { useRouter, usePathname } from "next/navigation"
import {
  LayoutDashboardIcon,
  ClipboardListIcon,
  MessagesSquareIcon,
  WalletIcon,
  UserIcon,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { FreelancerSidebar } from "@/components/freelancer-sidebar"
import { MobileTabBar, type MobileTab } from "@/components/mobile-tab-bar"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BrandLoader } from "@/components/brand-loader"

function getBreadcrumb(pathname: string) {
  if (pathname === "/freelancer") return "Dashboard"
  if (pathname === "/freelancer/tasks") return "My Tasks"
  if (pathname.startsWith("/freelancer/tasks/")) return "Task"
  if (pathname === "/freelancer/discussions") return "Discussions"
  if (pathname === "/freelancer/payouts") return "Payouts"
  if (pathname === "/freelancer/profile") return "Profile"
  return "Freelancer"
}

const FREELANCER_TABS: MobileTab[] = [
  {
    title: "Home",
    href: "/freelancer",
    icon: LayoutDashboardIcon,
    exact: true,
  },
  { title: "Tasks", href: "/freelancer/tasks", icon: ClipboardListIcon },
  {
    title: "Discussions",
    href: "/freelancer/discussions",
    icon: MessagesSquareIcon,
  },
  { title: "Payouts", href: "/freelancer/payouts", icon: WalletIcon },
  { title: "Profile", href: "/freelancer/profile", icon: UserIcon },
]

export default function FreelancerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { data: session, isPending: authPending } = authClient.useSession()

  useEffect(() => {
    if (authPending) return
    if (!session) {
      router.push("/")
      return
    }
    const role = session.user?.role
    if (role === "admin") {
      router.replace("/admin")
      return
    }
    if (role !== "freelancer") {
      router.replace("/dashboard")
    }
  }, [session, authPending, router])

  if (authPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <BrandLoader />
      </div>
    )
  }

  if (!session || session.user?.role !== "freelancer") return null

  const handleSignOut = async () => {
    await authClient.signOut()
    router.push("/")
  }

  return (
    <SidebarProvider className="board">
      <FreelancerSidebar
        user={{
          name: session.user?.name || "",
          email: session.user?.email || "",
        }}
        onSignOut={handleSignOut}
      />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="flex flex-1 items-center gap-2 px-3">
            <SidebarTrigger className="text-muted-foreground" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbPage>{getBreadcrumb(pathname)}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 pt-2 pb-24 md:px-6 md:pt-3 lg:pb-8">
          {children}
        </main>
        <MobileTabBar items={FREELANCER_TABS} />
      </SidebarInset>
    </SidebarProvider>
  )
}
