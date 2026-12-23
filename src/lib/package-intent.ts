/**
 * A package picked on the marketing site (webmosh.com). The site links to
 * `/onboard?country=us&package=growth`. The choice is saved in localStorage so
 * it survives the Google sign-in round trip, and onboarding uses it to
 * pre-select the country and package.
 */

const KEY = "webmosh:package-intent"
/** Ignore a choice older than this, so a stale click can't surprise anyone. */
const MAX_AGE_MS = 2 * 60 * 60 * 1000

export type PackageIntent = {
  country: "us" | "uk"
  /** Package keyword from the site, e.g. "starter", "growth", "premium". */
  package: string
}

type Stored = PackageIntent & { at: number }

/** Save `?country=…&package=…` from the current URL, if present and valid. */
export function capturePackageIntent(search: string) {
  if (typeof window === "undefined") return
  const params = new URLSearchParams(search)
  const country = params.get("country")?.toLowerCase()
  const pkg = params
    .get("package")
    ?.toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
  if ((country !== "us" && country !== "uk") || !pkg) return
  try {
    const value: Stored = { country, package: pkg.slice(0, 40), at: Date.now() }
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage blocked (private mode etc.): nothing to remember.
  }
}

export function readPackageIntent(): PackageIntent | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Stored>
    if (
      (v.country !== "us" && v.country !== "uk") ||
      typeof v.package !== "string" ||
      typeof v.at !== "number" ||
      Date.now() - v.at > MAX_AGE_MS
    ) {
      localStorage.removeItem(KEY)
      return null
    }
    return { country: v.country, package: v.package }
  } catch {
    return null
  }
}

export function clearPackageIntent() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}

/**
 * Find the package whose title contains the keyword as a whole word, e.g.
 * "growth" → "US LLC Growth Package". Falls back to an exact id match.
 */
export function matchPackage<
  T extends { id: string; title: string; country: string },
>(packages: T[], intent: PackageIntent): T | undefined {
  const inCountry = packages.filter((p) => p.country === intent.country)
  const byId = inCountry.find((p) => p.id === intent.package)
  if (byId) return byId
  const word = new RegExp(`\\b${intent.package.replace(/-/g, "\\s+")}\\b`, "i")
  return inCountry.find((p) => word.test(p.title))
}
