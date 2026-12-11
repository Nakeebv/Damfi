import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND.product} — ${BRAND.tagline}`,
    short_name: BRAND.product,
    description: BRAND.description,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f6f5ef",
    theme_color: "#f6f5ef",
    categories: ["finance", "business", "productivity"],
    lang: "en",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Receive", short_name: "Receive", url: "/app/receive" },
      { name: "Send", short_name: "Send", url: "/app/send" },
      { name: "Activity", short_name: "Activity", url: "/app/activity" },
    ],
  };
}
