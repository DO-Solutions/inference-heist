"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-10 w-full bg-bg-elevated border border-border rounded-sm px-3 text-sm font-mono",
      "placeholder:text-fg-dim",
      "focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary",
      "transition-colors",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
