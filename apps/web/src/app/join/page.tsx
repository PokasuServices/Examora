"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeartHandshake } from "lucide-react";
import { ApiError, apiRequest, useAuth } from "@examora/auth-client";
import { CURRENT_TERMS_VERSION } from "@examora/shared";
import {
  GUARDIAN_RELATIONS,
  type GuardianRelation,
  type ParentInviteCheck,
  type ParentJoinResult,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { AuthLayout } from "@/components/layout/AuthLayout";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

/** "kv7qm2xd" → "KV7Q-M2XD" as the family types. */
const formatCode = (v: string) => {
  const raw = v
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
};

/** A parent signs up with the code the centre gave them (phase 12, ADR-0035). */
export default function JoinPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [code, setCode] = React.useState("");
  const [found, setFound] = React.useState<ParentInviteCheck | null>(null);
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [relation, setRelation] = React.useState<GuardianRelation>("MOTHER");
  const [password, setPassword] = React.useState("");
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setFound(
        await apiRequest<ParentInviteCheck>("/public/parent-invites/check", {
          baseUrl: API_BASE_URL,
          method: "POST",
          body: { code },
        }),
      );
    } catch (err) {
      setError(message(err, "Couldn't check the code"));
    } finally {
      setBusy(false);
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest<ParentJoinResult>("/public/parent-invites/join", {
        baseUrl: API_BASE_URL,
        method: "POST",
        body: {
          code,
          firstName,
          lastName: lastName || null,
          email,
          phone: phone || null,
          relation,
          password,
          acceptTerms,
        },
      });
      await login({ email, password });
      router.push("/parent");
    } catch (err) {
      setError(message(err, "Couldn't create your login"));
      setBusy(false);
    }
  }

  if (!found)
    return (
      <AuthLayout
        title="Join as a parent"
        description="Enter the code from your child's centre. It's on the slip they gave you."
      >
        <form onSubmit={check} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="join-code">Invite code</Label>
            <Input
              id="join-code"
              value={code}
              autoComplete="off"
              placeholder="KV7Q-M2XD"
              className="font-mono text-lg tracking-widest uppercase"
              onChange={(e) => setCode(formatCode(e.target.value))}
            />
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
          <Button type="submit" disabled={busy || code.replace("-", "").length !== 8}>
            {busy ? "Checking…" : "Continue"}
          </Button>
          <p className="text-center text-sm text-neutral-600 dark:text-neutral-400">
            Already have a parent login?{" "}
            <Link href="/login" className="text-primary-600 hover:underline dark:text-primary-400">
              Log in
            </Link>{" "}
            and add your child from My children.
          </p>
        </form>
      </AuthLayout>
    );

  return (
    <AuthLayout
      title={`Parent of ${found.child}`}
      description={`${found.centre}, ${found.organisation}. Create your login to follow ${found.child}'s attendance, tests, fees and meetings.`}
    >
      <form onSubmit={join} className="flex flex-col gap-4" noValidate>
        <p className="flex items-start gap-2 rounded-md bg-primary-50 px-3 py-2 text-sm text-primary-800 dark:bg-primary-500/10 dark:text-primary-200">
          <HeartHandshake size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          Not your child?{" "}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => {
              setFound(null);
              setCode("");
            }}
          >
            Use another code
          </button>
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="join-first">First name</Label>
            <Input
              id="join-first"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="join-last">Last name</Label>
            <Input id="join-last" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="join-relation">You are {found.child}&rsquo;s</Label>
          <select
            id="join-relation"
            value={relation}
            onChange={(e) => setRelation(e.target.value as GuardianRelation)}
            className="h-10 rounded-md border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-neutral-900"
          >
            {GUARDIAN_RELATIONS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="join-email">Email (your login)</Label>
          <Input
            id="join-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="join-phone">Mobile number</Label>
          <Input
            id="join-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            placeholder="For text alerts from the centre"
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="join-password">Password</Label>
          <Input
            id="join-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-neutral-500">At least 12 characters.</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
          <input
            type="checkbox"
            className="mt-0.5 size-4 rounded border-neutral-300"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
          />
          <span>I agree to the Terms of Service and Privacy Policy ({CURRENT_TERMS_VERSION})</span>
        </label>
        {error ? <FieldError>{error}</FieldError> : null}
        <Button
          type="submit"
          disabled={
            busy || !firstName.trim() || !email.trim() || password.length < 12 || !acceptTerms
          }
        >
          {busy ? "Creating your login…" : "Create my parent login"}
        </Button>
      </form>
    </AuthLayout>
  );
}
