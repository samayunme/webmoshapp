"use client"

import { useRef, useState } from "react"
import { useParams } from "next/navigation"
import { trpc } from "@/lib/trpc/client"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  FileTextIcon,
  ExternalLinkIcon,
  CheckCircle2Icon,
  XCircleIcon,
  ClockIcon,
  AlertCircleIcon,
  UploadIcon,
} from "lucide-react"
import { BrandLoader } from "@/components/brand-loader"

const statusConfig = {
  requested: {
    label: "Requested",
    icon: ClockIcon,
    variant: "secondary" as const,
  },
  submitted: {
    label: "Submitted",
    icon: ClockIcon,
    variant: "outline" as const,
  },
  approved: {
    label: "Approved",
    icon: CheckCircle2Icon,
    variant: "default" as const,
  },
  rejected: {
    label: "Rejected",
    icon: XCircleIcon,
    variant: "destructive" as const,
  },
}

function StatusBadge({ status }: { status: string }) {
  const config =
    statusConfig[status as keyof typeof statusConfig] ?? statusConfig.submitted
  const Icon = config.icon

  return (
    <Badge variant={config.variant}>
      <Icon />
      {config.label}
    </Badge>
  )
}

export default function DocumentsPage() {
  const params = useParams()
  const companyId =
    typeof params?.companyId === "string" ? params.companyId : ""
  const utils = trpc.useUtils()

  const [uploading, setUploading] = useState<Record<string, boolean>>({})

  const { data: org, isLoading } = trpc.companies.getOverview.useQuery(
    { orgId: companyId },
    { enabled: !!companyId },
  )

  const uploadDoc = trpc.companies.submitDocument.useMutation({
    onSuccess: () => utils.companies.getOverview.invalidate(),
  })

  const handleUpload = async (docId: string, file: File) => {
    setUploading((prev) => ({ ...prev, [docId]: true }))
    try {
      const fd = new FormData()
      fd.append("document", file)

      const res = await fetch("/api/upload", { method: "POST", body: fd })
      if (!res.ok) throw new Error("Upload failed")

      const data: { files: { name: string; url: string }[] } = await res.json()
      const uploaded = data.files?.[0]
      if (!uploaded?.url) throw new Error("No URL returned")

      await uploadDoc.mutateAsync({
        organizationId: companyId,
        documentId: docId,
        fileUrl: uploaded.url,
      })
    } catch {
      // error handled by UI state
    } finally {
      setUploading((prev) => ({ ...prev, [docId]: false }))
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <BrandLoader />
      </div>
    )
  }

  if (!org) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">Organization not found.</p>
      </div>
    )
  }

  const documents = org.documents ?? []

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Documents
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Documents for {org.name}.
        </p>
      </div>

      {documents.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16">
            <FileTextIcon className="size-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              No documents uploaded yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              uploading={uploading[doc.id] ?? false}
              onUploadFile={(file) => handleUpload(doc.id, file)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function DocumentCard({
  doc,
  uploading,
  onUploadFile,
}: {
  doc: {
    id: string
    name: string
    value: string | null
    status: string
    rejectReason: string | null
    requestReason: string | null
    createdAt: Date
  }
  uploading: boolean
  onUploadFile: (file: File) => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const needsAction = doc.status === "requested" || doc.status === "rejected"

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onUploadFile(file)
      e.target.value = ""
    }
  }

  const uploadButton = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        className="hidden"
        onChange={handleFilePick}
      />
      <Button
        variant="outline"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
      >
        {uploading ? (
          <>
            <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Uploading…
          </>
        ) : (
          <>
            <UploadIcon className="size-3" />
            Upload file
          </>
        )}
      </Button>
    </>
  )

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
        <div className="flex items-start gap-3 pt-1">
          <FileTextIcon className="size-5 shrink-0 text-sky-500" />
          <div>
            <CardTitle className="text-base">{doc.name}</CardTitle>
          </div>
        </div>
        <StatusBadge status={doc.status} />
      </CardHeader>
      <CardContent>
        {doc.status === "rejected" && doc.rejectReason && (
          <p className="flex items-center gap-1.5 text-xs text-red-500">
            <AlertCircleIcon className="size-3" />
            {doc.rejectReason}
          </p>
        )}

        {doc.status === "submitted" && (
          <p className="text-xs text-muted-foreground">
            Document pending review by admin.
          </p>
        )}

        {doc.status === "requested" && (
          <p className="text-xs text-muted-foreground">
            {doc.requestReason ??
              "This document has been requested. Please upload it below."}
          </p>
        )}
      </CardContent>
      <CardFooter className="flex items-center justify-between border-t border-border pt-4">
        {doc.status === "requested" && !doc.value ? (
          uploadButton
        ) : (
          <>
            <div className="text-xs text-muted-foreground">
              Uploaded {new Date(doc.createdAt).toLocaleDateString()}
            </div>
            <div className="flex items-center gap-2">
              {doc.value && (
                <Button variant="outline" asChild>
                  <a href={doc.value} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="size-3" />
                    View file
                  </a>
                </Button>
              )}
              {needsAction && uploadButton}
            </div>
          </>
        )}
      </CardFooter>
    </Card>
  )
}
