"use client"

import { useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { trpc } from "@/lib/trpc/client"
import { BrandLoader } from "@/components/brand-loader"

export default function CompanyScopedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const params = useParams()
  const companyId =
    typeof params?.companyId === "string" ? params.companyId : undefined
  const { data: companies, isLoading } = trpc.companies.myCompanies.useQuery()

  const notAMember =
    !isLoading && companies !== undefined && companyId
      ? !companies.some((c) => c.id === companyId)
      : false

  useEffect(() => {
    if (notAMember) {
      router.replace("/companies")
    }
  }, [notAMember, router])

  if (isLoading || notAMember) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <BrandLoader size="sm" />
      </div>
    )
  }

  return <>{children}</>
}
