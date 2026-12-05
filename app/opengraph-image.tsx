import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when the link is shared (WhatsApp, iMessage, Slack, email).
export const alt = "Wendish Global Limited: tin shed ERP";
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
          <svg width="150" height="150" viewBox="0 0 48 48">
            <rect width="48" height="48" rx="12" fill="#ffffff" />
            <rect x="9.8" y="8.4" width="14.3" height="14.4" fill="#01be64" />
            <rect x="25" y="8.4" width="14.9" height="14.4" fill="#01be64" />
            <rect x="24.8" y="24.2" width="15.1" height="15" fill="#01be64" />
            <circle cx="16" cy="31.4" r="7.9" fill="#031047" />
          </svg>
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 80px", width: "100%" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#5cc8ff", letterSpacing: 1 }}>Tin shed ERP</div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 92, lineHeight: 1.02, letterSpacing: -2 }}>Wendish Global</div>
            <div style={{ display: "flex", fontSize: 92, lineHeight: 1.02, letterSpacing: -2 }}>Limited</div>
            <div style={{ display: "flex", marginTop: 26, fontSize: 34, color: "#d9e6f5" }}>
              Every truckload, from the scale to settlement.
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
