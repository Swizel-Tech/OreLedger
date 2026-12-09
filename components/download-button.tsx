"use client";

import { useState, type ReactNode } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Saves a PDF (invoice, receipt, voucher, statement) instead of opening a preview.
 *
 * On a phone it opens the phone's own share sheet with the PDF attached, so it can be
 * saved to Files, sent on WhatsApp or printed in one step. (A plain download link does
 * not work reliably inside an app installed to the iPhone home screen.)
 * On a computer it downloads straight to the Downloads folder.
 */
export function DownloadButton({
  href,
  filename,
  className,
  children,
  title,
  mime = "application/pdf",
}: {
  href: string;
  /** e.g. "RCT-2026-0001.pdf" */
  filename: string;
  className?: string;
  children: ReactNode;
  title?: string;
  /** File type. PDFs by default; "text/csv" for Excel lists. */
  mime?: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  const save = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      const response = await fetch(href, { credentials: "same-origin" });
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const file = new File([blob], filename, { type: mime });

      const phone = matchMedia("(pointer: coarse)").matches;
      if (phone && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: filename.replace(/\.(pdf|csv|json)$/, "") });
        } catch (error) {
          // Closing the share sheet without choosing anything is not a failure.
          if ((error as Error).name !== "AbortError") throw error;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
      setState("idle");
    } catch {
      setState("failed");
      setTimeout(() => setState("idle"), 4000);
    }
  };

  return (
    <button type="button" onClick={save} disabled={state === "busy"} title={title} aria-busy={state === "busy"} className={cn("disabled:opacity-70", className)}>
      {state === "busy" ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
      {state === "failed" ? <span>Failed, tap to retry</span> : children}
    </button>
  );
}
