import "server-only";
import { join } from "node:path";
import { Circle, Document, Font, Page, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { invoiceStatusLabels, invoiceTitle, methodLabels, type InvoiceItem, type InvoiceSummary, type Payment } from "@/lib/types";

const fonts = join(process.cwd(), "assets");
Font.register({
  family: "Geist",
  fonts: [
    { src: join(fonts, "Geist-Regular.ttf"), fontWeight: 400 },
    { src: join(fonts, "Geist-SemiBold.ttf"), fontWeight: 600 },
  ],
});
Font.register({ family: "Fraunces", src: join(fonts, "Fraunces-SemiBold.woff"), fontWeight: 600 });
Font.registerHyphenationCallback((word) => [word]);

export const navy = "#0b2545";
export const sky = "#0a7cc9";
export const muted = "#566a82";
export const line = "#d5e0ec";

const s = StyleSheet.create({
  page: { fontFamily: "Geist", fontSize: 10, color: "#0f1f33", paddingBottom: 56 },
  header: { backgroundColor: navy, color: "#ffffff", padding: 36, paddingBottom: 28, flexDirection: "row", justifyContent: "space-between" },
  business: { fontFamily: "Fraunces", fontSize: 20, fontWeight: 600 },
  headerMuted: { color: "#a9c0dc", marginTop: 2, maxWidth: 240 },
  title: { fontFamily: "Fraunces", fontSize: 24, fontWeight: 600, color: "#5cc8ff", textAlign: "right" },
  number: { textAlign: "right", marginTop: 4 },
  body: { paddingHorizontal: 36 },
  meta: { flexDirection: "row", justifyContent: "space-between", marginTop: 26, marginBottom: 22 },
  label: { color: muted, fontSize: 8.5, marginBottom: 3 },
  party: { fontFamily: "Fraunces", fontSize: 15, fontWeight: 600 },
  metaGrid: { flexDirection: "row", gap: 28 },
  strong: { fontWeight: 600 },
  tableHead: { flexDirection: "row", backgroundColor: "#f4f8fc", borderTopWidth: 1, borderBottomWidth: 1, borderColor: line, paddingVertical: 7, paddingHorizontal: 8 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderColor: line, paddingVertical: 8, paddingHorizontal: 8 },
  cDesc: { flex: 1, paddingRight: 8 },
  cQty: { width: 90, textAlign: "right" },
  cRate: { width: 90, textAlign: "right" },
  cAmt: { width: 100, textAlign: "right" },
  th: { color: muted, fontSize: 8.5, fontWeight: 600 },
  totals: { marginTop: 16, alignSelf: "flex-end", width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  balanceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 1, borderColor: line, marginTop: 6, paddingTop: 8 },
  balance: { fontFamily: "Fraunces", fontSize: 17, fontWeight: 600, color: sky },
  boxes: { flexDirection: "row", gap: 24, marginTop: 28 },
  box: { flex: 1, backgroundColor: "#f4f8fc", borderRadius: 6, padding: 12, fontSize: 9 },
  boxLine: { marginTop: 2 },
  footer: { position: "absolute", bottom: 24, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", color: muted, fontSize: 8, borderTopWidth: 1, borderColor: line, paddingTop: 8 },
  stamp: { marginTop: 6, alignSelf: "flex-end", fontSize: 9, fontWeight: 600, color: "#ffffff", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 10 },
});

// The ₦ sign is not in the PDF fonts, so amounts are written with the currency code.
export const num = new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const ngn = (v: number) => `${v < 0 ? "-" : ""}NGN ${num.format(Math.abs(v))}`;
const qty = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 3 });
export const day = (v: string | null) =>
  v ? new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(v)) : "";

/** The company logo for PDF headers, on a white tile. */
export function PdfLogo({ size = 44 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" style={{ marginRight: 12 }}>
      <Rect x="0" y="0" width="48" height="48" rx="10" fill="#ffffff" />
      <Rect x="9.8" y="8.4" width="14.3" height="14.4" fill="#01be64" />
      <Rect x="25" y="8.4" width="14.9" height="14.4" fill="#01be64" />
      <Rect x="24.8" y="24.2" width="15.1" height="15" fill="#01be64" />
      <Circle cx="16" cy="31.4" r="7.9" fill="#031047" />
    </Svg>
  );
}

export type Business = {
  business_name?: string | null;
  rc_number?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  bank_name?: string | null;
  account_name?: string | null;
  account_number?: string | null;
  invoice_footer?: string | null;
};

const stampColour = { draft: muted, issued: "#a8620a", part_paid: sky, paid: "#1f8a5b", void: "#b4233c" } as const;

export function renderInvoicePdf(inv: InvoiceSummary, items: InvoiceItem[], payments: Payment[], biz: Business) {
  const incoming = inv.direction === "in";
  const title = invoiceTitle(inv);
  const name = biz.business_name || "Wendish Global Limited";

  return renderToBuffer(
    <Document title={`${title} ${inv.invoice_no}`} author={name}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <PdfLogo />
            <View>
            <Text style={s.business}>{name}</Text>
            {biz.rc_number ? <Text style={s.headerMuted}>RC {biz.rc_number}</Text> : null}
            {biz.address ? <Text style={s.headerMuted}>{biz.address.replace(/\s*\n\s*/g, ", ")}</Text> : null}
            {biz.phone || biz.email ? <Text style={s.headerMuted}>{[biz.phone, biz.email].filter(Boolean).join("  |  ")}</Text> : null}
          </View>
          </View>
          <View>
            <Text style={s.title}>{title}</Text>
            <Text style={s.number}>{inv.invoice_no}</Text>
            <Text style={[s.stamp, { backgroundColor: stampColour[inv.status] }]}>{invoiceStatusLabels[inv.status]}</Text>
          </View>
        </View>

        <View style={s.body}>
          <View style={s.meta}>
            <View>
              <Text style={s.label}>{incoming ? "Billed to" : "Payable to"}</Text>
              <Text style={s.party}>{inv.party_name}</Text>
              {inv.lot_no ? <Text style={{ color: muted, marginTop: 3 }}>For delivery {inv.lot_no}</Text> : null}
            </View>
            <View style={s.metaGrid}>
              <View>
                <Text style={s.label}>Date</Text>
                <Text style={s.strong}>{day(inv.issue_date)}</Text>
              </View>
              <View>
                <Text style={s.label}>Due</Text>
                <Text style={s.strong}>{inv.due_date ? day(inv.due_date) : "On receipt"}</Text>
              </View>
            </View>
          </View>

          <View style={s.tableHead}>
            <Text style={[s.cDesc, s.th]}>Description</Text>
            <Text style={[s.cQty, s.th]}>Quantity</Text>
            <Text style={[s.cRate, s.th]}>Rate</Text>
            <Text style={[s.cAmt, s.th]}>Amount</Text>
          </View>
          {items.map((it) => (
            <View key={it.id} style={s.row} wrap={false}>
              <Text style={s.cDesc}>{it.description}</Text>
              <Text style={s.cQty}>
                {qty.format(Number(it.quantity))} {it.unit ?? ""}
              </Text>
              <Text style={s.cRate}>{num.format(Number(it.unit_price))}</Text>
              <Text style={[s.cAmt, s.strong]}>{num.format(Number(it.amount))}</Text>
            </View>
          ))}

          <View style={s.totals} wrap={false}>
            <View style={s.totalRow}>
              <Text style={{ color: muted }}>Total</Text>
              <Text style={s.strong}>{ngn(Number(inv.total))}</Text>
            </View>
            <View style={s.totalRow}>
              <Text style={{ color: muted }}>Paid</Text>
              <Text>{ngn(Number(inv.paid))}</Text>
            </View>
            <View style={s.balanceRow}>
              <Text style={s.strong}>{incoming ? "Balance due" : "Still to pay"}</Text>
              <Text style={s.balance}>{ngn(Number(inv.balance))}</Text>
            </View>
          </View>

          <View style={s.boxes} wrap={false}>
            {incoming && biz.account_number ? (
              <View style={s.box}>
                <Text style={s.label}>Pay into</Text>
                <Text style={s.strong}>{biz.bank_name}</Text>
                <Text>{biz.account_number}</Text>
                <Text style={{ color: muted }}>{biz.account_name}</Text>
              </View>
            ) : null}
            {payments.length > 0 ? (
              <View style={s.box}>
                <Text style={s.label}>Payments</Text>
                {payments.map((p) => (
                  <Text key={p.id} style={s.boxLine}>
                    {day(p.payment_date)}: {ngn(Number(p.amount))}, {methodLabels[p.method ?? "other"] ?? "Other"}
                  </Text>
                ))}
              </View>
            ) : null}
            {inv.notes || biz.invoice_footer ? (
              <View style={s.box}>
                <Text style={s.label}>Notes</Text>
                {inv.notes ? <Text>{inv.notes}</Text> : null}
                {biz.invoice_footer ? <Text style={{ color: muted }}>{biz.invoice_footer}</Text> : null}
              </View>
            ) : null}
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>
            {name}
            {biz.rc_number ? `  |  RC ${biz.rc_number}` : ""}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${inv.invoice_no}  |  Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
