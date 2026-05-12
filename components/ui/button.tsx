"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40 select-none",
  {
    variants: {
      variant: {
        // Filled pale-mint with dark teal text — DO's headline CTA style.
        primary:
          "bg-primary text-primary-fg hover:bg-primary-hover",
        // Outlined: white text + faint white border on dark teal bg.
        outline:
          "border border-border-strong text-fg hover:bg-bg-elevated hover:border-fg",
        // Ghost: text-only nav style.
        ghost: "text-fg-muted hover:text-fg",
        // Brighter accent for celebratory moments (final score, "proceed").
        accent: "bg-accent text-accent-fg hover:brightness-110",
        // Quiet secondary action.
        secondary:
          "bg-bg-elevated text-fg border border-border hover:border-border-strong",
        danger:
          "bg-danger text-white hover:brightness-110",
      },
      size: {
        sm: "h-8 px-4 text-xs",
        md: "h-10 px-5 text-sm",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10",
      },
      shape: {
        // DO's house style is pill — make it the default.
        pill: "rounded-full",
        default: "rounded-md",
        square: "rounded-none",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      shape: "pill",
    },
  }
);

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, shape, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, shape, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
