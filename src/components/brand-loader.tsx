import Image from "next/image"
import styles from "./brand-loader.module.css"

/**
 * Webmosh loading indicator: the login-page emblem with a logo-blue arc
 * spinning around it. `size="sm"` is for loaders inside a section or card;
 * the default is for full-page loading screens.
 */
export function BrandLoader({
  size = "page",
  label = "Loading",
  className,
}: {
  size?: "page" | "sm"
  label?: string
  className?: string
}) {
  return (
    <div
      role="status"
      className={[styles.root, size === "sm" ? styles.sm : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      <svg className={styles.arc} viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="47"
          fill="none"
          stroke="var(--bl-arc)"
          strokeWidth={size === "sm" ? 4 : 2.5}
          strokeLinecap="round"
          strokeDasharray="72 224"
        />
      </svg>
      <div className={styles.inner}>
        <Image
          src="/logo.png"
          alt=""
          width={46}
          height={46}
          className={styles.logo}
          priority
        />
      </div>
      <span className={styles.srOnly}>{label}</span>
    </div>
  )
}
