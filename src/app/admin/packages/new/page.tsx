"use client"

import { useRouter } from "next/navigation"
import { trpc } from "@/lib/trpc/client"
import { Button } from "@/components/ui/button"
import { PackageForm } from "@/components/package-form"
import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"

export default function NewPackagePage() {
  const router = useRouter()
  const utils = trpc.useUtils()

  const createPkg = trpc.packages.create.useMutation({
    onSuccess: () => {
      utils.packages.list.invalidate()
      router.push("/admin/packages")
    },
  })

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild className="size-8">
          <Link href="/admin/packages">
            <ArrowLeftIcon className="size-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            New Package
          </h1>
        </div>
      </div>

      <PackageForm
        submitLabel="Create Package"
        loading={createPkg.isPending}
        onSubmit={(data) => createPkg.mutate(data)}
        onCancel={() => router.back()}
      />
    </div>
  )
}
