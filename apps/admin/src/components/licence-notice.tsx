"use client";

import { CalendarClock } from "lucide-react";
import { useAuth } from "@examora/auth-client";

const DAY = 86_400_000;
const WARN_DAYS = 30;

/**
 * Tells a client's admins their Examora licence ends soon (ADR-0026), from 30
 * days before. After it ends nobody can sign in, so there is no "ended" state.
 */
export function LicenceNotice() {
  const { user } = useAuth();
  const endsAt = user?.client?.licenceEndsAt;
  if (!endsAt || !user.roles.includes("ADMINISTRATOR")) return null;
  const days = Math.ceil((new Date(endsAt).getTime() - Date.now()) / DAY);
  if (days > WARN_DAYS || days < 0) return null;
  const date = new Date(endsAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-3 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300"
    >
      <CalendarClock size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p>
        Your Examora licence ends on <strong>{date}</strong> (
        {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}). After that nobody at{" "}
        {user.client!.name} can sign in. Contact Examora to renew.
      </p>
    </div>
  );
}
