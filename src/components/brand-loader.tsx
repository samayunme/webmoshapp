import { useId } from "react"
import styles from "./brand-loader.module.css"

/**
 * Webmosh loading indicator: the "W" mark drawn as a faint track while its
 * four strokes slide in and out in logo blue. `size="sm"` is for loaders
 * inside a section or card; the default is for full-page loading screens.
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
  // Clip-path ids must be unique per instance (several loaders can be on
  // screen at once).
  const id = useId().replace(/:/g, "")
  const c = (n: string) => `bl-${id}-${n}`

  return (
    <div
      role="status"
      className={[styles.root, size === "sm" ? styles.sm : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      <svg
        className={styles.mark}
        viewBox="223 223 1600 1600"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={c("u")}>
            <path d="M545.1 405.2L267 1643L1025.7 1643L1249.3 722.2L953.5 718.6L777.5 1417.8L617.2 1416L858.5 410.4Z" />
          </clipPath>
          <clipPath id={c("i")}>
            <path d="M1780.9 405.4L1493.9 405.4L1194.7 1643L1485.2 1643Z" />
          </clipPath>
          <clipPath id={c("0")}>
            <path d="M200 390L863.4 390L558.7 1660L200 1660Z" />
          </clipPath>
          <clipPath id={c("1")}>
            <path d="M597.4 1415L798.2 1415L736.5 1660L538.7 1660Z" />
          </clipPath>
          <clipPath id={c("2")}>
            <path d="M958.2 700L1300 700L1300 1660L716.5 1660Z" />
          </clipPath>
        </defs>
        <path
          className={styles.track}
          d="M545.1 405.2L267 1643L1025.7 1643L1249.3 722.2L953.5 718.6L777.5 1417.8L617.2 1416L858.5 410.4ZM1780.9 405.4L1493.9 405.4L1194.7 1643L1485.2 1643Z"
        />
        <g className={styles.pulse}>
          <g clipPath={`url(#${c("u")})`}>
            <g clipPath={`url(#${c("0")})`}>
              <path
                className={`${styles.w} ${styles.w0}`}
                d="M200 403L1000 403L1000 1644L200 1644Z"
              />
            </g>
            <g clipPath={`url(#${c("1")})`}>
              <path
                className={`${styles.w} ${styles.w1}`}
                d="M597 1396L808 1396L741.5 1660L533.7 1660Z"
              />
            </g>
            <g clipPath={`url(#${c("2")})`}>
              <path
                className={`${styles.w} ${styles.w2}`}
                d="M600 714L1300 714L1300 1644L600 1644Z"
              />
            </g>
          </g>
          <g clipPath={`url(#${c("i")})`}>
            <path
              className={`${styles.w} ${styles.w3}`}
              d="M1100 403L1850 403L1850 1644L1100 1644Z"
            />
          </g>
        </g>
      </svg>
      <span className={styles.srOnly}>{label}</span>
    </div>
  )
}
