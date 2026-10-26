"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldContent, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  CheckIcon,
  ChevronsUpDownIcon,
  ExternalLinkIcon,
  PaletteIcon,
  SparklesIcon,
} from "lucide-react"

const WP_STATUS: Record<string, { label: string; cls: string }> = {
  pending: {
    label: "Pending",
    cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
  },
  processing: {
    label: "In progress",
    cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
  },
  completed: {
    label: "Completed",
    cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
  },
  awaiting_quote: {
    label: "Awaiting quote",
    cls: "bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-violet-500/20",
  },
}

function WpStatusPill({ status }: { status: string }) {
  const s = WP_STATUS[status]
  if (!s) return null
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${s.cls}`}
    >
      {s.label}
    </span>
  )
}

type Credentials = {
  cpanel: { url: string; username: string; password: string }
  wpAdmin: { url: string; username: string; password: string }
}

const EMPTY_CREDS: Credentials = {
  cpanel: { url: "", username: "", password: "" },
  wpAdmin: { url: "", username: "", password: "" },
}

type Contact = {
  company: string
  address: string
  email: string
  phone: string
}

const EMPTY_CONTACT: Contact = {
  company: "",
  address: "",
  email: "",
  phone: "",
}

export type WordpressPurchasePayload = {
  organizationId: string | null
  wordpress: {
    mode: "demo" | "custom"
    themeId?: string
    customDesignUrl?: string
    credentials: Credentials
    contact: Contact
  }
}

export function WordpressCheckoutDialog({
  open,
  onOpenChange,
  serviceTitle,
  servicePrice,
  loading,
  companies,
  company,
  defaultCompanyName,
  confirmLabel,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  serviceTitle: string
  servicePrice: number
  loading: boolean
  companies?: { id: string; name: string }[]
  /** The fixed company this order is for (ordering from a company's own page):
   * pre-selects it and prefills its name + director contact, no picker. */
  company?: { id: string; name: string }
  /** Prefill the contact company name (e.g. the company being formed). */
  defaultCompanyName?: string
  /** Override the confirm button label (e.g. "Save details" during onboarding). */
  confirmLabel?: string
  onSubmit: (payload: WordpressPurchasePayload) => void
}) {
  const { data: themes } = trpc.themes.list.useQuery(undefined, {
    enabled: open,
  })

  const [mode, setMode] = useState<"demo" | "custom">("demo")
  const [themeId, setThemeId] = useState<string | null>(null)
  const [customDesignUrl, setCustomDesignUrl] = useState("")
  const [creds, setCreds] = useState<Credentials>(EMPTY_CREDS)
  const [organizationId, setOrganizationId] = useState<string>("")
  const [companyOpen, setCompanyOpen] = useState(false)
  const [contact, setContact] = useState<Contact>(EMPTY_CONTACT)
  const [contactTouched, setContactTouched] = useState<
    Partial<Record<keyof Contact, boolean>>
  >({})
  const [showAllThemes, setShowAllThemes] = useState(false)

  // Latest WordPress-order status per company, to annotate the picker.
  const { data: wpStatuses } = trpc.serviceOrders.wordpressStatusByOrg.useQuery(
    undefined,
    { enabled: open && !!companies?.length },
  )
  const statusByOrg = useMemo(
    () => new Map((wpStatuses ?? []).map((s) => [s.organizationId, s.status])),
    [wpStatuses],
  )

  const { data: profile } = trpc.companies.myProfile.useQuery(undefined, {
    enabled: open,
  })

  // Director contact for the chosen company, used to prefill website details.
  const { data: director } = trpc.companies.directorContact.useQuery(
    { organizationId },
    { enabled: open && !!organizationId },
  )

  // When the order is tied to a specific company, pre-select it so the
  // director-contact prefill below runs for it.
  useEffect(() => {
    if (open && company) setOrganizationId(company.id)
  }, [open, company])

  // Prefill from user's profile when the dialog opens.
  useEffect(() => {
    if (!open || !profile) return
    setContact((prev) => ({
      company: prev.company,
      address: prev.address || (profile.address ?? ""),
      email: prev.email || (profile.email ?? ""),
      phone: prev.phone || (profile.phone ?? ""),
    }))
  }, [open, profile])

  // Prefill company name from the fixed company or the chosen organization.
  useEffect(() => {
    if (contactTouched.company) return
    if (company) {
      setContact((prev) => ({ ...prev, company: company.name }))
      return
    }
    if (organizationId && companies) {
      const org = companies.find((c) => c.id === organizationId)
      if (org) setContact((prev) => ({ ...prev, company: org.name }))
      return
    }
    setContact((prev) => ({ ...prev, company: defaultCompanyName ?? "" }))
  }, [
    company,
    organizationId,
    companies,
    contactTouched.company,
    defaultCompanyName,
  ])

  // When a company is selected, pull the director's contact into the form.
  // Only override with values the director actually has, so a company without
  // a director record doesn't blank out the profile-prefilled details.
  useEffect(() => {
    if (!organizationId || !director) return
    setContact((prev) => ({
      ...prev,
      ...(contactTouched.email || !director.email
        ? {}
        : { email: director.email }),
      ...(contactTouched.phone || !director.phone
        ? {}
        : { phone: director.phone }),
      ...(contactTouched.address || !director.address
        ? {}
        : { address: director.address }),
    }))
  }, [
    organizationId,
    director,
    contactTouched.email,
    contactTouched.phone,
    contactTouched.address,
  ])

  const hasAnyCred = useMemo(() => {
    return (
      !!creds.cpanel.url ||
      !!creds.cpanel.username ||
      !!creds.cpanel.password ||
      !!creds.wpAdmin.url ||
      !!creds.wpAdmin.username ||
      !!creds.wpAdmin.password
    )
  }, [creds])

  const handleSubmit = () => {
    if (mode === "demo" && !themeId) {
      toast.error("Please select a theme")
      return
    }
    if (mode === "custom" && !customDesignUrl.trim()) {
      toast.error("Please provide a design URL or Figma link")
      return
    }
    if (mode === "custom") {
      try {
        new URL(customDesignUrl.trim())
      } catch {
        toast.error("Design URL must be a valid link")
        return
      }
    }
    if (!hasAnyCred) {
      toast.error("Please provide cPanel or WP-admin access details")
      return
    }
    if (
      !contact.company.trim() ||
      !contact.address.trim() ||
      !contact.email.trim() ||
      !contact.phone.trim()
    ) {
      toast.error("Please fill in all customer details")
      return
    }
    try {
      new URL("mailto:" + contact.email.trim())
    } catch {
      // Not a real URL check — just a basic sanity pass. Full validation on server.
    }
    onSubmit({
      organizationId: organizationId || null,
      wordpress: {
        mode,
        themeId: mode === "demo" ? themeId! : undefined,
        customDesignUrl: mode === "custom" ? customDesignUrl.trim() : undefined,
        credentials: creds,
        contact: {
          company: contact.company.trim(),
          address: contact.address.trim(),
          email: contact.email.trim(),
          phone: contact.phone.trim(),
        },
      },
    })
  }

  const updateContact = (patch: Partial<Contact>) => {
    setContact((prev) => ({ ...prev, ...patch }))
    setContactTouched((prev) => ({
      ...prev,
      ...Object.fromEntries(Object.keys(patch).map((k) => [k, true])),
    }))
  }

  const visibleThemes = showAllThemes
    ? (themes ?? [])
    : (themes ?? []).slice(0, 4)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[96vw] gap-0 overflow-y-auto p-0 sm:max-w-6xl">
        {/* Header */}
        <DialogHeader className="space-y-0 border-b border-border p-6">
          <div className="flex items-start gap-3.5 pr-8">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500 ring-1 ring-inset ring-sky-500/20">
              <PaletteIcon className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-lg">{serviceTitle}</DialogTitle>
              <DialogDescription className="mt-1">
                {mode === "demo"
                  ? "Pick a pre-built theme, share hosting access, and our team gets to work."
                  : "Share your custom design and hosting access — we'll send you a tailored quote first."}
              </DialogDescription>
            </div>
            <div className="hidden shrink-0 text-right sm:block">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {mode === "demo" ? "Base price" : "Starting at"}
              </p>
              <p className="text-xl font-bold tabular-nums text-foreground">
                ${servicePrice}
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-6 p-6">
          {companies && companies.length > 0 && (
            <Field>
              <FieldLabel>Attach to a company (optional)</FieldLabel>
              <FieldContent>
                <Popover open={companyOpen} onOpenChange={setCompanyOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      className="w-full justify-between font-normal"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate">
                          {organizationId
                            ? (companies.find((c) => c.id === organizationId)
                                ?.name ?? "Select a company")
                            : "No company — personal order"}
                        </span>
                        {organizationId && statusByOrg.get(organizationId) && (
                          <WpStatusPill
                            status={statusByOrg.get(organizationId)!}
                          />
                        )}
                      </span>
                      <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-[var(--radix-popover-trigger-width)] p-0"
                  >
                    <Command>
                      <CommandInput placeholder="Search companies…" />
                      <CommandList>
                        <CommandEmpty>No company found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="No company — personal order"
                            onSelect={() => {
                              setOrganizationId("")
                              setCompanyOpen(false)
                            }}
                          >
                            <CheckIcon
                              className={`mr-2 size-4 ${organizationId === "" ? "opacity-100" : "opacity-0"}`}
                            />
                            No company — personal order
                          </CommandItem>
                          {companies.map((c) => {
                            const st = statusByOrg.get(c.id)
                            return (
                              <CommandItem
                                key={c.id}
                                value={c.name}
                                onSelect={() => {
                                  setOrganizationId(c.id)
                                  setCompanyOpen(false)
                                }}
                              >
                                <CheckIcon
                                  className={`mr-2 size-4 shrink-0 ${organizationId === c.id ? "opacity-100" : "opacity-0"}`}
                                />
                                <span className="flex-1 truncate">
                                  {c.name}
                                </span>
                                {st && <WpStatusPill status={st} />}
                              </CommandItem>
                            )
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-muted-foreground">
                  WordPress is a universal service — pick a company only if you
                  want the order linked to one.
                </p>
              </FieldContent>
            </Field>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Design column */}
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold">Choose your design</p>
                <p className="text-xs text-muted-foreground">
                  Start from a ready-made theme or send us your own design.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode("demo")}
                  className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                    mode === "demo"
                      ? "border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/30"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <PaletteIcon className="mt-0.5 size-5 shrink-0 text-sky-500" />
                  <div>
                    <p className="text-sm font-medium">Choose a demo</p>
                    <p className="text-xs text-muted-foreground">
                      Pre-built designs. Fixed price.
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("custom")}
                  className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                    mode === "custom"
                      ? "border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/30"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <SparklesIcon className="mt-0.5 size-5 shrink-0 text-sky-500" />
                  <div>
                    <p className="text-sm font-medium">Custom design</p>
                    <p className="text-xs text-muted-foreground">
                      Share a URL or Figma.
                    </p>
                  </div>
                </button>
              </div>

              {mode === "demo" ? (
                <div className="space-y-3">
                  {!themes?.length ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      No demo themes are available right now. Switch to Custom
                      design instead.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {visibleThemes.map((t) => (
                        <button
                          type="button"
                          key={t.id}
                          onClick={() => setThemeId(t.id)}
                          className={`group overflow-hidden rounded-xl border text-left transition-all ${
                            themeId === t.id
                              ? "border-sky-500 ring-2 ring-sky-500/40"
                              : "border-border hover:border-foreground/20 hover:shadow-sm"
                          }`}
                        >
                          <div className="relative aspect-video bg-muted">
                            {t.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={t.image}
                                alt={t.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-muted-foreground/40">
                                <PaletteIcon className="size-8" />
                              </div>
                            )}
                            {themeId === t.id && (
                              <div className="absolute right-2 top-2 rounded-full bg-sky-500 p-1 text-white shadow">
                                <CheckIcon className="size-3" />
                              </div>
                            )}
                          </div>
                          <div className="space-y-1 p-3">
                            <p className="line-clamp-1 text-sm font-medium">
                              {t.title}
                            </p>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {t.description}
                            </p>
                            {t.demoUrl && (
                              <a
                                href={t.demoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-xs text-sky-500 hover:underline"
                              >
                                View demo
                                <ExternalLinkIcon className="size-3" />
                              </a>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {themes && themes.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllThemes((v) => !v)}
                      className="w-full rounded-lg border border-border py-2 text-sm font-medium text-sky-500 transition-colors hover:bg-muted/40"
                    >
                      {showAllThemes
                        ? "Show less"
                        : `Show ${themes.length - 4} more theme${
                            themes.length - 4 === 1 ? "" : "s"
                          }`}
                    </button>
                  )}
                </div>
              ) : (
                <Field>
                  <FieldLabel>Design URL or Figma link</FieldLabel>
                  <FieldContent>
                    <Input
                      value={customDesignUrl}
                      onChange={(e) => setCustomDesignUrl(e.target.value)}
                      placeholder="https://www.figma.com/… or https://…"
                    />
                    <p className="text-xs text-muted-foreground">
                      Share a link to the design you'd like us to build. We'll
                      review it and send you a quote.
                    </p>
                  </FieldContent>
                </Field>
              )}
            </div>

            {/* Details column */}
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <p className="text-sm font-semibold">Website details</p>
                  <p className="text-xs text-muted-foreground">
                    {organizationId
                      ? "Prefilled from the selected company. Edit if needed."
                      : "Share the contact details for this order."}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Company name</FieldLabel>
                    <FieldContent>
                      <Input
                        value={contact.company}
                        onChange={(e) =>
                          updateContact({ company: e.target.value })
                        }
                        placeholder="Acme Ltd."
                      />
                    </FieldContent>
                  </Field>
                  <Field>
                    <FieldLabel>Email</FieldLabel>
                    <FieldContent>
                      <Input
                        type="email"
                        value={contact.email}
                        onChange={(e) =>
                          updateContact({ email: e.target.value })
                        }
                        placeholder="you@example.com"
                      />
                    </FieldContent>
                  </Field>
                  <Field>
                    <FieldLabel>Phone</FieldLabel>
                    <FieldContent>
                      <Input
                        value={contact.phone}
                        onChange={(e) =>
                          updateContact({ phone: e.target.value })
                        }
                        placeholder="+1 555 555 5555"
                      />
                    </FieldContent>
                  </Field>
                  <Field>
                    <FieldLabel>Address</FieldLabel>
                    <FieldContent>
                      <Textarea
                        value={contact.address}
                        onChange={(e) =>
                          updateContact({ address: e.target.value })
                        }
                        placeholder="Street, City, Country"
                        className="min-h-16"
                      />
                    </FieldContent>
                  </Field>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <p className="text-sm font-semibold">Hosting access</p>
                  <p className="text-xs text-muted-foreground">
                    Provide either cPanel or WP-admin credentials so our team
                    can deploy your site.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    cPanel access
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Input
                      placeholder="cPanel URL"
                      value={creds.cpanel.url}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          cpanel: { ...creds.cpanel, url: e.target.value },
                        })
                      }
                    />
                    <Input
                      placeholder="Username"
                      value={creds.cpanel.username}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          cpanel: { ...creds.cpanel, username: e.target.value },
                        })
                      }
                    />
                    <Input
                      type="password"
                      placeholder="Password"
                      value={creds.cpanel.password}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          cpanel: { ...creds.cpanel, password: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    WP-admin access
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Input
                      placeholder="wp-admin URL"
                      value={creds.wpAdmin.url}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          wpAdmin: { ...creds.wpAdmin, url: e.target.value },
                        })
                      }
                    />
                    <Input
                      placeholder="Username"
                      value={creds.wpAdmin.username}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          wpAdmin: {
                            ...creds.wpAdmin,
                            username: e.target.value,
                          },
                        })
                      }
                    />
                    <Input
                      type="password"
                      placeholder="Password"
                      value={creds.wpAdmin.password}
                      onChange={(e) =>
                        setCreds({
                          ...creds,
                          wpAdmin: {
                            ...creds.wpAdmin,
                            password: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-border p-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading
              ? "Processing…"
              : confirmLabel
                ? confirmLabel
                : mode === "demo"
                  ? `Purchase — $${servicePrice}`
                  : "Submit for quote"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
