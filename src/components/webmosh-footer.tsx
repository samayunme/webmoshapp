"use client"

import Image from "next/image"
import { ChevronUpIcon } from "lucide-react"

const COLUMNS: { heading: string; links: [string, string][] }[] = [
  {
    heading: "Development",
    links: [
      [
        "WordPress Development",
        "https://webmosh.com/services/wordpress-development",
      ],
      ["Custom Website", "https://webmosh.com/services/custom-website"],
      ["Web Applications", "https://webmosh.com/services/web-applications"],
    ],
  },
  {
    heading: "Formation",
    links: [
      ["US LLC", "https://webmosh.com/services/us-llc"],
      ["UK LTD", "https://webmosh.com/services/uk-ltd"],
    ],
  },
  {
    heading: "Growth",
    links: [
      ["Marketing", "https://webmosh.com/services/marketing"],
      ["SEO", "https://webmosh.com/services/seo"],
    ],
  },
  {
    heading: "Finance",
    links: [
      ["Tax Return", "https://webmosh.com/services/tax-return"],
      ["Bookkeeping", "https://webmosh.com/services/bookkeeping"],
    ],
  },
  {
    heading: "Company",
    links: [
      ["About Us", "https://webmosh.com/about"],
      ["Packages & pricing", "https://webmosh.com/#pricing"],
      ["FAQ", "https://webmosh.com/#faq"],
      ["Contact", "https://webmosh.com/contact"],
      ["Login", "https://app.webmosh.com"],
    ],
  },
]

const CONTACT: { label: string; value: string; href?: string }[] = [
  {
    label: "Email",
    value: "info@webmosh.com",
    href: "mailto:info@webmosh.com",
  },
  { label: "Phone", value: "+880 1608 534154", href: "tel:+8801608534154" },
  {
    label: "WhatsApp",
    value: "+880 1608 534154",
    href: "https://wa.me/8801608534154",
  },
  { label: "Hours", value: "Mon–Fri, 09:00–18:00 GMT" },
]

const ext = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const

export function WebmoshFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-600">
      <div className="mx-auto w-full max-w-6xl px-4 py-12">
        <div className="flex flex-col gap-12 lg:flex-row lg:justify-between">
          {/* Brand + contact */}
          <div className="max-w-sm">
            <a
              href="https://webmosh.com"
              {...ext}
              className="inline-flex items-center gap-2.5"
            >
              <Image
                src="/logo.png"
                alt="Webmosh"
                width={40}
                height={40}
                className="size-9 object-contain"
              />
              <span className="leading-tight">
                <span className="block text-lg font-bold uppercase tracking-tight text-slate-900">
                  Webmosh
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Formation &amp; Digital
                </span>
              </span>
            </a>

            <p className="mt-5 text-sm leading-relaxed text-slate-500">
              Marketing, optimization, UK &amp; US company formation, business
              taxes, business website &amp; hosting — all in one place you can
              trust.
            </p>

            <dl className="mt-6">
              {CONTACT.map((c) => (
                <div
                  key={c.label}
                  className="flex items-center gap-4 border-b border-slate-200 py-2.5"
                >
                  <dt className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {c.label}
                  </dt>
                  <dd className="text-sm text-slate-700">
                    {c.href ? (
                      <a
                        href={c.href}
                        {...(c.href.startsWith("http") ? ext : {})}
                        className="hover:text-slate-900 hover:underline"
                      >
                        {c.value}
                      </a>
                    ) : (
                      c.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-5">
            {COLUMNS.map((col) => (
              <div key={col.heading}>
                <p className="mb-3 text-sm font-bold text-slate-900">
                  {col.heading}
                </p>
                <ul className="space-y-2.5">
                  {col.links.map(([text, href]) => (
                    <li key={text}>
                      <a
                        href={href}
                        {...ext}
                        className="text-sm text-slate-500 transition-colors hover:text-slate-900"
                      >
                        {text}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Disclaimer */}
        <p className="mt-12 border-t border-slate-200 pt-6 text-xs leading-relaxed text-slate-400">
          WEBMOSH is not a law firm and is not a licensed tax adviser.
          Everything on this website, and anything we send you by email,
          WhatsApp, social media or any other channel, is general information
          and not legal, tax or financial advice for your circumstances.
          Statutory accounts and tax returns are prepared and filed with
          licensed accountants in the relevant jurisdiction. By using this
          website and our services you agree to our{" "}
          <a
            href="https://webmosh.com/terms"
            {...ext}
            className="underline hover:text-slate-600"
          >
            Terms &amp; Conditions
          </a>{" "}
          and{" "}
          <a
            href="https://webmosh.com/privacy-policy"
            {...ext}
            className="underline hover:text-slate-600"
          >
            Privacy Policy
          </a>
          .
        </p>

        {/* Bottom bar */}
        <div className="mt-6 flex flex-col items-center gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <a
              href="https://webmosh.com/terms"
              {...ext}
              className="hover:text-slate-900"
            >
              Terms &amp; Conditions
            </a>
            <a
              href="https://webmosh.com/refund-policy"
              {...ext}
              className="hover:text-slate-900"
            >
              Refund Policy
            </a>
            <a
              href="https://webmosh.com/privacy-policy"
              {...ext}
              className="hover:text-slate-900"
            >
              Privacy Policy
            </a>
          </div>
          <p className="text-slate-400">
            © {new Date().getFullYear()} WEBMOSH. All rights reserved.
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="inline-flex items-center gap-1 hover:text-slate-900"
          >
            Back to top
            <ChevronUpIcon className="size-3.5" />
          </button>
        </div>
      </div>
    </footer>
  )
}
