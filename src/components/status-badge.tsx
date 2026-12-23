import * as React from "react";
import { cn } from "@/lib/utils";

const toneStyles = {
  neutral: "border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg",
  outline: "border-border bg-background text-foreground",
  warning: "border-status-warning-border bg-status-warning-bg text-status-warning-fg",
  info: "border-status-info-border bg-status-info-bg text-status-info-fg",
  success: "border-status-success-border bg-status-success-bg text-status-success-fg",
  danger: "border-status-danger-border bg-status-danger-bg text-status-danger-fg",
} as const;

export type StatusTone = keyof typeof toneStyles;

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium",
        toneStyles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
