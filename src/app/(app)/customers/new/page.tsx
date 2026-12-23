import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "@/components/customer-form";

export const metadata: Metadata = { title: "New customer" };

export default function NewCustomerPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <PageHeader
        title="New customer"
        description="Add a person or business you invoice. Required fields are marked below."
      />
      <CustomerForm mode="new" />
    </div>
  );
}
