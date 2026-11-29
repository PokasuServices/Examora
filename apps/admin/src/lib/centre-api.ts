"use client";

import { useAuth } from "@examora/auth-client";
import type {
  AdmitInput,
  AdmitResult,
  CentreAttendanceView,
  CentreTodayView,
  EnquiryCounts,
  EnquiryInput,
  EnquiryView,
  LeaveInput,
  LeaveView,
  NoticeInput,
  NoticeView,
  SessionChangeInput,
  TimetableSession,
  TimetableView,
} from "@examora/types";

export interface AdmissionOptions {
  batches: { id: string; name: string; instituteId: string }[];
  staff: { id: string; name: string; instituteId: string | null }[];
  centres: { id: string; name: string; city: string | null }[];
}

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** Coordinator tools (/centre, /me/leave; ADR-0027). */
export function useCentreApi() {
  const { request } = useAuth();
  const get = <T>(path: string) => request<T>(path, { method: "GET" });
  return {
    today: () => get<CentreTodayView>("/centre/today"),
    timetable: (from: string, to: string, cohortId?: string) =>
      get<TimetableView>(`/centre/timetable${qs({ from, to, cohortId })}`),
    changeSession: (id: string, body: SessionChangeInput) =>
      request<TimetableSession>(`/centre/timetable/sessions/${id}`, { method: "PATCH", body }),
    addClass: (body: {
      cohortId: string;
      date: string;
      start: string;
      end: string;
      topic?: string;
      mode?: "OFFLINE" | "ONLINE";
    }) => request("/centre/timetable/sessions", { method: "POST", body }),
    attendance: () => get<CentreAttendanceView>("/centre/attendance"),

    enquiries: (status?: string, q?: string) =>
      get<EnquiryView[]>(`/centre/admissions${qs({ status, q })}`),
    enquiryCounts: () => get<EnquiryCounts>("/centre/admissions/counts"),
    admissionOptions: () => get<AdmissionOptions>("/centre/admissions/options"),
    addEnquiry: (body: EnquiryInput) =>
      request<EnquiryView>("/centre/admissions", { method: "POST", body }),
    updateEnquiry: (id: string, body: Partial<EnquiryInput>) =>
      request<EnquiryView>(`/centre/admissions/${id}`, { method: "PATCH", body }),
    admit: (id: string, body: AdmitInput) =>
      request<AdmitResult>(`/centre/admissions/${id}/admit`, { method: "POST", body }),

    leaveRequests: (status?: string) => get<LeaveView[]>(`/centre/leave${qs({ status })}`),
    approveLeave: (id: string, note?: string) =>
      request<LeaveView>(`/centre/leave/${id}/approve`, { method: "POST", body: { note } }),
    rejectLeave: (id: string, note?: string) =>
      request<LeaveView>(`/centre/leave/${id}/reject`, { method: "POST", body: { note } }),
    myLeave: () => get<LeaveView[]>("/me/leave"),
    applyLeave: (body: LeaveInput) => request<LeaveView>("/me/leave", { method: "POST", body }),
    cancelLeave: (id: string) => request<LeaveView>(`/me/leave/${id}/cancel`, { method: "POST" }),

    notices: () => get<NoticeView[]>("/centre/notices"),
    noticePeople: (q: string) =>
      get<{ id: string; name: string; email: string }[]>(`/centre/notices/people${qs({ q })}`),
    sendNotice: (body: NoticeInput) =>
      request<NoticeView>("/centre/notices", { method: "POST", body }),
  };
}

export type CentreApi = ReturnType<typeof useCentreApi>;

/** "2026-11-29" → "Sun, 29 Nov". */
export const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = {}) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    ...opts,
  });

/** Today in India as YYYY-MM-DD. */
export const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export const addDaysIso = (iso: string, n: number) =>
  new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Monday of the week containing `iso`. */
export const mondayOf = (iso: string) => {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDaysIso(iso, dow === 0 ? -6 : 1 - dow);
};
