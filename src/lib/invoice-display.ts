import type { InvoiceStatus } from "@/lib/db/schema";
import type { PaymentStatus } from "@/lib/calculations";
import type { StatusTone } from "@/components/status-badge";

export function invoiceStatusDisplay(
  status: InvoiceStatus,
  paymentStatus: PaymentStatus | null,
): { label: string; tone: StatusTone } {
  if (status === "draft") return { label: "Draft", tone: "outline" };
  if (status === "void") return { label: "Void", tone: "neutral" };
  switch (paymentStatus) {
    case "paid":
      return { label: "Paid", tone: "success" };
    case "partial":
      return { label: "Partially paid", tone: "info" };
    default:
      return { label: "Unpaid", tone: "warning" };
  }
}

export function paymentDueLabel(daysUntilDue: number, overdue: boolean): string {
  if (overdue) {
    const days = Math.abs(daysUntilDue);
    return days === 0 ? "Overdue" : `${days} day${days === 1 ? "" : "s"} overdue`;
  }
  if (daysUntilDue === 0) return "Due today";
  if (daysUntilDue > 0) return `${daysUntilDue} day${daysUntilDue === 1 ? "" : "s"} left`;
  return "Due date passed";
}
