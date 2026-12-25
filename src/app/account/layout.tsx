"use client"

import { useEffect } from "react"
import { useRouter, usePathname } from "next/navigation"
import {
  LayoutDashboardIcon,
  FileTextIcon,
  ShoppingCartIcon,
  WalletIcon,
  ConciergeBellIcon,
  ReceiptIcon,
  MailIcon,
  LifeBuoyIcon,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import { UserSidebar } from "@/components/user-sidebar"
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

const ACCOUNT_TABS: MobileTab[] = [
  { title: "Home", href: "/dashboard", icon: LayoutDashboardIcon, exact: true },
  { title: "Documents", href: "/account/documents", icon: FileTextIcon },
  { title: "Orders", href: "/account/orders", icon: ShoppingCartIcon },
  { title: "Wallet", href: "/account/wallet", icon: WalletIcon },
]
const ACCOUNT_MORE: MobileTab[] = [
  { title: "Services", href: "/account/services", icon: ConciergeBellIcon },
  { title: "Invoices", href: "/account/invoices", icon: ReceiptIcon },
  { title: "Mail", href: "/account/mail", icon: MailIcon },
  { title: "Support", href: "/account/tickets", icon: LifeBuoyIcon },
]

function getBreadcrumb(pathname: string) {
  if (pathname === "/account") return "My Account"
  if (pathname === "/account/documents") return "Documents"
  if (pathname === "/account/services") return "Services"
  if (pathname === "/account/orders") return "Orders"
  if (pathname.startsWith("/account/orders/")) return "Order"
  if (pathname === "/account/invoices") return "Invoices"
  if (pathname.startsWith("/account/invoices/")) return "Invoice"
  if (pathname === "/account/wallet") return "Wallet"
  if (pathname === "/account/exchange") return "Exchange"
  if (pathname === "/account/mail") return "Mail"
  if (pathname === "/account/tickets") return "Support"
  if (pathname.startsWith("/account/tickets/")) return "Ticket"
  return "My Account"
}

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { data: session, isPending: authPending } = authClient.useSession()
  const isAdmin = session?.user?.role === "admin"
  const { data: companies, isLoading: companiesLoading } =
    trpc.companies.myCompanies.useQuery(undefined, {
      enabled: !!session && !isAdmin,
    })

  useEffect(() => {
    if (!authPending && !session) {
      router.push("/")
      return
    }
    if (!authPending && session?.user?.role === "freelancer") {
      router.replace("/freelancer")
      return
    }
    if (
      !authPending &&
      session &&
      !isAdmin &&
      !companiesLoading &&
      companies &&
      companies.length === 0
    ) {
      router.replace("/onboard")
    }
  }, [session, authPending, isAdmin, companies, companiesLoading, router])

  if (authPending || (session && !isAdmin && companiesLoading)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <BrandLoader />
      </div>
    )
  }

  if (!session) return null
  if (session.user?.role === "freelancer") return null
  if (!isAdmin && companies && companies.length === 0) return null

  const handleSignOut = async () => {
    await authClient.signOut()
    router.push("/")
  }

  return (
    <SidebarProvider className="board">
      <UserSidebar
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
        <MobileTabBar items={ACCOUNT_TABS} more={ACCOUNT_MORE} />
      </SidebarInset>
    </SidebarProvider>
  )
}
