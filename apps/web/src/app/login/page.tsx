"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardList,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { ApiError, apiRequest, useAuth } from "@examora/auth-client";
import type { AuthenticatedUser, RoleName } from "@examora/types";
import { Button, FieldError, Input, Label, cn } from "@examora/ui";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { ADMIN_ORIGIN } from "@/components/admin-dashboard/admin-links";

const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN ?? "http://localhost:3001";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

type LoginRole = "student" | "parent" | "mentor" | "coordinator" | "admin";

/**
 * One sign-in for everyone, choosing who you are. Students and parents stay on this site;
 * staff are signed in to the staff workspace and sent there.
 */
const ROLES: {
  key: LoginRole;
  label: string;
  hint: string;
  icon: LucideIcon;
  accepts: RoleName[];
}[] = [
  {
    key: "student",
    label: "Student",
    hint: "Courses, practice and your progress",
    icon: GraduationCap,
    accepts: ["STUDENT"],
  },
  {
    key: "parent",
    label: "Parent",
    hint: "Your child's attendance, results, fees and meetings",
    icon: HeartHandshake,
    accepts: ["GUARDIAN"],
  },
  {
    key: "mentor",
    label: "Mentor",
    hint: "Your batches, reviews and content",
    icon: UserRound,
    accepts: ["MENTOR", "REVIEWER"],
  },
  {
    key: "coordinator",
    label: "Coordinator",
    hint: "Batches, timetable, attendance and notices",
    icon: ClipboardList,
    accepts: ["COORDINATOR"],
  },
  {
    key: "admin",
    label: "Admin",
    hint: "Your whole institute",
    icon: ShieldCheck,
    accepts: ["ADMINISTRATOR", "PLATFORM_OWNER"],
  },
];

type RoleOption = (typeof ROLES)[number];

/** The login role that fits this account best (for "it signs in as X"). */
function roleOf(user: AuthenticatedUser): RoleOption | null {
  for (const key of ["admin", "coordinator", "mentor", "student", "parent"] as LoginRole[]) {
    const r = ROLES.find((x) => x.key === key)!;
    if (user.roles.some((name) => r.accepts.includes(name))) return r;
  }
  return null;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { login, logout, signedOutReason } = useAuth();
  const initial = ROLES.find((r) => r.key === params?.get("as"))?.key ?? "student";
  const [role, setRole] = React.useState<LoginRole>(initial);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  /** Set when the account isn't the chosen kind: what it actually is (or null). */
  const [mismatch, setMismatch] = React.useState<{ actual: RoleOption | null } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const chosen = ROLES.find((r) => r.key === role)!;

  function choose(next: LoginRole) {
    setRole(next);
    setError(null);
    setMismatch(null);
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setMismatch(null);
    setSubmitting(true);
    try {
      if (role === "student" || role === "parent") {
        const user = await login({ email, password });
        if (!user.roles.some((r) => chosen.accepts.includes(r))) {
          await logout();
          setMismatch({ actual: roleOf(user) });
          return;
        }
        router.push("/");
        return;
      }

      // Staff: sign in to the staff workspace (its own session) and go there.
      const result = await apiRequest<{ accessToken: string; user: AuthenticatedUser }>(
        "/auth/login",
        { baseUrl: API_BASE_URL, app: "admin", method: "POST", body: { email, password } },
      );
      if (!result.user.roles.some((r) => chosen.accepts.includes(r))) {
        await apiRequest("/auth/logout", {
          baseUrl: API_BASE_URL,
          app: "admin",
          method: "POST",
          accessToken: result.accessToken,
        }).catch(() => undefined);
        setMismatch({ actual: roleOf(result.user) });
        return;
      }
      // Some admin screens (users, content, CMS, reports) live on this site:
      // sign admins in here too, so those links open without a second login.
      if (result.user.roles.includes("ADMINISTRATOR")) {
        await login({ email, password }).catch(() => undefined);
      }
      window.location.assign(ADMIN_ORIGIN);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Log in" description="Choose who you are, then sign in.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            I am a
          </legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const active = r.key === role;
              return (
                <label
                  key={r.key}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-center text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-primary-500",
                    active
                      ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-500/15 dark:text-primary-300"
                      : "border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-white/[0.03]",
                  )}
                >
                  <input
                    type="radio"
                    name="login-role"
                    value={r.key}
                    checked={active}
                    onChange={() => choose(r.key)}
                    className="sr-only"
                  />
                  <Icon size={20} aria-hidden="true" />
                  {r.label}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{chosen.hint}</p>
        </fieldset>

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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-sm text-primary-600 dark:text-primary-400 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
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
        {mismatch ? (
          <p className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
            This isn&rsquo;t a {chosen.label.toLowerCase()} account.{" "}
            {mismatch.actual ? (
              <>
                Choose{" "}
                <button
                  type="button"
                  className="font-medium underline"
                  onClick={() => choose(mismatch.actual!.key)}
                >
                  {mismatch.actual.label}
                </button>{" "}
                and sign in again.
              </>
            ) : null}
          </p>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Logging in…" : `Log in as ${chosen.label.toLowerCase()}`}
        </Button>
      </form>

      {role === "parent" ? (
        <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          New here?{" "}
          <Link href="/join" className="text-primary-600 hover:underline dark:text-primary-400">
            Join with your child&rsquo;s invite code
          </Link>
        </p>
      ) : null}

      {role === "student" ? (
        <>
          <div className="mt-6 flex items-center gap-3 text-xs uppercase text-neutral-400 dark:text-neutral-500">
            <span className="h-px flex-1 bg-neutral-200 dark:bg-white/10" />
            or
            <span className="h-px flex-1 bg-neutral-200 dark:bg-white/10" />
          </div>
          <a
            href={`${API_ORIGIN}/api/v1/auth/google`}
            className="mt-6 flex h-10 w-full items-center justify-center rounded-md border border-neutral-300 dark:border-neutral-700 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-white/[0.03]"
          >
            Continue with Google
          </a>
          <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="text-primary-600 dark:text-primary-400 hover:underline"
            >
              Register
            </Link>
          </p>
        </>
      ) : (
        <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Staff accounts are created by your institute&rsquo;s admin.
        </p>
      )}
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={null}>
      <LoginForm />
    </React.Suspense>
  );
}
