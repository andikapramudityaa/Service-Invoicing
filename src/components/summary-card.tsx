import * as React from "react";

export function SummaryCard({
  label,
  value,
  meta,
}: {
  label: string;
  value: string;
  meta: string;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-border bg-card px-5 py-4">
      <div className="text-sm font-medium text-muted-foreground">{label}</div>
      <div className="mt-1.5 truncate text-[26px] leading-9 font-semibold tracking-[-0.03em] text-foreground md:text-[30px]">
        {value}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{meta}</div>
    </div>
  );
}
