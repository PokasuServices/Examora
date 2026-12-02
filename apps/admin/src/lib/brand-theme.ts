import { BRAND_SHADES, brandScale } from "@examora/types";

/**
 * Applies a client's brand colour (ADR-0026; own colours since 1.1, ADR-0037)
 * by setting the --brand-<shade> variables Tailwind's primary-* colours read.
 * A preset key uses its Tailwind palette; "#rrggbb" gets shades worked out
 * from it. Null (or anything unknown) goes back to Examora's indigo.
 */
export function applyBrandColor(value: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const scale = brandScale(value);
  for (const shade of BRAND_SHADES) {
    if (scale) root.style.setProperty(`--brand-${shade}`, scale[shade]);
    else root.style.removeProperty(`--brand-${shade}`);
  }
}
