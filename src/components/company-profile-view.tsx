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

function StatCard({
  icon: Icon,
  chip,
  label,
  children,
}: {
  icon: typeof BuildingIcon
  chip: string
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <span
        className={`flex size-9 items-center justify-center rounded-xl ${chip}`}
      >
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="mt-1 text-sm font-semibold text-foreground">
        {children}
      </div>
    </div>
  )
}

function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4">
      <p className="w-36 shrink-0 pt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="min-w-0 flex-1 text-sm font-medium text-foreground">
        {children}
      </div>
    </div>
  )
}

function DueBox({
  label,
  value,
  overdue,
}: {
  label: string
  value: string
  overdue?: boolean
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500">
        <CalendarIcon className="size-4" />
      </span>
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p
          className={`mt-0.5 text-sm font-semibold ${overdue ? "text-red-500" : "text-foreground"}`}
        >
          {value}
          {overdue ? " · Overdue" : ""}
        </p>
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
  return (
    <div className="grid gap-4 rounded-xl px-3 py-4 transition-colors hover:bg-muted/40 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
      <div className="flex items-start gap-3">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone}`}
        >
          {initials(o.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {o.name}
          </p>
          {o.address && (
            <>
              <p className={`mt-1.5 ${fieldLabel}`}>Correspondence address</p>
              <p className="text-sm text-foreground">{o.address}</p>
            </>
          )}
        </div>
      </div>
      <div>
        <p className={fieldLabel}>Role</p>
        <div className="mt-0.5 flex items-center gap-2">
          <p className="text-sm text-foreground">{humanize(o.role)}</p>
          {o.active && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-400">
              Active
            </span>
          )}
        </div>
        {o.nationality && (
          <>
            <p className={`mt-3 ${fieldLabel}`}>Nationality</p>
            <p className="text-sm text-foreground">{o.nationality}</p>
          </>
        )}
      </div>
      <div>
        {o.dateOfBirth && (
          <>
            <p className={fieldLabel}>Date of birth</p>
            <p className="text-sm text-foreground">{o.dateOfBirth}</p>
          </>
        )}
        {o.countryOfResidence && (
          <>
            <p className={`mt-3 ${fieldLabel}`}>Country of residence</p>
            <p className="text-sm text-foreground">{o.countryOfResidence}</p>
          </>
        )}
      </div>
      <div>
        {o.appointedOn && (
          <>
            <p className={fieldLabel}>Appointed on</p>
            <p className="text-sm text-foreground">
              {new Date(o.appointedOn).toLocaleDateString()}
            </p>
          </>
        )}
      </div>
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

      {/* Overview — stat cards + details (left), company status (right) */}
      <div className="grid gap-3 lg:grid-cols-3 lg:items-start">
        <div className="space-y-3 lg:col-span-2">
          <div className="grid grid-cols-4 gap-3">
            <StatCard
              icon={LandmarkIcon}
              chip="bg-sky-500/10 text-sky-600 dark:text-sky-400"
              label="Company Number"
            >
              {number ?? "—"}
            </StatCard>
            <StatCard
              icon={Building2Icon}
              chip="bg-violet-500/10 text-violet-600 dark:text-violet-400"
              label="Company Name"
            >
              <span className="uppercase">{company.name}</span>
            </StatCard>
            <StatCard
              icon={BriefcaseIcon}
              chip="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              label="Type"
            >
              {type}
            </StatCard>
            <StatCard
              icon={MapPinIcon}
              chip="bg-rose-500/10 text-rose-600 dark:text-rose-400"
              label="Registered Office"
            >
              <span className="font-medium">{registeredOffice ?? "—"}</span>
            </StatCard>
          </div>

          {/* Company details */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
                <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <FileTextIcon className="size-4" />
                </span>
                Company Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
                <KV label="Company Name">
                  <span className="uppercase">{company.name}</span>
                </KV>
                <KV label="Application Status">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${appPill[applicationStatus.toLowerCase()] ?? "bg-muted text-muted-foreground"}`}
                  >
                    {applicationStatus}
                  </span>
                </KV>
                <KV label="Company Number">{number ?? "—"}</KV>
                <KV label="Auth Code">
                  {authCode ? (
                    <span className="font-mono">{authCode}</span>
                  ) : (
                    "—"
                  )}
                </KV>
                <KV label="Type">{type}</KV>
                <KV label="Incorporated">{fmtDate(incorporated)}</KV>
                <KV label="Registered Office">{registeredOffice ?? "—"}</KV>
                {company.state && <KV label="State">{company.state}</KV>}
                {company.ein && <KV label="EIN">{company.ein}</KV>}
                {company.sicCode && <KV label="SIC Code">{company.sicCode}</KV>}
                {company.sicDescription && (
                  <KV label="Business Activity">{company.sicDescription}</KV>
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

              <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                <DueBox
                  label="Confirmation Statement Due"
                  value={fmtDate(confirmationDue)}
                  overdue={chData?.confirmationOverdue}
                />
                <DueBox
                  label="Accounts Due"
                  value={fmtDate(accountsDue)}
                  overdue={chData?.accountsOverdue}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Company status */}
        <Card className="rounded-2xl border-sky-500/20 bg-gradient-to-br from-sky-50 to-violet-50/50 shadow-sm lg:col-span-1 dark:from-sky-500/5 dark:to-violet-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                <BuildingIcon className="size-4" />
              </span>
              Company Status
            </CardTitle>
            <span
              className={`ml-10 inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusPill(liveStatus)}`}
            >
              {liveStatus}
            </span>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <CalendarIcon className="size-3.5" />
                  Incorporated
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {fmtDate(incorporated)}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <FileTextIcon className="size-3.5" />
                  Application Status
                </p>
                <span
                  className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${appPill[applicationStatus.toLowerCase()] ?? "bg-muted text-muted-foreground"}`}
                >
                  {applicationStatus}
                </span>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <CalendarIcon className="size-3.5" />
                  Accounts Due
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {fmtDate(accountsDue)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Officers */}
      {officers.length > 0 && (
        <Card className="rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5 text-base font-semibold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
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
            <div className="-mx-3 space-y-1">
              {officers.map((o, i) => (
                <OfficerItem key={i} o={o} index={i} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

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
