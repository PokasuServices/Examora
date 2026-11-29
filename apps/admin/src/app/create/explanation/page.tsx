"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Search } from "lucide-react";
import type { MyContentItem, Question } from "@examora/types";
import { Button, Input } from "@examora/ui";
import { CreateShell } from "@/components/create-ui";
import { Pill, ToneCard, ToneIcon } from "@/components/desk-ui";
import { QuestionEditor } from "@/components/question-editor";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RetryInline } from "@/components/ui/retry-inline";
import { useAssessmentApi } from "@/lib/assessment-api";
import { useDeskApi } from "@/lib/desk-api";

/** Step 1: choose one of my own questions (mentors explain only what they wrote). */
function PickQuestion({ onPick }: { onPick: (id: string) => void }) {
  const api = useDeskApi();
  const [search, setSearch] = React.useState("");
  const [missing, setMissing] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [rows, setRows] = React.useState<MyContentItem[] | null>(null);
  const [total, setTotal] = React.useState(0);
  const [error, setError] = React.useState(false);

  const load = React.useCallback(() => {
    setError(false);
    api
      .myContent({ kind: "question", search, page, missingExplanation: missing })
      .then((r) => {
        setRows(r.items);
        setTotal(r.total);
      })
      .catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, page, missing]);
  React.useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <Input
            aria-label="Search my questions"
            placeholder="Search my questions"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
          <input
            type="checkbox"
            checked={missing}
            onChange={(e) => {
              setMissing(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-neutral-300 text-primary-600"
          />
          Only questions without an explanation
        </label>
      </div>

      {error ? (
        <RetryInline message="Couldn't load your questions" onRetry={load} />
      ) : rows === null ? (
        <div className="h-32 animate-pulse rounded-md bg-neutral-100 dark:bg-white/5" />
      ) : rows.length === 0 ? (
        <EmptyState
          heading={missing ? "Every question of yours has an explanation" : "No questions found"}
          body={
            missing
              ? "Untick the filter to improve an existing explanation."
              : "You can explain only questions you wrote. Create one first."
          }
        />
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {rows.map((q) => (
            <li key={q.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900 dark:text-white">
                  {q.title}
                </p>
                <p className="text-xs text-neutral-500">
                  {q.detail}
                  {q.courseTitle ? ` · ${q.courseTitle}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {q.hasExplanation ? (
                  <Pill tone="emerald">Explained</Pill>
                ) : (
                  <Pill tone="amber">No explanation</Pill>
                )}
                <Button size="sm" variant="secondary" onClick={() => onPick(q.id)}>
                  {q.hasExplanation ? "Improve" : "Explain"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {total > 20 ? (
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span>
            {(page - 1) * 20 + 1}–{Math.min(total, page * 20)} of {total}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={page * 20 >= total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function ExplainQuestion() {
  const params = useSearchParams();
  const router = useRouter();
  const api = useAssessmentApi();
  const id = params.get("question");
  const [question, setQuestion] = React.useState<Question | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    setQuestion(null);
    setDone(false);
    setError(null);
    if (!id) return;
    api
      .getQuestion(id)
      .then(setQuestion)
      .catch(() => setError("Couldn't open that question."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const pick = (qid: string) => router.push(`/create/explanation?question=${qid}`);

  return (
    <CreateShell
      title="Explanation"
      subtitle="Students see the explanation after they answer. You can explain questions you wrote."
      steps={["Choose a question", "Write the explanation"]}
      step={id ? 1 : 0}
    >
      {!id ? (
        <PickQuestion onPick={pick} />
      ) : error ? (
        <Card className="text-sm text-rose-700">{error}</Card>
      ) : !question ? (
        <div className="h-48 animate-pulse rounded-card bg-neutral-100 dark:bg-white/5" />
      ) : done ? (
        <ToneCard tone="emerald" className="p-5">
          <div className="flex items-start gap-3">
            <ToneIcon tone="emerald" icon={CheckCircle2} size="sm" />
            <div>
              <p className="font-medium text-neutral-900 dark:text-white">Explanation saved.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/create/explanation">
                  <Button size="sm">Explain another</Button>
                </Link>
                <Link href="/my-content?tab=question">
                  <Button size="sm" variant="ghost">
                    My questions
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </ToneCard>
      ) : (
        <Card>
          <QuestionEditor
            key={question.id}
            initial={question}
            mode="explanation"
            onSaved={() => setDone(true)}
          />
          <Link
            href="/create/explanation"
            className="mt-4 inline-block text-xs font-medium text-neutral-500 hover:text-primary-600"
          >
            ← Choose a different question
          </Link>
        </Card>
      )}
    </CreateShell>
  );
}

export default function CreateExplanationPage() {
  return (
    <RequirePermission permission="question:manage">
      <React.Suspense fallback={null}>
        <ExplainQuestion />
      </React.Suspense>
    </RequirePermission>
  );
}
