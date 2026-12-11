const NBSP = "\u00a0";

export function fmtDate(iso: string | Date, opts: Intl.DateTimeFormatOptions = {}) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...opts });
}

export function fmtDateTime(iso: string | Date) {
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function fmtTime(iso: string | Date) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function relativeTime(iso: string | Date) {
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 45) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 86_400 * 7) return `${Math.floor(s / 86_400)} d ago`;
  return fmtDate(d, { year: undefined });
}

/** Day bucket label used by grouped activity lists. */
export function dayLabel(iso: string | Date) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return "Today";
  if (same(d, yesterday)) return "Yesterday";
  return fmtDate(d, { year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

/** Mask a bank/account number for display when only the tail may be shown. */
export function maskTail(value: string, visible = 4) {
  const clean = value.replace(/\s+/g, "");
  if (clean.length <= visible) return clean;
  return `••••${NBSP}${clean.slice(-visible)}`;
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function titleCase(s: string) {
  return s.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
