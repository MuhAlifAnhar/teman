"use client";

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@/lib/utils";

export function Progress({
  value = 0,
  className,
  indicatorClassName,
}: {
  value?: number;
  className?: string;
  indicatorClassName?: string;
}) {
  const safe = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <ProgressPrimitive.Root
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-slate-100",
        className
      )}
      value={safe}
    >
      <ProgressPrimitive.Indicator
        className={cn(
          "h-full rounded-full bg-indigo-600 transition-all duration-300",
          indicatorClassName
        )}
        style={{ width: `${safe}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
