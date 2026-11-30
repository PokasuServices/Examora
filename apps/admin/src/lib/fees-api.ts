"use client";

import { useAuth } from "@examora/auth-client";
import type {
  FeeAccountInput,
  FeeAccountSummary,
  FeeAccountUpdate,
  FeeAccountView,
  FeeCollectionView,
  FeeCustomFieldInput,
  FeeCustomFieldView,
  FeeDuesView,
  FeeGstCentreInput,
  FeeGstReport,
  FeeGstSettingsInput,
  FeeGstSettingsView,
  FeeOnlineList,
  FeeOnlineRow,
  FeeOnlineSettingsInput,
  FeeOnlineSettingsView,
  FeeOptions,
  FeeOverview,
  FeePaymentInput,
  FeePaymentView,
  FeePlanInput,
  FeePlanView,
  FeeReceiptView,
  FeeReminderResult,
  FeeSettingsView,
} from "@examora/types";

export interface FeeStudentOption {
  id: string;
  name: string;
  email: string;
  instituteId: string | null;
  instituteName: string | null;
  batches: { id: string; name: string }[];
  accounts: number;
}

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** Fees & payments (/fees; ADR-0028). */
export function useFeesApi() {
  const { request } = useAuth();
  const get = <T>(path: string) => request<T>(path, { method: "GET" });
  return {
    overview: (instituteId?: string) => get<FeeOverview>(`/fees/overview${qs({ instituteId })}`),
    options: () => get<FeeOptions>("/fees/options"),
    students: (q: string) => get<FeeStudentOption[]>(`/fees/students${qs({ q })}`),
    accounts: (f: { standing?: string; q?: string; instituteId?: string; cohortId?: string }) =>
      get<FeeAccountSummary[]>(`/fees/accounts${qs(f)}`),
    account: (id: string) => get<FeeAccountView>(`/fees/accounts/${id}`),
    createAccount: (body: FeeAccountInput) =>
      request<FeeAccountView>("/fees/accounts", { method: "POST", body }),
    updateAccount: (id: string, body: FeeAccountUpdate) =>
      request<FeeAccountView>(`/fees/accounts/${id}`, { method: "PATCH", body }),
    pay: (id: string, body: FeePaymentInput) =>
      request<FeePaymentView>(`/fees/accounts/${id}/payments`, { method: "POST", body }),
    voidPayment: (id: string, reason: string) =>
      request<FeePaymentView>(`/fees/payments/${id}/void`, { method: "POST", body: { reason } }),
    collection: (f: {
      from: string;
      to: string;
      mode?: string;
      instituteId?: string;
      includeVoid?: string;
    }) => get<FeeCollectionView>(`/fees/payments${qs(f)}`),
    receipt: (id: string) => get<FeeReceiptView>(`/fees/receipts/${id}`),
    dues: (instituteId?: string, cohortId?: string) =>
      get<FeeDuesView>(`/fees/dues${qs({ instituteId, cohortId })}`),
    online: (f: { status?: string; instituteId?: string }) =>
      get<FeeOnlineList>(`/fees/online${qs(f)}`),
    checkOnline: (id: string) =>
      request<FeeOnlineRow>(`/fees/online/${id}/check`, { method: "POST" }),
    gstSettings: () => get<FeeGstSettingsView>("/fees/settings/gst"),
    updateGstSettings: (body: FeeGstSettingsInput) =>
      request<FeeGstSettingsView>("/fees/settings/gst", { method: "PATCH", body }),
    updateGstCentre: (id: string, body: FeeGstCentreInput) =>
      request<FeeGstSettingsView>(`/fees/settings/gst/centres/${id}`, { method: "PATCH", body }),
    gstReport: (month: string, instituteId?: string) =>
      get<FeeGstReport>(`/fees/gst${qs({ month, instituteId })}`),
    onlineSettings: () => get<FeeOnlineSettingsView>("/fees/settings/online"),
    updateOnlineSettings: (body: FeeOnlineSettingsInput) =>
      request<FeeOnlineSettingsView>("/fees/settings/online", { method: "PATCH", body }),
    remind: (accountIds: string[]) =>
      request<FeeReminderResult>("/fees/reminders", { method: "POST", body: { accountIds } }),

    plans: (all = false) => get<FeePlanView[]>(`/fees/plans${all ? "?all=true" : ""}`),
    createPlan: (body: FeePlanInput) =>
      request<FeePlanView>("/fees/plans", { method: "POST", body }),
    updatePlan: (id: string, body: FeePlanInput) =>
      request<FeePlanView>(`/fees/plans/${id}`, { method: "PATCH", body }),
    fields: () => get<FeeCustomFieldView[]>("/fees/fields"),
    createField: (body: FeeCustomFieldInput) =>
      request<FeeCustomFieldView>("/fees/fields", { method: "POST", body }),
    updateField: (id: string, body: Partial<FeeCustomFieldInput>) =>
      request<FeeCustomFieldView>(`/fees/fields/${id}`, { method: "PATCH", body }),
    settings: () => get<FeeSettingsView>("/fees/settings"),
    updateSettings: (body: Partial<FeeSettingsView>) =>
      request<FeeSettingsView>("/fees/settings", { method: "PATCH", body }),
  };
}

export type FeesApi = ReturnType<typeof useFeesApi>;
