import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  // Disabled to cut peak build memory on the deploy server (was OOM-killing
  // `next build`). Purely a build/perf lever — no functional change. Re-enable
  // once the server has more RAM/swap.
  reactCompiler: false,
  // Keep Prisma + the pg adapter as native Node requires. Without this,
  // Turbopack bundles @prisma/adapter-pg and the generated client, then
  // mangles their external `pg` / `@prisma/client` requires into
  // unresolvable hashed names (e.g. `pg-587764f78a6c7a9c`).
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg", "prisma"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nobody can embed the app in a frame (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
          // Browsers must not guess file types (stops disguised scripts).
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Don't leak page URLs (which contain IDs) to other sites.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Always use HTTPS once a browser has visited.
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
