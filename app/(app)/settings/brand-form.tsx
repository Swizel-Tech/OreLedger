"use client";

import { useRef, useState } from "react";
import { ImageUp, Palette, RotateCcw, Trash2 } from "lucide-react";
import { CompanyMark } from "@/components/brand-mark";
import { Button, FormSection } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { isHex, luminance, MAIN_TOO_LIGHT, MENU_TOO_LIGHT } from "@/lib/branding";
import { saveBrand } from "./actions";

const STANDARD = { brand: "#0a7cc9", menu: "#0b2545" };
/** Logos are shrunk to fit this many pixels a side before saving: plenty for a menu, small enough to load at once. */
const LOGO_SIDE = 256;

/** Reads a picture file and returns it, shrunk, as a PNG the page can show directly. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, LOGO_SIDE / Math.max(img.naturalWidth || LOGO_SIDE, img.naturalHeight || LOGO_SIDE));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || LOGO_SIDE) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || LOGO_SIDE) * scale));
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    img.src = url;
  });
}

function ColourField({ label, hint, name, value, standard, onChange, warning }: { label: string; hint: string; name: string; value: string; standard: string; onChange: (v: string) => void; warning: string | null }) {
  return (
    <div>
      <label className="block text-sm font-medium">
        {label}
        <span className="mt-1.5 flex items-center gap-2">
          <input type="color" name={name} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-surface p-1" />
          <span className="tabular text-sm text-muted">{value.toUpperCase()}</span>
          {value.toLowerCase() !== standard && (
            <button type="button" onClick={() => onChange(standard)} className="inline-flex items-center gap-1 text-xs font-medium text-brand underline-offset-2 hover:underline">
              <RotateCcw className="size-3.5" aria-hidden="true" /> Standard
            </button>
          )}
        </span>
      </label>
      <p className="mt-1 text-xs text-muted">{hint}</p>
      {warning && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {warning}
        </p>
      )}
    </div>
  );
}

/** A company's own logo and colours. What is chosen here is what its people see across the app. */
export function BrandForm({ name, logo: savedLogo, brandColor, menuColor }: { name: string; logo: string | null; brandColor: string | null; menuColor: string | null }) {
  const [logo, setLogo] = useState<string | null>(savedLogo);
  const [brand, setBrand] = useState(isHex(brandColor) ? brandColor : STANDARD.brand);
  const [menu, setMenu] = useState(isHex(menuColor) ? menuColor : STANDARD.menu);
  const [fileError, setFileError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { state, pending, onSubmit } = useFormAction(saveBrand);

  const brandWarning = luminance(brand) > MAIN_TOO_LIGHT ? "Too pale: buttons and links would be hard to read. Pick a deeper colour." : null;
  const menuWarning = luminance(menu) > MENU_TOO_LIGHT ? "Too light: the menu's white text would be hard to read. Pick a darker colour." : null;

  async function choose(file: File | undefined) {
    setFileError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setFileError("Choose a picture file (PNG, JPG or SVG).");
    try {
      setLogo(await shrink(file));
    } catch {
      setFileError("That picture could not be read. Try a PNG or JPG.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mb-6 max-w-3xl">
      <FormSection icon={Palette} tone="plum" title="Your brand" description="Your logo and colours across the app, for everyone in your business.">
        <input type="hidden" name="brand_logo" value={logo ?? ""} />
        <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
          <div>
            <p className="text-sm font-medium">Logo</p>
            {/* Shown the way the menu will show it: on the menu colour, with the name beside it. */}
            <div className="mt-1.5 flex items-center gap-3 rounded-2xl p-3" style={{ background: menuWarning ? STANDARD.menu : menu }}>
              <CompanyMark name={name} logo={logo} />
              <span className="font-display max-w-[9rem] text-sm font-semibold leading-tight text-white">{name}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => choose(e.target.files?.[0])} />
              <Button type="button" variant="secondary" small onClick={() => picker.current?.click()}>
                <ImageUp className="size-3.5" aria-hidden="true" /> {logo ? "Change logo" : "Upload logo"}
              </Button>
              {logo && (
                <Button type="button" variant="secondary" small onClick={() => setLogo(null)}>
                  <Trash2 className="size-3.5" aria-hidden="true" /> Remove
                </Button>
              )}
            </div>
            {fileError && (
              <p role="alert" className="mt-1 text-xs text-danger">
                {fileError}
              </p>
            )}
            <p className="mt-1 max-w-[16rem] text-xs text-muted">A square logo on a white or clear background looks best.</p>
          </div>
          <div className="grid content-start gap-5 sm:grid-cols-2">
            <ColourField label="Main colour" hint="Buttons, links and highlights." name="brand_color" value={brand} standard={STANDARD.brand} onChange={setBrand} warning={brandWarning} />
            <ColourField label="Menu colour" hint="The side menu. Its text is white, so keep it dark." name="menu_color" value={menu} standard={STANDARD.menu} onChange={setMenu} warning={menuWarning} />
            <div className="sm:col-span-2">
              <p className="text-sm font-medium">Preview</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                <span className="rounded-xl px-4 py-2 text-sm font-medium" style={{ background: brand, color: luminance(brand) > 0.3 ? "#0f1f33" : "#ffffff" }}>
                  A button
                </span>
                <span className="text-sm font-semibold underline underline-offset-2" style={{ color: brand }}>
                  A link
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || Boolean(brandWarning) || Boolean(menuWarning)}>
            {pending ? "Saving…" : "Save brand"}
          </Button>
          {state.ok && !pending && <p className="text-sm text-ok">Saved. The app now uses your brand.</p>}
          {state.error && (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          )}
        </div>
      </FormSection>
    </form>
  );
}
