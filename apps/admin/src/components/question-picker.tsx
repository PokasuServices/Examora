"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { Question, QuizSection } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { Modal, Pill } from "@/components/desk-ui";
import { SelectField } from "@/components/ui/select-field";
import { useAssessmentApi } from "@/lib/assessment-api";

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "Single choice",
  MULTIPLE_CHOICE: "Multiple choice",
  TRUE_FALSE: "True / false",
  NUMERIC: "Numeric",
  UPLOAD: "Sketch",
};

/**
 * "Add questions" for a quiz: search the published bank, tick several, set
 * their marks and section, and add them in one go.
 */
export function QuestionPicker({
  quizId,
  sections,
  taken,
  onAdded,
}: {
  quizId: string;
  sections: QuizSection[];
  /** Question ids already in the quiz */
  taken: string[];
  onAdded: () => void;
}) {
  const api = useAssessmentApi();
  const ref = React.useRef(api);
  ref.current = api;
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<Question[] | null>(null);
  const [picked, setPicked] = React.useState<string[]>([]);
  const [marks, setMarks] = React.useState("1");
  const [sectionId, setSectionId] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      ref.current
        .listQuestions({ status: "PUBLISHED", search, pageSize: 50 })
        .then((r) => setRows(r.items))
        .catch(() => setRows([]));
    }, 250);
    return () => clearTimeout(t);
  }, [open, search]);

  function close() {
    setOpen(false);
    setPicked([]);
    setError(null);
  }

  async function add() {
    setError(null);
    const m = Number(marks);
    if (!Number.isFinite(m) || m <= 0) return setError("Marks must be more than 0.");
    setSaving(true);
    try {
      for (const questionId of picked) {
        await api.assignQuestion(quizId, {
          questionId,
          marks: m,
          sectionId: sectionId || undefined,
        });
      }
      onAdded();
      close();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add the questions");
    } finally {
      setSaving(false);
    }
  }

  const free = (rows ?? []).filter((q) => !taken.includes(q.id));
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" /> Add questions
      </Button>
      {open ? (
        <Modal title="Add questions" onClose={close} wide>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Search published questions"
                  placeholder="Search published questions"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Link
                href="/create/question"
                className="text-xs font-medium text-primary-600 hover:underline"
                target="_blank"
              >
                Write a new question ↗
              </Link>
            </div>
            <ul className="max-h-[45vh] divide-y divide-neutral-100 overflow-y-auto rounded-md border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {rows === null ? (
                <li className="p-4 text-sm text-neutral-500">Loading…</li>
              ) : free.length === 0 ? (
                <li className="p-4 text-sm text-neutral-500">No matching published questions.</li>
              ) : (
                free.map((q) => {
                  const on = picked.includes(q.id);
                  return (
                    <li key={q.id}>
                      <label
                        aria-label={q.text}
                        className="flex cursor-pointer items-start gap-3 p-3 hover:bg-neutral-50 dark:hover:bg-white/[0.03]"
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) =>
                            setPicked((x) =>
                              e.target.checked ? [...x, q.id] : x.filter((y) => y !== q.id),
                            )
                          }
                          className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-primary-600"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm text-neutral-900 dark:text-white">
                            {q.text}
                          </span>
                          <span className="mt-1 flex flex-wrap gap-1">
                            <Pill tone="slate">{TYPE_LABEL[q.type] ?? q.type}</Pill>
                            <Pill tone="slate">{q.difficulty.toLowerCase()}</Pill>
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="picker-marks">Marks each</Label>
                <Input
                  id="picker-marks"
                  inputMode="decimal"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  className="w-24"
                />
              </div>
              {sections.length ? (
                <div className="w-48">
                  <SelectField
                    id="picker-section"
                    label="Section"
                    value={sectionId}
                    options={[
                      { value: "", label: "No section" },
                      ...sections.map((s) => ({ value: s.id, label: s.title })),
                    ]}
                    onChange={setSectionId}
                  />
                </div>
              ) : null}
              <div className="ml-auto flex items-center gap-3">
                <span className="text-sm text-neutral-500">{picked.length} chosen</span>
                <Button onClick={() => void add()} disabled={!picked.length || saving}>
                  {saving ? "Adding…" : `Add ${picked.length || ""}`.trim()}
                </Button>
              </div>
            </div>
            <FieldError>{error}</FieldError>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
