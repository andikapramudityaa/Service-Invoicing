import { getSession } from "@/lib/auth";
import { getInvoiceDetail } from "@/lib/invoices";
import { renderInvoicePdf } from "@/lib/pdf/invoice-pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const invoiceId = Number(id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
    return new Response("Not found", { status: 404 });
  }

  const invoice = getInvoiceDetail(invoiceId);
  if (!invoice || invoice.status === "draft") {
    return new Response("Invoice not found", { status: 404 });
  }

  try {
    const pdf = await renderInvoicePdf(invoice);
    const filename = `${(invoice.number ?? `invoice-${invoice.id}`).replace(/[^A-Za-z0-9._-]/g, "-")}.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("PDF generation failed", error);
    return new Response("Could not generate PDF", { status: 500 });
  }
}
