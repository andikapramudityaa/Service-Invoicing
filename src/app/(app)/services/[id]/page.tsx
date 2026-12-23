import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { ServiceForm } from "@/components/service-form";
import { ServiceDangerActions } from "@/components/service-danger-actions";
import { getService } from "@/lib/customers";
import { getSettings } from "@/lib/settings";
import { bpsToPercentInput, centsToInput } from "@/lib/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const service = getService(Number(id));
  return { title: service ? service.name : "Service" };
}

export default async function EditServicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const serviceId = Number(id);
  if (!Number.isInteger(serviceId) || serviceId <= 0) notFound();
  const service = getService(serviceId);
  if (!service) notFound();
  const settings = getSettings();

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/services"
        className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to services
      </Link>

      <PageHeader
        title={service.name}
        description="Edit the default values used when this service is added to an invoice."
        titleAccessory={
          <StatusBadge tone={service.archived ? "neutral" : "outline"}>
            {service.archived ? "Archived" : "Active"}
          </StatusBadge>
        }
      />

      {service.archived ? (
        <div className="rounded-xl border border-status-warning-border bg-status-warning-bg px-4 py-3 text-sm text-status-warning-fg">
          This service is archived and hidden from the invoice editor. Existing invoices are
          unaffected.
        </div>
      ) : null}

      <ServiceForm
        mode="edit"
        serviceId={service.id}
        currency={settings.currency}
        initial={{
          name: service.name,
          description: service.description,
          unit: service.unit,
          defaultUnitPrice: centsToInput(service.defaultUnitPriceCents),
          defaultTaxRate: bpsToPercentInput(service.defaultTaxRateBps),
        }}
      />

      <ServiceDangerActions
        serviceId={service.id}
        serviceName={service.name}
        archived={service.archived}
      />
    </div>
  );
}
