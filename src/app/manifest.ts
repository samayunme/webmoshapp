import type { MetadataRoute } from "next"

// Web app manifest — makes Webmosh installable as a PWA.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Webmosh",
    short_name: "Webmosh",
    description:
      "Form and manage your UK and US companies — incorporation, documents, compliance and finances in one dashboard.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["business", "finance", "productivity"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
