import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ServiceForm } from "@/components/service-form";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "New service" };

export default function NewServicePage() {
  const settings = getSettings();
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <PageHeader
        title="New service"
        description="Set a default price and tax rate so this service can be added to invoices in one click."
      />
      <ServiceForm mode="new" currency={settings.currency} />
    </div>
  );
}
