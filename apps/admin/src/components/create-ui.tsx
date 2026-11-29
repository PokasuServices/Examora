"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import type { CohortView, Course, Subject } from "@examora/types";
import { cn } from "@examora/ui";
import { useContentApi } from "@/lib/content-api";
import { useStudentAdminApi } from "@/lib/student-admin-api";

/** Page frame for the Create flows: back to Create, a title and optional steps. */
export function CreateShell({
  title,
  subtitle,
  steps,
  step,
  children,
}: {
  title: string;
  subtitle?: string;
  steps?: string[];
  step?: number;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <Link
          href="/create"
          className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-primary-600 dark:text-neutral-400"
        >
          <ArrowLeft size={14} aria-hidden="true" /> Create
        </Link>
        <h1 className="mt-1 font-heading text-2xl font-semibold text-neutral-900 dark:text-white">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{subtitle}</p>
        ) : null}
      </div>
      {steps ? (
        <ol className="flex flex-wrap items-center gap-2" aria-label="Steps">
          {steps.map((s, i) => {
            const done = step !== undefined && i < step;
            const current = i === step;
            return (
              <li key={s} className="flex items-center gap-2">
                <span
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium",
                    current
                      ? "bg-primary-600 text-white"
                      : done
                        ? "bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300"
                        : "bg-neutral-100 text-neutral-500 dark:bg-white/5 dark:text-neutral-400",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded-full text-[10px]",
                      current ? "bg-white/25" : "bg-white/70 dark:bg-white/10",
                    )}
                  >
                    {done ? <Check size={10} aria-hidden="true" /> : i + 1}
                  </span>
                  {s}
                </span>
                {i < steps.length - 1 ? (
                  <span
                    className="h-px w-4 bg-neutral-300 dark:bg-neutral-700"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {children}
    </main>
  );
}

/** The courses and batches I work with (mentors see only their own). */
export function useMyCourses() {
  const content = useContentApi();
  const admin = useStudentAdminApi();
  const refs = React.useRef({ content, admin });
  refs.current = { content, admin };
  const [courses, setCourses] = React.useState<Course[] | null>(null);
  const [batches, setBatches] = React.useState<CohortView[]>([]);
  React.useEffect(() => {
    refs.current.content
      .listCourses()
      .then((r) => setCourses(r.items))
      .catch(() => setCourses([]));
    refs.current.admin
      .cohorts()
      .then((rows) => setBatches(rows.filter((b) => b.isActive)))
      .catch(() => setBatches([]));
  }, []);
  return { courses, batches };
}

export function useSubjects(courseId: string) {
  const content = useContentApi();
  const ref = React.useRef(content);
  ref.current = content;
  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  React.useEffect(() => {
    if (!courseId) {
      setSubjects([]);
      return;
    }
    ref.current
      .listNodes<Subject>("subjects", "courseId", courseId)
      .then((r) => setSubjects(r.items))
      .catch(() => setSubjects([]));
  }, [courseId]);
  return subjects;
}

/** A large selectable card (radio-like) for "what are you making" choices. */
export function ChoiceCard({
  selected,
  onSelect,
  title,
  body,
  icon,
  badge,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  body: string;
  icon: React.ReactNode;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex h-full w-full flex-col items-start gap-2 rounded-card border p-4 text-left transition-all",
        selected
          ? "border-primary-500 bg-primary-50/70 ring-2 ring-primary-500/30 dark:bg-primary-500/10"
          : "border-neutral-200 bg-white hover:border-primary-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        {icon}
        {badge ? (
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-white/10 dark:text-neutral-300">
            {badge}
          </span>
        ) : null}
      </span>
      <span className="font-medium text-neutral-900 dark:text-white">{title}</span>
      <span className="text-xs text-neutral-500 dark:text-neutral-400">{body}</span>
    </button>
  );
}
