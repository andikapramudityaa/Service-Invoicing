"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ExpenseCategoryFilter({
  current,
  month,
  q,
}: {
  current: ExpenseCategory | null;
  month?: string;
  q?: string;
}) {
  const router = useRouter();
  const [value, setValue] = React.useState<string>(current ?? "all");
  const [pending, startTransition] = React.useTransition();

  function handleChange(next: string) {
    setValue(next);
    startTransition(() => {
      const params = new URLSearchParams();
      if (month) params.set("month", month);
      if (q) params.set("q", q);
      if (next !== "all") params.set("category", next);
      const query = params.toString();
      router.replace(query ? `/cashflow?${query}` : "/cashflow", { scroll: false });
    });
  }

  return (
    <Select value={value} onValueChange={handleChange} disabled={pending}>
      <SelectTrigger
        aria-label="Filter expenses by category"
        className="h-9 w-[164px] rounded-lg sm:w-[196px]"
      >
        <SelectValue placeholder="All categories" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="all">All categories</SelectItem>
        {EXPENSE_CATEGORIES.map((category) => (
          <SelectItem key={category} value={category}>
            {category}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
