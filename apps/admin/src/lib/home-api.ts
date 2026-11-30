"use client";

import { useAuth } from "@examora/auth-client";
import type { AttentionView } from "@examora/types";

/** Home-page summaries (1.1 dashboards, ADR-0036). */
export function useHomeApi() {
  const { request } = useAuth();
  return {
    attention: () => request<AttentionView>("/me/attention", { method: "GET" }),
  };
}
