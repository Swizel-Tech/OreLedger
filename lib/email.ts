import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { appConfig } from "@/config/app";

/**
 * Email alerts.
 *
 * Sent through Resend (https://resend.com). Needs two things to be switched on:
 *   1. RESEND_API_KEY in the environment (Vercel → Settings → Environment Variables).
 *   2. An alert email address saved on the Settings page.
 * ALERT_FROM_EMAIL sets the sender, e.g. "Wendish ERP <alerts@yourdomain.com>".
 * Until a domain is verified in Resend, its test sender only delivers to the
 * address the Resend account was opened with.
 *
 * An alert never blocks or fails the action that triggered it: it is sent after
 * the response, and any error is only logged.
 */

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

export function siteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  );
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Alert = {
  subject: string;
  heading: string;
  /** Label and value pairs shown as a small table. */
  facts?: [string, string][];
  note?: string;
  /** Path inside the app, e.g. /lots/123. */
  path?: string;
  linkLabel?: string;
};

function html(a: Alert) {
  const rows = (a.facts ?? [])
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#566a82;font-size:14px;white-space:nowrap">${escape(k)}</td><td style="padding:6px 0;color:#0f1f33;font-size:14px;font-weight:600">${escape(v)}</td></tr>`,
    )
    .join("");
  const link = a.path
    ? `<p style="margin:24px 0 0"><a href="${siteUrl()}${a.path}" style="display:inline-block;background:#0a7cc9;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">${escape(a.linkLabel ?? "Open in the ERP")}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#edf3f9;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #d5e0ec;border-radius:16px;overflow:hidden">
<tr><td style="background:#0b2545;padding:18px 24px;color:#ffffff;font-size:15px;font-weight:600">${escape(appConfig.name)} <span style="color:#5cc8ff;font-weight:400">${escape(appConfig.tagline)}</span></td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;line-height:1.25;color:#0f1f33">${escape(a.heading)}</h1>
${a.note ? `<p style="margin:0 0 12px;color:#566a82;font-size:14px;line-height:1.5">${escape(a.note)}</p>` : ""}
${rows ? `<table role="presentation" cellpadding="0" cellspacing="0">${rows}</table>` : ""}
${link}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #d5e0ec;color:#566a82;font-size:12px">You get these because alerts are switched on in Settings.</td></tr>
</table></td></tr></table></body></html>`;
}

/** Queues an alert email. Safe to call anywhere in a server action. */
export function sendAlert(supabase: SupabaseClient, alert: Alert) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;

  after(async () => {
    try {
      const { data } = await supabase.from("settings").select("alert_email, alerts_enabled").maybeSingle();
      const to = String(data?.alert_email ?? "")
        .split(/[,;\s]+/)
        .filter((e) => e.includes("@"));
      if (!data?.alerts_enabled || to.length === 0) return;

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.ALERT_FROM_EMAIL ?? "Wendish ERP <onboarding@resend.dev>",
          to,
          subject: alert.subject,
          html: html(alert),
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) console.error("Alert email was not sent:", response.status, await response.text());
    } catch (error) {
      console.error("Alert email failed:", error);
    }
  });
}
