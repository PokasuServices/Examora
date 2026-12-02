"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, LogOut, Monitor, UserRound } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { UserProfile } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/platform/platform-ui";

interface SessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  isCurrent: boolean;
}

/** The caller's own details, password and sessions (the same endpoints the student site uses). */
function useAccountApi() {
  const { request } = useAuth();
  return {
    profile: () => request<UserProfile>("/users/me", { method: "GET" }),
    update: (body: { firstName?: string; lastName?: string; phone?: string }) =>
      request<UserProfile>("/users/me", { method: "PUT", body }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      request<{ status: string }>("/auth/change-password", { method: "POST", body }),
    sessions: () => request<SessionSummary[]>("/auth/sessions", { method: "GET" }),
    revoke: (id: string) => request<void>(`/auth/sessions/${id}`, { method: "DELETE" }),
  };
}

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function Saved({ show, text = "Saved" }: { show: boolean; text?: string }) {
  return show ? (
    <span className="inline-flex items-center gap-1 text-sm text-success-700 dark:text-success-400">
      <CheckCircle2 size={16} aria-hidden="true" /> {text}
    </span>
  ) : null;
}

function Heading({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof UserRound;
  title: string;
  body: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300">
        <Icon size={20} aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-heading text-base font-semibold text-neutral-900 dark:text-white">
          {title}
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">{body}</p>
      </div>
    </div>
  );
}

function DetailsCard({ profile, onSaved }: { profile: UserProfile; onSaved: () => void }) {
  const api = useAccountApi();
  const [f, setF] = React.useState({
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    phone: profile.phone ?? "",
  });
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await api.update({
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        phone: f.phone.trim(),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(message(err, "Couldn't save your details"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Heading
        icon={UserRound}
        title="Your details"
        body="How your name appears to colleagues, students and parents."
      />
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="acc-first"
            label="First name"
            value={f.firstName}
            required
            onChange={(firstName) => setF({ ...f, firstName })}
          />
          <TextField
            id="acc-last"
            label="Last name"
            value={f.lastName}
            onChange={(lastName) => setF({ ...f, lastName })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="acc-phone"
            label="Phone"
            type="tel"
            value={f.phone}
            onChange={(phone) => setF({ ...f, phone })}
          />
          <TextField
            id="acc-email"
            label="Email"
            value={profile.email}
            onChange={() => undefined}
            hint="Your sign-in email. Ask an administrator to change it."
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FieldError>{error}</FieldError>
          <Saved show={saved} />
          <Button type="submit" loading={saving}>
            Save details
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const api = useAccountApi();
  const [f, setF] = React.useState({ current: "", next: "", again: "" });
  const [saving, setSaving] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (f.next.length < 8) return setError("Use at least 8 characters.");
    if (f.next !== f.again) return setError("The two new passwords don't match.");
    setSaving(true);
    try {
      await api.changePassword({ currentPassword: f.current, newPassword: f.next });
      setF({ current: "", next: "", again: "" });
      setDone(true);
    } catch (err) {
      setError(message(err, "Couldn't change your password"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Heading icon={KeyRound} title="Password" body="Changing it signs you out everywhere else." />
      <form onSubmit={save} className="flex flex-col gap-4">
        <TextField
          id="acc-cur"
          label="Current password"
          type="password"
          required
          value={f.current}
          onChange={(current) => setF({ ...f, current })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="acc-new"
            label="New password"
            type="password"
            required
            value={f.next}
            onChange={(next) => setF({ ...f, next })}
            hint="At least 8 characters."
          />
          <TextField
            id="acc-again"
            label="New password again"
            type="password"
            required
            value={f.again}
            onChange={(again) => setF({ ...f, again })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FieldError>{error}</FieldError>
          <Saved show={done} text="Password changed" />
          <Button type="submit" variant="secondary" loading={saving}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

function device(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

function SessionsCard() {
  const api = useAccountApi();
  const [list, setList] = React.useState<SessionSummary[] | null | "error">(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    api
      .sessions()
      .then(setList)
      .catch(() => setList("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(load, [load]);

  async function revoke(id: string) {
    setBusy(id);
    try {
      await api.revoke(id);
      load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <Heading
        icon={Monitor}
        title="Signed-in devices"
        body="Sign out a device you no longer use."
      />
      {list === null ? (
        <Skeleton className="h-24 w-full" />
      ) : list === "error" ? (
        <RetryInline message="Couldn't load your devices" onRetry={load} />
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <Monitor size={18} className="text-neutral-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-neutral-800 dark:text-white/90">
                  {device(s.userAgent)}
                  {s.isCurrent ? (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      This device
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Signed in{" "}
                  {new Date(s.createdAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {s.ipAddress ? ` · ${s.ipAddress}` : ""}
                </p>
              </div>
              {s.isCurrent ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  loading={busy === s.id}
                  onClick={() => void revoke(s.id)}
                >
                  <LogOut size={16} aria-hidden="true" /> Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AccountContent() {
  const api = useAccountApi();
  const { refetchUser } = useAuth();
  const [profile, setProfile] = React.useState<UserProfile | null | "error">(null);

  const load = React.useCallback(() => {
    setProfile(null);
    api
      .profile()
      .then(setProfile)
      .catch(() => setProfile("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(load, [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="My account"
        subtitle="Your details, password and the devices you're signed in on."
      />
      {profile === null ? (
        <Skeleton className="h-64 w-full" />
      ) : profile === "error" ? (
        <Card>
          <RetryInline message="Couldn't load your account" onRetry={load} />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-6">
            <DetailsCard profile={profile} onSaved={() => void refetchUser()} />
            <PasswordCard />
          </div>
          <SessionsCard />
        </div>
      )}
    </main>
  );
}

/** Every staff member's own account (1.1, ADR-0038): no trip to the student site. */
export default function AccountPage() {
  const { status } = useAuth();
  const router = useRouter();
  React.useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);
  if (status !== "authenticated") {
    return <p className="text-sm text-neutral-500 dark:text-neutral-400">Loading…</p>;
  }
  return <AccountContent />;
}
