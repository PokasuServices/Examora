"use client";

import Link from "next/link";
import {
  BookOpenCheck,
  CalendarDays,
  FileText,
  HelpCircle,
  ListChecks,
  Megaphone,
  NotebookPen,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { RequirePermission } from "@/components/require-permission";
import { Pill, ToneCard, ToneIcon, type Tone } from "@/components/desk-ui";

type Option = {
  title: string;
  body: string;
  href: string;
  icon: LucideIcon;
  tone: Tone;
  live: string;
  points: string[];
};

const MAIN: Option[] = [
  {
    title: "Question",
    body: "Write one question, or upload many from an Excel sheet.",
    href: "/create/question",
    icon: HelpCircle,
    tone: "indigo",
    live: "Goes into your question bank",
    points: [
      "Single / multiple choice, numeric, sketch",
      "Images on question and options",
      "Duplicate check while you type",
    ],
  },
  {
    title: "Explanation",
    body: "Add or improve the explanation on one of your own questions.",
    href: "/create/explanation",
    icon: BookOpenCheck,
    tone: "cyan",
    live: "Shows after students answer",
    points: ["Written solution", "Step-by-step images", "Video solution and links"],
  },
  {
    title: "Quiz or mock test",
    body: "A class quiz for a batch, or a full mock test with Part A / Part B.",
    href: "/create/quiz",
    icon: ListChecks,
    tone: "amber",
    live: "Live for your batches when you publish",
    points: [
      "Pick or upload questions",
      "Timing, sections, negative marks",
      "Choose which batches see it",
    ],
  },
  {
    title: "Assignment",
    body: "A detailed brief with marks, rating criteria and a due date.",
    href: "/create/assignment",
    icon: NotebookPen,
    tone: "violet",
    live: "Live when you publish",
    points: [
      "Objective, what to submit, how it's marked",
      "Files students may upload",
      "Due date and total marks",
    ],
  },
];

const MORE: Option[] = [
  {
    title: "Daily quiz",
    body: "Plan a short quiz for a day on your course calendar.",
    href: "/daily-quiz",
    icon: CalendarDays,
    tone: "emerald",
    live: "",
    points: [],
  },
  {
    title: "Notice to a batch",
    body: "A message on your students' Learn page.",
    href: "/announcements",
    icon: Megaphone,
    tone: "cyan",
    live: "",
    points: [],
  },
  {
    title: "Shout-out",
    body: "A badge for a student who did well.",
    href: "/shoutouts",
    icon: Sparkles,
    tone: "rose",
    live: "",
    points: [],
  },
  {
    title: "Student report",
    body: "A progress report or alert for the admin.",
    href: "/student-reports",
    icon: FileText,
    tone: "slate",
    live: "",
    points: [],
  },
];

function CreateHub() {
  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-neutral-900 dark:text-white">
          What would you like to create?
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          Everything you make is saved in My content, where you can find, edit and publish it.
        </p>
      </div>

      <ul className="grid gap-4 md:grid-cols-2">
        {MAIN.map((o, i) => (
          <li key={o.href}>
            <Link
              href={o.href}
              className="block h-full rounded-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <ToneCard tone={o.tone} index={i} interactive className="h-full p-5">
                <div className="flex items-start gap-4">
                  <ToneIcon tone={o.tone} icon={o.icon} />
                  <div className="min-w-0 flex-1">
                    <p className="font-heading text-lg font-semibold text-neutral-900 dark:text-white">
                      {o.title}
                    </p>
                    <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">
                      {o.body}
                    </p>
                    <ul className="mt-3 flex flex-col gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {o.points.map((p) => (
                        <li key={p} className="flex items-center gap-1.5">
                          <span className="h-1 w-1 rounded-full bg-current" aria-hidden="true" />
                          {p}
                        </li>
                      ))}
                    </ul>
                    <Pill tone={o.tone} className="mt-3">
                      {o.live}
                    </Pill>
                  </div>
                </div>
              </ToneCard>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="more-heading">
        <h2
          id="more-heading"
          className="mb-3 font-heading text-base font-semibold text-neutral-800 dark:text-white/90"
        >
          Also
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {MORE.map((o, i) => (
            <li key={o.href}>
              <Link
                href={o.href}
                className="block h-full rounded-card focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <ToneCard tone={o.tone} index={i + 4} interactive className="h-full p-4">
                  <div className="flex items-start gap-3">
                    <ToneIcon tone={o.tone} icon={o.icon} size="sm" />
                    <div className="min-w-0">
                      <p className="font-medium text-neutral-900 dark:text-white">{o.title}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">{o.body}</p>
                    </div>
                  </div>
                </ToneCard>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export default function CreatePage() {
  return (
    <RequirePermission permission="mentor:workflow">
      <CreateHub />
    </RequirePermission>
  );
}
