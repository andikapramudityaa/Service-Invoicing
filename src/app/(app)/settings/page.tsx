import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { bpsToPercentInput } from "@/lib/format";
import { SettingsForm } from "@/components/settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  const settings = getSettings();
  return (
    <SettingsForm
      initial={{
        businessName: settings.businessName,
        email: settings.email,
        phone: settings.phone,
        addressLine1: settings.addressLine1,
        addressLine2: settings.addressLine2,
        city: settings.city,
        region: settings.region,
        postalCode: settings.postalCode,
        taxId: settings.taxId,
        currency: settings.currency,
        invoicePrefix: settings.invoicePrefix,
        nextInvoiceNumber: String(settings.nextInvoiceNumber),
        defaultTaxRate: bpsToPercentInput(settings.defaultTaxRateBps),
        paymentTermsDays: settings.paymentTermsDays,
        paymentTermsNotes: settings.paymentTermsNotes,
        timezone: settings.timezone,
      }}
    />
  );
}
