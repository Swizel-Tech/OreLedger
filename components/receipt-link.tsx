import { DownloadButton } from "@/components/download-button";

/** Downloads the PDF receipt (money in) or payment voucher (money out) for one payment. */
export function ReceiptLink({ paymentId, receiptNo, voucher }: { paymentId: string; receiptNo?: string | null; voucher?: boolean }) {
  const what = voucher ? "Voucher" : "Receipt";
  return (
    <DownloadButton
      href={`/payments/${paymentId}/receipt`}
      filename={`${receiptNo ?? `${what}-${paymentId.slice(0, 8)}`}.pdf`}
      title={`Download ${what.toLowerCase()}${receiptNo ? ` ${receiptNo}` : ""} (PDF)`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand/8 px-2.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand/15 active:scale-95"
    >
      {what}
    </DownloadButton>
  );
}
