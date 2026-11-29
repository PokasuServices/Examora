"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { ApiError, apiRequest, useBranding } from "@examora/auth-client";
import type { PublicCentre } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

/**
 * The website's enquiry form (phase 4, ADR-0027). It lands in the chosen
 * centre's Admissions list, and its coordinators are told.
 */
export default function EnquirePage() {
  const brand = useBranding();
  const [centres, setCentres] = React.useState<PublicCentre[]>([]);
  const [form, setForm] = React.useState({
    name: "",
    phone: "",
    email: "",
    interest: "",
    examYear: "",
    instituteId: "",
    message: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    apiRequest<PublicCentre[]>("/public/centres", { baseUrl: API_BASE_URL, method: "GET" })
      .then((c) => {
        setCentres(c);
        setForm((f) => ({ ...f, instituteId: f.instituteId || c[0]?.id || "" }));
      })
      .catch(() => setCentres([]));
  }, []);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest("/public/enquiries", {
        baseUrl: API_BASE_URL,
        method: "POST",
        body: {
          name: form.name,
          phone: form.phone,
          email: form.email || null,
          interest: form.interest || null,
          examYear: form.examYear ? Number(form.examYear) : null,
          instituteId: form.instituteId || null,
          message: form.message || null,
        },
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't send your enquiry. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const name = brand?.name ?? "us";
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 md:py-16">
      <h1 className="text-3xl font-bold text-neutral-900 dark:text-white">Talk to {name}</h1>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">
        Tell us a little about yourself and the exam you&rsquo;re preparing for. A counsellor will
        call you back, usually within a day.
      </p>

      {done ? (
        <div className="mt-8 flex gap-3 rounded-lg border border-success-200 bg-success-50 p-5 text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
          <CheckCircle2 className="mt-0.5 shrink-0" size={20} aria-hidden="true" />
          <div>
            <p className="font-medium">Thank you, {form.name.split(" ")[0]}!</p>
            <p className="mt-1 text-sm">
              We&rsquo;ve got your enquiry and will call you on {form.phone}.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="q-name">Your name</Label>
              <Input
                id="q-name"
                required
                autoComplete="name"
                value={form.name}
                onChange={set("name")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="q-phone">Phone</Label>
              <Input
                id="q-phone"
                required
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={set("phone")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="q-email">Email (optional)</Label>
              <Input
                id="q-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={set("email")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="q-interest">Preparing for</Label>
              <Input
                id="q-interest"
                placeholder="NID, NIFT, UCEED…"
                value={form.interest}
                onChange={set("interest")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="q-year">Exam year</Label>
              <Input
                id="q-year"
                type="number"
                min={2024}
                max={2040}
                placeholder="2027"
                value={form.examYear}
                onChange={set("examYear")}
              />
            </div>
            {centres.length > 1 ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="q-centre">Nearest centre</Label>
                <select
                  id="q-centre"
                  value={form.instituteId}
                  onChange={set("instituteId")}
                  className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
                >
                  {centres.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="q-message">Anything else? (optional)</Label>
            <textarea
              id="q-message"
              rows={4}
              value={form.message}
              onChange={set("message")}
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
            />
          </div>
          <FieldError>{error}</FieldError>
          <Button type="submit" loading={saving} className="self-start">
            Send enquiry
          </Button>
        </form>
      )}
    </main>
  );
}
