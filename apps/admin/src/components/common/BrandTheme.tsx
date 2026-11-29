"use client";

import * as React from "react";
import { useBranding } from "@examora/auth-client";
import { applyBrandColor } from "@/lib/brand-theme";

/** Keeps the page's primary colour in step with the current client's brand. */
export function BrandTheme() {
  const brandColor = useBranding()?.brandColor ?? null;
  React.useEffect(() => applyBrandColor(brandColor), [brandColor]);
  return null;
}
