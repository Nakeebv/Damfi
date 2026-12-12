export function calculateConfirmations(latest: number, included: number): number {
  return Math.max(1, latest - included + 1);
}

export function evmChainState(input: { latest: number; included: number; required: number; failed: boolean }): {
  confirmations: number;
  finalized: boolean;
  state: "confirming" | "finalized" | "failed";
} {
  const confirmations = calculateConfirmations(input.latest, input.included);
  if (input.failed) return { confirmations, finalized: false, state: "failed" };
  const finalized = confirmations >= input.required;
  return { confirmations, finalized, state: finalized ? "finalized" : "confirming" };
}

export function solanaChainState(commitment: string | null, failed: boolean): "failed" | "finalized" | "confirming" | "included" {
  if (failed) return "failed";
  if (commitment === "finalized") return "finalized";
  if (commitment === "confirmed") return "confirming";
  return "included";
}
