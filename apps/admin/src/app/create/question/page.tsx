"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, PenLine } from "lucide-react";
import type { Question } from "@examora/types";
import { Button } from "@examora/ui";
import { ChoiceCard, CreateShell, useMyCourses } from "@/components/create-ui";
import { ExcelBar, ToneCard, ToneIcon } from "@/components/desk-ui";
import { QuestionEditor } from "@/components/question-editor";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/select-field";
import { useDeskApi } from "@/lib/desk-api";

function SavedNote({ question, onAnother }: { question: Question; onAnother: () => void }) {
  return (
    <ToneCard tone="emerald" className="p-5">
      <div className="flex items-start gap-3">
        <ToneIcon tone="emerald" icon={CheckCircle2} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-neutral-900 dark:text-white">
            {question.status === "PUBLISHED"
              ? "Saved and published. You can use it in any quiz now."
              : "Saved as a draft."}
          </p>
          <p className="mt-0.5 truncate text-sm text-neutral-600 dark:text-neutral-300">
            {question.text}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={onAnother}>
              Write another
            </Button>
            <Link href={`/create/explanation?question=${question.id}`}>
              <Button size="sm" variant="secondary">
                Improve its explanation
              </Button>
            </Link>
            <Link href="/create/quiz">
              <Button size="sm" variant="ghost">
                Put it in a quiz
              </Button>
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
  );
}

function UploadQuestions() {
  const api = useDeskApi();
  const { courses } = useMyCourses();
  const [courseId, setCourseId] = React.useState("");
  React.useEffect(() => {
    if (!courseId && courses?.length) setCourseId(courses[0]!.id);
  }, [courses, courseId]);
  return (
    <Card className="flex flex-col gap-4">
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
        <li>
          Download the empty template. Each row is one question (the first rows show examples).
        </li>
        <li>
          Fill it in, then upload it here. You see a preview with any problems before anything is
          saved.
        </li>
        <li>
          Questions go into your bank ready to use in quizzes; similar existing questions are
          flagged in the preview.
        </li>
      </ol>
      <div className="max-w-sm">
        <SelectField
          id="upload-course"
          label="Course the questions belong to"
          value={courseId}
          options={(courses ?? []).map((c) => ({ value: c.id, label: c.title }))}
          onChange={setCourseId}
        />
      </div>
      <ExcelBar
        disabled={!courseId}
        onTemplate={() =>
          api.download("/mentor-desk/questions/template", "Examora questions template.xlsx")
        }
        templateLabel="Empty template"
        uploadLabel="Upload questions"
        onUpload={(b64, name, dry) => api.importQuestions({ courseId }, b64, name, dry)}
      />
    </Card>
  );
}

function CreateQuestion() {
  const [how, setHow] = React.useState<"write" | "upload">("write");
  const [saved, setSaved] = React.useState<Question | null>(null);
  const [formKey, setFormKey] = React.useState(0);
  const [publish, setPublish] = React.useState(true);

  return (
    <CreateShell
      title="New question"
      subtitle="Write a question for your question bank. Published questions can go into any quiz or mock test."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard
          selected={how === "write"}
          onSelect={() => setHow("write")}
          title="Write one question"
          body="Text, images, options or a numeric answer, and its explanation."
          icon={<PenLine size={20} className="text-indigo-600" aria-hidden="true" />}
        />
        <ChoiceCard
          selected={how === "upload"}
          onSelect={() => setHow("upload")}
          title="Upload from Excel"
          body="Many questions at once from the template."
          icon={<FileSpreadsheet size={20} className="text-emerald-600" aria-hidden="true" />}
        />
      </div>

      {how === "upload" ? (
        <UploadQuestions />
      ) : saved ? (
        <SavedNote
          question={saved}
          onAnother={() => {
            setSaved(null);
            setFormKey((k) => k + 1);
          }}
        />
      ) : (
        <Card>
          <label className="mb-4 flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 text-primary-600"
            />
            Publish it now so it can go into quizzes (untick to keep it as a draft)
          </label>
          <QuestionEditor key={formKey} publishOnCreate={publish} onSaved={setSaved} />
        </Card>
      )}
    </CreateShell>
  );
}

export default function CreateQuestionPage() {
  return (
    <RequirePermission permission="question:manage">
      <CreateQuestion />
    </RequirePermission>
  );
}
