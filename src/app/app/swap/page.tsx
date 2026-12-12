import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CONVERSION_STATUS } from "@/lib/conversion";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Convert" };

export default async function ConvertPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="max-w-[64rem]">
      <PageHeader
        eyebrow="Convert"
        title="Conversions"
        description="Conversion is not available."
      />

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-[42rem]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink">Currency and asset conversion</h2>
              <span className="tag">Unavailable</span>
            </div>
            <p className="mt-3 text-[0.875rem] leading-relaxed text-ink-muted">{CONVERSION_STATUS.customerReason}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/app/send">Send instead</Link></Button>
            <Button asChild variant="outline"><Link href="/app/wallet">View balances</Link></Button>
          </div>
        </div>
      </section>

    </div>
  );
}
