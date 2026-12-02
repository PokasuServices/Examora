/**
 * A client's own brand colour (version 1.1, ADR-0037): any "#rrggbb" becomes
 * the eleven shades the apps use (primary-50 … primary-950), worked out in
 * OKLCH so each step looks evenly lighter or darker whatever the hue.
 *
 * The chosen colour is shade 600, the one behind white button text. When white
 * text on it would be hard to read (contrast under 4.5:1), shade 600 is
 * darkened just enough and `adjusted` says so; the picker explains it.
 */
import { BRAND_PALETTES } from "./brand-palettes";
import { BRAND_COLOR_KEYS, type BrandColorKey } from "./licence";

export const BRAND_SHADES = [
  "50",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
  "950",
] as const;
export type BrandShade = (typeof BRAND_SHADES)[number];
/** Shade → "R G B", as the --brand-<shade> CSS variables take it. */
export type BrandScale = Record<BrandShade, string>;

/** A preset key ("teal") or the client's own colour ("#1f6feb"). */
export type BrandColor = BrandColorKey | `#${string}`;

const HEX = /^#[0-9a-f]{6}$/;

/** "#1F6FEB", "1f6feb" or "#1f6" → "#1f6feb"; anything else → null. */
export function normaliseHex(value: string): `#${string}` | null {
  let v = value.trim().toLowerCase();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return HEX.test(v) ? (v as `#${string}`) : null;
}

export function isBrandColor(value: unknown): value is BrandColor {
  return (
    typeof value === "string" &&
    (BRAND_COLOR_KEYS.includes(value as BrandColorKey) || HEX.test(value))
  );
}

// ------------------------------------------------------------ colour maths

type Rgb = [number, number, number]; // 0–1, sRGB

function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function to255(c: number) {
  return Math.round(Math.min(1, Math.max(0, c)) * 255);
}

export function rgbToHex([r, g, b]: Rgb): `#${string}` {
  return `#${[r, g, b].map((c) => to255(c).toString(16).padStart(2, "0")).join("")}`;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklch(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

/** Linear-light RGB, possibly outside 0–1 when the colour is out of gamut. */
function oklchToLinear(L: number, C: number, h: number): Rgb {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH → sRGB, lowering chroma until the colour can be shown. */
function oklchToRgb(L: number, C: number, h: number): Rgb {
  const fits = (c: number) => oklchToLinear(L, c, h).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  let c = C;
  if (!fits(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  return oklchToLinear(L, c, h).map((v) => fromLinear(Math.min(1, Math.max(0, v)))) as Rgb;
}

function luminance(rgb: Rgb) {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two "#rrggbb" colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(hexToRgb(a)), luminance(hexToRgb(b))].sort((p, q) => q - p) as [
    number,
    number,
  ];
  return (x + 0.05) / (y + 0.05);
}

// ------------------------------------------------------------------ scale

/** Lightness of Tailwind's own steps (indigo, in OKLCH), used as the spacing. */
const STEP_L: Record<BrandShade, number> = {
  "50": 0.962,
  "100": 0.93,
  "200": 0.87,
  "300": 0.785,
  "400": 0.673,
  "500": 0.585,
  "600": 0.511,
  "700": 0.457,
  "800": 0.398,
  "900": 0.359,
  "950": 0.257,
};
/** Share of the chosen colour's chroma each step keeps (pale and deep steps are calmer). */
const STEP_C: Record<BrandShade, number> = {
  "50": 0.12,
  "100": 0.22,
  "200": 0.4,
  "300": 0.62,
  "400": 0.85,
  "500": 0.96,
  "600": 1,
  "700": 0.94,
  "800": 0.84,
  "900": 0.72,
  "950": 0.58,
};

/** Text on buttons is white; WCAG AA for normal text. */
export const BRAND_MIN_CONTRAST = 4.5;

export interface CustomBrandScale {
  scale: BrandScale;
  /** Shade 600 as "#rrggbb": the chosen colour, or a darker one when `adjusted`. */
  button: `#${string}`;
  /** True when the colour was too light for white text and shade 600 was darkened. */
  adjusted: boolean;
  /** White text on shade 600. */
  contrast: number;
}

export function customBrandScale(hex: string): CustomBrandScale {
  const chosen = normaliseHex(hex) ?? "#4f46e5";
  const [L0, C0, h] = rgbToOklch(hexToRgb(chosen));

  // Shade 600: the colour itself, unless white text on it is too faint.
  let L600 = L0;
  let button = chosen;
  let adjusted = false;
  while (contrastRatio("#ffffff", button) < BRAND_MIN_CONTRAST && L600 > 0.05) {
    L600 -= 0.005;
    button = rgbToHex(oklchToRgb(L600, C0, h));
    adjusted = true;
  }

  const top = Math.max(0.965, L600 + 0.1);
  const bottom = Math.min(0.26, L600 - 0.12);
  const scale = {} as BrandScale;
  for (const shade of BRAND_SHADES) {
    let L: number;
    if (shade === "600") L = L600;
    else if (STEP_L[shade] > STEP_L["600"]) {
      // Pale steps never get darker than Tailwind's, so a deep navy still has
      // light shades that read as text in dark mode.
      const t = (STEP_L["50"] - STEP_L[shade]) / (STEP_L["50"] - STEP_L["600"]);
      L = Math.max(STEP_L[shade], top - t * (top - L600));
    } else {
      const t = (STEP_L["600"] - STEP_L[shade]) / (STEP_L["600"] - STEP_L["950"]);
      L = L600 - t * (L600 - bottom);
    }
    const rgb = shade === "600" ? hexToRgb(button) : oklchToRgb(L, C0 * STEP_C[shade], h);
    scale[shade] = rgb.map(to255).join(" ");
  }
  return {
    scale,
    button: button as `#${string}`,
    adjusted,
    contrast: contrastRatio("#ffffff", button),
  };
}

/**
 * The shades for a client's colour: a preset's Tailwind palette, or one
 * worked out from their own colour. Null = Examora's default (indigo).
 */
export function brandScale(value: string | null | undefined): BrandScale | null {
  if (!value || value === "indigo") return null;
  if (value.startsWith("#")) return normaliseHex(value) ? customBrandScale(value).scale : null;
  return (BRAND_PALETTES[value] as BrandScale | undefined) ?? null;
}

/** "#rrggbb" for any brand value (a preset's 600, or the colour as buttons show it). */
export function brandSwatch(value: string | null | undefined): `#${string}` {
  const scale = brandScale(value) ?? (BRAND_PALETTES.indigo as BrandScale);
  return rgbToHex(scale["600"].split(" ").map((n) => Number(n) / 255) as Rgb);
}
