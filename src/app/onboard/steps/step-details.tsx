"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { ChevronRightIcon, Loader2Icon, LockIcon } from "lucide-react"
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
    <div className="space-y-10">
      <StepName
        formId="details-name"
        onNext={(d) => report("name", d)}
        country={country}
        initialValue={formData.companyName}
        onReady={setNameReady}
      />

      {!nameReady ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
          <LockIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            Check that your company name is available to continue with SIC code,
            documents, director and package.
          </span>
        </div>
      ) : (
        <>
          <div className="border-t border-border" />
          <StepSic
            formId="details-sic"
            onNext={(d) => report("sic", d)}
            country={country}
            initialCode={formData.sicCode}
            initialDescription={formData.sicDescription}
            initialWebsite={formData.website}
          />

          <div className="border-t border-border" />
          <StepDocuments
            formId="details-documents"
            onNext={(d) => report("documents", d)}
            passportUrl={formData.passportUrl}
            bankStatementUrl={formData.bankStatementUrl}
            setIsUploading={setIsUploading}
            onFilesReady={setDocsReady}
          />

          <div className="border-t border-border" />
          <StepDirector
            formId="details-director"
            onNext={(d) => report("director", d)}
            initialValues={formData.director}
          />

          <div className="border-t border-border" />
          <StepPackage
            formId="details-package"
            onNext={(d) => report("package", d)}
            country={country}
            initialValue={formData.packageId}
          />

          <div className="flex items-center justify-end gap-3 border-t border-border pt-6">
            {!docsReady && (
              <span className="text-xs text-muted-foreground">
                Upload passport &amp; bank statement to continue.
              </span>
            )}
            <Button
              onClick={handleContinue}
              disabled={isUploading || !docsReady}
            >
              {isUploading ? (
                <>
                  <Loader2Icon className="mr-1 size-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  Continue
                  <ChevronRightIcon className="ml-1 size-4" />
                </>
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
