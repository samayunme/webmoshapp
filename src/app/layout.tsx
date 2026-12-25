import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono, Inter } from "next/font/google"
import "./globals.css"
import "./neu-theme.css"
import "./board-theme.css"
import { cn } from "@/lib/utils"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { TrpcProvider } from "@/lib/trpc/provider"
import { ServiceWorkerRegister } from "@/components/service-worker-register"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const siteUrl =
  process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? "https://webmosh.com"

const description =
  "Webmosh helps you form and manage your UK and US companies online — fast incorporation, document handling, compliance deadlines, and ongoing filings in one dashboard."

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "WEBMOSH - Marketing, Optimization, Solutions, Hosting",
    template: "%s · WEBMOSH",
  },
  description,
  applicationName: "Webmosh",
  keywords: [
    "company formation",
    "UK company registration",
    "US company registration",
    "incorporate a company",
    "Companies House",
    "LLC formation",
    "business registration",
    "Webmosh",
  ],
  authors: [{ name: "Webmosh" }],
  creator: "Webmosh",
  publisher: "Webmosh",
  openGraph: {
    type: "website",
    siteName: "Webmosh",
    title: "WEBMOSH - Marketing, Optimization, Solutions, Hosting",
    description,
    url: siteUrl,
    images: [{ url: "/logo.png", width: 500, height: 500, alt: "Webmosh" }],
  },
  twitter: {
    card: "summary",
    title: "WEBMOSH - Marketing, Optimization, Solutions, Hosting",
    description,
    images: ["/logo.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.png",
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Webmosh",
    statusBarStyle: "default",
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // next-themes writes the theme class and color-scheme onto <html> from a
    // blocking script before React hydrates, so the server markup can never
    // match. Suppressing here is the documented way to allow that one diff.
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "h-full",
        "antialiased",
        geistSans.variable,
        geistMono.variable,
        "font-sans",
        inter.variable,
      )}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <TooltipProvider>
            <TrpcProvider>{children}</TrpcProvider>
          </TooltipProvider>
        </ThemeProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
