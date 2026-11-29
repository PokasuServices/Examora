"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardList, ListChecks, Plus, X } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { MentorQuizKind } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { ChoiceCard, CreateShell, useMyCourses, useSubjects } from "@/components/create-ui";
import { Pill } from "@/components/desk-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/select-field";
import { useDeskApi } from "@/lib/desk-api";

const STEPS = ["What kind", "Details", "Who sees it"];

const NEGATIVE = [
  { value: "", label: "No negative marks" },
  { value: "0.25", label: "−¼ mark for a wrong answer" },
  { value: "0.33", label: "−⅓ mark for a wrong answer" },
  { value: "0.5", label: "−½ mark for a wrong answer" },
];

function CreateQuiz() {
  const api = useDeskApi();
  const router = useRouter();
  const { courses, batches } = useMyCourses();
  const [step, setStep] = React.useState(0);
  const [kind, setKind] = React.useState<MentorQuizKind | null>(null);
  const [courseId, setCourseId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [minutes, setMinutes] = React.useState("");
  const [negative, setNegative] = React.useState("");
  const [sections, setSections] = React.useState<string[]>([]);
  const [newSection, setNewSection] = React.useState("");
  const [cohortIds, setCohortIds] = React.useState<string[]>([]);
  const [everyone, setEveryone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const subjects = useSubjects(courseId);

  // Courses I teach: the ones my batches are on (falls back to every course I can see).
  const myCourses = React.useMemo(() => {
    const ids = new Set(batches.map((b) => b.course?.id).filter(Boolean));
    const list = (courses ?? []).filter((c) => ids.size === 0 || ids.has(c.id));
    return list;
  }, [courses, batches]);
  React.useEffect(() => {
    if (!courseId && myCourses.length) setCourseId(myCourses[0]!.id);
  }, [myCourses, courseId]);
  const courseBatches = batches.filter((b) => b.course?.id === courseId);

  function chooseKind(k: MentorQuizKind) {
    setKind(k);
    if (k === "MOCK") {
      setSections((s) => (s.length ? s : ["Part A", "Part B"]));
      setMinutes((m) => m || "180");
      setNegative((n) => n || "0.25");
    } else {
      setSections([]);
      setMinutes((m) => (m === "180" ? "20" : m || "20"));
      setNegative("");
    }
    setStep(1);
  }

  function next() {
    setError(null);
    if (step === 1) {
      if (!courseId) return setError("Choose a course.");
      if (title.trim().length < 3) return setError("Give it a title (at least 3 letters).");
      const m = minutes.trim() ? Number(minutes) : null;
      if (m !== null && (!Number.isInteger(m) || m < 1 || m > 600))
        return setError("Time limit is in whole minutes, 1 to 600 (or leave it blank).");
      setCohortIds((ids) =>
        ids.length ? ids : courseBatches.length === 1 ? [courseBatches[0]!.id] : ids,
      );
    }
    setStep((s) => s + 1);
  }

  async function create() {
    setError(null);
    if (!kind) return;
    if (!everyone && cohortIds.length === 0)
      return setError(
        kind === "CLASS"
          ? "Choose at least one batch."
          : "Choose batches, or everyone on the course.",
      );
    setSaving(true);
    try {
      const { id } = await api.createQuiz({
        kind,
        courseId,
        subjectId: subjectId || null,
        title: title.trim(),
        description: description.trim() || undefined,
        timeLimitMinutes: minutes.trim() ? Number(minutes) : null,
        negativeMarksPerWrong: negative ? Number(negative) : null,
        sections,
        cohortIds: everyone ? [] : cohortIds,
      });
      router.push(`/assessment/quizzes/${id}?new=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create it. Please try again.");
      setSaving(false);
    }
  }

  return (
    <CreateShell
      title="Quiz or mock test"
      subtitle="Set it up here, then add questions on the next screen and publish when it's ready."
      steps={STEPS}
      step={step}
    >
      {step === 0 ? (
        <div className="grid gap-3 md:grid-cols-3">
          <ChoiceCard
            selected={kind === "CLASS"}
            onSelect={() => chooseKind("CLASS")}
            title="Class quiz"
            body="A short practice quiz for your batch, e.g. after a class. Not part of the daily streak."
            badge="Your batches"
            icon={<ListChecks size={20} className="text-amber-600" aria-hidden="true" />}
          />
          <ChoiceCard
            selected={kind === "MOCK"}
            onSelect={() => chooseKind("MOCK")}
            title="Mock test"
            body="A full-length timed paper with sections like Part A and Part B, listed under Mock tests."
            badge="Exam practice"
            icon={<ClipboardList size={20} className="text-violet-600" aria-hidden="true" />}
          />
          <ChoiceCard
            selected={false}
            onSelect={() => router.push("/daily-quiz")}
            title="Daily quiz"
            body="5–15 questions for one day, the same for everyone on the course. Planned on the calendar."
            badge="Calendar"
            icon={<CalendarDays size={20} className="text-emerald-600" aria-hidden="true" />}
          />
        </div>
      ) : null}

      {step === 1 ? (
        <Card className="flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <Pill tone={kind === "MOCK" ? "violet" : "amber"}>
              {kind === "MOCK" ? "Mock test" : "Class quiz"}
            </Pill>
            <button
              type="button"
              className="text-xs text-neutral-500 hover:text-primary-600"
              onClick={() => setStep(0)}
            >
              Change
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="quiz-course"
              label="Course"
              value={courseId}
              options={myCourses.map((c) => ({ value: c.id, label: c.title }))}
              onChange={(v) => {
                setCourseId(v);
                setSubjectId("");
                setCohortIds([]);
              }}
            />
            <SelectField
              id="quiz-subject"
              label="Subject (optional)"
              value={subjectId}
              options={[
                { value: "", label: "Whole course" },
                ...subjects.map((s) => ({ value: s.id, label: s.title })),
              ]}
              onChange={setSubjectId}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quiz-title">Title</Label>
            <Input
              id="quiz-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "MOCK"
                  ? "e.g. Evening batch – Mock Test 2"
                  : "e.g. Perspective basics – class quiz"
              }
              maxLength={200}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quiz-description">Note for students (optional)</Label>
            <textarea
              id="quiz-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              className="min-h-20 w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
              placeholder="What it covers, what to keep ready (pencils, scale…)"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="quiz-minutes">Time limit (minutes)</Label>
              <Input
                id="quiz-minutes"
                inputMode="numeric"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                placeholder="Leave blank for untimed"
              />
            </div>
            <SelectField
              id="quiz-negative"
              label="Wrong answers"
              value={negative}
              options={NEGATIVE}
              onChange={setNegative}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Sections {kind === "MOCK" ? "" : "(optional)"}
            </span>
            <ul className="flex flex-wrap gap-2">
              {sections.map((s) => (
                <li
                  key={s}
                  className="flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-sm text-violet-800 dark:bg-violet-500/10 dark:text-violet-200"
                >
                  {s}
                  <button
                    type="button"
                    aria-label={`Remove ${s}`}
                    onClick={() => setSections((x) => x.filter((y) => y !== s))}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Input
                aria-label="New section title"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                placeholder="e.g. Part A"
                className="max-w-xs"
                maxLength={60}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!newSection.trim() || sections.length >= 6}
                onClick={() => {
                  const t = newSection.trim();
                  if (t && !sections.includes(t)) setSections((x) => [...x, t]);
                  setNewSection("");
                }}
              >
                <Plus size={14} aria-hidden="true" /> Add
              </Button>
            </div>
            <p className="text-xs text-neutral-500">
              You can give each section its own time on the next screen.
            </p>
          </div>
          <FieldError>{error}</FieldError>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button onClick={next}>Next: who sees it</Button>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="flex flex-col gap-4">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Students see it once you publish it. Only the batches you choose get it.
          </p>
          {courseBatches.length === 0 ? (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              You have no batch on this course yet.
              {kind === "MOCK" ? " You can still make it for everyone on the course." : ""}
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {courseBatches.map((b) => {
                const on = cohortIds.includes(b.id);
                return (
                  <li key={b.id}>
                    <label
                      aria-label={`${b.name}, ${b.memberCount} students`}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-neutral-200 p-3 hover:border-primary-300 dark:border-neutral-800"
                    >
                      <input
                        type="checkbox"
                        checked={on && !everyone}
                        disabled={everyone}
                        onChange={(e) =>
                          setCohortIds((ids) =>
                            e.target.checked ? [...ids, b.id] : ids.filter((x) => x !== b.id),
                          )
                        }
                        className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-primary-600"
                      />
                      <span>
                        <span className="block text-sm font-medium text-neutral-900 dark:text-white">
                          {b.name}
                        </span>
                        <span className="text-xs text-neutral-500">{b.memberCount} students</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {kind === "MOCK" ? (
            <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={everyone}
                onChange={(e) => setEveryone(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-300 text-primary-600"
              />
              Everyone on the course (all batches and self-study students)
            </label>
          ) : null}
          <FieldError>{error}</FieldError>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={() => void create()} disabled={saving}>
              {saving ? "Creating…" : "Create and add questions"}
            </Button>
          </div>
        </Card>
      ) : null}
    </CreateShell>
  );
}

export default function CreateQuizPage() {
  return (
    <RequirePermission permission="quiz:manage">
      <CreateQuiz />
    </RequirePermission>
  );
}
