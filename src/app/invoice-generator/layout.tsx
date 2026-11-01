import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Free Invoice Generator",
  description:
    "Create a professional invoice in seconds and download it as a PDF — free, no sign-up required.",
  openGraph: {
    title: "Free Invoice Generator · Webmosh",
    description:
      "Create a professional invoice in seconds and download it as a PDF — free, no sign-up required.",
  },
}

export default function InvoiceGeneratorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
