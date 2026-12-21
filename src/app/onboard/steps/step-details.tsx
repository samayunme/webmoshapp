"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  ChevronRightIcon,
  Loader2Icon,
  LockIcon,
  CheckIcon,
} from "lucide-react"
import type { FormValues } from "../page"
import { StepName } from "./step-name"
import { StepSic } from "./step-sic"
import { StepDocuments } from "./step-documents"
import { StepDirector } from "./step-director"
import { StepPackage } from "./step-package"

// The five sub-steps, combined into one screen for UK company creation.
const SECTIONS = ["name", "sic", "documents", "director", "package"] as const
type SectionKey = (typeof SECTIONS)[number]

interface StepDetailsProps {
  onNext: (data: Partial<FormValues>) => void
  country: "us" | "uk" | undefined
  formData: Partial<FormValues>
  isUploading: boolean
  setIsUploading: (v: boolean) => void
}

/**
 * UK "Company Details" step: Company Name first, then — once the name is
 * confirmed available — SIC code, Documents, Director and Package all on one
 * page. Each section stays its own form (with a unique id); Continue submits
 * them together and advances only when every section reports valid data.
 */
export function StepDetails({
  onNext,
  country,
  formData,
  isUploading,
  setIsUploading,
}: StepDetailsProps) {
  const [nameReady, setNameReady] = useState(false)
  const [docsReady, setDocsReady] = useState(false)
  const [reported, setReported] = useState<SectionKey[]>([])
  const [submitting, setSubmitting] = useState(false)
  const collected = useRef<Partial<FormValues>>({})

  const report = (key: SectionKey, slice: Partial<FormValues>) => {
    collected.current = { ...collected.current, ...slice }
    setReported((prev) => (prev.includes(key) ? prev : [...prev, key]))
  }

  // Advance once every section has reported valid data for this attempt. A
  // section that fails validation never reports, so we simply never advance and
  // its own inline errors guide the user; re-clicking Continue retries.
  useEffect(() => {
    if (!submitting) return
    if (SECTIONS.every((s) => reported.includes(s))) {
      setSubmitting(false)
      onNext(collected.current)
    }
  }, [reported, submitting, onNext])

  const handleContinue = () => {
    collected.current = {}
    setReported([])
    setSubmitting(true)
    for (const key of SECTIONS) {
      const form = document.getElementById(
        `details-${key}`,
      ) as HTMLFormElement | null
      form?.requestSubmit()
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-600 dark:text-sky-400">
          UK Company Formation
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
          Company Details
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Secure your company name, then provide the remaining details to
          complete your registration.
        </p>
      </div>

      {/* Timeline of carded sections */}
      <div className="relative space-y-5">
        {/* vertical rail */}
        <div className="pointer-events-none absolute left-[18px] top-2 bottom-2 w-px bg-border sm:left-[22px]" />

        <SectionCard step={1} done={nameReady}>
          <StepName
            formId="details-name"
            onNext={(d) => report("name", d)}
            country={country}
            initialValue={formData.companyName}
            onReady={setNameReady}
          />
        </SectionCard>

        {!nameReady ? (
          <div
            data-neu="well"
            className="relative ml-9 flex items-start gap-2.5 rounded-xl border border-dashed border-border bg-muted/30 px-5 py-5 text-sm text-muted-foreground sm:ml-12"
          >
            <LockIcon className="mt-0.5 size-4 shrink-0" />
            <span>
              Run the availability check above to unlock SIC code, documents,
              director and package.
            </span>
          </div>
        ) : (
          <>
            <SectionCard step={2}>
              <StepSic
                formId="details-sic"
                onNext={(d) => report("sic", d)}
                country={country}
                initialCode={formData.sicCode}
                initialDescription={formData.sicDescription}
                initialWebsite={formData.website}
              />
            </SectionCard>

            <SectionCard step={3} done={docsReady}>
              <StepDocuments
                formId="details-documents"
                onNext={(d) => report("documents", d)}
                passportUrl={formData.passportUrl}
                bankStatementUrl={formData.bankStatementUrl}
                setIsUploading={setIsUploading}
                onFilesReady={setDocsReady}
              />
            </SectionCard>

            <SectionCard step={4}>
              <StepDirector
                formId="details-director"
                onNext={(d) => report("director", d)}
                initialValues={formData.director}
              />
            </SectionCard>

            <SectionCard step={5}>
              <StepPackage
                formId="details-package"
                onNext={(d) => report("package", d)}
                country={country}
                initialValue={formData.packageId}
              />
            </SectionCard>
          </>
        )}
      </div>

      {/* Action bar */}
      {nameReady && (
        <div className="sticky bottom-0 mt-6 flex items-center justify-end gap-4 rounded-xl border border-border bg-card/80 px-5 py-4 shadow-sm backdrop-blur">
          {!docsReady && (
            <span className="text-xs text-muted-foreground">
              Upload passport &amp; bank statement to continue.
            </span>
          )}
          <Button
            size="lg"
            onClick={handleContinue}
            disabled={isUploading || !docsReady}
          >
            {isUploading ? (
              <>
                <Loader2Icon className="mr-1 size-4 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                Continue to services
                <ChevronRightIcon className="ml-1 size-4" />
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * A numbered, carded section on the details timeline. The step component inside
 * keeps its own heading; the badge sits in the left rail.
 */
function SectionCard({
  step,
  done,
  children,
}: {
  step: number
  done?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="relative pl-9 sm:pl-12">
      <span
        className={`absolute left-0 top-5 flex size-9 items-center justify-center rounded-full border text-sm font-semibold shadow-sm transition-colors sm:size-11 ${
          done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-sky-500/30 bg-background text-sky-600 dark:text-sky-400"
        }`}
      >
        {done ? <CheckIcon className="size-4 sm:size-5" /> : step}
      </span>
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
        {children}
      </div>
    </div>
  )
}
