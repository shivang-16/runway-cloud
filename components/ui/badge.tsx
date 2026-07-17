import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-violet-500/30 bg-violet-500/10 text-violet-300",
        green: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
        orange: "border-orange-500/30 bg-orange-500/10 text-orange-300",
        teal: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
        muted: "border-white/10 bg-white/5 text-zinc-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
