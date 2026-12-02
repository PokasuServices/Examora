import {
  BRAND_SHADES,
  brandScale,
  brandSwatch,
  contrastRatio,
  customBrandScale,
  isBrandColor,
  normaliseHex,
  rgbToHex,
} from "@examora/types";

const hex = (rgb: string) =>
  rgbToHex(rgb.split(" ").map((n) => Number(n) / 255) as [number, number, number]);

describe("brand colours (ADR-0037)", () => {
  it("accepts presets and #rrggbb only", () => {
    expect(isBrandColor("teal")).toBe(true);
    expect(isBrandColor("#1f6feb")).toBe(true);
    expect(isBrandColor("#1F6FEB")).toBe(false); // stored lower case
    expect(isBrandColor("tomato")).toBe(false);
    expect(normaliseHex("1F6")).toBe("#11ff66");
    expect(normaliseHex("#12345")).toBeNull();
  });

  it.each(["#4f46e5", "#e11d48", "#facc15", "#22c55e", "#0b1f3a", "#808080", "#7c2d12"])(
    "works out readable, ordered shades from %s",
    (color) => {
      const { scale, button, adjusted, contrast } = customBrandScale(color);
      // White text on buttons stays readable; a dark enough colour is used as it is.
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      if (!adjusted) expect(button).toBe(color);
      // Light shades read as text on the dark-mode background.
      expect(contrastRatio(hex(scale["400"]), "#171717")).toBeGreaterThanOrEqual(4.5);
      // Each step is darker than the one before.
      const lum = BRAND_SHADES.map((s) => contrastRatio(hex(scale[s]), "#000000"));
      lum.slice(1).forEach((l, i) => expect(l).toBeLessThan(lum[i]!));
    },
  );

  it("darkens a light colour for buttons and says so", () => {
    const yellow = customBrandScale("#facc15");
    expect(yellow.adjusted).toBe(true);
    expect(yellow.button).not.toBe("#facc15");
  });

  it("gives presets their own palette and indigo/null the default", () => {
    expect(brandScale("teal")?.["600"]).toBe("13 148 136");
    expect(brandScale("indigo")).toBeNull();
    expect(brandScale(null)).toBeNull();
    expect(brandScale("#nothex")).toBeNull();
    expect(brandSwatch("#1f6feb")).toBe("#1f6feb");
    expect(brandSwatch(null)).toBe("#4f46e5");
  });
});
