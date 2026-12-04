import { ReceiptText } from "lucide-react";

/** Opens the PDF receipt (money in) or payment voucher (money out) for one payment. */
export function ReceiptLink({ paymentId, receiptNo, voucher }: { paymentId: string; receiptNo?: string | null; voucher?: boolean }) {
  const what = voucher ? "Voucher" : "Receipt";
  return (
    <a
      href={`/payments/${paymentId}/receipt`}
      target="_blank"
      rel="noopener"
      title={`${what}${receiptNo ? ` ${receiptNo}` : ""} (PDF)`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/8 px-2.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand/15"
    >
      <ReceiptText className="size-3.5" aria-hidden="true" /> {what}
    </a>
  );
}
