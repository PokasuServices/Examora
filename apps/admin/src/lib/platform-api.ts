"use client";

import { useAuth } from "@examora/auth-client";
import type {
  ClientCreateInput,
  ClientDetailsInput,
  ClientDetailView,
  ClientSummaryView,
  InstituteInput,
  LicenceUpdateInput,
  PlanInput,
  PlanView,
} from "@examora/types";

/** The Examora owner's console endpoints (/platform, ADR-0025). */
export function usePlatformApi() {
  const { request } = useAuth();
  return {
    plans: () => request<PlanView[]>("/platform/plans", { method: "GET" }),
    createPlan: (body: PlanInput) => request<PlanView>("/platform/plans", { method: "POST", body }),
    updatePlan: (id: string, body: Partial<PlanInput>) =>
      request<PlanView>(`/platform/plans/${id}`, { method: "PATCH", body }),

    clients: () => request<ClientSummaryView[]>("/platform/clients", { method: "GET" }),
    client: (id: string) => request<ClientDetailView>(`/platform/clients/${id}`, { method: "GET" }),
    uploadLogo: (id: string, data: string) =>
      request<ClientDetailView>(`/platform/clients/${id}/logo`, { method: "PUT", body: { data } }),
    removeLogo: (id: string) =>
      request<ClientDetailView>(`/platform/clients/${id}/logo`, { method: "DELETE" }),
    createClient: (body: ClientCreateInput) =>
      request<ClientDetailView>("/platform/clients", { method: "POST", body }),
    updateClient: (id: string, body: ClientDetailsInput) =>
      request<ClientDetailView>(`/platform/clients/${id}`, { method: "PATCH", body }),
    updateLicence: (id: string, body: LicenceUpdateInput) =>
      request<ClientDetailView>(`/platform/clients/${id}/licence`, { method: "PUT", body }),
    suspend: (id: string, reason: string) =>
      request<ClientDetailView>(`/platform/clients/${id}/suspend`, {
        method: "POST",
        body: { reason },
      }),
    reactivate: (id: string) =>
      request<ClientDetailView>(`/platform/clients/${id}/reactivate`, { method: "POST" }),
    addInstitute: (id: string, body: InstituteInput) =>
      request<ClientDetailView>(`/platform/clients/${id}/institutes`, { method: "POST", body }),
    updateInstitute: (id: string, instituteId: string, body: Partial<InstituteInput>) =>
      request<ClientDetailView>(`/platform/clients/${id}/institutes/${instituteId}`, {
        method: "PATCH",
        body,
      }),
    addAdmin: (id: string, body: ClientCreateInput["admin"]) =>
      request<ClientDetailView>(`/platform/clients/${id}/admins`, { method: "POST", body }),
  };
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export const formatInr = (n: number | null) => (n === null ? "—" : inr.format(n));

export const formatLimit = (n: number | null) =>
  n === null ? "Unlimited" : n.toLocaleString("en-IN");

export const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";

/** Days until the licence ends (negative once it has). */
export function daysLeft(endsAt: string | null): number | null {
  if (!endsAt) return null;
  return Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000);
}

/** A short label + tone for a client's licence state. */
export function licenceState(c: ClientSummaryView): {
  label: string;
  tone: "success" | "warning" | "danger" | "neutral";
} {
  switch (c.licence.block) {
    case "SUSPENDED":
      return { label: "Suspended", tone: "danger" };
    case "EXPIRED":
      return { label: "Expired", tone: "danger" };
    case "NOT_STARTED":
      return { label: "Not started", tone: "neutral" };
  }
  const left = daysLeft(c.licence.endsAt);
  if (left !== null && left <= 30) return { label: `Ends in ${left} days`, tone: "warning" };
  return { label: "Active", tone: "success" };
}

/** Licence dates are whole days in India time: from the start of the first to the end of the last. */
export const dayStart = (d: string) => (d ? `${d}T00:00:00+05:30` : null);
export const dayEnd = (d: string) => (d ? `${d}T23:59:59+05:30` : null);

/** ISO timestamp → the IST calendar day, for a date input. */
export const toDateInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10) : "";
