"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { Moon, Sun } from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { trpc } from "@/lib/trpc/client"
import styles from "./soft-auth.module.css"
import { BrandLoader } from "@/components/brand-loader"
import { capturePackageIntent, readPackageIntent } from "@/lib/package-intent"

/** Sign in and Join both run the same Google OAuth flow — Google creates the
 *  account on first use — so the tab only swaps the copy. */
const COPY = {
  signin: { title: "Welcome back", subtitle: "Sign in to your dashboard" },
  join: { title: "Create account", subtitle: "It takes ten seconds" },
} as const

type Tab = keyof typeof COPY

function GoogleIcon() {
  return (
    <svg className={styles.googleIcon} viewBox="0 0 24 24">
      <title>Google</title>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const { data: session, isPending } = authClient.useSession()
  const [signingIn, setSigningIn] = useState(false)
  const [tab, setTab] = useState<Tab>("signin")
  const claimInvite = trpc.freelancers.claimMyInvite.useMutation()
  const claimedRef = useRef(false)

  const { resolvedTheme, setTheme } = useTheme()
  // next-themes only knows the real theme after hydration, so hold the toggle
  // in its light position until then to keep server and client markup equal.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = mounted && resolvedTheme === "dark"

  // Package links from webmosh.com may land here directly; remember the pick.
  useEffect(() => {
    capturePackageIntent(window.location.search)
  }, [])

  useEffect(() => {
    if (isPending || !session) return
    const role = session.user?.role
    if (role === "admin") {
      router.push("/admin")
      return
    }
    if (role === "freelancer") {
      router.push("/freelancer")
      return
    }
    if (claimedRef.current) return
    claimedRef.current = true
    // Existing user signing in for the first time after being invited —
    // upgrade their role, then route based on what came back.
    claimInvite.mutate(undefined, {
      onSuccess: (result) => {
        if (result.role === "freelancer") {
          router.push("/freelancer")
        } else {
          router.push(readPackageIntent() ? "/onboard" : "/dashboard")
        }
      },
      onError: () =>
        router.push(readPackageIntent() ? "/onboard" : "/dashboard"),
    })
  }, [session, isPending, router, claimInvite])

  const handleGoogleSignIn = async () => {
    setSigningIn(true)
    await authClient.signIn.social({ provider: "google" })
  }

  if (isPending) {
    return (
      <div className={styles.root}>
        <BrandLoader />
      </div>
    )
  }

  if (session) return null

  const copy = COPY[tab]

  return (
    <div className={styles.root}>
      {/* Light / dark switch */}
      <div className={styles.toggleRow}>
        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className={styles.themeToggle}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={isDark}
        >
          <span
            className={`${styles.themeKnob} ${isDark ? styles.themeKnobRight : ""}`}
          >
            {isDark ? <Moon size={16} /> : <Sun size={16} />}
          </span>
        </button>
      </div>

      <main className={styles.card}>
        {/* Sign in / Join — same OAuth action, different copy */}
        <div className={styles.segment}>
          <span
            className={`${styles.segmentThumb} ${tab === "join" ? styles.segmentThumbRight : ""}`}
            aria-hidden="true"
          />
          {(["signin", "join"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className={`${styles.segmentBtn} ${tab === key ? styles.segmentBtnActive : ""}`}
            >
              {key === "signin" ? "Sign in" : "Join"}
            </button>
          ))}
        </div>

        {/* Brand emblem — the logo-blue arc sweeps while the redirect is in flight */}
        <div className={styles.emblem}>
          {signingIn && (
            <svg
              className={styles.emblemArc}
              viewBox="0 0 100 100"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r="47"
                fill="none"
                stroke="var(--sa-brand)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="72 224"
              />
            </svg>
          )}
          <div className={styles.emblemInner}>
            <Image
              src="/logo.png"
              alt="Webmosh"
              width={46}
              height={46}
              className={styles.emblemLogo}
              priority
            />
          </div>
        </div>

        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.subtitle}>{copy.subtitle}</p>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className={styles.googleBtn}
        >
          <GoogleIcon />
          {signingIn ? "Redirecting…" : "Continue with Google"}
        </button>

        <p className={styles.terms}>
          By continuing, you agree to our{" "}
          <a
            href="https://webmosh.com/trams-and-conditions/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Terms
          </a>{" "}
          and{" "}
          <a
            href="https://webmosh.com/privacy-policy/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Policy
          </a>
          .
        </p>
      </main>

      <p className={styles.trust}>
        Trusted by founders —{" "}
        <span className={styles.trustStrong}>400+ companies formed</span>
      </p>
    </div>
  )
}
