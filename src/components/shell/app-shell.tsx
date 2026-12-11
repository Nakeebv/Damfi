"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  ReceiptText,
  Settings2,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { Logo, BrandMark } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WalletProvider, useWallet } from "@/components/wallet-context";
import { api } from "@/components/ui/client";
import { initials } from "@/lib/format";
import { ThemeToggle } from "./theme-toggle";

type NavItem = { href: string; label: string; icon: LucideIcon };

const ACCOUNT: NavItem[] = [
  { href: "/app", label: "Overview", icon: LayoutDashboard },
  { href: "/app/wallet", label: "Balances", icon: Wallet },
  { href: "/app/activity", label: "Activity", icon: History },
];

const MOVE: NavItem[] = [
  { href: "/app/receive", label: "Receive", icon: ArrowDownToLine },
  { href: "/app/send", label: "Send", icon: ArrowUpRight },
  { href: "/app/swap", label: "Convert", icon: ArrowLeftRight },
  { href: "/app/bills", label: "Bills", icon: ReceiptText },
];

const MOBILE: NavItem[] = [
  { href: "/app", label: "Home", icon: LayoutDashboard },
  { href: "/app/wallet", label: "Wallet", icon: Wallet },
  { href: "/app/receive", label: "Receive", icon: ArrowDownToLine },
  { href: "/app/send", label: "Send", icon: ArrowUpRight },
];

function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

function UserMenu({ align = "end", variant = "avatar" }: { align?: "start" | "end"; variant?: "avatar" | "dots" }) {
  const { wallet } = useWallet();
  const router = useRouter();
  const user = wallet?.user;
  const kyc = user?.kycStatus ?? "unverified";

  async function signOut() {
    try {
      await api("/api/auth/logout", { method: "POST", body: {} });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "focus-ring inline-flex items-center justify-center border border-[var(--line)] bg-transparent text-ink-2 transition-colors hover:bg-[var(--surface-2)]",
            variant === "dots" ? "h-8 w-8 rounded-[var(--r-sm)]" : "h-9 w-9 rounded-[var(--r-sm)] font-mono text-[0.625rem] font-medium",
          )}
          aria-label="Account menu"
        >
          {variant === "dots" ? <MoreHorizontal size={16} /> : user ? initials(user.fullName) : "··"}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="w-64 rounded-[var(--r-md)] border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-pop)]"
      >
        <DropdownMenuLabel className="flex items-center gap-2.5 px-2 py-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--r-sm)] bg-[var(--surface-2)] font-mono text-[0.625rem] font-medium text-ink-2">
            {user ? initials(user.fullName) : "··"}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[0.8125rem] font-semibold text-ink">{user?.fullName ?? "—"}</span>
            <span className="block truncate font-mono text-[0.625rem] text-ink-muted">@{user?.tag ?? "—"}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-[var(--line)]" />
        <div className="flex items-center justify-between px-2 py-2">
          <span className="flex items-center gap-1.5 text-[0.75rem] text-ink-muted">
            <ShieldCheck size={13} /> Verification
          </span>
          <span className={cn("font-mono text-[0.625rem] uppercase tracking-[0.06em]", kyc === "verified" ? "text-positive" : kyc === "pending" ? "text-warning" : "text-ink-muted")}>
            {kyc === "verified" ? "Verified" : kyc === "pending" ? "In review" : kyc === "declined" ? "Declined" : "Not verified"}
          </span>
        </div>
        <DropdownMenuSeparator className="bg-[var(--line)]" />
        <DropdownMenuItem asChild className="rounded-[var(--r-sm)] text-[0.8125rem]">
          <Link href="/app/settings"><Settings2 size={14} /> Settings</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-[var(--line)]" />
        <DropdownMenuItem onSelect={signOut} className="rounded-[var(--r-sm)] text-[0.8125rem] text-negative focus:text-negative">
          <LogOut size={14} /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const path = usePathname();
  const active = isActive(path, item.href);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-10 items-center gap-3 rounded-[var(--r-sm)] px-3 text-[0.8125rem] transition-colors",
        active
          ? "bg-[var(--bank-card-primary)] font-semibold text-[var(--bank-text-main)]"
          : "font-medium text-ink-muted hover:bg-[var(--surface-2)] hover:text-ink",
      )}
    >
      <item.icon size={16} strokeWidth={active ? 2 : 1.7} className={active ? "text-[var(--bank-text-main)]" : "text-[var(--ink-faint)]"} />
      {item.label}
    </Link>
  );
}

function SidebarNav() {
  return (
    <nav className="flex flex-1 flex-col gap-7 overflow-y-auto px-3 py-6" aria-label="Main">
      <div>
        <div className="px-3 pb-2 font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-ink-faint">Account</div>
        <div className="space-y-0.5">
          {ACCOUNT.map((i) => <NavLink key={i.href} item={i} />)}
        </div>
      </div>
      <div>
        <div className="px-3 pb-2 font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-ink-faint">Move money</div>
        <div className="space-y-0.5">
          {MOVE.map((i) => <NavLink key={i.href} item={i} />)}
        </div>
      </div>
      <div className="mt-auto px-3">
        <div className="border-t border-[var(--line)] pt-4">
          <a
            href={`mailto:${BRAND.supportEmail}`}
            className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-ink-faint transition-colors hover:text-ink"
          >
            Client support
          </a>
        </div>
      </div>
    </nav>
  );
}

function MobileMore() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="focus-ring flex flex-1 flex-col items-center justify-center gap-1 py-2 text-ink-muted"
        aria-label="More navigation"
      >
        <Menu size={18} strokeWidth={1.7} />
        <span className="text-[0.5625rem] font-semibold tracking-[0.02em]">More</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-[var(--r-xl)] border-[var(--line)] bg-[var(--surface)]">
          <SheetHeader>
            <SheetTitle className="type-h2">More</SheetTitle>
            <SheetDescription className="text-[0.8125rem] text-ink-muted">Everything else in your account.</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2 px-4 pb-6">
            {MOVE.slice(2).concat(ACCOUNT.slice(2)).map((i) => (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-[var(--r-sm)] border border-[var(--line)] px-3 py-3 text-[0.8125rem] font-medium text-ink"
              >
                <i.icon size={16} className="text-ink-muted" /> {i.label}
              </Link>
            ))}
            <Link
              href="/app/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-[var(--r-sm)] border border-[var(--line)] px-3 py-3 text-[0.8125rem] font-medium text-ink"
            >
              <Settings2 size={16} className="text-ink-muted" /> Settings
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function MobileTabBar() {
  const path = usePathname();
  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)] lg:hidden"
      aria-label="Main"
    >
      <div className="mx-auto flex max-w-lg items-stretch px-1">
        {MOBILE.map((i) => {
          const active = isActive(path, i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 transition-colors",
                active ? "text-[var(--ink)]" : "text-ink-muted",
              )}
            >
              {active ? <span className="absolute inset-x-5 top-0 h-[2px] bg-[var(--bank-card-primary)]" aria-hidden /> : null}
              <i.icon size={19} strokeWidth={active ? 2 : 1.6} />
              <span className={cn("text-[0.5625rem]", active ? "font-bold" : "font-medium")}>{i.label}</span>
            </Link>
          );
        })}
        <MobileMore />
      </div>
    </nav>
  );
}

const SECTION_LABEL: Record<string, string> = {
  "/app": "Overview",
  "/app/wallet": "Balances",
  "/app/receive": "Receive",
  "/app/send": "Send",
  "/app/swap": "Convert",
  "/app/bills": "Bills",
  "/app/activity": "Activity",
  "/app/settings": "Settings",
};

function Frame({ children }: { children: ReactNode }) {
  const { wallet } = useWallet();
  const user = wallet?.user;
  const pathname = usePathname();
  const section = SECTION_LABEL[pathname] ?? "Overview";

  return (
    <div className="min-h-dvh bg-[var(--canvas)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-w)] flex-col border-r border-[var(--line)] bg-[var(--surface)] lg:flex">
        <div className="flex h-[4.5rem] shrink-0 items-center border-b border-[var(--line)] px-5">
          <Link href="/app" className="focus-ring rounded-[var(--r-sm)]" aria-label={`${BRAND.product} overview`}>
            <Logo size={25} showParent />
          </Link>
        </div>
        <SidebarNav />
        <div className="border-t border-[var(--line)] p-3">
          <div className="flex items-center gap-2.5 px-1 py-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-[var(--r-sm)] bg-[var(--surface-2)] font-mono text-[0.625rem] font-medium text-ink-2">
              {user ? initials(user.fullName) : "··"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[0.8125rem] font-semibold text-ink">{user?.fullName ?? "Loading…"}</div>
              <div className="truncate font-mono text-[0.625rem] text-ink-muted">@{user?.tag ?? "—"}</div>
            </div>
            <UserMenu variant="dots" />
          </div>
        </div>
      </aside>

      <div className="lg:pl-[var(--sidebar-w)]">
        {/* Utility bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--canvas)] px-4 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-3 lg:hidden">
              <Link href="/app" aria-label={`${BRAND.product} overview`}><BrandMark size={22} /></Link>
              <span className="font-display text-[1.0625rem] font-semibold tracking-[-0.03em]">{BRAND.wordmark}</span>
            </div>
            <nav aria-label="Breadcrumb" className="hidden items-center gap-2 font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted lg:flex">
              <Link href="/app" className="transition-colors hover:text-ink">Personal account</Link>
              <span className="text-ink-faint" aria-hidden>/</span>
              <span className="text-ink">{section}</span>
            </nav>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <div className="lg:hidden"><UserMenu /></div>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[78rem] px-4 pb-28 pt-8 lg:px-8 lg:pb-16 lg:pt-10">
          {children}
        </main>
      </div>

      <MobileTabBar />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <Frame>{children}</Frame>
    </WalletProvider>
  );
}
