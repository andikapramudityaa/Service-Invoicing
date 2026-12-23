import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { StatusBadge } from "@/components/status-badge";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getSession()) redirect("/invoices");

  return (
    <div className="motion-page grid min-h-screen bg-background lg:grid-cols-[600px_1fr]">
      <div className="fixed top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <section className="relative hidden flex-col bg-[#18181b] px-12 py-12 text-[#fafafa] lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[9px] bg-[#fafafa] text-sm font-bold text-[#18181b]">
            L
          </span>
          <span className="text-base font-medium">Ledgerly</span>
        </div>

        <div className="my-auto py-10">
          <h1 className="max-w-[470px] text-[46px] leading-[1.08] font-bold tracking-[-0.04em]">
            Less admin.
            <br />
            More billable work.
          </h1>
          <p className="mt-5 max-w-[420px] text-base leading-6 text-[#A1A1AA]">
            A calm, focused workspace for the work you deliver, the invoices you send, and the
            payments you collect.
          </p>

          <div className="mt-7 w-[320px] rounded-xl bg-white p-5 text-[#09090b]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.08em] text-zinc-500">
                PAID THIS MONTH
              </span>
              <StatusBadge tone="success">+12.4%</StatusBadge>
            </div>
            <div className="mt-2 text-[30px] leading-9 font-semibold tracking-[-0.03em]">
              $21,300.00
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              8 invoices settled · 3 in the last 7 days
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#A1A1AA]">
          {["Customers & services", "Tax-ready invoices", "Payment tracking", "PDF exports"].map(
            (feature) => (
              <span key={feature} className="flex items-center gap-1.5">
                <CircleCheck className="size-3.5" aria-hidden="true" />
                {feature}
              </span>
            ),
          )}
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-[9px] bg-primary text-sm font-bold text-primary-foreground">
              L
            </span>
            <span className="text-base font-medium">Ledgerly</span>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.08)] sm:p-8">
            <LoginForm />
          </div>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            One admin account per workspace. Secured with an HttpOnly session.
          </p>
        </div>
      </section>
    </div>
  );
}
