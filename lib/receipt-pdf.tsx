import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
// Importing the invoice module also registers the PDF fonts.
import { PdfLogo, day, line, muted, navy, ngn, sky, type Business } from "@/lib/invoice-pdf";
import { methodLabels } from "@/lib/types";

export type ReceiptData = {
  receipt_no: string;
  direction: "in" | "out";
  amount: number;
  payment_date: string;
  /** When the payment was entered in the system (ISO date and time). */
  recorded_at: string | null;
  method: string | null;
  reference: string | null;
  notes: string | null;
  voided: boolean;
  party_name: string;
  /** What the money was for, e.g. "Separation invoice INV-2026-0003 (ref GDS-2026-0007)". */
  purpose: string;
  /** Totals of the invoice or purchase this paid, when there is one. */
  doc?: { label: string; total: number; paid: number; balance: number };
};

/** "5 Dec 2026, 8:17 pm" in Nigerian time. */
function stamp(iso: string | null) {
  if (!iso) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" }).format(new Date(iso));
}

const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ones[Math.floor(n / 100)]} hundred`);
    n %= 100;
    if (n) parts.push("and");
  }
  if (n >= 20) parts.push(tens[Math.floor(n / 10)] + (n % 10 ? `-${ones[n % 10]}` : ""));
  else if (n > 0) parts.push(ones[n]);
  return parts.join(" ");
}

/** 1250000.5 -> "One million, two hundred and fifty thousand naira, fifty kobo only". */
export function nairaInWords(amount: number): string {
  const kobo = Math.round(Math.abs(amount) * 100);
  let naira = Math.floor(kobo / 100);
  const k = kobo % 100;
  const groups: string[] = [];
  const scales = ["", " thousand", " million", " billion", " trillion"];
  for (let i = 0; naira > 0 && i < scales.length; i++, naira = Math.floor(naira / 1000)) {
    const chunk = naira % 1000;
    if (chunk) groups.unshift(below1000(chunk) + scales[i]);
  }
  // "one million and five" rather than "one million, five".
  const last = groups.length > 1 && !groups[groups.length - 1].includes(" and ") && !groups[groups.length - 1].includes("thousand") ? groups.pop() : null;
  let words = groups.join(", ") + (last ? ` and ${last}` : "");
  if (!words) words = "zero";
  words += " naira";
  if (k) words += `, ${below1000(k)} kobo`;
  words += " only";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const s = StyleSheet.create({
  page: { fontFamily: "Geist", fontSize: 10, color: "#0f1f33", paddingBottom: 28 },
  header: { backgroundColor: navy, color: "#ffffff", paddingVertical: 14, paddingHorizontal: 32, flexDirection: "row", justifyContent: "space-between" },
  business: { fontFamily: "Fraunces", fontSize: 18, fontWeight: 600 },
  headerMuted: { color: "#a9c0dc", marginTop: 2, maxWidth: 250, fontSize: 9 },
  title: { fontFamily: "Fraunces", fontSize: 22, fontWeight: 600, color: "#5cc8ff", textAlign: "right" },
  number: { textAlign: "right", marginTop: 3 },
  stamp: { marginTop: 6, alignSelf: "flex-end", fontSize: 9, fontWeight: 600, color: "#ffffff", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 10 },
  body: { paddingHorizontal: 32, paddingTop: 12 },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 20 },
  label: { color: muted, fontSize: 8.5, marginBottom: 3 },
  party: { fontFamily: "Fraunces", fontSize: 16, fontWeight: 600 },
  amountBox: { backgroundColor: "#eaf5fd", borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14, minWidth: 190, alignItems: "flex-end" },
  amount: { fontFamily: "Fraunces", fontSize: 20, fontWeight: 600, color: sky },
  words: { marginTop: 10, padding: 8, borderWidth: 1, borderColor: line, borderRadius: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 10 },
  cell: { width: "25%", marginBottom: 6, paddingRight: 10 },
  strong: { fontWeight: 600 },
  docBox: { marginTop: 2, backgroundColor: "#f4f8fc", borderRadius: 6, padding: 8, flexDirection: "row", justifyContent: "space-between" },
  signs: { flexDirection: "row", gap: 40, marginTop: 26 },
  sign: { flex: 1, borderTopWidth: 1, borderColor: "#8fa3bb", paddingTop: 5, color: muted, fontSize: 8.5 },
  footer: { position: "absolute", bottom: 12, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", color: muted, fontSize: 8, borderTopWidth: 1, borderColor: line, paddingTop: 5 },
});

/** A receipt for money received, or a payment voucher for money paid out. Half an A4 sheet, landscape. */
export function renderReceiptPdf(r: ReceiptData, biz: Business) {
  const incoming = r.direction === "in";
  const title = incoming ? "Receipt" : "Payment voucher";
  const name = biz.business_name || "Wendish Global Limited";

  return renderToBuffer(
    <Document title={`${title} ${r.receipt_no}`} author={name}>
      <Page size="A5" orientation="landscape" style={s.page}>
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
            <Text style={s.number}>{r.receipt_no}</Text>
            <Text style={[s.stamp, { backgroundColor: r.voided ? "#b4233c" : "#1f8a5b" }]}>{r.voided ? "Void" : incoming ? "Received" : "Paid"}</Text>
          </View>
        </View>

        <View style={s.body}>
          <View style={s.top}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{incoming ? "Received from" : "Paid to"}</Text>
              <Text style={s.party}>{r.party_name}</Text>
              <Text style={{ marginTop: 6, color: muted }}>For: {r.purpose}</Text>
            </View>
            <View style={s.amountBox}>
              <Text style={s.label}>Amount</Text>
              <Text style={s.amount}>{ngn(r.amount)}</Text>
            </View>
          </View>

          <View style={s.words}>
            <Text style={s.label}>Amount in words</Text>
            <Text style={s.strong}>{nairaInWords(r.amount)}</Text>
          </View>

          <View style={s.grid}>
            <View style={s.cell}>
              <Text style={s.label}>Date</Text>
              <Text style={s.strong}>{day(r.payment_date)}</Text>
            </View>
            <View style={s.cell}>
              <Text style={s.label}>Time recorded</Text>
              <Text style={s.strong}>{stamp(r.recorded_at)}</Text>
            </View>
            <View style={s.cell}>
              <Text style={s.label}>How it was paid</Text>
              <Text style={s.strong}>{methodLabels[r.method ?? "other"] ?? "Other"}</Text>
            </View>
            <View style={s.cell}>
              <Text style={s.label}>Reference</Text>
              <Text style={s.strong}>{r.reference || "None"}</Text>
            </View>
          </View>

          {r.doc ? (
            <View style={s.docBox}>
              <Text>
                {r.doc.label} total: <Text style={s.strong}>{ngn(r.doc.total)}</Text>
              </Text>
              <Text>
                Paid so far: <Text style={s.strong}>{ngn(r.doc.paid)}</Text>
              </Text>
              <Text>
                Balance: <Text style={s.strong}>{r.doc.balance <= 0.004 ? "Nil. Paid in full." : ngn(r.doc.balance)}</Text>
              </Text>
            </View>
          ) : null}
          {r.notes ? <Text style={{ marginTop: 8, color: muted }}>Note: {r.notes}</Text> : null}

          <View style={s.signs} wrap={false}>
            <Text style={s.sign}>{incoming ? `Received by, for ${name}` : `Paid by, for ${name}`}</Text>
            <Text style={s.sign}>{incoming ? "Paid by (name and signature)" : "Received by (name and signature)"}</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>
            {name}
            {biz.rc_number ? `  |  RC ${biz.rc_number}` : ""}
          </Text>
          <Text>
            {r.receipt_no}  |  Recorded {stamp(r.recorded_at)}
          </Text>
        </View>
      </Page>
    </Document>,
  );
}
