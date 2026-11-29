"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiRequest, useAuth } from "@examora/auth-client";
import type { RoleName } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { AuthLayout } from "@/components/layout/AuthLayout";

const WEB_ORIGIN = process.env.NEXT_PUBLIC_WEB_ORIGIN ?? "http://localhost:3000";
const API_BASE_URL = process.env.NEXT_PUBLIC_ADMIN_API_URL ?? "http://localhost:3001/api/v1";

const STAFF_ROLES: RoleName[] = [
  "PLATFORM_OWNER",
  "ADMINISTRATOR",
  "COORDINATOR",
  "MENTOR",
  "REVIEWER",
];

export default function AdminLoginPage() {
  const router = useRouter();
  const { login, logout, signedOutReason } = useAuth();
  const [studentOnly, setStudentOnly] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setStudentOnly(false);
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      // The staff workspace is for staff; students and guardians use the student site.
      if (!user.roles.some((r) => STAFF_ROLES.includes(r))) {
        await logout();
        setStudentOnly(true);
        return;
      }
      // Some admin screens (users, content, CMS, reports) live on the student
      // site, which keeps its own sign-in: open that one too for admins.
      if (user.roles.includes("ADMINISTRATOR")) {
        await apiRequest("/auth/login", {
          baseUrl: API_BASE_URL,
          app: "web",
          method: "POST",
          body: { email, password },
        }).catch(() => undefined);
      }
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Admin sign in" description="Staff access only.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FieldError>{error ?? signedOutReason}</FieldError>
        {studentOnly ? (
          <p className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
            This is the staff workspace. Students sign in on the{" "}
            <a href={`${WEB_ORIGIN}/login`} className="font-medium underline">
              student site
            </a>
            .
          </p>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
        Forgot your password?{" "}
        <a
          href={`${WEB_ORIGIN}/forgot-password`}
          className="text-primary-600 dark:text-primary-400 hover:underline"
        >
          Reset it on the student site
        </a>
      </p>
    </AuthLayout>
  );
}
