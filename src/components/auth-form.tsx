"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { countryName, isoCode } from "@/lib/geo";
import { loginSchema, signupSchema } from "@/lib/validation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Note } from "@/components/states";
import { api } from "@/components/ui/client";

const COUNTRIES = ["NG", "GH", "KE", "ZA", "GB", "US", "CA", "DE", "FR", "AE", "IN", "BR", "MX", "PH", "SG", "AU"];

type SignupInput = z.input<typeof signupSchema>;
type LoginInput = z.input<typeof loginSchema>;

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<SignupInput>({
    resolver: zodResolver(signup ? signupSchema : loginSchema) as never,
    defaultValues: { fullName: "", email: "", password: "", country: "NG" },
    mode: "onTouched",
  });

  async function submit(values: SignupInput) {
    setError(null);
    try {
      await api(`/api/auth/${mode}`, {
        body: signup
          ? { fullName: values.fullName, email: values.email, password: values.password, country: values.country }
          : { email: values.email, password: values.password },
      });
      router.replace("/app");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const errs = form.formState.errors;

  return (
    <div className="grid min-h-dvh bg-[var(--canvas)] lg:grid-cols-[1.02fr_0.98fr]">
      {/* Editorial panel */}
      <div className="relative hidden flex-col justify-between bg-[var(--bank-card-primary)] p-10 text-[var(--bank-text-main)] lg:flex xl:p-14">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label={BRAND.product}><Logo size={27} showParent tone="bone" /></Link>
          <span className="font-mono text-[0.5rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">
            {signup ? "Open an account" : "Client access"}
          </span>
        </div>

        <div className="max-w-[31rem]">
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-[rgba(199,203,184,0.72)]">Global money account</div>
          <h1 className="mt-6 font-display text-[clamp(3rem,2.2rem+2.6vw,4.6rem)] font-semibold leading-[0.96] tracking-[-0.04em] text-[var(--bank-text-main)]">
            Your money.
            <br />
            <em className="font-normal italic text-[var(--bank-cta-bg)]">Your world.</em>
          </h1>
          <p className="mt-6 max-w-[26rem] text-[0.9375rem] leading-relaxed text-[rgba(199,203,184,0.72)]">
            Receive globally. Spend locally. One account for international receiving, digital assets and local settlement.
          </p>

          <dl className="mt-10 divide-y divide-[rgba(199,203,184,0.16)] border-t border-[rgba(199,203,184,0.16)]">
            {[
              ["Receive", "USD and EUR details in your name."],
              ["Hold", "Fiat, digital dollars and crypto in one ledger."],
              ["Settle", "Local bank and mobile-money payouts."],
            ].map(([k, v], i) => (
              <div key={k} className="grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-4 py-4">
                <dt className="font-mono text-[0.5rem] uppercase tracking-[0.14em] text-[rgba(199,203,184,0.72)]">0{i + 1}</dt>
                <dd>
                  <div className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">{k}</div>
                  <div className="mt-1 text-[0.8125rem] leading-relaxed text-[rgba(199,203,184,0.76)]">{v}</div>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex items-start gap-2 text-[0.625rem] leading-relaxed text-[rgba(199,203,184,0.72)]">
          <ShieldCheck size={13} className="mt-0.5 shrink-0" />
          <p className="max-w-sm">{BRAND.disclaimer}</p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-12">
        <div className="mx-auto w-full max-w-[26rem]">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" aria-label={BRAND.product}><Logo size={26} showParent /></Link>
            <span className="font-mono text-[0.5rem] uppercase tracking-[0.14em] text-ink-muted">{signup ? "Open account" : "Sign in"}</span>
          </div>

          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-ink-muted">{signup ? "Create account" : "Welcome back"}</div>
          <h2 className="mt-4 font-display text-[clamp(2rem,1.6rem+1.2vw,2.6rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-ink">
            {signup ? "Open your DamFi account" : "Sign in"}
          </h2>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-muted">
            {signup
              ? "One account for international receiving, digital assets and local payments."
              : "Use the email and password you signed up with."}
          </p>

          <form onSubmit={form.handleSubmit(submit)} className="mt-8 space-y-4" noValidate>
            {signup ? (
              <Field label="Full name" htmlFor="fullName" required error={errs.fullName?.message} hint="As it appears on your ID">
                <Input id="fullName" placeholder="Your full name" autoComplete="name" {...form.register("fullName")} aria-invalid={!!errs.fullName} />
              </Field>
            ) : null}

            <Field label="Email" htmlFor="email" required error={errs.email?.message}>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                autoCapitalize="none"
                {...form.register("email")}
                aria-invalid={!!errs.email}
              />
            </Field>

            <Field label="Password" htmlFor="password" required error={errs.password?.message} hint={signup ? "At least 8 characters" : undefined}>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={signup ? "Create a password" : "Your password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  className="pr-10"
                  {...form.register("password")}
                  aria-invalid={!!errs.password}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="focus-ring absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-muted transition-colors hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>

            {signup ? (
              <Field label="Country of residence" htmlFor="country" required error={errs.country?.message}>
                <select
                  id="country"
                  className="h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem] text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
                  {...form.register("country")}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>{isoCode(c)} · {countryName(c)}</option>
                  ))}
                </select>
              </Field>
            ) : null}

            {error ? <Note tone="negative" title="Could not continue">{error}</Note> : null}

            <Button type="submit" className="mt-2 w-full" size="lg" loading={form.formState.isSubmitting}>
              {signup ? "Create account" : "Sign in"} <ArrowRight size={15} />
            </Button>
          </form>

          <p className="mt-6 text-[0.8125rem] text-ink-muted">
            {signup ? "Already have an account? " : "New to DamFi? "}
            <Link href={signup ? "/login" : "/signup"} className="link-underline font-medium text-ink">
              {signup ? "Sign in" : "Create an account"}
            </Link>
          </p>

          <div className="mt-8 border-t border-[var(--line)] pt-5">
            <p className="text-[0.625rem] leading-relaxed text-ink-faint">
              By continuing you agree to the {BRAND.product} terms. {BRAND.disclaimer}
            </p>
            {!signup ? (
              <p className="mt-2 text-[0.625rem] leading-relaxed text-ink-faint">
                Need help signing in? <a href={`mailto:${BRAND.supportEmail}`} className="link-underline font-medium text-ink-2">Contact support</a>.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
