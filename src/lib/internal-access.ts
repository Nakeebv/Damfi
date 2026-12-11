import { getCurrentUser } from "./auth";
import { getRuntimeConfig } from "./env";

/**
 * Internal engineering surfaces (`/docs`, `/design`) are not part of the
 * customer product. They are limited to a developer allowlist in deployed
 * environments, and are available only in development when no allowlist is
 * configured.
 */
export async function canAccessInternalSurfaces(): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  const allowed = getRuntimeConfig().internalEmails;
  if (allowed.length) return allowed.includes(user.email.toLowerCase());
  return process.env.NODE_ENV !== "production";
}
