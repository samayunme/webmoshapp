"use client"

import { useEffect } from "react"
import { useRouter, usePathname, useParams } from "next/navigation"
import Link from "next/link"
import {
  LayoutDashboardIcon,
  Building2Icon,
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
import { AppSidebar } from "@/components/app-sidebar"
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
  BreadcrumbLink,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { BrandLoader } from "@/components/brand-loader"

function sectionLabel(pathname: string, companyId: string) {
  const rest = pathname.replace(`/companies/${companyId}`, "")
  if (rest === "" || rest === "/overview") return null
  if (rest.startsWith("/documents")) return "Documents"
  if (rest.startsWith("/services")) return "Services"
  if (rest.startsWith("/orders")) return "Orders"
  if (rest.startsWith("/invoices")) return "Invoices"
  if (rest.startsWith("/mail")) return "Mail"
  if (rest.startsWith("/tickets")) return "Support"
  return null
}

export default function CompaniesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useParams()
  const companyId =
    typeof params?.companyId === "string" ? params.companyId : undefined
  const { data: session, isPending: authPending } = authClient.useSession()
  const isAdmin = session?.user?.role === "admin"
  const { data: companies, isLoading: companiesLoading } =
    trpc.companies.myCompanies.useQuery(undefined, {
      enabled: !!session,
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

  const currentCompany = companyId
    ? companies?.find((c) => c.id === companyId)
    : undefined
  const section = companyId ? sectionLabel(pathname, companyId) : null

  const base = companyId ? `/companies/${companyId}` : "/account"
  const companyTabs: MobileTab[] = companyId
    ? [
        { title: "Company", href: `${base}/overview`, icon: Building2Icon },
        { title: "Documents", href: `${base}/documents`, icon: FileTextIcon },
        { title: "Orders", href: `${base}/orders`, icon: ShoppingCartIcon },
        { title: "Wallet", href: "/account/wallet", icon: WalletIcon },
      ]
    : [
        {
          title: "Home",
          href: "/dashboard",
          icon: LayoutDashboardIcon,
          exact: true,
        },
        { title: "Documents", href: "/account/documents", icon: FileTextIcon },
        { title: "Orders", href: "/account/orders", icon: ShoppingCartIcon },
        { title: "Wallet", href: "/account/wallet", icon: WalletIcon },
      ]
  const companyMore: MobileTab[] = [
    { title: "Services", href: `${base}/services`, icon: ConciergeBellIcon },
    { title: "Invoices", href: `${base}/invoices`, icon: ReceiptIcon },
    { title: "Mail", href: `${base}/mail`, icon: MailIcon },
    { title: "Support", href: `${base}/tickets`, icon: LifeBuoyIcon },
  ]

  return (
    <SidebarProvider className="board">
      <AppSidebar
        user={{
          name: session.user?.name || "",
          email: session.user?.email || "",
        }}
        onSignOut={handleSignOut}
        companyId={companyId}
      />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="flex flex-1 items-center gap-2 px-3">
            <SidebarTrigger className="text-muted-foreground" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                {!companyId ? (
                  <BreadcrumbItem>
                    <BreadcrumbPage>Companies</BreadcrumbPage>
                  </BreadcrumbItem>
                ) : (
                  <>
                    <BreadcrumbItem>
                      <BreadcrumbLink asChild>
                        <Link href="/companies">Companies</Link>
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    {section ? (
                      <>
                        <BreadcrumbItem>
                          <BreadcrumbLink asChild>
                            <Link href={`/companies/${companyId}/overview`}>
                              <span className="uppercase">
                                {currentCompany?.name ?? "Company"}
                              </span>
                            </Link>
                          </BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                          <BreadcrumbPage>{section}</BreadcrumbPage>
                        </BreadcrumbItem>
                      </>
                    ) : (
                      <BreadcrumbItem>
                        <BreadcrumbPage>
                          <span className="uppercase">
                            {currentCompany?.name ?? "Company"}
                          </span>
                        </BreadcrumbPage>
                      </BreadcrumbItem>
                    )}
                  </>
                )}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 pt-2 pb-24 md:px-6 md:pt-3 lg:pb-8">
          {children}
        </main>
        <MobileTabBar items={companyTabs} more={companyMore} />
      </SidebarInset>
    </SidebarProvider>
  )
}
