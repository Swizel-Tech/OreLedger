import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
// Importing the invoice module also registers the PDF fonts.
import { PdfLogo, day, line, muted, navy, ngn, sky, type Business } from "@/lib/invoice-pdf";
import { returnTerms, type Dividend, type InvestmentSummary } from "@/lib/types";

type Movement = { date: string; what: string; amount: number; direction: "in" | "out"; receipt_no: string | null };

const s = StyleSheet.create({
  page: { fontFamily: "Geist", fontSize: 9.5, color: "#0f1f33", paddingBottom: 56 },
  header: { backgroundColor: navy, color: "#ffffff", paddingVertical: 24, paddingHorizontal: 36, flexDirection: "row", justifyContent: "space-between" },
  business: { fontFamily: "Fraunces", fontSize: 18, fontWeight: 600 },
  headerMuted: { color: "#a9c0dc", marginTop: 2, maxWidth: 260, fontSize: 9 },
  title: { fontFamily: "Fraunces", fontSize: 22, fontWeight: 600, color: "#5cc8ff", textAlign: "right" },
  body: { paddingHorizontal: 36, paddingTop: 22 },
  label: { color: muted, fontSize: 8.5, marginBottom: 2 },
  strong: { fontWeight: 600 },
  party: { fontFamily: "Fraunces", fontSize: 15, fontWeight: 600 },
  boxes: { flexDirection: "row", gap: 8, marginTop: 16 },
  box: { flex: 1, backgroundColor: "#eaf5fd", borderRadius: 6, padding: 9 },
  boxValue: { fontFamily: "Fraunces", fontSize: 11, fontWeight: 600, color: sky, marginTop: 2 },
  h2: { fontFamily: "Fraunces", fontSize: 12, fontWeight: 600, marginTop: 20, marginBottom: 6 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderColor: navy, paddingBottom: 4, color: muted, fontSize: 8.5 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderColor: line, paddingVertical: 5 },
  right: { textAlign: "right" },
  footer: { position: "absolute", bottom: 22, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", color: muted, fontSize: 8, borderTopWidth: 1, borderColor: line, paddingTop: 7 },
});

/** Everything on one investment for the investor: the terms, the payouts and every naira moved. */
export function renderStatementPdf(inv: InvestmentSummary, dividends: Dividend[], paidByDividend: Record<string, number>, movements: Movement[], biz: Business, asOf: string) {
  const name = biz.business_name || "Wendish Global Limited";
  const held = Number(inv.paid_in) - Number(inv.principal_back);
  const outstanding = dividends.filter((d) => d.status === "due" && d.due_date <= asOf).reduce((sum, d) => sum + Number(d.amount_due) - (paidByDividend[d.id] ?? 0), 0);

  return renderToBuffer(
    <Document title={`Investor statement ${inv.investment_no}`} author={name}>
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
            <Text style={s.title}>Investor statement</Text>
            <Text style={[s.right, { marginTop: 3 }]}>{inv.investment_no}</Text>
            <Text style={[s.right, { color: "#a9c0dc", marginTop: 2, fontSize: 9 }]}>As at {day(asOf)}</Text>
          </View>
        </View>

        <View style={s.body}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 20 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Investor</Text>
              <Text style={s.party}>{inv.investor_name}</Text>
              {inv.purpose ? <Text style={{ marginTop: 4, color: muted }}>For: {inv.purpose}</Text> : null}
            </View>
            <View style={{ width: 210 }}>
              <Text style={s.label}>Agreement</Text>
              <Text style={s.strong}>{returnTerms(inv)}</Text>
              <Text style={{ marginTop: 2 }}>
                {day(inv.start_date)} to {inv.end_date ? day(inv.end_date) : "open-ended"}
              </Text>
            </View>
          </View>

          <View style={s.boxes}>
            {[
              ["Amount agreed", ngn(Number(inv.amount))],
              ["Paid in", ngn(Number(inv.paid_in))],
              ["Payouts paid", ngn(Number(inv.payouts_paid))],
              ["Payouts due now", outstanding > 0.004 ? ngn(outstanding) : "Nil"],
              ["Principal still held", ngn(held)],
            ].map(([label, value]) => (
              <View key={label} style={s.box}>
                <Text style={s.label}>{label}</Text>
                <Text style={s.boxValue}>{value.replace("NGN ", "")}</Text>
              </View>
            ))}
          </View>

          <Text style={{ marginTop: 4, color: muted, fontSize: 8 }}>Amounts in the boxes are in naira (NGN).</Text>

          <Text style={s.h2}>Payouts</Text>
          <View style={s.th}>
            <Text style={{ width: "22%" }}>Due</Text>
            <Text style={{ width: "34%" }}>Period covered</Text>
            <Text style={[{ width: "16%" }, s.right]}>Amount</Text>
            <Text style={[{ width: "16%" }, s.right]}>Paid</Text>
            <Text style={[{ width: "12%" }, s.right]}>Status</Text>
          </View>
          {dividends.length === 0 ? <Text style={{ paddingVertical: 6, color: muted }}>No payouts listed yet.</Text> : null}
          {dividends.map((d) => (
            <View key={d.id} style={s.tr} wrap={false}>
              <Text style={{ width: "22%" }}>{day(d.due_date)}</Text>
              <Text style={{ width: "34%" }}>
                {day(d.period_start)} to {day(d.period_end)}
              </Text>
              <Text style={[{ width: "16%" }, s.right]}>{ngn(Number(d.amount_due))}</Text>
              <Text style={[{ width: "16%" }, s.right]}>{ngn(paidByDividend[d.id] ?? 0)}</Text>
              <Text style={[{ width: "12%" }, s.right, s.strong]}>{d.status === "paid" ? "Paid" : d.due_date <= asOf ? "Due" : "Coming"}</Text>
            </View>
          ))}

          <Text style={s.h2}>Money moved</Text>
          <View style={s.th}>
            <Text style={{ width: "20%" }}>Date</Text>
            <Text style={{ width: "40%" }}>What</Text>
            <Text style={{ width: "20%" }}>Receipt or voucher</Text>
            <Text style={[{ width: "20%" }, s.right]}>Amount</Text>
          </View>
          {movements.length === 0 ? <Text style={{ paddingVertical: 6, color: muted }}>No money has moved yet.</Text> : null}
          {movements.map((m, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Text style={{ width: "20%" }}>{day(m.date)}</Text>
              <Text style={{ width: "40%" }}>{m.what}</Text>
              <Text style={{ width: "20%" }}>{m.receipt_no ?? ""}</Text>
              <Text style={[{ width: "20%" }, s.right, s.strong]}>{m.direction === "in" ? ngn(m.amount) : `(${ngn(m.amount)})`}</Text>
            </View>
          ))}
          <Text style={{ marginTop: 6, color: muted, fontSize: 8.5 }}>Amounts in brackets were paid out to the investor.</Text>
        </View>

        <View style={s.footer} fixed>
          <Text>
            {name}
            {biz.rc_number ? `  |  RC ${biz.rc_number}` : ""}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${inv.investment_no}  |  Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
