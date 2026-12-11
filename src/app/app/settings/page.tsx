"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  BadgeCheck,
  Download,
  Laptop,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { countryName, isoCode } from "@/lib/geo";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { Note } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/components/wallet-context";
import { api } from "@/components/ui/client";
import { ThemeToggle } from "@/components/shell/theme-toggle";

type BIPEvent = Event & { prompt: () => Promise<void> };

const STATUS: Record<string, { label: string; cls: string }> = {
  verified: { label: "Verified", cls: "border-positive/30 text-positive" },
  pending: { label: "In review", cls: "border-warning/30 text-warning" },
  declined: { label: "Declined", cls: "border-negative/30 text-negative" },
  unverified: { label: "Not started", cls: "border-[var(--line)] text-ink-muted" },
};

export default function SettingsPage() {
  const router = useRouter();
  const { wallet, reload } = useWallet();
  const { theme, setTheme } = useTheme();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [kycMsg, setKycMsg] = useState<string | null>(null);
  const [kycError, setKycError] = useState<string | null>(null);
  const [install, setInstall] = useState<BIPEvent | null>(null);
  const ios = useSyncExternalStore(
    () => () => {},
    () => /iphone|ipad|ipod/i.test(navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (new URLSearchParams(window.location.search).get("kyc") === "return") {
      api("/api/kyc")
        .then(() => {
          setKycMsg("We're checking your verification status. This can take a few seconds.");
          return reload();
        })
        .catch(() => {});
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [reload]);

  const user = wallet?.user;
  const kyc = user?.kycStatus ?? "unverified";
  const st = STATUS[kyc] ?? STATUS.unverified;

  async function startKyc() {
    setBusy(true);
    setKycError(null);
    try {
      const r = await api<{ hostedUrl?: string }>("/api/kyc", { method: "POST", body: {} });
      if (r.hostedUrl) {
        window.location.href = r.hostedUrl;
        return;
      }
      setKycMsg("Verification submitted.");
      await reload();
    } catch (e) {
      setKycError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut(all = false) {
    setSigningOut(true);
    try {
      await api(all ? "/api/auth/logout-all" : "/api/auth/logout", { method: "POST", body: {} });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Settings" title="Account" description="Profile, verification, security and appearance." />

      <div className="grid gap-6 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
        <aside className="space-y-6 lg:sticky lg:top-24">
          <section className="bg-[var(--bank-card-primary)] p-6 text-[var(--bank-text-main)]">
            <div className="flex items-start justify-between gap-4">
              <span className="flex h-12 w-12 items-center justify-center border border-[rgba(199,203,184,0.28)] font-mono text-[0.8125rem] font-medium text-[var(--bank-text-main)]">
                {(user?.fullName ?? "D").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
              </span>
              <span className={cn("tag border-[rgba(199,203,184,0.3)] text-[var(--bank-text-main)]", kyc === "verified" && "border-[var(--bank-cta-bg)]")}>
                {kyc === "verified" ? <BadgeCheck size={11} /> : null}{st.label}
              </span>
            </div>

            <h2 className="mt-6 font-display text-[1.75rem] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--bank-text-main)]">{user?.fullName ?? "—"}</h2>
            <div className="mt-1.5 text-[0.8125rem] text-[rgba(199,203,184,0.7)]">{user?.email}</div>

            <dl className="mt-6 divide-y divide-[rgba(199,203,184,0.16)] border-t border-[rgba(199,203,184,0.16)]">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">Handle</dt>
                <dd className="font-mono text-[0.6875rem] text-[var(--bank-text-main)]">@{user?.tag ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">Region</dt>
                <dd className="font-mono text-[0.6875rem] text-[var(--bank-text-main)]">{user ? `${isoCode(user.country)} · ${countryName(user.country)}` : ""}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">Member since</dt>
                <dd className="font-mono text-[0.6875rem] text-[var(--bank-text-main)]">{BRAND.founded}</dd>
              </div>
            </dl>
          </section>

          <section className="panel p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} className="text-[var(--bank-prestige-accent)]" />
              <div className="eyebrow">Current session</div>
            </div>
            <p className="mt-3 text-[0.75rem] leading-relaxed text-ink-muted">Signed in in this browser with a secure session cookie.</p>
            <div className="mt-4 flex flex-col gap-2 border-t border-[var(--line)] pt-4">
              <Button variant="outline" size="sm" onClick={() => signOut(true)} loading={signingOut}>
                Sign out of all devices
              </Button>
              <Button variant="ghost" size="sm" onClick={() => signOut(false)}>
                <LogOut size={14} /> Sign out
              </Button>
            </div>
          </section>
        </aside>

        <div className="min-w-0 space-y-6">
          <section className="panel p-5 sm:p-6">
            <SectionHeader
              title="Identity verification"
              description="Required for receiving accounts and withdrawals."
              action={<span className={cn("tag", st.cls)}>{st.label}</span>}
            />
            <div className="mt-5 border-t border-[var(--line)] pt-5">
              {kyc === "verified" ? (
                <Note tone="positive" title="Verified">
                  Your identity has been approved. Some destinations may require additional information.
                </Note>
              ) : wallet?.capabilities.kyc ? (
                <>
                  <p className="text-[0.8125rem] leading-relaxed text-ink-muted">
                    Complete verification in a secure hosted flow. Your status updates automatically once approved.
                  </p>
                  {kycMsg ? <div className="mt-4"><Note tone="neutral">{kycMsg}</Note></div> : null}
                  {kycError ? <div className="mt-4"><Note tone="negative" title="Verification couldn't start">{kycError}</Note></div> : null}
                  <Button onClick={startKyc} loading={busy} className="mt-5">
                    {kyc === "pending" ? "Continue verification" : "Start verification"}
                  </Button>
                </>
              ) : (
                <div className="space-y-4">
                  <p className="text-[0.8125rem] leading-relaxed text-ink-muted">
                    Identity verification isn&apos;t available on this account right now. Contact support and we&apos;ll help you complete it.
                  </p>
                  <Button asChild variant="outline">
                    <a href={`mailto:${BRAND.supportEmail}`}><Mail size={14} /> Contact support</a>
                  </Button>
                </div>
              )}
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionHeader title="Security" description="Session and access controls." />
            <div className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              <div className="flex items-center justify-between gap-4 py-4">
                <div className="flex items-start gap-3">
                  <Laptop size={15} className="mt-0.5 text-ink-muted" />
                  <div>
                    <div className="text-[0.8125rem] font-semibold text-ink">Current session</div>
                    <div className="mt-0.5 text-[0.75rem] text-ink-muted">Signed in in this browser · secure session cookie</div>
                  </div>
                </div>
                <span className="tag border-positive/30 text-positive">Active</span>
              </div>
            </div>
            <p className="mt-4 text-[0.6875rem] leading-relaxed text-ink-faint">
              Signing out of all devices revokes every active session for your account.
            </p>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionHeader title="Appearance" description="Light or dark, following your system if you prefer." action={<ThemeToggle />} />
            <div className="mt-5 grid grid-cols-3 gap-2">
              {[
                { id: "light", label: "Light", icon: Sun },
                { id: "dark", label: "Dark", icon: Moon },
                { id: "system", label: "System", icon: Monitor },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  aria-pressed={theme === t.id}
                  className={cn(
                    "flex flex-col items-center gap-2 border p-3 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] transition-colors",
                    theme === t.id
                      ? "border-[var(--bank-card-primary)] bg-[var(--surface-2)] text-ink"
                      : "border-[var(--line)] text-ink-muted hover:bg-[var(--surface-2)]",
                  )}
                >
                  <t.icon size={15} />
                  {t.label}
                </button>
              ))}
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionHeader title="Install the app" description="DamFi can be added to your home screen." />
            <div className="mt-4 border-t border-[var(--line)] pt-4">
              {install ? (
                <Button
                  onClick={async () => {
                    await install.prompt();
                    setInstall(null);
                  }}
                >
                  <Download size={15} /> Install DamFi
                </Button>
              ) : ios ? (
                <p className="text-[0.8125rem] leading-relaxed text-ink-muted">
                  In Safari, open the Share sheet and choose <span className="font-semibold text-ink-2">Add to Home Screen</span>.
                </p>
              ) : (
                <p className="text-[0.8125rem] leading-relaxed text-ink-muted">
                  Open this site in Chrome or Edge and choose <span className="font-semibold text-ink-2">Install app</span> from the browser menu.
                </p>
              )}
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionHeader title="Support" description="We're here to help with your account." action={<Palette size={15} className="text-ink-muted" />} />
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--line)] pt-4">
              <Button asChild variant="outline" size="sm">
                <a href={`mailto:${BRAND.supportEmail}`}><Mail size={14} /> Contact support</a>
              </Button>
            </div>
          </section>

          <section className="flex flex-col items-start justify-between gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted"><ShieldCheck size={13} /> {BRAND.parentLegal}</div>
              <p className="mt-1.5 max-w-lg text-[0.6875rem] leading-relaxed text-ink-faint">{BRAND.disclaimer}</p>
            </div>
            <Button asChild variant="ghost" size="sm"><a href={`mailto:${BRAND.legalEmail}`}>Legal</a></Button>
          </section>
        </div>
      </div>
    </div>
  );
}
