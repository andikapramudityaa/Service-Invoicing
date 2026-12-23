import { requireSession } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const adminName = process.env.ADMIN_NAME?.trim() || "Administrator";
  return (
    <AppShell adminName={adminName} adminEmail={session.email}>
      {children}
    </AppShell>
  );
}
