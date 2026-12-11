/**
 * Single source of truth for the DamFi identity.
 * DamFi is a product of Damcospace. Rename or recolour it here — never in pages.
 */

export const BRAND = {
  product: "DamFi",
  wordmark: "DamFi",
  parent: "Damcospace",
  parentLegal: "DAMCOSPACE",
  /** Primary brand line. Keep this hierarchy consistent everywhere. */
  tagline: "Your money. Your world.",
  subTagline: "Receive globally. Spend locally.",
  proposition:
    "One account for receiving USD and EUR, holding digital assets, sending money across borders and settling locally.",
  description:
    "Receive USD and EUR, hold digital dollars and crypto, send money across borders and settle locally from one account. DamFi is a product of Damcospace.",
  attribution: "DamFi is a product of Damcospace.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@damcospace.com",
  legalEmail: process.env.NEXT_PUBLIC_LEGAL_EMAIL || "legal@damcospace.com",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  founded: 2026,
  colors: {
    canvas: "#0f1f17",
    forest: "#1e3a2e",
    secondary: "#3d4337",
    bone: "#c7cbb8",
    prestige: "#6b7f67",
    paper: "#f6f5ef",
  },
  disclaimer:
    "DamFi is a financial technology product of Damcospace, not a bank. Receiving accounts, payouts and identity verification are provided by licensed partners. Availability depends on your country and completed verification.",
} as const;

/** Primary in-product navigation. Order follows the money lifecycle. */
export const APP_NAV = [
  { href: "/app", label: "Overview", icon: "overview" },
  { href: "/app/wallet", label: "Balances", icon: "wallet" },
  { href: "/app/receive", label: "Receive", icon: "receive" },
  { href: "/app/send", label: "Send", icon: "send" },
  { href: "/app/swap", label: "Convert", icon: "swap" },
  { href: "/app/bills", label: "Bills", icon: "bills" },
  { href: "/app/activity", label: "Activity", icon: "activity" },
] as const;

export type BrandMarkTone = "default" | "inverse" | "mono";
