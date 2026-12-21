"use client"

import { useState } from "react"
import type { inferRouterOutputs } from "@trpc/server"
import Link from "next/link"
import type { AppRouter } from "@/lib/trpc/routers"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { CompanyRenameDialog } from "@/components/company-rename-dialog"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  GlobeIcon,
  HashIcon,
  LandmarkIcon,
  Building2Icon,
  BriefcaseIcon,
  MapPinIcon,
  CalendarIcon,
  FileTextIcon,
  DownloadIcon,
  UsersIcon,
  UserIcon,
  BuildingIcon,
  ArrowLeftIcon,
  PencilIcon,
} from "lucide-react"

type CH = NonNullable<
  inferRouterOutputs<AppRouter>["companies"]["companiesHouse"]
>

export type ProfileCompany = {
  id: string
  name: string
  logo?: string | null
  companyId?: string | null
  type?: string | null
  status: string
  country?: string | null
  registeredAddress?: string | null
  authCode?: string | null
  confirmationStatementDue?: Date | string | null
  accountsFilingDue?: Date | string | null
  createdAt?: Date | string | null
  state?: string | null
  ein?: string | null
  sicCode?: string | null
  sicDescription?: string | null
  website?: string | null
  directors?: {
    id?: string
    firstName: string
    lastName: string
    dateOfBirth?: string | null
    address?: string | null
  }[]
}

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—"
  const date = new Date(d)
  return Number.isNaN(date.getTime())
    ? String(d)
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
}

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2)
  return parts.map((w) => w[0]?.toUpperCase() ?? "").join("") || "?"
}

function humanize(s: string | null | undefined) {
  if (!s) return "—"
  return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

const countryLabel = (c?: string | null) =>
  c === "uk" ? "United Kingdom" : c === "us" ? "United States" : "International"

/** Green when live/complete, blue while processing, muted otherwise. */
function statusPill(status: string) {
  const s = status.toLowerCase()
  if (s === "active" || s === "completed")
    return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
  if (s === "processing") return "bg-sky-500/15 text-sky-600 dark:text-sky-400"
  if (s === "rejected" || s === "dissolved" || s === "liquidation")
    return "bg-red-500/15 text-red-600 dark:text-red-400"
  return "bg-amber-500/15 text-amber-600 dark:text-amber-400"
}

const appPill: Record<string, string> = {
  completed: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  processing: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  pending: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  rejected: "bg-red-500/15 text-red-600 dark:text-red-400",
}

/** Rotating avatar tints so each officer reads distinctly. */
const officerTones = [
  "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  "bg-rose-500/10 text-rose-600 dark:text-rose-400",
]

const fieldLabel =
  "text-[11px] font-medium uppercase tracking-wider text-muted-foreground"

/* -------------------------------- pieces --------------------------------- */

function FactTile({
  icon: Icon,
  chip,
  label,
  children,
  alert,
}: {
  icon: typeof BuildingIcon
  chip: string
  label: string
  children: React.ReactNode
  alert?: boolean
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${alert ? "bg-red-500/10 text-red-600 dark:text-red-400" : chip}`}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className={fieldLabel}>{label}</p>
        <div
          className={`mt-0.5 truncate text-sm font-semibold ${alert ? "text-red-500" : "text-foreground"}`}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className={fieldLabel}>{label}</p>
      <div className="mt-1 break-words text-sm font-medium text-foreground">
        {children}
      </div>
    </div>
  )
}

type OfficerRow = {
  name: string
  address?: string | null
  role: string | null
  active: boolean
  dateOfBirth?: string | null
  nationality?: string | null
  countryOfResidence?: string | null
  appointedOn?: string | null
}

function OfficerItem({ o, index }: { o: OfficerRow; index: number }) {
  const tone = officerTones[index % officerTones.length]
  const facts: [string, string | null | undefined][] = [
    ["Nationality", o.nationality],
    ["Date of birth", o.dateOfBirth],
    ["Residence", o.countryOfResidence],
    [
      "Appointed",
      o.appointedOn ? new Date(o.appointedOn).toLocaleDateString() : null,
    ],
  ]
  const shown = facts.filter(([, v]) => !!v)
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex items-center gap-3">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone}`}
        >
          {initials(o.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {o.name}
          </p>
          <div className="mt-0.5 flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {humanize(o.role)}
            </span>
            {o.active && (
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-400">
                Active
              </span>
            )}
          </div>
        </div>
      </div>
      {shown.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
          {shown.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <p className={fieldLabel}>{label}</p>
              <p className="truncate text-sm text-foreground">{value}</p>
            </div>
          ))}
        </div>
      )}
      {o.address && (
        <div className="mt-2">
          <p className={fieldLabel}>Correspondence address</p>
          <p className="text-sm text-foreground">{o.address}</p>
        </div>
      )}
    </div>
  )
}

/* -------------------------------- main ----------------------------------- */

export function CompanyProfileView({
  company,
  backHref,
  ownerName,
  actions,
  nameEditable,
  aside,
  children,
}: {
  company: ProfileCompany
  /** Optional back button (admin view). */
  backHref?: string
  /** Optional owner name shown in the meta line (admin view). */
  ownerName?: string | null
  /** Optional buttons rendered next to Download Report (e.g. Delete). */
  actions?: React.ReactNode
  /** When true, the company name can be edited inline (admin, or pending client). */
  nameEditable?: boolean
  /** Right-hand column (admin controls). Without it the details span the full width. */
  aside?: React.ReactNode
  /** Extra cards appended under the details and officers in the main column. */
  children?: React.ReactNode
}) {
  const { data: ch } = trpc.companies.companiesHouse.useQuery(
    { orgId: company.id },
    { enabled: !!company.id },
  )

  const [renameOpen, setRenameOpen] = useState(false)

  const chData = (ch ?? null) as CH | null

  const number = chData?.companyNumber ?? company.companyId ?? null
  const type =
    chData?.type?.toUpperCase() ??
    (company.country === "uk"
      ? "LTD"
      : company.country === "us"
        ? "LLC"
        : (company.type ?? "—"))
  const registeredOffice =
    chData?.registeredOffice ?? company.registeredAddress ?? null
  const incorporated = chData?.incorporationDate ?? company.createdAt ?? null
  const liveStatus = chData?.statusDetail ?? chData?.status ?? company.status
  const applicationStatus = chData?.internalStatus ?? company.status
  const authCode = chData?.authCode ?? company.authCode ?? null
  const confirmationDue =
    chData?.confirmationNextDue ?? company.confirmationStatementDue
  const accountsDue = chData?.accountsNextDue ?? company.accountsFilingDue

  const officers: OfficerRow[] = chData?.officers?.length
    ? chData.officers.map((o) => ({
        name: o.name,
        address: o.address,
        role: o.role,
        active: !o.resignedOn,
        dateOfBirth: o.dateOfBirth,
        nationality: o.nationality,
        countryOfResidence: o.countryOfResidence,
        appointedOn: o.appointedOn,
      }))
    : (company.directors ?? []).map((d) => ({
        name: `${d.firstName} ${d.lastName}`.trim(),
        address: d.address,
        role: "Director",
        active: true,
        dateOfBirth: d.dateOfBirth,
      }))

  const officerCount = chData?.officerCount ?? officers.length
  const resignedCount = chData?.resignedCount ?? 0

  const reportHref =
    company.country === "uk" && number
      ? `https://find-and-update.company-information.service.gov.uk/company/${number}`
      : null

  return (
    <div className="space-y-3">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-sky-50 via-card to-violet-50 p-5 dark:from-sky-500/10 dark:via-card dark:to-violet-500/10">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {backHref && (
              <Button
                variant="outline"
                size="icon"
                asChild
                className="size-9 shrink-0 bg-card"
              >
                <Link href={backHref}>
                  <ArrowLeftIcon className="size-4" />
                </Link>
              </Button>
            )}
            {company.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={company.logo}
                alt={company.name}
                className="size-16 shrink-0 rounded-2xl object-cover ring-1 ring-black/5"
              />
            ) : (
              <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-violet-500 text-xl font-bold text-white shadow-sm">
                {initials(company.name)}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold uppercase tracking-tight text-foreground">
                  {company.name}
                </h1>
                {nameEditable && (
                  <button
                    type="button"
                    title="Change company name"
                    onClick={() => setRenameOpen(true)}
                    className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <PencilIcon className="size-4" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <GlobeIcon className="size-4" />
                  {countryLabel(company.country)} Company
                </span>
                {number && (
                  <span className="flex items-center gap-1">
                    <HashIcon className="size-3.5" />
                    {number}
                  </span>
                )}
                {ownerName && (
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="size-3.5" />
                    {ownerName}
                  </span>
                )}
              </div>
              <span
                className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusPill(liveStatus)}`}
              >
                {liveStatus}
              </span>
            </div>
          </div>
          {(actions || reportHref) && (
            <div className="flex flex-wrap items-center gap-2">
              {actions}
              {reportHref && (
                <Button variant="outline" asChild className="bg-card">
                  <a
                    href={reportHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <DownloadIcon className="size-4" />
                    Download Report
                  </a>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Key facts — one strip, nothing repeated below */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FactTile
          icon={LandmarkIcon}
          chip="bg-sky-500/10 text-sky-600 dark:text-sky-400"
          label="Company number"
        >
          {number ?? "—"}
        </FactTile>
        <FactTile
          icon={CalendarIcon}
          chip="bg-violet-500/10 text-violet-600 dark:text-violet-400"
          label="Incorporated"
        >
          {fmtDate(incorporated)}
        </FactTile>
        <FactTile
          icon={FileTextIcon}
          chip="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          label="Confirmation statement due"
          alert={chData?.confirmationOverdue}
        >
          {fmtDate(confirmationDue)}
          {chData?.confirmationOverdue ? " · Overdue" : ""}
        </FactTile>
        <FactTile
          icon={BriefcaseIcon}
          chip="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          label="Accounts due"
          alert={chData?.accountsOverdue}
        >
          {fmtDate(accountsDue)}
          {chData?.accountsOverdue ? " · Overdue" : ""}
        </FactTile>
      </div>

      <div
        className={`grid items-start gap-3 ${aside ? "lg:grid-cols-3" : ""}`}
      >
        <div className={`min-w-0 space-y-3 ${aside ? "lg:col-span-2" : ""}`}>
          {/* Company details */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <Building2Icon className="size-4" />
                </span>
                Company details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                <KV label="Type">{type}</KV>
                <KV label="Application status">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${appPill[applicationStatus.toLowerCase()] ?? "bg-muted text-muted-foreground"}`}
                  >
                    {applicationStatus}
                  </span>
                </KV>
                <KV label="Auth code">
                  {authCode ? (
                    <span className="font-mono">{authCode}</span>
                  ) : (
                    "—"
                  )}
                </KV>
                {company.state && <KV label="State">{company.state}</KV>}
                {company.ein && <KV label="EIN">{company.ein}</KV>}
                {company.sicCode && (
                  <KV label="SIC code">
                    {company.sicCode}
                    {company.sicDescription && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {company.sicDescription}
                      </span>
                    )}
                  </KV>
                )}
                {company.website && (
                  <KV label="Website">
                    <a
                      href={company.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {company.website}
                    </a>
                  </KV>
                )}
              </div>
              <div className="mt-4 flex items-start gap-2.5 border-t border-border pt-4">
                <MapPinIcon className="mt-0.5 size-4 shrink-0 text-rose-500" />
                <div className="min-w-0">
                  <p className={fieldLabel}>Registered office</p>
                  <p className="mt-0.5 text-sm font-medium text-foreground">
                    {registeredOffice ?? "—"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Officers */}
          {officers.length > 0 && (
            <Card className="rounded-2xl shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    <UsersIcon className="size-4" />
                  </span>
                  Officers
                  <span className="text-xs font-normal text-muted-foreground">
                    {officerCount} officer{officerCount === 1 ? "" : "s"} /{" "}
                    {resignedCount} resignation{resignedCount === 1 ? "" : "s"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2">
                  {officers.map((o, i) => (
                    <OfficerItem key={i} o={o} index={i} />
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {children}
        </div>

        {aside && <div className="min-w-0 space-y-3">{aside}</div>}
      </div>

      {nameEditable && (
        <CompanyRenameDialog
          open={renameOpen}
          onOpenChange={setRenameOpen}
          orgId={company.id}
          country={company.country}
          currentName={company.name}
          requireSearch={company.status === "pending"}
        />
      )}
    </div>
  )
}
