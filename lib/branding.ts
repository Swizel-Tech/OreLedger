/**
 * A company's own look: its logo and two colours, turned into the styles the
 * app is drawn with. Safe to import from server and browser code.
 */

export type Branding = { name: string | null; logo: string | null; brandColor: string | null; menuColor: string | null };

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (value: unknown): value is string => typeof value === "string" && HEX.test(value);

/** How bright a colour looks, 0 (black) to 1 (white). */
export function luminance(hex: string) {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Buttons and links must stay readable on a white page, so the main colour cannot be too pale. */
export const MAIN_TOO_LIGHT = 0.45;
/** The menu's text is white, so the menu colour has to be dark. */
export const MENU_TOO_LIGHT = 0.2;

/**
 * The style rules that recolour the app for one company. Only colours that
 * pass the checks above are used; anything else leaves the standard look.
 * The values are checked to be plain hex colours, so nothing else can be slipped into the page.
 */
export function brandCss(b: Pick<Branding, "brandColor" | "menuColor">) {
  const rules: string[] = [];
  if (isHex(b.brandColor) && luminance(b.brandColor) <= MAIN_TOO_LIGHT) {
    const c = b.brandColor;
    const ink = luminance(c) > 0.3 ? "#0f1f33" : "#ffffff";
    rules.push(
      `:root{--brand:${c};--brand-strong:color-mix(in oklab,${c} 84%,black);--highlight:color-mix(in oklab,${c} 62%,white);--brand-ink:${ink};--chart-spent:${c}}`,
      // On the dark theme the same colour is lifted so it still stands out.
      `.dark{--brand:color-mix(in oklab,${c} 78%,white);--brand-strong:color-mix(in oklab,${c} 62%,white);--highlight:color-mix(in oklab,${c} 55%,white);--brand-ink:#ffffff}`,
    );
  }
  if (isHex(b.menuColor) && luminance(b.menuColor) <= MENU_TOO_LIGHT) {
    const m = b.menuColor;
    rules.push(
      `:root,.dark{--side:${m};--side-top:color-mix(in oklab,${m} 86%,white);--side-bottom:color-mix(in oklab,${m} 78%,black);--side-glow-1:color-mix(in oklab,${m} 55%,white);--side-glow-2:color-mix(in oklab,${m} 70%,white);--side-glow-3:color-mix(in oklab,${m} 60%,white)}`,
    );
  }
  return rules.join("");
}

/** "Jos Tin Works" -> "JT": shown on the logo tile until a company uploads its logo. */
export function initials(name: string | null) {
  const words = (name ?? "").replace(/\b(limited|ltd|plc|nigeria|nig|company|co|global|and|&)\b\.?/gi, " ").split(/\s+/).filter(Boolean);
  const pick = words.length > 0 ? words : (name ?? "").split(/\s+/).filter(Boolean);
  return (pick.slice(0, 2).map((w) => w[0]).join("") || "•").toUpperCase();
}
