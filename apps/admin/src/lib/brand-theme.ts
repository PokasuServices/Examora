import { BRAND_PALETTES } from "./brand-palettes";

/**
 * Applies a client's brand colour preset (ADR-0026) by setting the
 * --brand-<shade> variables Tailwind's primary-* colours read. Null (or an
 * unknown key) goes back to Examora's indigo from globals.css.
 */
export function applyBrandColor(key: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const palette = key && key !== "indigo" ? BRAND_PALETTES[key] : undefined;
  for (const shade of Object.keys(BRAND_PALETTES.indigo!)) {
    if (palette?.[shade]) root.style.setProperty(`--brand-${shade}`, palette[shade]);
    else root.style.removeProperty(`--brand-${shade}`);
  }
}
