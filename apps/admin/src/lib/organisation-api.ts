"use client";

import { useAuth } from "@examora/auth-client";
import type {
  BrandingInput,
  CentreDetailView,
  CentreStaffInput,
  InstituteInput,
  MessagingSettingsInput,
  MessagingSettingsView,
  OrganisationView,
  TextMessageLog,
} from "@examora/types";

/** A client's own organisation (/admin/organisation, ADR-0026). Head-office admins only. */
export function useOrganisationApi() {
  const { request } = useAuth();
  return {
    view: () => request<OrganisationView>("/admin/organisation", { method: "GET" }),
    messaging: () =>
      request<MessagingSettingsView>("/admin/organisation/messages", { method: "GET" }),
    updateMessaging: (body: MessagingSettingsInput) =>
      request<MessagingSettingsView>("/admin/organisation/messages", { method: "PATCH", body }),
    messageLog: (status?: string) =>
      request<TextMessageLog>(
        `/admin/organisation/messages/log${status ? `?status=${status}` : ""}`,
        { method: "GET" },
      ),
    updateBranding: (body: BrandingInput) =>
      request<OrganisationView>("/admin/organisation/branding", { method: "PATCH", body }),
    uploadLogo: (data: string) =>
      request<OrganisationView>("/admin/organisation/branding/logo", {
        method: "PUT",
        body: { data },
      }),
    removeLogo: () =>
      request<OrganisationView>("/admin/organisation/branding/logo", { method: "DELETE" }),
    addCentre: (body: InstituteInput) =>
      request<OrganisationView>("/admin/organisation/centres", { method: "POST", body }),
    updateCentre: (id: string, body: Partial<InstituteInput>) =>
      request<OrganisationView>(`/admin/organisation/centres/${id}`, { method: "PATCH", body }),
    centre: (id: string, q?: string) =>
      request<CentreDetailView>(
        `/admin/organisation/centres/${id}${q ? `?q=${encodeURIComponent(q)}` : ""}`,
        { method: "GET" },
      ),
    addStaff: (id: string, body: CentreStaffInput) =>
      request<CentreDetailView>(`/admin/organisation/centres/${id}/staff`, {
        method: "POST",
        body,
      }),
    movePerson: (userId: string, instituteId: string | null) =>
      request<{ moved: boolean; leftBatches: number }>(
        `/admin/organisation/people/${userId}/centre`,
        { method: "PATCH", body: { instituteId } },
      ),
    moveBatch: (cohortId: string, instituteId: string, moveStudents: boolean) =>
      request<{ moved: boolean; students: number; mentorsRemoved: number }>(
        `/admin/organisation/batches/${cohortId}/centre`,
        { method: "PATCH", body: { instituteId, moveStudents } },
      ),
  };
}

/** Is this person a head-office (client-wide) admin, who runs the organisation? */
export function runsOrganisation(
  user: {
    permissions: readonly string[];
    institute?: unknown;
  } | null,
): boolean {
  return !!user && user.permissions.includes("organisation:manage") && !user.institute;
}
