"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { trpc } from "@/lib/trpc/client"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {
  MultiSelect,
  MultiSelectTrigger,
  MultiSelectValue,
  MultiSelectContent,
  MultiSelectItem,
} from "@/components/ui/multi-select"
import {
  ConciergeBellIcon,
  Loader2Icon,
  CheckIcon,
  GlobeIcon,
  PaletteIcon,
  type LucideIcon,
} from "lucide-react"
import {
  WordpressCheckoutDialog,
  type WordpressPurchasePayload,
} from "@/components/wordpress-checkout-dialog"
import { BrandLoader } from "@/components/brand-loader"

type Service = {
  id: string
  title: string
  description: string
  features: string[]
  price: number
  country: string | null
  type: "general" | "wordpress"
  requiresRdp: boolean
  requirements: string[]
}

const EMPTY_RDP = { host: "", username: "", password: "" }

export default function AccountServicesPage() {
  const router = useRouter()
  const { data: allServices, isLoading } = trpc.services.list.useQuery()
  const { data: companies } = trpc.companies.myCompanies.useQuery()

  const [picking, setPicking] = useState<Service | null>(null)
  const [orgId, setOrgId] = useState<string>("")
  const [wpFor, setWpFor] = useState<Service | null>(null)
  const [rdp, setRdp] = useState(EMPTY_RDP)
  const [reqValues, setReqValues] = useState<Record<string, string>>({})

  // RDP already on file for the selected company (from a previous order).
  const { data: savedRdp } = trpc.serviceOrders.latestRdp.useQuery(
    { organizationId: orgId },
    { enabled: !!orgId && !!picking?.requiresRdp },
  )

  // When the chosen company changes, pre-fill its saved RDP (still editable).
  useEffect(() => {
    if (!picking?.requiresRdp) return
    setRdp(
      savedRdp
        ? {
            host: savedRdp.host,
            username: savedRdp.username,
            password: savedRdp.password,
          }
        : EMPTY_RDP,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, savedRdp, picking?.id])

  const purchase = trpc.serviceOrders.purchase.useMutation({
    onSuccess: (order) => {
      setWpFor(null)
      setPicking(null)
      if (!order.invoice) {
        toast.success(
          "Submitted for quote — we'll review your design and send an invoice.",
        )
      }
      router.push(`/account/orders/${order.id}`)
    },
    onError: (e) => toast.error(e.message),
  })

  const purchaseAsPersonal = trpc.serviceOrders.purchaseAsPersonal.useMutation({
    onSuccess: (order) => {
      setWpFor(null)
      setPicking(null)
      if (!order.invoice) {
        toast.success(
          "Submitted for quote — we'll review your design and send an invoice.",
        )
      }
      router.push(`/account/orders/${order.id}`)
    },
    onError: (e) => toast.error(e.message),
  })

  const eligibleCompanies = picking
    ? (companies ?? []).filter(
        (c) =>
          c.type !== "personal" &&
          (picking.type === "wordpress" ||
            !picking.country ||
            c.country === picking.country),
      )
    : []

  const wordpressServices = (allServices ?? []).filter(
    (s) => s.type === "wordpress",
  )
  const globalServices = (allServices ?? []).filter(
    (s) => s.type !== "wordpress" && !s.country,
  )
  const usServices = (allServices ?? []).filter(
    (s) => s.type !== "wordpress" && s.country === "us",
  )
  const ukServices = (allServices ?? []).filter(
    (s) => s.type !== "wordpress" && s.country === "uk",
  )

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  const startPurchase = (svc: Service) => {
    if (svc.type === "wordpress") {
      setWpFor(svc)
      return
    }
    setOrgId("")
    setRdp(EMPTY_RDP)
    setReqValues(
      Object.fromEntries((svc.requirements ?? []).map((l) => [l, ""])),
    )
    setPicking(svc)
  }

  const rdpReady =
    !picking?.requiresRdp ||
    (!!rdp.host.trim() && !!rdp.username.trim() && !!rdp.password.trim())

  const confirmPurchase = () => {
    if (!picking || !orgId) return
    if (picking.requiresRdp && !rdpReady) {
      toast.error("Please provide the RDP host, username and password")
      return
    }
    const missing = (picking.requirements ?? []).filter(
      (l) => !reqValues[l]?.trim(),
    )
    if (missing.length > 0) {
      toast.error(`Please provide: ${missing.join(", ")}`)
      return
    }
    purchase.mutate({
      organizationId: orgId,
      serviceId: picking.id,
      ...(picking.requiresRdp
        ? {
            rdp: {
              host: rdp.host.trim(),
              username: rdp.username.trim(),
              password: rdp.password.trim(),
            },
          }
        : {}),
      ...((picking.requirements ?? []).length > 0
        ? {
            requirements: picking.requirements.map((l) => ({
              label: l,
              value: reqValues[l].trim(),
            })),
          }
        : {}),
    })
  }

  const submitWordpress = (payload: WordpressPurchasePayload) => {
    if (!wpFor) return
    if (payload.organizationId) {
      purchase.mutate({
        organizationId: payload.organizationId,
        serviceId: wpFor.id,
        wordpress: payload.wordpress,
      })
    } else {
      purchaseAsPersonal.mutate({
        serviceId: wpFor.id,
        wordpress: payload.wordpress,
      })
    }
  }

  return (
    <div className="w-full space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Services
        </h1>
        <p className="mt-1.5 text-muted-foreground">
          Browse services and purchase for any of your companies.
        </p>
      </div>

      {wordpressServices.length > 0 && (
        <section className="space-y-4">
          <SectionHeading
            icon={PaletteIcon}
            title="Web development"
            subtitle="Available worldwide — no company required"
          />
          <ServiceGrid
            services={wordpressServices}
            onPurchase={startPurchase}
          />
        </section>
      )}

      {globalServices.length > 0 && (
        <section className="space-y-4">
          <SectionHeading
            icon={GlobeIcon}
            title="Available for any company"
            subtitle="For any of your companies, worldwide"
          />
          <ServiceGrid services={globalServices} onPurchase={startPurchase} />
        </section>
      )}

      {ukServices.length > 0 && (
        <section className="space-y-4">
          <SectionHeading
            icon={GlobeIcon}
            title="United Kingdom"
            subtitle="For your UK companies"
          />
          <ServiceGrid services={ukServices} onPurchase={startPurchase} />
        </section>
      )}

      {usServices.length > 0 && (
        <section className="space-y-4">
          <SectionHeading
            icon={GlobeIcon}
            title="United States"
            subtitle="For your US companies"
          />
          <ServiceGrid services={usServices} onPurchase={startPurchase} />
        </section>
      )}

      {ukServices.length === 0 &&
        usServices.length === 0 &&
        wordpressServices.length === 0 &&
        globalServices.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-20 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-border bg-muted/40">
              <ConciergeBellIcon className="size-6 text-muted-foreground/60" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No services available yet.
            </p>
          </div>
        )}

      <Dialog
        open={!!picking}
        onOpenChange={(open) => {
          if (!open) setPicking(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Purchase for which company?</DialogTitle>
            <DialogDescription>
              {picking?.title}
              {picking?.type === "wordpress" || !picking?.country
                ? " — available for any of your companies"
                : ` — ${
                    picking?.country === "uk"
                      ? "United Kingdom"
                      : "United States"
                  }`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Company</Label>
            {eligibleCompanies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {picking?.type === "wordpress" || !picking?.country
                  ? "You have no companies yet. Create one first."
                  : `You have no ${
                      picking?.country === "uk" ? "UK" : "US"
                    } companies. Create one first.`}
              </p>
            ) : (
              <MultiSelect
                single
                values={orgId ? [orgId] : []}
                onValuesChange={(vals) => setOrgId(vals[0] ?? "")}
              >
                <MultiSelectTrigger className="w-full">
                  <MultiSelectValue placeholder="Select a company" />
                </MultiSelectTrigger>
                <MultiSelectContent>
                  {eligibleCompanies.map((c) => (
                    <MultiSelectItem key={c.id} value={c.id}>
                      {c.name}
                    </MultiSelectItem>
                  ))}
                </MultiSelectContent>
              </MultiSelect>
            )}
          </div>

          {picking && picking.requirements.length > 0 && (
            <div className="space-y-3">
              {picking.requirements.map((label) => (
                <div key={label} className="space-y-1.5">
                  <Label>{label}</Label>
                  <Input
                    value={reqValues[label] ?? ""}
                    onChange={(e) =>
                      setReqValues((p) => ({ ...p, [label]: e.target.value }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {picking?.requiresRdp && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-semibold">RDP access</p>
                <p className="text-xs text-muted-foreground">
                  This service needs remote access to your machine. Provide the
                  RDP details so our team can get to work.
                </p>
              </div>
              {savedRdp && (
                <p className="rounded-md border border-sky-500/30 bg-sky-500/5 px-2.5 py-1.5 text-xs text-muted-foreground">
                  Pre-filled from this company&apos;s existing RDP — edit it if
                  it has changed.
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Host / IP address</Label>
                  <Input
                    placeholder="e.g. 203.0.113.10"
                    value={rdp.host}
                    onChange={(e) => setRdp({ ...rdp, host: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Username</Label>
                  <Input
                    value={rdp.username}
                    onChange={(e) =>
                      setRdp({ ...rdp, username: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Password</Label>
                  <Input
                    value={rdp.password}
                    onChange={(e) =>
                      setRdp({ ...rdp, password: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              onClick={confirmPurchase}
              disabled={!orgId || !rdpReady || purchase.isPending}
            >
              {purchase.isPending ? (
                <>
                  <Loader2Icon className="mr-1 size-3 animate-spin" />
                  Processing…
                </>
              ) : picking?.type === "wordpress" ? (
                "Continue"
              ) : (
                "Purchase"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {wpFor && (
        <WordpressCheckoutDialog
          open={!!wpFor}
          onOpenChange={(open) => !open && setWpFor(null)}
          serviceTitle={wpFor.title}
          servicePrice={wpFor.price}
          loading={purchase.isPending || purchaseAsPersonal.isPending}
          companies={(companies ?? [])
            .filter((c) => c.type !== "personal")
            .map((c) => ({ id: c.id, name: c.name }))}
          onSubmit={submitWordpress}
        />
      )}
    </div>
  )
}

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted/40">
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {subtitle && (
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

function ServiceGrid({
  services,
  onPurchase,
}: {
  services: Service[]
  onPurchase: (svc: Service) => void
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {services.map((svc) => {
        const isWp = svc.type === "wordpress"
        const region = isWp
          ? "Global"
          : svc.country === "uk"
            ? "United Kingdom"
            : svc.country === "us"
              ? "United States"
              : "Global"
        return (
          <div
            key={svc.id}
            className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all hover:-translate-y-0.5 hover:border-sky-500/40 hover:shadow-lg hover:shadow-sky-500/5"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-end gap-1.5 p-5 pb-0">
              <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-600 ring-1 ring-inset ring-sky-500/20 dark:text-sky-400">
                {isWp ? "WordPress" : "Service"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <GlobeIcon className="size-2.5" />
                {region}
              </span>
            </div>

            {/* Body */}
            <div className="flex flex-1 flex-col p-5 pt-3">
              <p className="text-lg font-semibold text-foreground transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400">
                {svc.title}
              </p>
              {svc.description && (
                <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {svc.description}
                </p>
              )}

              {svc.features.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                    What&apos;s included
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {svc.features.map((f, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-sm text-foreground/90"
                      >
                        <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-border bg-muted/20 p-5">
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold tracking-tight text-foreground">
                    ${svc.price}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    USD
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {isWp ? "one-time project" : "one-time payment"}
                </p>
              </div>
              <Button onClick={() => onPurchase(svc)}>
                {isWp ? "Order Now" : "Purchase"}
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
