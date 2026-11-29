"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Circle, Sparkles } from "lucide-react";
import { ToneCard, ToneIcon } from "@/components/desk-ui";

/**
 * Shown on a quiz or assignment page right after the Create flow made it
 * (`?new=1`): what's done and what's left before students see it.
 */
function Steps({ title, steps }: { title: string; steps: { label: string; done: boolean }[] }) {
  const params = useSearchParams();
  if (params.get("new") !== "1") return null;
  return (
    <ToneCard tone="emerald" className="p-5">
      <div className="flex items-start gap-3">
        <ToneIcon tone="emerald" icon={Sparkles} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-neutral-900 dark:text-white">{title}</p>
          <ol className="mt-2 flex flex-col gap-1.5 text-sm">
            {steps.map((s) => (
              <li
                key={s.label}
                className={
                  s.done
                    ? "flex items-center gap-2 text-emerald-800 dark:text-emerald-300"
                    : "flex items-center gap-2 text-neutral-700 dark:text-neutral-200"
                }
              >
                {s.done ? (
                  <CheckCircle2 size={15} aria-hidden="true" />
                ) : (
                  <Circle size={15} aria-hidden="true" className="text-neutral-400" />
                )}
                {s.label}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </ToneCard>
  );
}

export function NextSteps(props: { title: string; steps: { label: string; done: boolean }[] }) {
  return (
    <React.Suspense fallback={null}>
      <Steps {...props} />
    </React.Suspense>
  );
}
