import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

/**
 * DamFi action.
 * Primary is the bone CTA from the bank palette: #C7CBB8 on #0F1F17.
 * Square-ish 4px geometry, no gradients, no glow.
 */
const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--r-sm)] border border-transparent",
    "text-[0.8125rem] font-semibold tracking-[-0.005em] transition-[background-color,border-color,color,opacity] duration-150 ease-out",
    "outline-none select-none",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
    "disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "border-[var(--cta-bg)] bg-[var(--cta-bg)] text-[var(--cta-text)] hover:border-[var(--cta-bg-hover)] hover:bg-[var(--cta-bg-hover)] active:bg-[var(--cta-bg-active)]",
        outline:
          "border-[var(--line-strong)] bg-transparent text-ink hover:border-[var(--ink)] hover:bg-[var(--surface-2)]",
        secondary:
          "border-transparent bg-[var(--surface-2)] text-ink hover:bg-[var(--surface-3)]",
        ghost: "text-ink-2 hover:bg-[var(--surface-2)] hover:text-ink",
        destructive: "border-negative/25 bg-negative-soft text-negative hover:bg-negative/15",
        link: "text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 text-[0.8125rem]",
        lg: "h-12 px-5 text-[0.875rem]",
        sm: "h-9 px-3 text-[0.75rem]",
        xs: "h-8 px-2.5 text-[0.6875rem]",
        icon: "size-11",
        "icon-sm": "size-9",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Spinner() {
  return (
    <svg className="size-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Shows a spinner and blocks interaction. Pair with a stable label. */
    loading?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";
  const content = asChild ? children : <>{loading ? <Spinner /> : null}{children}</>;
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </Comp>
  );
}

export { Button, buttonVariants };
