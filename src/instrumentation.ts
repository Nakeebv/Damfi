/**
 * Next.js server-start hook. Environment validation happens here so a
 * deployment with an inconsistent Circle environment fails before serving.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateRuntimeEnv } = await import("./lib/env");
  validateRuntimeEnv();
  const { validateCircleEnv } = await import("./lib/circle/config");
  validateCircleEnv();
}
