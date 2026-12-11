import { notFound } from "next/navigation";
import { getCurrentUser } from "./auth";

/**
 * Administration is a separate role from customer access. Configure
 * DAMFI_ADMIN_EMAILS in the deployment secret store. Falls back to the internal
 * engineering allowlist for local work; never grants anonymous access.
 */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) notFound();
  const raw = process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "";
  const allowed = raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(user.email.toLowerCase())) notFound();
  return user;
}
