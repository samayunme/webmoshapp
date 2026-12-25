"use client"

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
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  LayoutDashboardIcon,
  ClipboardListIcon,
  UserIcon,
  WalletIcon,
  MessagesSquareIcon,
  UserXIcon,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"

const links = [
  { title: "Dashboard", href: "/freelancer", icon: LayoutDashboardIcon },
  { title: "My Tasks", href: "/freelancer/tasks", icon: ClipboardListIcon },
  {
    title: "Discussions",
    href: "/freelancer/discussions",
    icon: MessagesSquareIcon,
  },
  { title: "Payouts", href: "/freelancer/payouts", icon: WalletIcon },
  { title: "Profile", href: "/freelancer/profile", icon: UserIcon },
]

export function FreelancerSidebar({
  user,
  onSignOut,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar?: string }
  onSignOut?: () => void
}) {
  const pathname = usePathname()
  const { data: session } = authClient.useSession()
  const isImpersonating = !!session?.session?.impersonatedBy

  const handleStopImpersonating = async () => {
    await authClient.admin.stopImpersonating()
    window.location.href = "/admin"
  }

  const { data: unreadDiscussions } = trpc.discussions.unreadCount.useQuery(
    undefined,
    { refetchInterval: 30_000, refetchOnWindowFocus: true },
  )

  return (
    <Sidebar collapsible="icon" variant="floating" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2.5 px-1.5 py-1.5">
              <Image
                src="/logo.png"
                alt="Webmosh"
                width={36}
                height={36}
                className="size-8 shrink-0 rounded-lg object-contain"
                priority
              />
              <div className="grid flex-1 leading-tight">
                <span className="truncate text-sm font-semibold tracking-tight">
                  Webmosh
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  Freelancer
                </span>
              </div>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {links.map((link) => (
              <SidebarMenuItem key={link.href}>
                <SidebarMenuButton
                  asChild
                  tooltip={link.title}
                  isActive={
                    link.href === "/freelancer"
                      ? pathname === link.href
                      : pathname.startsWith(link.href)
                  }
                >
                  <Link href={link.href}>
                    <link.icon />
                    <span>{link.title}</span>
                    {link.title === "Discussions" &&
                      unreadDiscussions !== undefined &&
                      unreadDiscussions > 0 && (
                        <span className="ml-auto text-xs font-medium tabular-nums text-muted-foreground">
                          {unreadDiscussions}
                        </span>
                      )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        {isImpersonating && (
          <Button
            variant="destructive"
            size="sm"
            className="w-full justify-start"
            onClick={handleStopImpersonating}
          >
            <UserXIcon className="size-4" />
            <span className="group-data-[collapsible=icon]:hidden">
              Stop impersonating
            </span>
          </Button>
        )}
        <ThemeToggle />
        <NavUser user={user} onLogout={onSignOut} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
