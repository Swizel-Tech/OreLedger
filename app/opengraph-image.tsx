import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when the link is shared (WhatsApp, iMessage, Slack, email).
export const alt = "Mineralserv: mineral shed ERP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const steps = ["Weighed in", "Separated", "Settled"];

export default async function OpengraphImage() {
  const fraunces = await readFile(join(process.cwd(), "assets/Fraunces-SemiBold.woff"));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #0b2545 0%, #0d3566 55%, #0a7cc9 130%)",
          color: "#ffffff",
          fontFamily: "Fraunces",
          position: "relative",
        }}
      >
        {/* Dial rings, top right */}
        <div style={{ position: "absolute", right: -160, top: -160, width: 640, height: 640, borderRadius: 640, border: "2px solid rgba(92,200,255,0.25)", display: "flex" }} />
        <div style={{ position: "absolute", right: -60, top: -60, width: 440, height: 440, borderRadius: 440, border: "2px solid rgba(92,200,255,0.35)", display: "flex" }} />
        <div style={{ position: "absolute", right: 40, top: 40, width: 240, height: 240, borderRadius: 240, background: "rgba(92,200,255,0.12)", border: "2px solid rgba(92,200,255,0.5)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {/* The Mineralserv mark on its white tile (same drawing as components/brand-mark.tsx). */}
          <svg width="150" height="150" viewBox="0 0 48 48">
            <rect width="48" height="48" rx="12" fill="#ffffff" />
            <g transform="translate(11.35 9.45) scale(0.2)">
              <path d="M63 0 116.5 31h-107z" fill="#10302b" />
              <rect y="43" width="79" height="24.5" fill="#10302b" />
              <rect x="90" y="43" width="36.5" height="24.5" fill="#ebb721" />
              <rect y="79" width="79" height="24.5" fill="#10302b" />
              <rect x="90" y="79" width="36.5" height="24.5" fill="#10302b" />
              <path d="M9.5 114.5h107L63 145.5z" fill="#10302b" />
            </g>
          </svg>
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", width: "100%" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#5cc8ff", letterSpacing: 1 }}>Mineral shed ERP</div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 108, lineHeight: 1.02, letterSpacing: -3 }}>Mineralserv</div>
            <div style={{ display: "flex", marginTop: 26, fontSize: 34, color: "#d9e6f5" }}>
              Every mineral, every kilo, every naira accounted for.
            </div>
          </div>

          <div style={{ display: "flex", gap: 16 }}>
            {steps.map((step, i) => (
              <div
                key={step}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 24px 12px 12px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  fontSize: 28,
                }}
              >
                <div style={{ display: "flex", width: 40, height: 40, borderRadius: 40, background: "#5cc8ff", color: "#0b2545", alignItems: "center", justifyContent: "center", fontSize: 24 }}>
                  {i + 1}
                </div>
                {step}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Fraunces", data: fraunces, style: "normal", weight: 600 }] },
  );
}
