"use client";

import { useAuth } from "@examora/auth-client";
import type {
  PtmBookInput,
  PtmEventInput,
  PtmEventSummary,
  PtmEventView,
  PtmMeetingView,
  PtmOptions,
  PtmRecordInput,
} from "@examora/types";

/** Parent–teacher meetings (/ptm; ADR-0029). */
export function usePtmApi() {
  const { request } = useAuth();
  const get = <T>(path: string) => request<T>(path, { method: "GET" });
  return {
    events: (when: "upcoming" | "past") => get<PtmEventSummary[]>(`/ptm/events?when=${when}`),
    event: (id: string) => get<PtmEventView>(`/ptm/events/${id}`),
    options: () => get<PtmOptions>("/ptm/events/options"),
    create: (body: PtmEventInput) => request<PtmEventView>("/ptm/events", { method: "POST", body }),
    update: (id: string, body: PtmEventInput) =>
      request<PtmEventView>(`/ptm/events/${id}`, { method: "PUT", body }),
    publish: (id: string) => request<PtmEventView>(`/ptm/events/${id}/publish`, { method: "POST" }),
    cancel: (id: string, reason: string) =>
      request<PtmEventView>(`/ptm/events/${id}/cancel`, { method: "POST", body: { reason } }),
    remind: (id: string) =>
      request<{ sent: number }>(`/ptm/events/${id}/remind`, { method: "POST" }),
    block: (slotId: string, blocked: boolean) =>
      request<PtmEventView>(`/ptm/events/slots/${slotId}`, { method: "PATCH", body: { blocked } }),
    book: (slotId: string, body: PtmBookInput & { studentId: string }) =>
      request<PtmEventView>(`/ptm/events/slots/${slotId}/book`, { method: "POST", body }),
    cancelBooking: (slotId: string) =>
      request<PtmEventView>(`/ptm/events/slots/${slotId}/cancel`, { method: "POST" }),
    meetings: (when: "upcoming" | "past") => get<PtmMeetingView[]>(`/ptm/meetings?when=${when}`),
    record: (slotId: string, body: PtmRecordInput) =>
      request<{ ok: true }>(`/ptm/meetings/${slotId}`, { method: "PATCH", body }),
  };
}

/** "2026-12-05" → "Sat, 5 Dec 2026". */
export const ptmDay = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
