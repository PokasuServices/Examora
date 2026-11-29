"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@examora/auth-client";
import type { AssignmentTemplate } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { CreateShell, useMyCourses, useSubjects } from "@/components/create-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/select-field";
import { useAssignmentAdminApi } from "@/lib/assignment-api";

const FILE_KINDS = [
  { key: "images", label: "Photos / scans (JPG, PNG)", mimes: ["image/jpeg", "image/png"] },
  { key: "pdf", label: "PDF", mimes: ["application/pdf"] },
  { key: "video", label: "Short video (MP4)", mimes: ["video/mp4"] },
] as const;

const TEXTAREA =
  "w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700";

/** The brief students read, built from the parts the mentor fills in. */
function composeBrief(parts: {
  objective: string;
  tasks: string;
  submit: string;
  marking: string;
}) {
  return [
    ["What this is about", parts.objective],
    ["What to do", parts.tasks],
    ["What to submit", parts.submit],
    ["How it is marked", parts.marking],
  ]
    .filter(([, body]) => body!.trim())
    .map(([head, body]) => `${head}\n${body!.trim()}`)
    .join("\n\n");
}

function CreateAssignment() {
  const api = useAssignmentAdminApi();
  const router = useRouter();
  const { courses, batches } = useMyCourses();
  const [templates, setTemplates] = React.useState<AssignmentTemplate[]>([]);
  const [templateId, setTemplateId] = React.useState("");
  const [courseId, setCourseId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [objective, setObjective] = React.useState("");
  const [tasks, setTasks] = React.useState("");
  const [submit, setSubmit] = React.useState("");
  const [marking, setMarking] = React.useState("");
  const [marks, setMarks] = React.useState("100");
  const [deadline, setDeadline] = React.useState("");
  const [kinds, setKinds] = React.useState<string[]>(["images", "pdf"]);
  const [maxFiles, setMaxFiles] = React.useState("5");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const subjects = useSubjects(courseId);
  const ref = React.useRef(api);
  ref.current = api;

  React.useEffect(() => {
    ref.current
      .listTemplates()
      .then((r) => setTemplates(r.items))
      .catch(() => setTemplates([]));
  }, []);

  const myCourses = React.useMemo(() => {
    const ids = new Set(batches.map((b) => b.course?.id).filter(Boolean));
    return (courses ?? []).filter((c) => ids.size === 0 || ids.has(c.id));
  }, [courses, batches]);
  React.useEffect(() => {
    if (!courseId && myCourses.length) setCourseId(myCourses[0]!.id);
  }, [myCourses, courseId]);
  React.useEffect(() => {
    if (!subjectId && subjects.length) setSubjectId(subjects[0]!.id);
  }, [subjects, subjectId]);

  function applyTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    if (!title) setTitle(t.title);
    setObjective(t.brief);
    setTasks("");
    setSubmit("");
    setMarking(t.rubric.map((r) => `• ${r.title} (${r.maxMarks})`).join("\n"));
    setMarks(String(t.marksTotal));
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const brief = composeBrief({ objective, tasks, submit, marking });
    if (title.trim().length < 3) return setError("Give it a title (at least 3 letters).");
    if (!subjectId) return setError("Choose the subject it belongs to.");
    if (brief.length < 20) return setError("Describe the assignment so students know what to do.");
    const total = Number(marks);
    if (!Number.isFinite(total) || total <= 0) return setError("Total marks must be more than 0.");
    const mimes = FILE_KINDS.filter((k) => kinds.includes(k.key)).flatMap((k) => [...k.mimes]);
    if (!mimes.length) return setError("Choose at least one kind of file students can upload.");
    if (deadline && new Date(deadline).getTime() < Date.now())
      return setError("The due date is in the past.");
    setSaving(true);
    try {
      const created = await api.createAssignment({
        title: title.trim(),
        subjectId,
        templateId: templateId || undefined,
        brief,
        marksTotal: total,
        fileRules: {
          allowedMimeTypes: mimes,
          maxFileSizeMb: kinds.includes("video") ? 200 : 20,
          maxFiles: Math.min(20, Math.max(1, Number(maxFiles) || 5)),
        },
        deadline: deadline ? new Date(deadline).toISOString() : undefined,
      });
      router.push(`/assignments/${created.id}?new=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create it. Please try again.");
      setSaving(false);
    }
  }

  return (
    <CreateShell
      title="New assignment"
      subtitle="Write a clear brief. On the next screen you add the marking criteria and publish it."
      steps={["Brief", "Marking criteria & publish"]}
      step={0}
    >
      <form onSubmit={(e) => void create(e)} className="flex flex-col gap-6">
        <Card className="flex flex-col gap-4">
          {templates.length ? (
            <SelectField
              id="assignment-template"
              label="Start from a template (optional)"
              value={templateId}
              options={[
                { value: "", label: "Blank" },
                ...templates.map((t) => ({ value: t.id, label: t.title })),
              ]}
              onChange={applyTemplate}
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="assignment-course"
              label="Course"
              value={courseId}
              options={myCourses.map((c) => ({ value: c.id, label: c.title }))}
              onChange={(v) => {
                setCourseId(v);
                setSubjectId("");
              }}
            />
            <SelectField
              id="assignment-subject"
              label="Subject"
              value={subjectId}
              options={subjects.map((s) => ({ value: s.id, label: s.title }))}
              onChange={setSubjectId}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="assignment-title">Title</Label>
            <Input
              id="assignment-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Poster: Save water"
              maxLength={200}
            />
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="font-heading text-base font-semibold text-neutral-900 dark:text-white">
            Brief
          </h2>
          {(
            [
              [
                "a-objective",
                "What this is about",
                objective,
                setObjective,
                "The idea, the skill it builds, any theme or audience.",
              ],
              [
                "a-tasks",
                "What to do",
                tasks,
                setTasks,
                "Step by step: sizes, materials, number of sketches, colour rules…",
              ],
              [
                "a-submit",
                "What to submit",
                submit,
                setSubmit,
                "e.g. 3 photos of the final sheet + 1 photo of rough work.",
              ],
              [
                "a-marking",
                "How it is marked",
                marking,
                setMarking,
                "e.g. Idea 30 · Composition 30 · Rendering 40",
              ],
            ] as const
          ).map(([id, label, value, set, hint]) => (
            <div key={id} className="flex flex-col gap-1.5">
              <Label htmlFor={id}>{label}</Label>
              <textarea
                id={id}
                value={value}
                onChange={(e) => set(e.target.value)}
                className={`${TEXTAREA} min-h-20`}
                placeholder={hint}
              />
            </div>
          ))}
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="font-heading text-base font-semibold text-neutral-900 dark:text-white">
            Files, marks and due date
          </h2>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Students can upload
            </legend>
            {FILE_KINDS.map((k) => (
              <label
                key={k.key}
                className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300"
              >
                <input
                  type="checkbox"
                  checked={kinds.includes(k.key)}
                  onChange={(e) =>
                    setKinds((x) =>
                      e.target.checked ? [...x, k.key] : x.filter((y) => y !== k.key),
                    )
                  }
                  className="h-4 w-4 rounded border-neutral-300 text-primary-600"
                />
                {k.label}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="assignment-files">Up to how many files</Label>
              <Input
                id="assignment-files"
                inputMode="numeric"
                value={maxFiles}
                onChange={(e) => setMaxFiles(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="assignment-marks">Total marks</Label>
              <Input
                id="assignment-marks"
                inputMode="decimal"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="assignment-deadline">Due (optional)</Label>
              <Input
                id="assignment-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>
        </Card>

        <FieldError>{error}</FieldError>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "Creating…" : "Create and add marking criteria"}
          </Button>
        </div>
      </form>
    </CreateShell>
  );
}

export default function CreateAssignmentPage() {
  return (
    <RequirePermission permission="assignment:manage">
      <CreateAssignment />
    </RequirePermission>
  );
}
