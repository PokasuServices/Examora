"use client";

import { AuthProvider, BrandingProvider, setRequestClient } from "@examora/auth-client";
import { BrandTheme } from "@/components/common/BrandTheme";
import { SidebarProvider } from "@/context/SidebarContext";
import { ThemeProvider } from "@/context/ThemeContext";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

/**
 * Which client this site is for when it isn't on the client's own web
 * address (ADR-0026): a link with ?client=<code> picks it and the browser
 * remembers it; ?client= (empty) forgets it. Runs before any request.
 */
const CLIENT_KEY = "examora.client";
if (typeof window !== "undefined") {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("client");
    if (fromUrl !== null) {
      if (fromUrl) window.localStorage.setItem(CLIENT_KEY, fromUrl);
      else window.localStorage.removeItem(CLIENT_KEY);
    }
    setRequestClient(window.localStorage.getItem(CLIENT_KEY));
  } catch {
    // Storage blocked: the site's own web address or the default client applies.
  }
}

/** Same provider stack as the TMS App.vue: theme, auth, then layout (sidebar) state. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider baseUrl={API_BASE_URL} app="web">
        <BrandingProvider baseUrl={API_BASE_URL}>
          <BrandTheme />
          <SidebarProvider>{children}</SidebarProvider>
        </BrandingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
