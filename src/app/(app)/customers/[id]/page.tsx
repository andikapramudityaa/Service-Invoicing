import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { CustomerForm } from "@/components/customer-form";
import { CustomerDangerActions } from "@/components/customer-danger-actions";
import { getCustomer } from "@/lib/customers";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const customer = getCustomer(Number(id));
  return { title: customer ? customer.name : "Customer" };
}

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const customerId = Number(id);
  if (!Number.isInteger(customerId) || customerId <= 0) notFound();
  const customer = getCustomer(customerId);
  if (!customer) notFound();

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/customers"
        className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to customers
      </Link>

      <PageHeader
        title={customer.name}
        description={[customer.contactName, customer.email].filter(Boolean).join(" · ") || "Customer details"}
        titleAccessory={customer.archived ? <StatusBadge tone="neutral">Archived</StatusBadge> : undefined}
        actions={
          <Button asChild variant="outline">
            <Link href={`/invoices?q=${encodeURIComponent(customer.name)}`}>
              View invoices
              <ArrowUpRight />
            </Link>
          </Button>
        }
      />

      {customer.archived ? (
        <div className="rounded-xl border border-status-warning-border bg-status-warning-bg px-4 py-3 text-sm text-status-warning-fg">
          This customer is archived and hidden from new invoices. Existing invoices are unaffected.
        </div>
      ) : null}

      <CustomerForm
        mode="edit"
        customerId={customer.id}
        initial={{
          name: customer.name,
          contactName: customer.contactName,
          email: customer.email,
          phone: customer.phone,
          billingAddress: customer.billingAddress,
          notes: customer.notes,
        }}
      />

      <CustomerDangerActions
        customerId={customer.id}
        customerName={customer.name}
        archived={customer.archived}
      />
    </div>
  );
}
