"use client";

import { UnavailableFeature } from "@/components/unavailable-feature";

export default function BillsPage() {
  return (
    <UnavailableFeature
      index="04"
      eyebrow="Bills"
      title="Pay bills"
      description="Pay everyday bills from your account."
      heading="Bill payments aren't available on this account."
      body="Contact support if you believe this is a mistake. We'll help you with the next step."
      links={[
        { href: "/app/wallet", label: "View all balances" },
        { href: "/app/send", label: "Send money" },
        { href: "/app/receive", label: "Receive money" },
      ]}
    />
  );
}
