"use client";

import { AuthProvider, BrandingProvider, useAuth } from "@examora/auth-client";
import { BrandTheme } from "@/components/common/BrandTheme";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SidebarProvider } from "@/context/SidebarContext";
import { ThemeProvider } from "@/context/ThemeContext";

const API_BASE_URL = process.env.NEXT_PUBLIC_ADMIN_API_URL ?? "http://localhost:3001/api/v1";

/**
 * Wraps authenticated pages in the TMS AdminLayout (sidebar + header).
 * Renders children bare while unauthenticated/loading — covers /login and
 * the brief pre-redirect window on every other route, so apps/admin's
 * existing route tree doesn't need a route group.
 */
function AuthenticatedChrome({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  if (status !== "authenticated") return <>{children}</>;
  return <AdminLayout>{children}</AdminLayout>;
}

/** Same provider stack as the TMS App.vue: theme, auth, then layout (sidebar) state. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider baseUrl={API_BASE_URL} app="admin">
        <BrandingProvider baseUrl={API_BASE_URL}>
          <BrandTheme />
          <SidebarProvider>
            <AuthenticatedChrome>{children}</AuthenticatedChrome>
          </SidebarProvider>
        </BrandingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
