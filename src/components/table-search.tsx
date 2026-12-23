"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export function TableSearch({
  initialQuery,
  placeholder,
  preserve = {},
}: {
  initialQuery: string;
  placeholder: string;
  preserve?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = React.useState(initialQuery);
  const [pending, startTransition] = React.useTransition();

  function buildUrl(query: string): string {
    const params = new URLSearchParams();
    for (const [key, item] of Object.entries(preserve)) {
      if (item) params.set(key, item);
    }
    if (query.trim()) params.set("q", query.trim());
    const search = params.toString();
    return search ? `${pathname}?${search}` : pathname;
  }

  function navigate(query: string) {
    startTransition(() => {
      router.replace(buildUrl(query), { scroll: false });
    });
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        navigate(value);
      }}
      className="relative w-full sm:w-[280px]"
    >
      <button
        type="submit"
        aria-label="Apply search"
        className="absolute top-1/2 left-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Search className="size-4" aria-hidden="true" />
      </button>
      <Input
        type="search"
        name="q"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder.replace(/…$/, "")}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {pending ? (
        <Loader2
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
      ) : value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setValue("");
            navigate("");
          }}
          className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </form>
  );
}
