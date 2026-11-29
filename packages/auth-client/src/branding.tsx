"use client";

import * as React from "react";
import type { ClientBranding } from "@examora/types";
import { apiRequest } from "./api-client";
import { useAuth } from "./auth-context";

const BrandingContext = React.createContext<ClientBranding | null>(null);

/**
 * The brand to show: the signed-in person's client, else the client this site
 * is for (its own web address, the remembered ?client= choice, or the default
 * client). Null while loading or when the API is unreachable: the apps then
 * show Examora's own brand.
 */
export function BrandingProvider({
  baseUrl,
  children,
}: {
  baseUrl: string;
  children: React.ReactNode;
}): React.ReactElement {
  const { user } = useAuth();
  const [site, setSite] = React.useState<ClientBranding | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    apiRequest<ClientBranding>("/public/branding", { baseUrl, method: "GET" })
      .then((b) => !cancelled && setSite(b))
      .catch(() => !cancelled && setSite(null));
    return () => {
      cancelled = true;
    };
  }, [baseUrl]);

  const client = user?.client;
  const value = React.useMemo<ClientBranding | null>(
    () =>
      client
        ? {
            slug: client.slug,
            name: client.name,
            shortName: client.shortName,
            brandColor: client.brandColor,
            logoUrl: client.logoUrl,
          }
        : // The Examora owner has no client: Examora's brand, not the site's.
          user
          ? null
          : site,
    [client, user, site],
  );

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding(): ClientBranding | null {
  return React.useContext(BrandingContext);
}

/** "Vijay Design Studio" → "VDS" (the short name wins when set). */
export function brandInitials(b: Pick<ClientBranding, "name" | "shortName">): string {
  if (b.shortName) return b.shortName.slice(0, 4).toUpperCase();
  const words = b.name
    .split(/[\s\-–&]+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !["of", "and", "the"].includes(w.toLowerCase()));
  return (words.length > 1 ? words.map((w) => w[0]).join("") : b.name.slice(0, 2))
    .slice(0, 3)
    .toUpperCase();
}
