import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { InvoiceDetail } from "@/lib/invoices";
import {
  formatDate,
  formatMoney,
  formatQuantity,
  formatTaxRate,
} from "@/lib/format";

const colors = {
  foreground: "#09090B",
  muted: "#71717A",
  border: "#E4E4E7",
  surface: "#F4F4F5",
  danger: "#B91C1C",
  dangerBg: "#FEE2E2",
  success: "#166534",
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingBottom: 44,
    paddingHorizontal: 42,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: colors.foreground,
    lineHeight: 1.45,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
  },
  businessName: {
    fontFamily: "Helvetica-Bold",
    fontSize: 18,
    marginBottom: 6,
  },
  muted: { color: colors.muted },
  small: { fontSize: 8.5 },
  tiny: { fontSize: 7.5, color: colors.muted, letterSpacing: 0.8 },
  invoiceLabel: { fontSize: 9, letterSpacing: 1.6, color: colors.muted, marginBottom: 3 },
  invoiceNumber: { fontFamily: "Helvetica-Bold", fontSize: 20, marginBottom: 10 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", gap: 18, marginBottom: 3 },
  metaLabel: { color: colors.muted, fontSize: 8.5 },
  metaValue: { fontFamily: "Helvetica-Bold", fontSize: 8.5 },
  right: { alignItems: "flex-end" },
  billTo: { marginBottom: 18, maxWidth: 260 },
  billToName: { fontFamily: "Helvetica-Bold", fontSize: 11.5, marginTop: 3, marginBottom: 2 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border, marginVertical: 12 },
  tableHeader: {
    flexDirection: "row",
    paddingBottom: 6,
  },
  tableHeadCell: { fontSize: 8, color: colors.muted, fontFamily: "Helvetica-Bold" },
  row: {
    flexDirection: "row",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: "flex-start",
  },
  desc: { flex: 1, paddingRight: 10 },
  qty: { width: 42, textAlign: "right" },
  price: { width: 72, textAlign: "right" },
  tax: { width: 50, textAlign: "right", color: colors.muted },
  amount: { width: 76, textAlign: "right", fontFamily: "Helvetica-Bold" },
  totalsWrap: { flexDirection: "row", justifyContent: "flex-end", marginTop: 10 },
  totals: { width: 260 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  totalLabel: { color: colors.muted },
  totalValue: { fontFamily: "Helvetica-Bold" },
  totalStrongLabel: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  totalStrongValue: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  band: {
    marginTop: 14,
    backgroundColor: colors.surface,
    borderRadius: 6,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  bandTitle: { fontSize: 7.5, letterSpacing: 1, color: colors.muted, marginBottom: 3, fontFamily: "Helvetica-Bold" },
  voidBand: { backgroundColor: colors.dangerBg, marginBottom: 14 },
  voidText: { color: colors.danger, fontFamily: "Helvetica-Bold" },
  paymentsSection: { marginTop: 16 },
  sectionTitle: { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 6 },
  paymentRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 42,
    right: 42,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 7,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: colors.muted,
  },
});

function paymentStatusLabel(invoice: InvoiceDetail): string {
  if (invoice.status === "void") return "VOID";
  if (invoice.paymentStatus === "paid") return "PAID";
  if (invoice.paymentStatus === "partial") return "PARTIALLY PAID";
  return "UNPAID";
}

function InvoicePdfDocument({ invoice }: { invoice: InvoiceDetail }) {
  const issuer = invoice.issuerSnapshot;
  const customer = invoice.customerSnapshot;
  if (!issuer || !customer) {
    throw new Error("Finalized invoice snapshots are missing.");
  }
  const currency = issuer.currency || invoice.currency;
  const customerAddressLines = customer.billingAddress
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const isVoid = invoice.status === "void";

  return (
    <Document
      title={invoice.number ? `Invoice ${invoice.number}` : "Invoice"}
      author={issuer.businessName}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.businessName}>{issuer.businessName}</Text>
            {issuer.addressLines.map((line, index) => (
              <Text key={index} style={[styles.small, styles.muted]}>
                {line}
              </Text>
            ))}
            {issuer.email ? <Text style={[styles.small, styles.muted]}>{issuer.email}</Text> : null}
            {issuer.phone ? <Text style={[styles.small, styles.muted]}>{issuer.phone}</Text> : null}
            {issuer.taxId ? (
              <Text style={[styles.small, styles.muted]}>Tax ID: {issuer.taxId}</Text>
            ) : null}
          </View>
          <View style={styles.right}>
            <Text style={styles.invoiceLabel}>INVOICE</Text>
            <Text style={styles.invoiceNumber}>{invoice.number ?? "DRAFT"}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Issue date</Text>
              <Text style={styles.metaValue}>{formatDate(invoice.issueDate)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Due date</Text>
              <Text style={styles.metaValue}>{formatDate(invoice.dueDate)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Terms</Text>
              <Text style={styles.metaValue}>{issuer.paymentTermsLabel}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Status</Text>
              <Text style={styles.metaValue}>{paymentStatusLabel(invoice)}</Text>
            </View>
          </View>
        </View>

        {isVoid ? (
          <View style={[styles.band, styles.voidBand]}>
            <Text style={styles.voidText}>VOID</Text>
            <Text style={[styles.small, { color: colors.danger }]}>
              {invoice.voidReason ? `Reason: ${invoice.voidReason}` : "This invoice has been voided."}
              {invoice.voidedAt ? ` (${formatDate(invoice.voidedAt.slice(0, 10))})` : ""}
            </Text>
          </View>
        ) : null}

        <View style={styles.billTo}>
          <Text style={styles.tiny}>BILLED TO</Text>
          <Text style={styles.billToName}>{customer.name}</Text>
          {customer.contactName ? (
            <Text style={styles.small}>{customer.contactName}</Text>
          ) : null}
          {customerAddressLines.map((line, index) => (
            <Text key={index} style={[styles.small, styles.muted]}>
              {line}
            </Text>
          ))}
          {customer.email ? <Text style={[styles.small, styles.muted]}>{customer.email}</Text> : null}
          {customer.phone ? <Text style={[styles.small, styles.muted]}>{customer.phone}</Text> : null}
        </View>

        <View style={styles.divider} />

        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeadCell, styles.desc]}>DESCRIPTION</Text>
          <Text style={[styles.tableHeadCell, styles.qty]}>QTY</Text>
          <Text style={[styles.tableHeadCell, styles.price]}>UNIT PRICE</Text>
          <Text style={[styles.tableHeadCell, styles.tax]}>TAX</Text>
          <Text style={[styles.tableHeadCell, styles.amount]}>AMOUNT</Text>
        </View>
        <View style={styles.divider} />

        {invoice.lines.map((line) => (
          <View key={line.id} style={styles.row} wrap={false}>
            <Text style={styles.desc}>{line.description || "Untitled item"}</Text>
            <Text style={styles.qty}>{formatQuantity(line.quantityMilli)}</Text>
            <Text style={styles.price}>{formatMoney(line.unitPriceCents, currency)}</Text>
            <Text style={styles.tax}>{formatTaxRate(line.taxRateBps)}</Text>
            <Text style={styles.amount}>{formatMoney(line.lineSubtotalCents, currency)}</Text>
          </View>
        ))}

        <View style={styles.totalsWrap}>
          <View style={styles.totals}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalValue}>{formatMoney(invoice.subtotalCents, currency)}</Text>
            </View>
            {invoice.taxBreakdown.map((row) => (
              <View key={row.taxRateBps} style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tax - {formatTaxRate(row.taxRateBps)}</Text>
                <Text style={styles.totalValue}>{formatMoney(row.taxCents, currency)}</Text>
              </View>
            ))}
            <View style={styles.divider} />
            <View style={styles.totalRow}>
              <Text style={styles.totalStrongLabel}>Total</Text>
              <Text style={styles.totalStrongValue}>
                {formatMoney(invoice.totalCents, currency)}
              </Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Paid</Text>
              <Text style={styles.totalValue}>
                {invoice.paidCents > 0 ? `- ${formatMoney(invoice.paidCents, currency)}` : formatMoney(0, currency)}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.totalRow}>
              <Text style={styles.totalStrongLabel}>Balance due</Text>
              <Text style={styles.totalStrongValue}>
                {formatMoney(invoice.balanceCents, currency)}
              </Text>
            </View>
          </View>
        </View>

        {invoice.payments.length > 0 ? (
          <View style={styles.paymentsSection}>
            <Text style={styles.sectionTitle}>Payments</Text>
            {invoice.payments.map((payment) => (
              <View key={payment.id} style={styles.paymentRow} wrap={false}>
                <Text style={styles.small}>
                  {formatDate(payment.paidOn)} - {payment.method}
                  {payment.reference ? ` - ${payment.reference}` : ""}
                </Text>
                <Text style={[styles.small, styles.totalValue]}>
                  {formatMoney(payment.amountCents, currency)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {invoice.notes || issuer.defaultNotes ? (
          <View style={styles.band}>
            <Text style={styles.bandTitle}>NOTES & PAYMENT TERMS</Text>
            <Text style={[styles.small, styles.muted]}>{invoice.notes || issuer.defaultNotes}</Text>
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text>{issuer.businessName} - {issuer.paymentTermsLabel}</Text>
          <Text>{invoice.number ? `Invoice ${invoice.number}` : "Invoice"}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(invoice: InvoiceDetail): Promise<Buffer> {
  const result = await renderToBuffer(<InvoicePdfDocument invoice={invoice} />);
  return Buffer.from(result);
}
