import type { SessionUser } from "@/lib/auth";
import { parseDecimal } from "@/lib/decimal";

export type ReviewPolicy = {
  autoApprove: boolean;
  thresholdUsd: string;
  reviewNetworks: string[];
  reviewCountries: string[];
  forceReview: boolean;
};

export type ReviewDecision = {
  required: boolean;
  reasons: string[];
  policy: ReviewPolicy;
};

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Explicit, auditable review policy. It uses only configured rules and known
 * account facts; there is no invented risk score.
 */
export function getReviewPolicy(): ReviewPolicy {
  const rawThreshold = process.env.CIRCLE_WITHDRAWAL_REVIEW_THRESHOLD_USD?.trim();
  const threshold = rawThreshold && /^\d+(?:\.\d+)?$/.test(rawThreshold) ? rawThreshold : "1000";
  return {
    autoApprove: process.env.CIRCLE_WITHDRAWAL_AUTO_APPROVE?.trim().toLowerCase() !== "false",
    thresholdUsd: threshold,
    reviewNetworks: list(process.env.CIRCLE_WITHDRAWAL_REVIEW_NETWORKS),
    reviewCountries: list(process.env.CIRCLE_WITHDRAWAL_REVIEW_COUNTRIES).map((c) => c.toUpperCase()),
    forceReview: process.env.CIRCLE_WITHDRAWAL_FORCE_REVIEW?.trim().toLowerCase() === "true",
  };
}

export function evaluateWithdrawalReview(input: {
  user: Pick<SessionUser, "country" | "kycStatus">;
  network: string;
  amount: string;
}): ReviewDecision {
  const policy = getReviewPolicy();
  const reasons: string[] = [];
  if (policy.forceReview) reasons.push("Force-review policy is enabled.");
  if (!policy.autoApprove) reasons.push("Automatic withdrawal approval is disabled.");
  if (input.user.kycStatus !== "verified") reasons.push("Identity verification is not complete.");
  if (parseDecimal(input.amount) > parseDecimal(policy.thresholdUsd)) {
    reasons.push(`Amount exceeds the automatic review threshold of ${policy.thresholdUsd} USD.`);
  }
  if (policy.reviewNetworks.some((network) => network.toLowerCase() === input.network.toLowerCase())) {
    reasons.push(`Network ${input.network} is configured for manual review.`);
  }
  if (input.user.country && policy.reviewCountries.includes(input.user.country.toUpperCase())) {
    reasons.push(`Customer country ${input.user.country} is configured for manual review.`);
  }
  return { required: reasons.length > 0, reasons, policy };
}
