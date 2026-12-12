"use client"

import { useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { NavUser } from "@/components/nav-user"
import { ThemeToggle } from "@/components/theme-toggle"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  ShieldIcon,
  Building2Icon,
  PackageIcon,
  MapPinIcon,
  ConciergeBellIcon,
  ReceiptIcon,
  ShoppingCartIcon,
  UsersIcon,
  LifeBuoyIcon,
  PaletteIcon,
  UserCogIcon,
  WalletIcon,
  MailIcon,
  CreditCardIcon,
  MessagesSquareIcon,
  TicketPercentIcon,
  ArrowLeftRightIcon,
  SparklesIcon,
  ChevronRightIcon,
  Settings,
  CalendarClockIcon,
} from "lucide-react"
import { trpc } from "@/lib/trpc/client"
import { Badge } from "@/components/ui/badge"

type CountKey =
  | "formations"
  | "wordpress"
  | "orders"
  | "tickets"
  | "freelancers"
  | "discussions"
  | "payouts"
  | "invoices"
  | "wallet"
  | "exchange"

const links: {
  title: string
  href: string
  icon: typeof ShieldIcon
  badge?: CountKey
  items?: {
    title: string
    href: string
    icon: typeof ShieldIcon
    badge?: CountKey
  }[]
}[] = [
  { title: "Dashboard", href: "/admin", icon: ShieldIcon },
  {
    title: "Formations",
    href: "/admin/formations",
    icon: Building2Icon,
    badge: "formations",
    items: [
      { title: "Packages", href: "/admin/packages", icon: PackageIcon },
      { title: "US States", href: "/admin/states", icon: MapPinIcon },
    ],
  },
  {
    title: "Services",
    href: "/admin/services",
    icon: ConciergeBellIcon,
    items: [
      { title: "Wordpress", href: "/admin/wordpress-demo", icon: PaletteIcon },
    ],
  },
  {
    title: "Orders",
    href: "/admin/orders",
    icon: ShoppingCartIcon,
    badge: "orders",
  },
  {
    title: "Tickets",
    href: "/admin/tickets",
    icon: LifeBuoyIcon,
    badge: "tickets",
  },
  { title: "Clients", href: "/admin/users", icon: UsersIcon },
  { title: "Deadlines", href: "/admin/deadlines", icon: CalendarClockIcon },
  {
    title: "Freelancers",
    href: "/admin/freelancers",
    icon: UserCogIcon,
    badge: "freelancers",
    items: [
      {
        title: "Discussions",
        href: "/admin/discussions",
        icon: MessagesSquareIcon,
        badge: "discussions",
      },
    ],
  },
  {
    title: "Payments",
    href: "/admin/payments",
    icon: CreditCardIcon,
    items: [
      {
        title: "Payouts",
        href: "/admin/payouts",
        icon: WalletIcon,
        badge: "payouts",
      },
      {
        title: "Invoices",
        href: "/admin/invoices",
        icon: ReceiptIcon,
        badge: "invoices",
      },
      {
        title: "Wallet",
        href: "/admin/wallet",
        icon: WalletIcon,
        badge: "wallet",
      },
      { title: "Coupons", href: "/admin/coupons", icon: TicketPercentIcon },
    ],
  },
  {
    title: "Exchange",
    href: "/admin/exchange",
    icon: ArrowLeftRightIcon,
    badge: "exchange",
  },
  { title: "Finance", href: "/admin/finance", icon: WalletIcon },
  { title: "Emails", href: "/admin/emails", icon: MailIcon },
  { title: "AI MCP", href: "/admin/mcp", icon: SparklesIcon },
  { title: "Settings", href: "/admin/settings", icon: Settings },
]

export function AdminSidebar({
  user,
  onSignOut,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar?: string }
  onSignOut?: () => void
}) {
  const pathname = usePathname()
  const { data: counts } = trpc.admin.actionCounts.useQuery(undefined, {
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  })
  // Which parent menus are expanded. Undefined = fall back to "open when the
  // current page is this section", so the active section reveals its sub-items.
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({})

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2.5 px-2 py-2">
              <Image
                src="/logo.png"
                alt="Webmosh"
                width={36}
                height={36}
                className="size-9 shrink-0 object-contain"
                priority
              />
              <div className="grid flex-1 leading-tight">
                <span className="truncate text-xl font-bold uppercase tracking-tight">
                  Webmosh
                </span>
                <span className="truncate text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  Admin
                </span>
              </div>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Admin</SidebarGroupLabel>
          <SidebarMenu>
            {links.map((link) => {
              const badge =
                link.badge && (counts?.[link.badge] ?? 0) > 0 ? (
                  <Badge className="ml-auto size-5 rounded-full p-0 text-[10px]">
                    {counts?.[link.badge]}
                  </Badge>
                ) : null

              // Links with sub-items: collapsed by default. Clicking the parent
              // navigates AND reveals its sub-items; the section auto-opens when
              // you're already on the parent or one of its child pages.
              if (link.items?.length) {
                const childActive = link.items.some((s) => pathname === s.href)
                const isOpen =
                  openMenus[link.href] ??
                  (pathname === link.href || childActive)
                return (
                  <Collapsible
                    key={link.href}
                    asChild
                    open={isOpen}
                    onOpenChange={(v) =>
                      setOpenMenus((m) => ({ ...m, [link.href]: v }))
                    }
                  >
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        tooltip={link.title}
                        isActive={pathname === link.href}
                        className="pr-8"
                      >
                        <Link href={link.href}>
                          <link.icon />
                          <span>{link.title}</span>
                          {badge}
                        </Link>
                      </SidebarMenuButton>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuAction
                          className={`transition-transform duration-200 ${
                            isOpen ? "rotate-90" : ""
                          }`}
                        >
                          <ChevronRightIcon />
                          <span className="sr-only">Toggle {link.title}</span>
                        </SidebarMenuAction>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub className="mr-0 border-none pr-0">
                          {link.items.map((sub) => (
                            <SidebarMenuSubItem key={sub.href}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={pathname === sub.href}
                                className="text-muted-foreground"
                              >
                                <Link href={sub.href}>
                                  <span>{sub.title}</span>
                                  {sub.badge &&
                                    (counts?.[sub.badge] ?? 0) > 0 && (
                                      <Badge className="ml-auto size-5 rounded-full p-0 text-[10px]">
                                        {counts?.[sub.badge]}
                                      </Badge>
                                    )}
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                )
              }

              return (
                <SidebarMenuItem key={link.href}>
                  <SidebarMenuButton
                    asChild
                    tooltip={link.title}
                    isActive={pathname === link.href}
                  >
                    <Link href={link.href}>
                      <link.icon />
                      <span>{link.title}</span>
                      {badge}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <ThemeToggle />
        <NavUser user={user} onLogout={onSignOut} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
