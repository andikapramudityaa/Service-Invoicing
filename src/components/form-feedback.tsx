import * as React from "react";
import { AlertCircle } from "lucide-react";

export function FieldError({
  id,
  messages,
}: {
  id?: string;
  messages?: string[];
}) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="text-xs text-destructive">
      {messages[0]}
    </p>
  );
}

export function FormError({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="motion-notice flex items-start gap-2 rounded-[10px] border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-sm text-status-danger-fg"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{error}</span>
    </div>
  );
}
