import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

/** Ledger annotation: square, mono, uppercase. */
const badgeVariants = cva(
  "inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1.5 rounded-[var(--r-xs)] border px-1.5 font-mono text-[0.5625rem] font-medium uppercase tracking-[0.08em] whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-[var(--line)] bg-transparent text-ink-muted",
        outline: "border-[var(--line)] bg-transparent text-ink-muted",
        brand: "border-[var(--bank-card-primary)]/20 bg-[var(--brand-soft)] text-[var(--brand)]",
        positive: "border-positive/25 bg-positive-soft text-positive",
        warning: "border-warning/25 bg-warning-soft text-warning",
        destructive: "border-negative/25 bg-negative-soft text-negative",
        ghost: "border-transparent bg-transparent text-ink-muted",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";
  return (
    <Comp data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
