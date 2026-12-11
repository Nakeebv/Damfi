import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z.string().min(8, "Password must be at least 8 characters").max(200);

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email,
  password,
  country: z.string().trim().length(2, "Choose your country of residence").toUpperCase(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const internalTransferSchema = z.object({
  to: z.string().trim().min(1, "Enter a DamFi tag or email").max(120),
  asset: z.enum(["USD", "EUR", "USDC", "BTC", "ETH"]),
  amount: z.coerce.number().positive("Enter an amount greater than zero").finite(),
  note: z.string().trim().max(120).optional().default(""),
});

export const cryptoWithdrawalSchema = z.object({
  asset: z.enum(["USD", "EUR", "USDC", "BTC", "ETH"]),
  network: z.string().min(1),
  address: z.string().trim().min(10).max(160),
  amount: z.coerce.number().positive().finite(),
  recipientName: z.string().trim().max(160).optional().default(""),
});

export const payoutSchema = z
  .object({
    country: z.string().length(2),
    currency: z.string().min(3).max(3),
    fiatAmount: z.coerce.number().positive().finite().optional(),
    cryptoAmount: z.coerce.number().positive().finite().optional(),
    quoted: z.boolean().optional(),
    paymentMethodId: z.string().min(1).max(150).optional(),
    channelId: z.string().optional(),
    form: z.record(z.string(), z.unknown()).optional(),
    formSessionId: z.string().optional(),
    cryptoAuthorized: z.coerce.number().positive().finite().optional(),
    sourceAsset: z.enum(["USD", "USDC"]).optional().default("USD"),
  })
  .refine((v) => Boolean(v.fiatAmount) !== Boolean(v.cryptoAmount), {
    message: "Supply exactly one of fiatAmount or cryptoAmount",
  });

/** Turn a Zod error into the first human-readable message. */
export function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Check the details you entered";
}

/** Circle USDC withdrawal request. Amounts are exact decimal strings, never floats. */
export const circleWithdrawalSchema = z.object({
  asset: z.literal("USDC"),
  network: z.string().trim().min(1, "Choose a network").max(40),
  address: z.string().trim().min(10, "Enter a destination address").max(160),
  amount: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/, "Enter a USDC amount with at most 6 decimal places")
    .refine((value) => Number(value) > 0, "Enter an amount greater than zero"),
});

export const circleDepositAddressSchema = z.object({
  network: z.string().trim().min(1, "Choose a network").max(40),
});
